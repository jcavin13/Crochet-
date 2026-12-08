"""Bending experiment (2026-12-08): a 3-node angular bending energy in place of the 2-hop
"bend" springs, for the free 3D solve. Experimental; nothing else in crolab uses it.

Background (docs/bending_experiment_2026-12-08.md): the spring network resists bending only through
distance springs between node i and node i-2 (course) and between a node and its grandparent
(wale). For a straight triple such a spring's energy grows as the fourth power of the bend angle
(zero linear bending stiffness); on a curved round, bending out of the plane of the round
changes the chord lengths only to second order, so it costs energy only at fourth order. This module
replaces those springs, one for one, with an energy on the angle between the two segments.

Triples. Every BEND_COURSE spring (a, a+2) becomes the course triple (a, a+1, a+2); every
BEND_WALE spring (i, b) becomes the wale triple (b, a, i) with a the first anchor particle of i and
b the first anchor particle of a (exactly how crolab.network makes the spring). The middle particle
is the vertex.

Chain loops. A 2-hop spring across a chain-space chain is tension-only today (SPEC_NOTES N4), so
it gives a loop no bending resistance at all. Its triple is left out too (`slack_too=False`): the
chains' own course springs are tension-only, and an angular term on them is minimised by the loop
shortening (links collapsing onto the straight line between its ends) instead of bowing, which is
unphysical and stalls L-BFGS (found on vintage-beeton-doyley-wheel-10). Loops therefore stay as
floppy as they are today; real chain loops are rods that bow, which would need bilateral chain
springs as well.

Angle. e1 = x_v - x_a, e2 = x_c - x_v, u = e / sqrt(|e|^2 + eps^2) (a regularised unit vector:
smooth everywhere, also when two nodes coincide, and within (eps/|e|)^2 of the true unit vector;
eps = 1e-4 x the mean rest length of the network). theta = atan2(|u1 x u2|, u1 . u2) in [0, pi]:
the turning angle, 0 for a straight triple.

Two forms (`form`):
  "straight"  E = k (1 - u1 . u2)            (= k (1 - cos theta) ~ 1/2 k theta^2)
              The rest shape of every triple is straight (the yarn's own rest shape). This is the
              audit's proposal. It is smooth everywhere and has quadratic stiffness in every
              direction, including out of the plane of a curved round. Its price: a round that is
              curved at rest carries a small in-plane moment that tries to open it.
  "rest"      E = 1/2 k q (theta - theta0)^2, q = |u1|^2 |u2|^2 (= 1 up to (eps/l)^2; it goes to 0
              when a segment shrinks to a point, where theta is undefined, and makes E C1 there). theta0 from the reference geometry the network already
              encodes: the triple's two segment rest lengths and the rest length of the 2-hop
              spring it replaces give theta0 by the law of cosines. Zero energy at the reference
              shape; linear stiffness also for straight triples. But theta is an *unsigned* angle:
              for theta0 > 0, bending out of the plane of the triple by phi changes theta only by
              phi^2 / (2 theta0), so the out-of-plane stiffness is again quartic - the same zero
              mode the audit found for the 2-hop spring. Gradient: where |u1 x u2| < 1e-14 and
              theta0 > 0 (an exactly straight triple that wants to be bent: a cone point of E) the
              triple's gradient is set to 0.

Stiffness. k = beta * kbar * w_sc^2 / lbar per triple: a bending modulus B = beta * kbar * w_sc^2
divided by the segment length lbar (the mean of the two segment rest lengths), like a discrete
elastic rod (E = B/l * theta^2 / 2 per vertex). kbar is the mean stiffness (k of the network's
springs, EA-like, already scaled by stitch stiffness) of the two segments, w_sc the parameter set's
single-crochet width (a yarn-size length, so beta is dimensionless and the same for every yarn).
A round yarn of diameter d has B / EA = d^2 / 16; with d ~ w_sc / 3 that is beta ~ 0.007; a stitch
column of several yarn passes held by friction is stiffer. The experiment sweeps beta = 0.01, 0.1, 1.
"""
from __future__ import annotations

import math
import time
from dataclasses import dataclass

import numpy as np
from scipy.optimize import minimize

from .network import BEND_COURSE, BEND_WALE, Network
from .sim import _Placer, energy_and_grad

FORMS = ("straight", "rest")


# ------------------------------------------------------------------------------------------
# the angular energy
# ------------------------------------------------------------------------------------------
@dataclass
class Triples:
    a: np.ndarray        # int [t] first particle
    v: np.ndarray        # int [t] vertex
    c: np.ndarray        # int [t] last particle
    k: np.ndarray        # float [t] stiffness (energy units)
    theta0: np.ndarray   # float [t] rest angle (used by form "rest")
    kind: np.ndarray     # int [t] BEND_COURSE or BEND_WALE
    eps: float           # regularisation length

    @property
    def n(self) -> int:
        return len(self.a)

    def subset(self, sel: np.ndarray, remap: np.ndarray | None = None) -> "Triples":
        f = (lambda x: remap[x[sel]]) if remap is not None else (lambda x: x[sel])
        return Triples(f(self.a), f(self.v), f(self.c), self.k[sel], self.theta0[sel], self.kind[sel], self.eps)


def _reg_unit(e: np.ndarray, eps: float) -> tuple[np.ndarray, np.ndarray]:
    s = np.sqrt(np.einsum("ij,ij->i", e, e) + eps * eps)
    return e / s[:, None], s


def _back(g: np.ndarray, u: np.ndarray, s: np.ndarray) -> np.ndarray:
    """dE/de from dE/du for u = e / sqrt(|e|^2 + eps^2): (g - u (u.g)) / s."""
    return (g - u * np.einsum("ij,ij->i", u, g)[:, None]) / s[:, None]


def angles(X: np.ndarray, T: Triples) -> np.ndarray:
    """Turning angle theta of every triple at positions X [n, 3]."""
    u1, _ = _reg_unit(X[T.v] - X[T.a], T.eps)
    u2, _ = _reg_unit(X[T.c] - X[T.v], T.eps)
    w = np.cross(u1, u2)
    return np.arctan2(np.linalg.norm(w, axis=1), np.einsum("ij,ij->i", u1, u2))


def bend_energy_and_grad(x: np.ndarray, T: Triples, n: int, form: str = "straight") -> tuple[float, np.ndarray]:
    """Angular bending energy and its gradient; x flat [3n]."""
    X = x.reshape(n, 3)
    if T.n == 0:
        return 0.0, np.zeros(3 * n)
    e1 = X[T.v] - X[T.a]
    e2 = X[T.c] - X[T.v]
    u1, s1 = _reg_unit(e1, T.eps)
    u2, s2 = _reg_unit(e2, T.eps)
    c = np.einsum("ij,ij->i", u1, u2)
    if form == "straight":
        E = float(np.dot(T.k, 1.0 - c))
        g1 = -T.k[:, None] * u2          # dE/du1
        g2 = -T.k[:, None] * u1          # dE/du2
    elif form == "rest":
        # E = 1/2 k q (theta - theta0)^2 with q = |u1|^2 |u2|^2 (= s^2 + c^2): q = 1 - O(eps^2/l^2)
        # for real segments and -> 0 when a segment shrinks to a point, where theta (a direction)
        # is undefined; the factor makes E continuous and C1 there (gradient 0 at the point).
        w = np.cross(u1, u2)
        s = np.linalg.norm(w, axis=1)
        th = np.arctan2(s, c)
        d = th - T.theta0
        q = s * s + c * c
        E = 0.5 * float(np.dot(T.k, q * d * d))
        # q dtheta = c ds - s dc;  ds/du1 = (u2 x w)/s, ds/du2 = (w x u1)/s;  dc/du1 = u2, dc/du2 = u1;
        # dq/du1 = 2 |u2|^2 u1, dq/du2 = 2 |u1|^2 u2.
        # r = (theta - theta0) / s. Where s is (numerically) zero: for theta0 = 0, theta ~ s / c and
        # r multiplies u2 x w, which vanishes like s, so 0 is the limit; for theta0 > 0 it is a cone
        # point of E (no gradient exists) and 0 is the choice made.
        tiny = s < 1e-14
        r = np.where(tiny, 0.0, d / np.where(tiny, 1.0, s))
        cr, dsv = (c * r)[:, None], (d * s)[:, None]
        n1 = np.einsum("ij,ij->i", u1, u1)
        n2 = np.einsum("ij,ij->i", u2, u2)
        g1 = T.k[:, None] * (cr * np.cross(u2, w) - dsv * u2 + (d * d * n2)[:, None] * u1)
        g2 = T.k[:, None] * (cr * np.cross(w, u1) - dsv * u1 + (d * d * n1)[:, None] * u2)
    else:
        raise ValueError(form)
    d1 = _back(g1, u1, s1)   # dE/de1
    d2 = _back(g2, u2, s2)   # dE/de2
    G = np.zeros((n, 3))
    for k in range(3):
        G[:, k] = (np.bincount(T.v, d1[:, k], minlength=n) - np.bincount(T.a, d1[:, k], minlength=n)
                   + np.bincount(T.c, d2[:, k], minlength=n) - np.bincount(T.v, d2[:, k], minlength=n))
    return E, G.ravel()


# ------------------------------------------------------------------------------------------
# triples from a network
# ------------------------------------------------------------------------------------------
def _law_of_cosines_turn(l1: float, l2: float, chord: float) -> float:
    """Turning angle (pi - interior angle) of a triple with segment lengths l1, l2 and chord."""
    if l1 <= 0 or l2 <= 0:
        return 0.0
    ci = (l1 * l1 + l2 * l2 - chord * chord) / (2 * l1 * l2)
    ci = min(1.0, max(-1.0, ci))
    return math.pi - math.acos(ci)


def build_triples(net: Network, beta: float, slack_too: bool = False) -> Triples:
    """One angular triple per 2-hop bend spring of `net` (module docstring)."""
    pairs = {}
    for a, b, L, k, t, sl in zip(net.i, net.j, net.L, net.k, net.kind, net.slack):
        if t in (BEND_COURSE, BEND_WALE):
            continue
        key = (int(min(a, b)), int(max(a, b)))
        if key not in pairs or k > pairs[key][1]:
            pairs[key] = (float(L), float(k))
    w_sc = net.params.width("sc")
    A, V, C, K, T0, KD = [], [], [], [], [], []

    def seg(p, q, fallback):
        return pairs.get((min(p, q), max(p, q)), (fallback, None))

    for a, b, L, t, sl in zip(net.i, net.j, net.L, net.kind, net.slack):
        a, b = int(a), int(b)
        if sl and not slack_too:
            continue  # a tension-only bend (chain loop): no angular term (module docstring)
        if t == BEND_COURSE:
            if b - a != 2:
                continue
            x, v, y = a, a + 1, b
            l1, k1 = seg(x, v, 0.5 * (net.width[x] + net.width[v]))
            l2, k2 = seg(v, y, 0.5 * (net.width[v] + net.width[y]))
        elif t == BEND_WALE:
            # spring (i, grandparent): i is the node whose first anchor's first anchor is the other end
            i = None
            for cand, other in ((a, b), (b, a)):
                if cand < net.n_nodes and net.anchor_particles[cand]:
                    p = net.anchor_particles[cand][0]
                    if p < net.n_nodes and net.anchor_particles[p] and net.anchor_particles[p][0] == other:
                        i, par, gp = cand, p, other
                        break
            if i is None:
                continue
            x, v, y = gp, par, i
            l1, k1 = seg(x, v, float(net.height[v]))
            l2, k2 = seg(v, y, float(net.height[y]))
        else:
            continue
        ks = [kk for kk in (k1, k2) if kk is not None]
        kbar = float(np.mean(ks)) if ks else 1.0
        lbar = 0.5 * (l1 + l2)
        A.append(x)
        V.append(v)
        C.append(y)
        K.append(beta * kbar * w_sc * w_sc / max(lbar, 1e-9))
        T0.append(_law_of_cosines_turn(l1, l2, float(L)))
        KD.append(int(t))
    eps = 1e-4 * float(np.mean(net.L)) if net.m else 1e-4
    return Triples(np.array(A, dtype=np.int64), np.array(V, dtype=np.int64), np.array(C, dtype=np.int64),
                   np.array(K, float), np.array(T0, float), np.array(KD, dtype=np.int64), eps)


# ------------------------------------------------------------------------------------------
# free 3D solve with the angular term (growth as crolab.sim.simulate)
# ------------------------------------------------------------------------------------------
@dataclass
class BendResult:
    positions: np.ndarray
    converged: bool
    rounds_unsettled: int
    iterations: int
    seconds: float
    energy: float


def _relax_sub(X, mask, net, keep, T: Triples | None, form, gtol, maxiter=20000, extra=None):
    """L-BFGS over the placed particles: springs in `keep` with both ends placed, triples with all
    three placed; `extra(x_sub, idx) -> (E, g)` adds a further energy term (e.g. a pin to z = 0)."""
    idx = np.nonzero(mask)[0]
    remap = -np.ones(net.n_particles, dtype=np.int64)
    remap[idx] = np.arange(len(idx))
    both = keep & mask[net.i] & mask[net.j]
    I, J = remap[net.i[both]], remap[net.j[both]]
    L, kL, sl = net.L[both], net.k[both] / net.L[both], net.slack[both]
    Ts = None
    if T is not None and T.n:
        sel = mask[T.a] & mask[T.v] & mask[T.c]
        Ts = T.subset(sel, remap)
    m = len(idx)

    def fun(x):
        E, g = energy_and_grad(x, I, J, L, kL, m, sl)
        if Ts is not None and Ts.n:
            E2, g2 = bend_energy_and_grad(x, Ts, m, form)
            E += E2
            g = g + g2
        if extra is not None:
            E3, g3 = extra(x, idx)
            E += E3
            g = g + g3
        return E, g
    res = minimize(fun, X[idx].ravel(), jac=True, method="L-BFGS-B",
                   options={"maxiter": maxiter, "maxcor": 20, "gtol": gtol, "ftol": 1e-15, "maxfun": maxiter * 2})
    out = X.copy()
    out[idx] = res.x.reshape(-1, 3)
    ok = bool(res.success or (res.jac is not None and float(np.max(np.abs(res.jac))) <= 10 * gtol))
    return out, float(res.fun), ok, int(res.nit)


def simulate_bend(net: Network, cfg: dict, beta: float | None, form: str = "straight",
                  gtol_round: float = 1e-4, gtol_final: float = 1e-5, noise: float = 0.0,
                  seed: int = 0, maxiter: int = 20000) -> BendResult:
    """Round-by-round growth and relaxation exactly as crolab.sim.simulate (placement P0-P9),
    with the FAST tolerances of the app report by default.

    beta None: today's network (2-hop bend springs). beta a number: bend springs removed and the
    angular term (form, beta) added. noise > 0: after each round's placement, Gaussian z noise of
    standard deviation noise * (mean width of the round) is added to its new nodes (numpy
    default_rng(seed)) - the 'perturbed start'."""
    if getattr(net, "project", None) is not None:
        raise ValueError("projects are not supported by the experiment")
    t0 = time.perf_counter()
    g = net.graph
    if beta is None:
        keep = np.ones(net.m, dtype=bool)
        T = None
    else:
        keep = ~np.isin(net.kind, (BEND_COURSE, BEND_WALE))
        T = build_triples(net, beta)
    rng = np.random.default_rng(seed)
    pl = _Placer(net, cfg)
    iters = 0
    unsettled = 0
    E = 0.0
    for r in range(len(g.rounds)):
        new = pl.place_round(r)
        if noise > 0 and new:
            wbar = float(np.mean(net.width[new]))
            pl.X[new, 2] += noise * wbar * rng.standard_normal(len(new))
        mask = pl.placed_mask()
        X, E, ok, it = _relax_sub(pl.X, mask, net, keep, T, form, gtol_round, maxiter)
        iters += it
        unsettled += 0 if ok else 1
        pl.X[mask] = X[mask]
    mask = pl.placed_mask()
    X, E, ok, it = _relax_sub(pl.X, mask, net, keep, T, form, gtol_final, maxiter)
    iters += it
    pl.X[mask] = X[mask]
    return BendResult(positions=pl.X, converged=ok, rounds_unsettled=unsettled, iterations=iters,
                      seconds=time.perf_counter() - t0, energy=E)

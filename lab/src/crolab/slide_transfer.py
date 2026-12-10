"""Sliding feet and yarn transfer in the blocked view (experiment, 2026-12-09;
docs/sliding_transfer_experiment_2026-12-09.md).

The owner's question: when a piece is blocked, real yarn rearranges -- stitches shift along the loop
or ring they are worked into, and yarn moves between neighbouring stitches. Does adding either effect
to the blocked model (spec/physics.md section 7, "Level 0") change its answers in a sensible way?

Nothing in `blocking.py`, `network.py`, `sim.py` or `embedding.py` is changed. As in
`crolab.insideout`, `blocking.block_flat` runs line for line; only its in-plane solver
(`blocking.solve_pinned`) is replaced for the length of one call, and for idea 1 the network and its
reference embedding are extended by *foot points* (below). The pins, the s search, the per-round
strains and the verdict are the existing ones.

Idea 1 -- sliding feet. A stitch worked into a chain space or a chain ring (`in next sp`, `in ring`;
not a magic ring, which is one virtual particle already, and not `in 3rd ch`) is attached today to
one chain particle chosen by its place among the space's members (`network.resolve_anchor_particles`).
Here the springs from that stitch to the space's chains (its wale; its N20 fan shears; the wale bend of
a stitch worked into it) end instead on a *foot point*: a point of the space's centre line at a free
coordinate u. The centre line is the uniform Catmull-Rom curve through the space's control particles
(C1, through every control point at integer u):
  chain space:  the stitch the chain leaves from, its chains, the stitch it ends on (yarn order);
                u in [first chain - 1/2, last chain + 1/2] when those posts exist (a foot cannot sit
                on a post), linear beyond the ends for a shear partner one chain further on;
  chain ring:   its chains, closed (periodic, u unbounded).
u is in index units; one unit is `seg` mm of rest length (the mean rest length of the control
segments). At u = u0 (the chain the network attaches it to) every foot point is exactly that chain
particle, so the extended network with every u held at u0 *is* the Level 0 network (tested).
Order: the feet on one space keep their reference order (by u0, then working order) and stay at
least d_min apart in u: a one-sided penalty 1/2 k (seg (d_min - gap))^2, k = k_course *
order_stiffness / w_ch (the bar-contact constant of physics.md section 7.3, need = one chain width).
d_min = w_ch / seg (a foot is one loop pulled up round the chain: about a chain's width along it),
capped at room / (m - 1) (open) or room / m (ring) when m feet do not fit at that spacing (a fan
crowded on its loop). Stitches worked into a stitch stay where they are.

Idea 2 -- yarn transfer. Each node i of a transfer group carries yarn l_i = l_i0 + s_in - s_out,
s the yarn moved across the boundary between consecutive nodes in yarn order; l_i0 the yarn model's
length of the node (spec/yarn.md, `crolab.yarn.node_length_mm`). A *group* is a maximal run of nodes
joined by active boundaries; total yarn in each group is conserved exactly. Two boundary sets:
  all:      every boundary between consecutive included nodes of one colour;
  chains:   only boundaries with a chain on at least one side (a solid stitch between two stitches
            locks by friction; yarn can be drawn out of or into a chain, and through a stitch
            standing between two chains).
A node's yarn scales its springs' rest lengths: lambda_i = l_i / l_i0, and a spring's rest length
becomes L0 (1 + sum_v m_qv (lambda_v - 1)): course springs and course bends over their nodes'
widths (endpoints half, middle node whole), wale / shear / wale-bend springs by the node that stands
on the other end (its owner, the later node). The stiffness k (EA) is kept: a longer stitch is softer.
Resistance (a modelling choice; nothing is measured):
  bounds:   l_i in [(1 - beta) l_i0, (1 + beta) l_i0] exactly, beta = 0.05, 0.10, 0.20, as box
            bounds on y_i = l_i - l_i0; each group's total (sum y = 0) is held by an augmented
            Lagrangian (multiplier mu_g, rho = k_course / mean l0) and the small remainder is removed
            exactly by `Transfer.conserve` (a shift inside the box) before the state is read;
  penalty:  1/2 kappa_i (l_i - l_i0)^2 / l_i0, kappa_i = f k_course stiffness_i, f = 1 or 0.1: moving
            yarn costs as much (f = 1) or a tenth as much as stretching the stitch's own yarn by the same
            length; with a safety bound beta = 0.5.
The verdict reads strains against the new rest lengths (the model's own claim: yarn moved, fabric at
rest); the summary also reads them against the old ones ("geometric"), to show how much of a pass
rests on moved yarn.

Convergence. Every solve is L-BFGS-B on (free positions, u, y) with block_flat's gtol. A solve counts
as converged when its *physical* projected gradient (forces on free particles; dE/du / seg along a
chain, projected at u's bounds; the KKT residual of dE/dl_i in each group) is at most 10 gtol, the
loose test Level 0 already accepts (physics.md 7.3 "Convergence"). A failed solve is retried as in
`insideout._solve` (without the fan-order term, then with it), then restarted from its best state up to
twice. Every solve starts cold from the scaled reference embedding, u = u0, l = l0 (block_flat warm
starts its bisection; the matched control "cold" here uses the same cold start with both ideas off).
"""
from __future__ import annotations

import dataclasses
import math
import time
from contextlib import contextmanager
from dataclasses import dataclass

import numpy as np
from scipy import sparse
from scipy.optimize import minimize

from . import blocking as B
from . import embedding as EM
from .blocking import bar_energy, blocking_config, judged_compression, loop_rounds, order_energy, ring_energy, \
    ring_rounds, round_strains
from .network import BEND_COURSE, BEND_WALE, COURSE, SHEAR, WALE, tch_space
from .params import load_sim_config
from .sim import energy_and_grad

#: transfer variants: name -> (mode, beta, kappa factor)
TRANSFER = {
    "xb05a": ("all", 0.05, 0.0), "xb10a": ("all", 0.10, 0.0), "xb20a": ("all", 0.20, 0.0),
    "xb05c": ("chains", 0.05, 0.0), "xb10c": ("chains", 0.10, 0.0), "xb20c": ("chains", 0.20, 0.0),
    "xq1a": ("all", 0.5, 1.0), "xq01a": ("all", 0.5, 0.1), "xq1c": ("chains", 0.5, 1.0), "xq01c": ("chains", 0.5, 0.1),
}
#: conservation: the augmented-Lagrangian loop stops when the multiplier's error rho |c_g| is below the
#: solve's gtol for every group (c_g its sum, mm); `Transfer.conserve` then removes the rest exactly
#: a yarn change or a foot this close (mm) to its bound counts as at it in the convergence test
AT_BOUND = 1e-4
#: at most this many multiplier updates per solve
AL_ROUNDS = 40
#: variant -> (slide, transfer key)
VARIANTS = {"cold": (False, None), "slide": (True, None), **{k: (False, k) for k in TRANSFER},
            "both10a": (True, "xb10a"), "both10c": (True, "xb10c"), "bothq01c": (True, "xq01c")}


# ------------------------------------------------------------------------------------------------
# idea 1: feet
# ------------------------------------------------------------------------------------------------
@dataclass
class Feet:
    node: np.ndarray        # [F] stitch
    space: np.ndarray       # [F] space id
    u0: np.ndarray          # [F] reference coordinate (index units)
    lo: np.ndarray          # [F] bounds (open spaces); -inf / inf on rings
    hi: np.ndarray
    periodic: np.ndarray    # [F] bool
    base: np.ndarray        # [F] first control slot of its space
    K: np.ndarray           # [F] number of real control points
    seg: np.ndarray         # [F] mm of rest length per index unit
    room: np.ndarray        # [F] slidable length (index units)
    ctrl_idx: np.ndarray    # [S, 2] control slots: particles ...
    ctrl_coef: np.ndarray   # [S, 2] ... and coefficients (phantom end points 2 P0 - P1)
    phi: np.ndarray         # [P] foot-point particle index
    phi_foot: np.ndarray    # [P] its foot
    phi_off: np.ndarray     # [P] its offset from the foot (index units)
    pa: np.ndarray          # spacing pairs (feet a before b)
    pb: np.ndarray
    pwrap: np.ndarray       # + R for a ring's closing pair, else 0
    dmin: np.ndarray        # minimum spacing (index units)
    k_sp: float             # spacing stiffness
    redirect: list          # [(spring q, which end 'i'/'j', phi particle)]

    @property
    def F(self) -> int:
        return len(self.node)


def _cr(tau: np.ndarray):
    """Uniform Catmull-Rom basis and its derivative at tau (vectorised; columns P_{k-1}..P_{k+2})."""
    t2, t3 = tau * tau, tau * tau * tau
    b = np.stack([(-t3 + 2 * t2 - tau) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + tau) / 2, (t3 - t2) / 2], 1)
    db = np.stack([(-3 * t2 + 4 * tau - 1) / 2, (9 * t2 - 10 * tau) / 2, (-9 * t2 + 8 * tau + 1) / 2, (3 * t2 - 2 * tau) / 2], 1)
    return b, db


def curve_weights(ft: Feet, foot: np.ndarray, t: np.ndarray):
    """For points at coordinate t on the centre lines of the feet `foot`: particle indices [P, 8],
    position coefficients [P, 8] and d/dt coefficients [P, 8]."""
    P = len(t)
    per = ft.periodic[foot]
    K = ft.K[foot]
    base = ft.base[foot]
    slots = np.zeros((P, 4), np.int64)
    b = np.zeros((P, 4))
    db = np.zeros((P, 4))
    # rings: slots k-1..k+2 mod R
    if per.any():
        m = per
        R = K[m]
        tt = np.mod(t[m], R)
        k = np.floor(tt).astype(np.int64)
        k = np.minimum(k, R - 1)
        bb, dd = _cr(tt - k)
        for c in range(4):
            slots[m, c] = base[m] + np.mod(k - 1 + c, R)
        b[m], db[m] = bb, dd
    op = ~per
    if op.any():
        Ko = K[op]
        to = t[op]
        bo = base[op]
        # padded slots: 0 phantom, 1..K real, K+1 phantom; segment k (real k..k+1) uses padded k..k+3
        k = np.clip(np.floor(to).astype(np.int64), 0, Ko - 2)
        tau = to - k
        bb, dd = _cr(np.clip(tau, 0.0, 1.0))
        lowx = to < 0
        hix = to > Ko - 1
        # linear beyond the ends: P0 + t (P1 - P0); P_{K-1} + s (P_{K-1} - P_{K-2})
        if lowx.any():
            bb[lowx] = np.stack([np.zeros(lowx.sum()), 1 - to[lowx], to[lowx], np.zeros(lowx.sum())], 1)
            dd[lowx] = np.array([0.0, -1.0, 1.0, 0.0])
        if hix.any():
            sx = to[hix] - (Ko[hix] - 1)
            bb[hix] = np.stack([np.zeros(hix.sum()), -sx, 1 + sx, np.zeros(hix.sum())], 1)
            dd[hix] = np.array([0.0, -1.0, 1.0, 0.0])
        for c in range(4):
            slots[op, c] = bo + k + c
        b[op], db[op] = bb, dd
    idx = ft.ctrl_idx[slots].reshape(P, 8)
    cf = ft.ctrl_coef[slots]                      # [P, 4, 2]
    coef = (cf * b[:, :, None]).reshape(P, 8)
    dcoef = (cf * db[:, :, None]).reshape(P, 8)
    return idx, coef, dcoef


def foot_points(ft: Feet, X: np.ndarray, u: np.ndarray):
    """Positions [P, 2] of every foot point at foot coordinates u, plus what the chain rule needs."""
    t = u[ft.phi_foot] + ft.phi_off
    idx, coef, dcoef = curve_weights(ft, ft.phi_foot, t)
    Xi = X[idx]                                   # [P, 8, 2]
    pos = np.einsum("pk,pkc->pc", coef, Xi)
    dpos = np.einsum("pk,pkc->pc", dcoef, Xi)
    return pos, idx, coef, dpos


def _rest_pair(net) -> dict:
    out = {}
    for q in range(net.m):
        a, b = int(net.i[q]), int(net.j[q])
        if int(net.kind[q]) == COURSE:
            out[(min(a, b), max(a, b))] = float(net.L[q])
    return out


def build_feet(net, inc: np.ndarray, foot_width: float | None = None, k_contact: float | None = None) -> Feet | None:
    """The sliding feet of a network (module doc, idea 1); None when it has none."""
    g, n = net.graph, net.n_nodes
    A = net.anchor_particles
    w_ch = float(net.params.width("ch"))
    fw = w_ch if foot_width is None else foot_width
    cfg = load_sim_config()
    if k_contact is None:
        k_contact = float(cfg["k_course"]) * float(blocking_config(cfg)["order_stiffness"])
    rest = _rest_pair(net)
    # control polylines per space
    spaces: dict[int, dict] = {}

    def space_ctrl(k: int):
        if k in spaces:
            return spaces[k]
        sp = g.spaces[k]
        ch = list(sp["chains"])
        out = None
        if ch and all(c < n and inc[c] for c in ch):
            if sp["kind"] == "ring":
                if len(ch) >= 3:
                    segs = [rest.get((min(a, b), max(a, b))) for a, b in zip(ch[:-1], ch[1:])]
                    segs = [x for x in segs if x]
                    seg = float(np.mean(segs)) if segs else w_ch
                    out = {"ctrl": ch, "periodic": True, "idx": {c: q for q, c in enumerate(ch)}, "lo": -np.inf,
                           "hi": np.inf, "room": float(len(ch)), "seg": seg}
            elif sp["kind"] == "chsp" and not tch_space(g, ch):
                pre = ch[0] - 1 if ch[0] - 1 >= 0 and inc[ch[0] - 1] else None
                post = ch[-1] + 1 if ch[-1] + 1 < n and inc[ch[-1] + 1] else None
                ctrl = ([pre] if pre is not None else []) + ch + ([post] if post is not None else [])
                if len(ctrl) >= 2:
                    off = 1 if pre is not None else 0
                    lo = off - 0.5 if pre is not None else 0.0
                    hi = off + len(ch) - 1 + (0.5 if post is not None else 0.0)
                    segs = [rest.get((min(a, b), max(a, b))) for a, b in zip(ctrl[:-1], ctrl[1:])]
                    segs = [x for x in segs if x]
                    seg = float(np.mean(segs)) if segs else w_ch
                    out = {"ctrl": ctrl, "periodic": False, "idx": {c: q + off for q, c in enumerate(ch)}, "lo": lo,
                           "hi": hi, "room": hi - lo, "seg": seg}
        spaces[k] = out
        return out

    feet = []          # (node, space, particle, u0)
    for i in range(n):
        if not inc[i]:
            continue
        node_legs = {a["node"] for a in g.nodes[i]["into"] if "node" in a}
        seen = set()
        for a in g.nodes[i]["into"]:
            if "space" not in a or a["space"] in seen:
                continue
            k = a["space"]
            seen.add(k)
            sc = space_ctrl(k)
            if sc is None:
                continue
            ps = [p for p in A[i] if p in sc["idx"]]
            if len(ps) != 1 or ps[0] in node_legs:
                continue
            feet.append((i, k, ps[0], float(sc["idx"][ps[0]])))
    if not feet:
        return None
    # control slots: one block per space (padded with the phantom ends on open spaces)
    ctrl_idx, ctrl_coef, base_of = [], [], {}
    for k, sc in spaces.items():
        if sc is None:
            continue
        base_of[k] = len(ctrl_idx)
        C = sc["ctrl"]
        if sc["periodic"]:
            for c in C:
                ctrl_idx.append((c, c)); ctrl_coef.append((1.0, 0.0))
        else:
            ctrl_idx.append((C[0], C[1])); ctrl_coef.append((2.0, -1.0))
            for c in C:
                ctrl_idx.append((c, c)); ctrl_coef.append((1.0, 0.0))
            ctrl_idx.append((C[-1], C[-2])); ctrl_coef.append((2.0, -1.0))
    F = len(feet)
    node = np.array([f[0] for f in feet], np.int64)
    space = np.array([f[1] for f in feet], np.int64)
    u0 = np.array([f[3] for f in feet])
    periodic = np.array([spaces[f[1]]["periodic"] for f in feet])
    ft = Feet(node=node, space=space, u0=u0,
              lo=np.array([spaces[f[1]]["lo"] for f in feet], float), hi=np.array([spaces[f[1]]["hi"] for f in feet], float),
              periodic=periodic, base=np.array([base_of[f[1]] for f in feet], np.int64),
              K=np.array([len(spaces[f[1]]["ctrl"]) for f in feet], np.int64),
              seg=np.array([spaces[f[1]]["seg"] for f in feet]), room=np.array([spaces[f[1]]["room"] for f in feet]),
              ctrl_idx=np.array(ctrl_idx, np.int64).reshape(-1, 2), ctrl_coef=np.array(ctrl_coef, float).reshape(-1, 2),
              phi=np.zeros(0, np.int64), phi_foot=np.zeros(0, np.int64), phi_off=np.zeros(0), pa=np.zeros(0, np.int64),
              pb=np.zeros(0, np.int64), pwrap=np.zeros(0), dmin=np.zeros(0), k_sp=k_contact / fw, redirect=[])
    # spacing pairs, per space in reference order (u0, then working order)
    by_space: dict[int, list[int]] = {}
    for f in range(F):
        by_space.setdefault(int(space[f]), []).append(f)
    pa, pb, pw, dm = [], [], [], []
    for k, fs in by_space.items():
        fs.sort(key=lambda f: (u0[f], node[f]))
        sc = spaces[k]
        m = len(fs)
        want = fw / sc["seg"]
        if sc["periodic"]:
            d = min(want, sc["room"] / m) if m >= 2 else 0.0
            pairs = [(fs[q], fs[(q + 1) % m], sc["room"] if q == m - 1 else 0.0) for q in range(m)] if m >= 2 else []
        else:
            d = min(want, sc["room"] / (m - 1)) if m >= 2 else 0.0
            pairs = [(fs[q], fs[q + 1], 0.0) for q in range(m - 1)]
        for a_, b_, w_ in pairs:
            pa.append(a_); pb.append(b_); pw.append(w_); dm.append(d)
    ft.pa, ft.pb = np.array(pa, np.int64), np.array(pb, np.int64)
    ft.pwrap, ft.dmin = np.array(pw, float), np.array(dm, float)
    # foot points: the springs that end on a sliding foot's space
    N0 = net.n_particles
    foot_of = {(int(node[f]), int(space[f])): f for f in range(F)}
    by_node: dict[int, list[int]] = {}
    for f in range(F):
        by_node.setdefault(int(node[f]), []).append(f)
    phis: dict[tuple[int, float], int] = {}

    def phi_for(f: int, off: float) -> int:
        key = (f, off)
        if key not in phis:
            phis[key] = N0 + len(phis)
        return phis[key]
    part = np.array([f[2] for f in feet], np.int64)   # the chain particle each foot is attached to

    def match(me: int, other: int, t: int):
        """(foot, offset) when spring (me, other) of kind t runs from a sliding stitch to its space."""
        for f in by_node.get(me, []):
            k = int(space[f])
            sc = spaces[k]
            if other not in sc["idx"]:
                continue
            off = sc["idx"][other] - u0[f]
            if sc["periodic"]:
                R = sc["room"]
                off = off - R * math.floor(off / R + 0.5)
            if t == WALE and off != 0:
                continue
            return f, float(off)
        return None
    redirect = []
    for q in range(net.m):
        a, b, t = int(net.i[q]), int(net.j[q]), int(net.kind[q])
        if t in (WALE, SHEAR):
            for me, other, which in ((a, b, "j"), (b, a, "i")):
                hit = match(me, other, t)
                if hit is not None:
                    redirect.append((q, which, phi_for(*hit)))
                    break
        elif t == BEND_WALE:
            # j stands on a (its first anchor), a on b (a's first anchor): when a's foot slides on b's space
            for me, other, which in ((a, b, "j"), (b, a, "i")):
                if me >= n or not A[me]:
                    continue
                an = A[me][0]
                if an >= n or not A[an] or A[an][0] != other:
                    continue
                f = next((ff for ff in by_node.get(an, []) if int(part[ff]) == other), None)
                if f is not None:
                    redirect.append((q, which, phi_for(f, 0.0)))
                    break
    _ = foot_of
    keys = sorted(phis, key=lambda x: phis[x])
    ft.phi = np.array([phis[x] for x in keys], np.int64)
    ft.phi_foot = np.array([x[0] for x in keys], np.int64)
    ft.phi_off = np.array([x[1] for x in keys], float)
    ft.redirect = redirect
    return ft


def extend(net, emb, ft: Feet):
    """The network with its foot points as extra particles (springs redirected to them) and the
    reference embedding with the foot points where their chains are."""
    N0, P = net.n_particles, len(ft.phi)
    I, J = net.i.copy(), net.j.copy()
    for q, which, ph in ft.redirect:
        if which == "j":
            J[q] = ph
        else:
            I[q] = ph
    # round_strains reads a wale (i, p) from its node i: keep the node first
    for q, which, ph in ft.redirect:
        if I[q] >= N0:
            I[q], J[q] = J[q], I[q]
    pr = np.concatenate([np.asarray(net.particle_round),
                         np.array([net.graph.spaces[int(ft.space[f])]["round"] for f in ft.phi_foot], np.int64)])
    net2 = dataclasses.replace(net, i=I, j=J, L=net.L.copy(), n_particles=N0 + P, particle_round=pr)
    pos, *_ = foot_points(ft, emb.P, ft.u0)
    emb2 = dataclasses.replace(emb, P=np.vstack([emb.P, pos]))
    return net2, emb2


# ------------------------------------------------------------------------------------------------
# idea 2: transfer
# ------------------------------------------------------------------------------------------------
@dataclass
class Transfer:
    mode: str
    beta: float
    kappa_f: float
    nodes: np.ndarray       # [T] nodes with variable yarn
    group: np.ndarray       # [T] group id
    G: int
    l0: np.ndarray          # [T]
    kappa: np.ndarray       # [T] penalty stiffness (0: none)
    M: sparse.csr_matrix    # [m, T] spring factor weights

    @property
    def half(self) -> np.ndarray:
        """The bound on each node's change (mm): beta l0."""
        return self.beta * self.l0

    def sums(self, y: np.ndarray) -> np.ndarray:
        """Per group: the yarn gained, sum of y (0 when conserved)."""
        return np.bincount(self.group, y, minlength=self.G)

    def conserve(self, y: np.ndarray) -> np.ndarray:
        """y with each group's residual sum taken off its nodes that are off their bounds, in equal
        shares (exact to rounding; used once at the end of a solve, when the residual is ~1e-9 mm)."""
        y = y.copy()
        for _ in range(3):
            c = self.sums(y)
            if not np.any(np.abs(c) > 0):
                break
            inner = np.abs(y) < self.half * (1 - 1e-9)
            cnt = np.bincount(self.group, inner.astype(float), minlength=self.G)
            sh = np.where(cnt > 0, c / np.maximum(cnt, 1), 0.0)
            y = np.where(inner, y - sh[self.group], y)
            y = np.clip(y, -self.half, self.half)
        return y

    def kkt(self, gl: np.ndarray, y: np.ndarray, lam: np.ndarray) -> np.ndarray:
        """Per node, the part of dE/dl_i + lam_g (lam the group's multiplier) that a feasible move could
        use (force units). A node within AT_BOUND mm of a bound counts as at it: L-BFGS-B stops a variable
        short of its bound by up to its gtol (its projected gradient is clipped by the distance left)."""
        r = gl + lam[self.group]
        tol = AT_BOUND
        at_lo, at_hi = y <= -self.half + tol, y >= self.half - tol
        return np.where(at_lo, np.minimum(r, 0.0), np.where(at_hi, np.maximum(r, 0.0), r))

    def flux(self, ell: np.ndarray) -> np.ndarray:
        """s_out of each node: the yarn carried across the boundary after it (mm)."""
        d = ell - self.l0
        out = np.zeros_like(d)
        for gi in range(self.G):
            m = self.group == gi
            out[m] = -np.cumsum(d[m])
        return out


def node_yarn(net) -> np.ndarray:
    """l_i0: yarn per node by the yarn model (spec/yarn.md); NaN where it has none."""
    from .yarn import node_length_mm, resolve_yarn
    pset = dict(net.params.raw)
    y = resolve_yarn(pset)
    out = np.full(net.n_nodes, np.nan)
    for i, nd in enumerate(net.graph.nodes):
        try:
            out[i] = node_length_mm(nd, pset, y)
        except (KeyError, ValueError):
            pass
    return out


def build_transfer(net, inc: np.ndarray, mode: str, beta: float, kappa_f: float) -> Transfer | None:
    g, n = net.graph, net.n_nodes
    l0 = node_yarn(net)
    ok = np.array([bool(inc[i]) and l0[i] > 0 and g.nodes[i].get("tag") != "drop" for i in range(n)])

    def chain(i):
        return g.nodes[i]["type"] == "ch" and not g.counts_as_stitch(i)
    active = np.zeros(max(0, n - 1), bool)
    for i in range(n - 1):
        if not (ok[i] and ok[i + 1]) or g.nodes[i].get("color") != g.nodes[i + 1].get("color"):
            continue
        active[i] = True if mode == "all" else (chain(i) or chain(i + 1))
    nodes, group = [], []
    gid, i = 0, 0
    while i < n - 1:
        if not active[i]:
            i += 1
            continue
        j = i
        while j < n - 1 and active[j]:
            j += 1
        nodes += list(range(i, j + 1))
        group += [gid] * (j + 1 - i)
        gid += 1
        i = j + 1
    if not nodes:
        return None
    nodes = np.array(nodes, np.int64)
    group = np.array(group, np.int64)
    L0 = l0[nodes]
    col = {int(v): c for c, v in enumerate(nodes)}
    k_course = float(load_sim_config()["k_course"])
    st = np.array([net.params.stiffness(g.nodes[v]["type"]) if g.nodes[v]["type"] in net.params.stitches else 1.0
                   for v in nodes])
    # spring weights (module doc)
    rows, cols, vals = [], [], []
    w = net.width
    for q in range(net.m):
        a, b, t = int(net.i[q]), int(net.j[q]), int(net.kind[q])
        ends = [x for x in (a, b) if x < n]
        if not ends:
            continue
        if t in (COURSE, BEND_COURSE) and len(ends) == 2:
            lo_, hi_ = min(ends), max(ends)
            span = list(range(lo_, hi_ + 1)) if hi_ - lo_ <= 2 else [lo_, hi_]
            ws = np.array([float(w[v]) * (0.5 if v in (lo_, hi_) else 1.0) for v in span])
            if not ws.sum() > 0:
                ws = np.ones(len(span))
            ws = ws / ws.sum()
            pairs = list(zip(span, ws))
        else:
            pairs = [(max(ends), 1.0)]
        for v, x in pairs:
            c = col.get(v)
            if c is not None and x != 0:
                rows.append(q); cols.append(c); vals.append(float(x))
    M = sparse.csr_matrix((vals, (rows, cols)), shape=(net.m, len(nodes)))
    return Transfer(mode=mode, beta=beta, kappa_f=kappa_f, nodes=nodes, group=group, G=gid, l0=L0,
                    kappa=kappa_f * k_course * st, M=M)


# ------------------------------------------------------------------------------------------------
# the model and its solver
# ------------------------------------------------------------------------------------------------
class Model:
    """A network prepared for one variant: feet (idea 1) and/or transfer (idea 2)."""

    def __init__(self, net, slide: bool = False, transfer: tuple | None = None, config: dict | None = None,
                 noise: float = 0.0, seed: int = 0, foot_width: float | None = None):
        self.cfg = config or load_sim_config()
        self.bc = blocking_config(self.cfg)
        self.net0 = net
        emb = EM.reference_embedding(net)
        inc0 = ~np.isnan(emb.P[:, 0])
        self.feet = build_feet(net, inc0, foot_width) if slide else None
        if self.feet is not None:
            self.net, self.emb = extend(net, emb, self.feet)
        else:
            self.net, self.emb = dataclasses.replace(net, L=net.L.copy()), emb
        self.L0 = self.net.L.copy()
        self.inc = ~np.isnan(self.emb.P[:, 0])
        self.c = np.array(self.emb.centre, float)
        self.Z = self.emb.P
        self.tr = build_transfer(self.net, self.inc, *transfer) if transfer else None
        # the augmented-Lagrangian weight: the stiffness of a stitch's own yarn, k_course / mean l0
        self.rho = float(self.cfg["k_course"]) / float(np.mean(self.tr.l0)) if self.tr is not None else 0.0
        self.is_phi = np.zeros(self.net.n_particles, bool)
        if self.feet is not None:
            self.is_phi[self.feet.phi] = True
        self.f_taut = float(self.cfg["k_course"]) * float(net.params.stiffness("ch")) * self.bc["taut_strain"]
        self.noise, self.rng = noise, np.random.default_rng(seed)
        self.log: list[dict] = []
        self.frozen_u = False   # tests: hold u at u0 (the extended network must then be Level 0)

    # ---- energy ------------------------------------------------------------------------------
    def make_fun(self, X0: np.ndarray, inc: np.ndarray, pinned: np.ndarray, order, s: float, rings, contact,
                 al: dict | None = None):
        """The blocked solve's energy over v = [free positions, u, y] (y = l - l0, mm), with (transfer)
        the augmented-Lagrangian terms sum_g mu_g c_g + rho/2 c_g^2 of al = {mu, rho}."""
        net, ft, tr = self.net, self.feet, self.tr
        N = net.n_particles
        both = inc[net.i] & inc[net.j]
        I, J, L0, k, sl = net.i[both], net.j[both], self.L0[both], net.k[both], net.slack[both]
        free = np.nonzero(inc & ~pinned & ~self.is_phi)[0]
        nf = len(free)
        nu = ft.F if ft is not None and not self.frozen_u else 0
        nz = len(tr.nodes) if tr is not None else 0
        Mb = tr.M[np.nonzero(both)[0]] if tr is not None else None
        MbT = Mb.T.tocsr() if Mb is not None else None
        P = np.where(np.isnan(X0), 0.0, X0)

        def unpack(v):
            X = P.copy()
            X[free] = v[: 2 * nf].reshape(-1, 2)
            u = v[2 * nf: 2 * nf + nu] if nu else (ft.u0 if ft is not None else None)
            y = v[2 * nf + nu:] if nz else None
            return X, u, y

        def fun(v, with_order=True, parts=False):
            X, u, y = unpack(v)
            fp = None
            if ft is not None:
                fp = foot_points(ft, X, u)
                X[ft.phi] = fp[0]
            ell = None
            L = L0
            if tr is not None:
                ell = tr.l0 + y
                L = L0 * (1.0 + Mb @ (y / tr.l0))
            Y = np.zeros((N, 3))
            Y[:, :2] = X
            E, gr = energy_and_grad(Y.ravel(), I, J, L, k / L, N, sl)
            G = gr.reshape(N, 3)[:, :2].copy()
            if order is not None and with_order:
                e_, g_ = order_energy(order, X, s)
                E += e_
                G += g_
            if rings is not None:
                e_, g_ = ring_energy(rings, X)
                E += e_
                G += g_
            if contact is not None:
                e_, g_ = bar_energy(contact, X)
                E += e_
                G += g_
            gu = gz = gl = None
            Ephys = E
            if ft is not None:
                pos, idx, coef, dpos = fp
                gphi = G[ft.phi].copy()
                G[ft.phi] = 0.0
                for c in range(2):
                    G[:, c] += np.bincount(idx.ravel(), (coef * gphi[:, c:c + 1]).ravel(), minlength=N)
                gu_full = np.bincount(ft.phi_foot, np.einsum("pc,pc->p", gphi, dpos), minlength=ft.F)
                # spacing (order) penalty
                if len(ft.pa):
                    gap = u[ft.pb] - u[ft.pa] + ft.pwrap
                    seg = 0.5 * (ft.seg[ft.pa] + ft.seg[ft.pb])
                    viol = ft.dmin - gap
                    on = viol > 0
                    if on.any():
                        E += float(0.5 * ft.k_sp * np.sum((seg[on] * viol[on]) ** 2))
                        dg = np.where(on, -ft.k_sp * seg * seg * viol, 0.0)
                        gu_full += np.bincount(ft.pb, dg, minlength=ft.F) - np.bincount(ft.pa, dg, minlength=ft.F)
                gu = gu_full if nu else None
            if tr is not None:
                d = np.sqrt(np.sum((Y[I, :2] - Y[J, :2]) ** 2, axis=1))
                e = d - L
                e = np.where(sl & (e < 0), 0.0, e)
                dEdL = -(k * e / L) * (1.0 + e / (2.0 * L))
                gl = (MbT @ (L0 * dEdL)) / tr.l0
                if tr.kappa_f > 0:
                    dl = ell - tr.l0
                    E += float(0.5 * np.sum(tr.kappa * dl * dl / tr.l0))
                    gl = gl + tr.kappa * dl / tr.l0
                Ephys = E
                gz = gl
                if al is not None:
                    c = tr.sums(y)
                    lam = al["mu"] + al["rho"] * c
                    E += float(np.dot(al["mu"], c) + 0.5 * al["rho"] * np.dot(c, c))
                    gz = gl + lam[tr.group]
            gv = [G[free].ravel()]
            if nu:
                gv.append(gu)
            if nz:
                gv.append(gz)
            out = (E, np.concatenate(gv))
            if parts:
                return out, {"X": X, "u": u, "y": y, "ell": ell, "G": G[free], "gu": gu, "gl": gl, "L": L, "E": Ephys}
            return out
        return fun, unpack, free, nu, nz

    def physical_residual(self, fun, v: np.ndarray, nf: int, nu: int, al: dict | None = None) -> dict:
        """Largest projected gradient in force units: free particles, feet along their chains (projected
        at their bounds), yarn (the KKT residual of each group, multiplier lam = mu + rho c)."""
        (_, _), p = fun(v, parts=True)
        out = {"pos": float(np.max(np.abs(p["G"]))) if p["G"].size else 0.0, "u": 0.0, "yarn": 0.0}
        ft, tr = self.feet, self.tr
        if nu:
            gu = p["gu"] / ft.seg
            u = p["u"]
            tol = AT_BOUND / ft.seg
            gu = np.where(u <= ft.lo + tol, np.minimum(gu, 0.0), np.where(u >= ft.hi - tol, np.maximum(gu, 0.0), gu))
            out["u"] = float(np.max(np.abs(gu))) if gu.size else 0.0
        if tr is not None:
            lam = al["mu"] + al["rho"] * tr.sums(p["y"]) if al is not None else np.zeros(tr.G)
            r = tr.kkt(p["gl"], p["y"], lam)
            out["yarn"] = float(np.max(np.abs(r))) if r.size else 0.0
            out["conservation"] = float(np.max(np.abs(tr.sums(p["y"]))))
        out["max"] = max(out["pos"], out["u"], out["yarn"])
        return out

    # ---- the patched solve_pinned ----------------------------------------------------------
    def solver(self):
        def solve(net, X0, inc, pinned, gtol, maxiter=20000, order=None, s=1.0, rings=None, contact=None):
            t0 = time.perf_counter()
            assert net is self.net
            X = X0.copy()
            fr = inc & ~pinned
            X[fr] = (self.c + (self.Z - self.c) * s)[fr]
            if self.noise > 0:
                fr2 = fr & ~self.is_phi
                X[fr2] += self.rng.normal(0.0, self.noise, size=(int(fr2.sum()), 2))
            tr = self.tr
            al = {"mu": np.zeros(tr.G), "rho": self.rho} if tr is not None else None
            fun, unpack, free, nu, nz = self.make_fun(X, inc, pinned, order, s, rings, contact, al)
            nf = len(free)
            v0 = np.concatenate([X[free].ravel(), self.feet.u0.copy() if nu else np.zeros(0), np.zeros(nz)])
            bounds = [(None, None)] * (2 * nf)
            if nu:
                bounds += [(None if not np.isfinite(a) else float(a), None if not np.isfinite(b) else float(b))
                           for a, b in zip(self.feet.lo, self.feet.hi)]
            if nz:
                bounds += [(-float(h), float(h)) for h in tr.half]
            opts = {"maxiter": maxiter, "maxcor": 20, "gtol": gtol, "ftol": 1e-15, "maxfun": 2 * maxiter}

            def run(f, v):
                return minimize(f, v, jac=True, method="L-BFGS-B", bounds=bounds if (nu or nz) else None, options=opts)

            def inner(vs, first: bool):
                """One minimisation of the current (augmented) energy with the retry and restarts."""
                its, tries = 0, 0
                best = run(fun, vs)
                its += int(best.nit)
                res = self.physical_residual(fun, best.x, nf, nu, al)
                ok = res["max"] <= 10 * gtol
                # retry (insideout._solve): without the fan-order term, then with it from there
                if not ok and order is not None and first:
                    tries += 1
                    a = run(lambda v: fun(v, with_order=False), vs)
                    b = run(fun, a.x)
                    its += int(a.nit) + int(b.nit)
                    rb = self.physical_residual(fun, b.x, nf, nu, al)
                    if b.fun < best.fun or (rb["max"] <= 10 * gtol and b.fun <= best.fun * (1 + 1e-9)):
                        best, res = b, rb
                    ok = res["max"] <= 10 * gtol
                # restarts from the best state (fresh L-BFGS memory)
                for _ in range(2):
                    if ok:
                        break
                    tries += 1
                    b = run(fun, best.x)
                    its += int(b.nit)
                    rb = self.physical_residual(fun, b.x, nf, nu, al)
                    if b.fun <= best.fun:
                        best, res = b, rb
                    ok = res["max"] <= 10 * gtol
                return best.x, ok, res, its, tries

            x, ok, res, its, tries = inner(v0, True)
            rounds = 0
            if tr is not None:
                # augmented Lagrangian on each group's conservation (module doc)
                while rounds < AL_ROUNDS:
                    c = tr.sums(x[2 * nf + nu:])
                    if al["rho"] * np.max(np.abs(c)) <= gtol and ok:
                        break
                    al["mu"] = al["mu"] + al["rho"] * c
                    rounds += 1
                    x, ok, res, it2, tr2 = inner(x, False)
                    its += it2
                    tries += tr2
                # exact conservation, then the residual of the state actually returned
                x = x.copy()
                x[2 * nf + nu:] = tr.conserve(x[2 * nf + nu:])
                res = self.physical_residual(fun, x, nf, nu, al)
                ok = res["max"] <= 10 * gtol and res["conservation"] <= 1e-9
            (E, _), p = fun(x, parts=True)
            Y = p["X"]
            if tr is not None:
                E = p["E"]   # the energy without the multiplier terms
                # the rest lengths of this state, for everything block_flat reads next
                net.L[:] = self.L0
                both = inc[net.i] & inc[net.j]
                net.L[both] = p["L"]
            self.log.append({"Y": Y, "s": s, "E": float(E), "ok": bool(ok), "it": its, "tries": tries, "al": rounds,
                             "res": res, "rel": res["max"] / self.f_taut, "sec": time.perf_counter() - t0,
                             "u": None if p["u"] is None else np.array(p["u"]),
                             "ell": None if p["ell"] is None else p["ell"].copy(), "L": net.L.copy()})
            return Y, float(E), bool(ok), its
        return solve


@contextmanager
def patched(model: Model):
    """block_flat on model.net with model's solver and (idea 1) its extended reference embedding."""
    old_s, old_e = B.solve_pinned, EM.reference_embedding
    B.solve_pinned = model.solver()
    if model.feet is not None:
        EM.reference_embedding = lambda net, upto_round=None: model.emb
    try:
        yield
    finally:
        B.solve_pinned = old_s
        EM.reference_embedding = old_e
        model.net.L[:] = model.L0


# ------------------------------------------------------------------------------------------------
# running and reporting
# ------------------------------------------------------------------------------------------------
def _worst(rs: dict, key: str, sign: float, skip=frozenset()) -> tuple[float, int]:
    best, br = 0.0, -1
    for r, v in rs.items():
        x = v.get(key)
        if x is None or r in skip:
            continue
        if sign * x > best:
            best, br = sign * x, r
    return best, br


def summarise(net, res: dict, inc: np.ndarray, L0: np.ndarray | None = None) -> dict:
    """What every variant reports from a block_flat result."""
    g = net.graph
    skip = ring_rounds(g)
    loops_r = loop_rounds(net)
    rs = res["rounds"]
    judged = {}
    for r, v in rs.items():
        judged[int(r)] = None if r in skip else judged_compression(v, r in loops_r)
    out = {"verdict": res["verdict"], "reason": res["reason"], "needed": res["needed"], "needed_round": res["needed_round"],
           "s": res["s"], "shown_s": res["shown_s"], "natural": res["natural"], "converged": res["converged"],
           "compression": res["compression"], "compression_round": res["compression_round"],
           "stretch": res["stretch"], "stretch_round": res["stretch_round"],
           "wale_stretch": _worst(rs, "wale", 1)[0], "wale_compression": _worst(rs, "wale", -1)[0],
           "wave": res["wave"], "disagrees": res["disagrees"], "not_judged": len(res["not_judged"]),
           "message": res["message"], "solves": [list(x) for x in res["solves"]],
           # ring and loop rounds: reported, not judged (their stitches slide); what they read
           "ring_rounds": {int(r): {"course": rs[r].get("course"), "wale": rs[r].get("wale")} for r in skip if r in rs},
           "loop_rounds": {int(r): {"course": rs[r].get("course"), "bars": rs[r].get("bars")} for r in loops_r if r in rs},
           "rounds": {int(r): {"course": v.get("course"), "wale": v.get("wale"), "judged": judged[int(r)]} for r, v in rs.items()}}
    if L0 is not None:
        # geometric reading: the shown state against the original rest lengths
        Lk = net.L.copy()
        net.L[:] = L0
        try:
            gr = round_strains(net, res["positions"], inc)
        finally:
            net.L[:] = Lk
        gj = {r: (None if r in skip else judged_compression(v, r in loops_r)) for r, v in gr.items()}
        out["geom"] = {"compression": max([-x for x in gj.values() if x is not None] + [0.0]),
                       "stretch": _worst({r: v for r, v in gr.items() if r not in skip}, "course", 1)[0],
                       "wale_stretch": _worst(gr, "wale", 1)[0], "wale_compression": _worst(gr, "wale", -1)[0]}
    return out


def run_variant(net, variant: str, config: dict | None = None, noise: float = 0.0, seed: int = 0) -> dict:
    """block_flat on `net` under one variant ("base": unpatched Level 0 with its warm starts)."""
    t0 = time.perf_counter()
    if variant == "base":
        res = B.block_flat(net, config=config)
        emb_inc = ~np.isnan(res["embedding"].P[:, 0])
        out = summarise(net, res, emb_inc)
        out["seconds"] = time.perf_counter() - t0
        out["variant"] = variant
        return out
    slide, tk = VARIANTS[variant]
    model = Model(net, slide=slide, transfer=TRANSFER[tk] if tk else None, config=config, noise=noise, seed=seed)
    with patched(model):
        res = B.block_flat(model.net, config=config)
        shown = next((e for e in model.log if e["Y"] is res["positions"]), None)
        if shown is not None and model.tr is not None:
            model.net.L[:] = shown["L"]
        out = summarise(model.net, res, model.inc, model.L0 if model.tr is not None else None)
    out["seconds"] = time.perf_counter() - t0
    out["variant"] = variant
    log = model.log
    out["n_solves"] = len(log)
    out["n_conv"] = sum(1 for e in log if e["ok"])
    out["all_converged"] = all(e["ok"] for e in log)
    out["max_rel"] = max((e["rel"] for e in log), default=0.0)
    out["iters"] = sum(e["it"] for e in log)
    out["retries"] = sum(e["tries"] for e in log)
    out["shown_ok"] = bool(shown["ok"]) if shown else None
    out["shown_rel"] = float(shown["rel"]) if shown else None
    out["shown_res"] = shown["res"] if shown else None
    ft, tr = model.feet, model.tr
    if ft is not None:
        out["feet"] = ft.F
        out["feet_ring"] = int(ft.periodic.sum())
        if shown is not None:
            du = np.abs(shown["u"] - ft.u0)
            mm = du * ft.seg
            out["slide_max_mm"] = float(mm.max())
            out["slide_mean_mm"] = float(mm.mean())
            out["slide_max_frac"] = float((du / ft.room).max())
            out["slide_p90_mm"] = float(np.percentile(mm, 90))
            gap = shown["u"][ft.pb] - shown["u"][ft.pa] + ft.pwrap
            out["order_violations"] = int(np.sum(gap < 0))
            out["spacing_deficit"] = float(np.max(np.maximum(0.0, ft.dmin - gap) / np.maximum(ft.dmin, 1e-12))) if len(gap) else 0.0
    if tr is not None:
        out["transfer_nodes"] = len(tr.nodes)
        out["transfer_groups"] = tr.G
        if shown is not None:
            d = shown["ell"] - tr.l0
            out["yarn_max_mm"] = float(np.max(np.abs(d)))
            out["yarn_max_frac"] = float(np.max(np.abs(d) / tr.l0))
            out["yarn_moved_mm"] = float(0.5 * np.sum(np.abs(d)))
            out["yarn_total_mm"] = float(np.sum(tr.l0))
            out["yarn_flux_mm"] = float(np.max(np.abs(tr.flux(shown["ell"]))))
            out["yarn_at_bound"] = float(np.mean(np.abs(d) >= 0.99 * tr.beta * tr.l0))
            out["yarn_conservation"] = float(max(abs(np.sum(shown["ell"][tr.group == gi]) - np.sum(tr.l0[tr.group == gi]))
                                                 for gi in range(tr.G)))
            # chains vs stitches: where the yarn went
            g = net.graph
            ch = np.array([g.nodes[int(v)]["type"] == "ch" and not g.counts_as_stitch(int(v)) for v in tr.nodes])
            out["yarn_into_chains_mm"] = float(np.sum(d[ch]))
    return out

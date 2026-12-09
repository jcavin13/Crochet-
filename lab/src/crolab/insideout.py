"""Blocking from the inside out (experiment, 2026-12-09; docs/blocking_inside_out_2026-12-09.md).

The question: does blocking round by round from the centre, as a careful blocker does, change what
the blocked view (spec/physics.md §7) predicts? Nothing in `blocking.py`, `network.py`, `sim.py` or
`embedding.py` is changed: this module wraps `blocking.block_flat` by swapping its in-plane solver
(`blocking.solve_pinned`) for the duration of one call (`patched`), so the s search, the pins, the
energy terms and the verdict are the existing ones, line for line.

A. Staged solve, same pins (order only). Every solve block_flat asks for starts cold from the scaled
   reference embedding c + s (E - c) (no warm start; the control "cold" does only that) and is
   relaxed round by round before the final solve with the edge pins only:
     absent   stage r: the sub-network of rounds <= r alone (rounds > r not made; nothing pinned
              until the edge round is reached), then the next round is added;
     frozen   stage r: rounds <= r free, every particle of a round > r held where it is (the scaled
              embedding), then the next round is freed.
   Same energy, same pins, same final solve: only the path differs.

B. Pins left in (every round, or every k-th counting inwards from the edge round). For each pinned
   inner round r, working outwards: its pins are chosen by the existing rule (`select_pins`) applied
   to the piece made up to round r (the reference embedding with every later particle removed), and
   their targets T_r are scaled about the centre, T_r(lam) = c + lam (T_r - c). With the rounds
   inside fixed by their own pins and every later round absent, lam_r is found by one of two rules:
     taut     (default) the existing natural-size rule (physics.md §7.3) applied to round r: the
              smallest lam in [s_min * min(1, rho_fit / rho_drawn), s_max] at which its pins are taut,
              pin pull >= k_course * stiffness(ch) * taut_strain (search_steps bisection steps);
     neutral  the lam at which round r's fabric course is neither stretched nor compressed: its
              length-weighted course strain sum|d| / sum L - 1 crosses 0 (bisection on the same
              bracket; a round with no fabric course falls back to `taut`).
   Then block_flat runs unchanged with those inner pins in addition to its own edge pins (the edge
   keeps its natural-size / s* search). Two ways to hold the inner pins while block_flat moves the
   edge to s: "template" (default) -- every pin scales with s / lam_edge (lam_edge the edge's own
   greedy scale), one template of concentric rings pinned out to a size; "fixed" -- the inner pins
   stay at their greedy radii. Every constant is from spec/sim_config.json.

C. Joint radii: minimise Phi(x, lam) = E(x, lam) - f_taut * sum_r W_r lam_r over the free particles
   and the vector of ring scales at once (W_r = sum over round r's pins of |T - c|). Its stationary
   points have every ring's pin pull equal to f_taut: the joint version of the greedy `taut` rule
   (the edge ring included). Bounds on lam_r: the same bracket as the greedy search.
"""
from __future__ import annotations

import math
import time
from contextlib import contextmanager
from dataclasses import dataclass, field

import numpy as np
from scipy.optimize import minimize

from . import blocking as B
from .blocking import (arm_reach_floor, bar_energy, bar_pairs, blocking_config, chain_bars, judged_compression,
                       loop_rounds, order_energy, order_pairs, pin_pull, ring_energy, ring_pairs, ring_rounds,
                       round_strains)
from .embedding import Embedding, pin_round, reference_embedding, select_pins, travel_nodes
from .params import load_sim_config
from .sim import energy_and_grad

#: the original in-plane solver (never the patched one)
_SOLVE = B.solve_pinned

#: how often _solve had to retry a failed solve (per process; reset by the corpus runner)
RETRIES = {"calls": 0, "failed": 0, "rescued": 0}


def _solve(net, X0, inc, pinned, gtol, maxiter=20000, order=None, s=1.0, rings=None, contact=None):
    """blocking.solve_pinned, with one retry when it fails. The fan-order energy (physics.md §7.3) has
    a near-singularity where a stitch top comes close to the midpoint of its bases: a solve can stop
    at its first line search (scipy ABNORMAL, 0 iterations) in a state far from equilibrium. The retry
    relaxes without the order term first, then with the full energy from there; the lower-energy result
    of the two attempts is kept (energies always with every term). Only the path changes."""
    RETRIES["calls"] += 1
    out = _SOLVE(net, X0, inc, pinned, gtol, maxiter, order, s, rings, contact)
    if out[2] or order is None:
        return out
    RETRIES["failed"] += 1
    a = _SOLVE(net, X0, inc, pinned, gtol, maxiter, None, s, rings, contact)
    b = _SOLVE(net, a[0], inc, pinned, gtol, maxiter, order, s, rings, contact)
    if b[1] < out[1] or (b[2] and not out[2] and b[1] <= out[1] * (1 + 1e-9)):
        RETRIES["rescued"] += 1
        return b[0], b[1], b[2], out[3] + a[3] + b[3]
    return out


VERDICT_RANK = {"blocks flat": 0, "firm pinning": 1, "will not block flat": 2}


@dataclass
class Terms:
    """The blocked solve's energy terms beside the springs, built exactly as block_flat builds them."""
    bars: dict
    contact: dict | None
    order: dict | None
    rings: dict | None


@dataclass
class Piece:
    net: object
    emb: Embedding
    inc: np.ndarray
    c: np.ndarray
    Z: np.ndarray
    cfg: dict
    bc: dict
    terms: Terms
    prnd: np.ndarray
    f_taut: float
    edge: int                      # the pinned round (pin_round); -1 when not a piece of rounds
    skip: set
    loops_r: set
    trav: set
    _sub: dict = field(default_factory=dict)

    def sub_terms(self, r: int) -> Terms:
        """Terms of the sub-network made up to round r (cached)."""
        if r not in self._sub:
            self._sub[r] = build_terms(self.net, self.emb, self.inc & (self.prnd <= r), self.cfg, self.bc)
        return self._sub[r]


def build_terms(net, emb, inc, cfg, bc) -> Terms:
    k_course = float(cfg["k_course"])
    bars = chain_bars(net, inc, emb.P)
    contact = bar_pairs(net, bars, k_course * bc["order_stiffness"])
    order = order_pairs(net, emb, inc, k_course * bc["order_stiffness"], contact)
    rings = ring_pairs(net, inc, k_course * bc["ring_stiffness"])
    return Terms(bars, contact, order, rings)


def prepare(net, config: dict | None = None) -> Piece:
    cfg = config or load_sim_config()
    bc = blocking_config(cfg)
    emb = reference_embedding(net)
    inc = ~np.isnan(emb.P[:, 0])
    g = net.graph
    edge = -1
    if emb.kind in ("circle", "outline"):
        ids = [i for i in range(net.n_nodes) if inc[i]]
        last = pin_round(net, emb) if emb.kind == "circle" else (max(g.nodes[i]["round"] for i in ids) if ids else -1)
        # a piece of rounds only (rows are not rings)
        if last >= 1 and all(g.rounds[r]["kind"] == "round" for r in range(last + 1)):
            edge = last
    f_taut = float(cfg["k_course"]) * float(net.params.stiffness("ch")) * bc["taut_strain"]
    return Piece(net=net, emb=emb, inc=inc, c=np.array(emb.centre, float), Z=emb.P.copy(), cfg=cfg, bc=bc,
                 terms=build_terms(net, emb, inc, cfg, bc), prnd=np.asarray(net.particle_round), f_taut=f_taut,
                 edge=edge, skip=ring_rounds(g), loops_r=loop_rounds(net), trav=travel_nodes(g))


def energy_grad(net, X: np.ndarray, inc: np.ndarray, t: Terms, s: float) -> tuple[float, np.ndarray]:
    """The blocked solve's energy (block_flat / solve_pinned: springs with tension-only chains, fan
    order, ring contact, bar contact) over the included particles of X [N, 2], and its gradient."""
    N = net.n_particles
    both = inc[net.i] & inc[net.j]
    I, J, L, k, sl = net.i[both], net.j[both], net.L[both], net.k[both], net.slack[both]
    Q = np.where(np.isnan(X), 0.0, X)
    Y = np.zeros((N, 3))
    Y[:, :2] = Q
    E, g = energy_and_grad(Y.ravel(), I, J, L, k / L, N, sl)
    G = g.reshape(N, 3)[:, :2].copy()
    for term, fn in ((t.order, lambda q: order_energy(t.order, q, s)), (t.rings, lambda q: ring_energy(t.rings, q)),
                     (t.contact, lambda q: bar_energy(t.contact, q))):
        if term is not None:
            e, gg = fn(Q)
            E += e
            G += gg
    G[~inc] = 0.0
    return E, G


# ------------------------------------------------------------------------------------------------
# A. staged solve
# ------------------------------------------------------------------------------------------------
def staged_solve(p: Piece, X0: np.ndarray, pinned: np.ndarray, s: float, variant: str, gtol: float | None = None):
    """Round by round from the centre, then the final solve with `pinned` only (see module doc).
    Returns (X, E, converged, iterations, stages)."""
    net, inc, prnd = p.net, p.inc, p.prnd
    gtol = p.bc["gtol"] if gtol is None else gtol
    t = p.terms
    rounds = sorted({int(r) for r in prnd[inc & ~pinned]})
    X = X0.copy()
    its = 0
    for r in rounds[:-1]:
        if variant == "absent":
            inc_r = inc & (prnd <= r)
            tr = p.sub_terms(r)
            X, _, _, it = _solve(net, X, inc_r, pinned & inc_r, gtol, order=tr.order, s=s, rings=tr.rings, contact=tr.contact)
        elif variant == "frozen":
            X, _, _, it = _solve(net, X, inc, pinned | (inc & (prnd > r)), gtol, order=t.order, s=s, rings=t.rings,
                                 contact=t.contact)
        else:
            raise ValueError(variant)
        its += it
    X, E, ok, it = _solve(net, X, inc, pinned, gtol, order=t.order, s=s, rings=t.rings, contact=t.contact)
    return X, E, ok, its + it, len(rounds)


def cold_start(p: Piece, X0: np.ndarray, inc: np.ndarray, pinned: np.ndarray, s: float) -> np.ndarray:
    X = X0.copy()
    free = inc & ~pinned
    X[free] = p.c + (p.Z[free] - p.c) * s
    return X


@contextmanager
def patched(fn):
    old = B.solve_pinned
    B.solve_pinned = fn
    try:
        yield
    finally:
        B.solve_pinned = old


def make_solver(p: Piece, mode: str, bstate: dict | None = None, log: list | None = None):
    """A stand-in for blocking.solve_pinned. mode: cold | absent | frozen | B (bstate from greedy_radii)."""
    def solve(net, X0, inc, pinned, gtol, maxiter=20000, order=None, s=1.0, rings=None, contact=None):
        t0 = time.perf_counter()
        if mode == "cold":
            out = _solve(net, cold_start(p, X0, inc, pinned, s), inc, pinned, gtol, maxiter, order, s, rings, contact)
        elif mode in ("absent", "frozen"):
            X, E, ok, it, _ = staged_solve(p, cold_start(p, X0, inc, pinned, s), pinned, s, mode, gtol)
            out = (X, E, ok, it)
        elif mode == "B":
            pin2 = pinned.copy()
            pin2[bstate["nodes"]] = True
            X = X0.copy()
            free = inc & ~pinned
            cold = np.allclose(X[free], (p.c + (p.Z - p.c) * s)[free], equal_nan=True)
            # "template": the inner pins scale with the edge's pin-out size, as one template of concentric
            # rings (at s = the edge's own greedy scale they are where the greedy search put them);
            # otherwise they stay fixed while block_flat moves the edge
            f = s / bstate["lam_edge"] if bstate.get("template", True) else 1.0
            if cold:
                # start from the greedy state: the rounds it relaxed where it left them, the rest scaled
                reg = bstate["region"] & free
                X[reg] = p.c + (bstate["X"][reg] - p.c) * f
            X[bstate["nodes"]] = p.c + (bstate["pos"] - p.c) * f
            out = _solve(net, X, inc, pin2, gtol, maxiter, order, s, rings, contact)
        else:
            raise ValueError(mode)
        if log is not None:
            log.append({"s": s, "E": out[1], "ok": out[2], "it": out[3], "sec": time.perf_counter() - t0})
        return out
    return solve


# ------------------------------------------------------------------------------------------------
# B. pins left in: per-ring pins and the greedy radius search
# ------------------------------------------------------------------------------------------------
def masked_embedding(p: Piece, r: int) -> Embedding:
    P = p.Z.copy()
    P[p.prnd > r] = np.nan
    return Embedding(P=P, centre=p.emb.centre, kind=p.emb.kind, filled=p.emb.filled, radii=p.emb.radii)


def ring_pin_set(p: Piece, r: int):
    """The existing pin rule applied to the piece made up to round r: (nodes, targets [m, 2]) in the
    reference frame, or None when round r is not the round that piece would be pinned by (a tier
    behind, E2L) or fewer than two pins are chosen."""
    e = masked_embedding(p, r)
    if p.emb.kind == "circle" and pin_round(p.net, e) != r:
        return None
    pins = select_pins(p.net, e, "auto", p.cfg)
    if len(pins.nodes) < 2:
        return None
    return list(int(i) for i in pins.nodes), np.asarray(pins.targets, float)


def pinned_rounds(p: Piece, k: int) -> list[int]:
    """The inner rounds pinned with pins every k-th round, counting inwards from the edge round."""
    if p.edge < 1:
        return []
    return [r for r in range(0, p.edge) if (p.edge - r) % k == 0]


def round_stats(p: Piece, Y: np.ndarray, inc: np.ndarray) -> dict[int, float]:
    """Mean distance from the centre of each round's stitch tops (counting stitches, travel aside)."""
    g, n = p.net.graph, p.net.n_nodes
    acc: dict[int, list] = {}
    for i in range(n):
        if not inc[i] or i in p.trav or not g.counts_as_stitch(i) or np.isnan(Y[i, 0]):
            continue
        acc.setdefault(g.nodes[i]["round"], []).append(math.hypot(Y[i, 0] - p.c[0], Y[i, 1] - p.c[1]))
    return {r: float(np.mean(v)) for r, v in acc.items()}


def _bracket(p: Piece, r: int, nodes, T) -> tuple[float, float]:
    """The same bracket block_flat searches the edge in: [s_min * min(1, rho_fit/rho_drawn) (raised to
    the arm reach), s_max]."""
    e = p.emb.radii.get(r)
    floor = min(1.0, e[1] / e[0]) if e is not None and e[0] > 0 and e[1] > 0 else 1.0
    return max(p.bc["s_min"] * floor, arm_reach_floor(p.net, p.Z, p.c, nodes, T)), p.bc["s_max"]


def greedy_radii(p: Piece, rounds: list[int], rule: str = "taut", include_edge: bool = True,
                 cold_trials: bool = False) -> dict:
    """Pin the given inner rounds (ascending) one at a time from the centre, each at the scale lam the
    rule gives with the rounds inside it pinned and every later round absent (module doc, B); with
    include_edge the edge round too (for the radius profile). Returns rows per round, the state X
    (rounds up to the last one pinned relaxed, the rest at the reference embedding), and the inner
    pins (nodes, positions) -- the edge's excluded."""
    net, c, inc, prnd, bc = p.net, p.c, p.inc, p.prnd, p.bc
    todo = list(rounds) + ([p.edge] if include_edge and p.edge >= 0 else [])
    X = p.Z.copy()
    fixed: dict[int, np.ndarray] = {}
    rows = []
    last_done = -1
    for r in todo:
        ps = ring_pin_set(p, r)
        if ps is None:
            rows.append({"round": r, "pinned": False})
            continue
        nodes, T = ps
        inc_r = inc & (prnd <= r)
        tr = p.sub_terms(r)
        pinned = np.zeros(net.n_particles, bool)
        if fixed:
            pinned[list(fixed)] = True
        pinned[nodes] = True
        mask_r = inc & (prnd == r)
        base = X.copy()
        nsolve = [0]

        def trial(lam: float, start: np.ndarray, lam0: float) -> dict:
            if cold_trials:
                # every trial from the same start (the rounds inside as pinned, round r scaled from the
                # reference): no path through earlier trials, whose loops may have caught on the wrong side
                start, lam0 = base, 1.0
            X0 = start.copy()
            X0[mask_r] = c + (start[mask_r] - c) * (lam / lam0)
            for i, xy in fixed.items():
                X0[i] = xy
            X0[nodes] = c + lam * (T - c)
            Y, E, ok, it = _solve(net, X0, inc_r, pinned, bc["gtol"], order=tr.order, s=lam, rings=tr.rings,
                                  contact=tr.contact)
            nsolve[0] += 1
            rs = round_strains(net, Y, inc_r, tr.bars)
            v = rs.get(r) or {}
            return {"lam": lam, "Y": Y, "E": E, "ok": ok,
                    "pull": pin_pull(net, Y, inc_r, nodes, T, c, tr.order, lam, tr.rings, tr.contact),
                    "course": v.get("course"), "wale": v.get("wale"), "rs": rs}

        def bisect(lo: float, hi: dict, ok) -> dict:
            for _ in range(bc["search_steps"]):
                mid = 0.5 * (lo + hi["lam"])
                rm = trial(mid, hi["Y"], hi["lam"])
                if ok(rm):
                    hi = rm
                else:
                    lo = mid
            return hi

        lo, hi = _bracket(p, r, nodes, T)
        taut = lambda q: q["pull"] >= p.f_taut  # noqa: E731
        r1 = trial(1.0, base, 1.0)
        used, bound = rule, None
        if rule == "neutral" and r1["course"] is None:
            used = "taut"
        # (unlike block_flat's edge search) no shortcut at the low end: with the rounds inside pinned, a
        # round drawn in at s_min can lie inside the pinned ring before it, a folded state whose pins
        # read taut; bisection from lam = 1 down never accepts lo unless every step is taut
        step = (1.0 - lo) / 2 ** bc["search_steps"]
        if used == "taut":
            if taut(r1):
                best = bisect(lo, r1, taut)
                bound = "min" if best["lam"] <= lo + 1.5 * step else None
            else:
                rhi = trial(hi, r1["Y"], 1.0)
                best = bisect(1.0, rhi, taut) if taut(rhi) else r1
                bound = None if taut(rhi) else "ref"
        else:
            okc = lambda q: q["course"] is not None and q["course"] >= 0  # noqa: E731
            if okc(r1):
                best = bisect(lo, r1, okc)
                bound = "min" if best["lam"] <= lo + 1.5 * step else None
            else:
                rhi = trial(hi, r1["Y"], 1.0)
                best = bisect(1.0, rhi, okc) if okc(rhi) else rhi
                bound = None if okc(rhi) else "max"
        for q, i in enumerate(nodes):
            fixed[i] = c + best["lam"] * (T[q] - c)
        X = best["Y"].copy()
        X[~inc_r] = p.Z[~inc_r]
        last_done = r
        rad = round_stats(p, X, inc_r)
        e = p.emb.radii.get(r)
        rows.append({"round": r, "pinned": True, "edge": r == p.edge, "rule": used, "lam": best["lam"], "bound": bound,
                     "pins": len(nodes), "ok": best["ok"], "pull": best["pull"], "course": best["course"], "wale": best["wale"],
                     "radius": rad.get(r), "rho_drawn": e[0] if e else None, "rho_fit": e[1] if e else None,
                     "W": float(np.sum(np.hypot(T[:, 0] - c[0], T[:, 1] - c[1]))), "solves": nsolve[0],
                     "nodes": nodes, "T": T})
    inner = [i for row in rows if row.get("pinned") and not row.get("edge") for i in row["nodes"]]
    region = inc & (prnd <= last_done)
    lam_edge = next((row["lam"] for row in rows if row.get("pinned") and row.get("edge")), 1.0)
    return {"rows": rows, "X": X, "nodes": inner, "pos": np.array([fixed[i] for i in inner]).reshape(-1, 2),
            "region": region, "rule": rule, "lam_edge": lam_edge, "template": True}


# ------------------------------------------------------------------------------------------------
# C. joint radii
# ------------------------------------------------------------------------------------------------
def joint_phi(p: Piece, inc: np.ndarray, t: Terms, rings: list[tuple[list, np.ndarray]], free: np.ndarray,
              Xbase: np.ndarray):
    """Phi(v) and its gradient, v = [free particle coordinates, ring scales lam]. Pins of ring q sit at
    c + lam_q (T_q - c); Phi = E - f_taut sum_q W_q lam_q."""
    c, f = p.c, p.f_taut
    nf = int(free.sum())
    W = np.array([float(np.sum(np.hypot(T[:, 0] - c[0], T[:, 1] - c[1]))) for _, T in rings])

    def unpack(v):
        X = Xbase.copy()
        X[free] = v[: 2 * nf].reshape(-1, 2)
        lam = v[2 * nf:]
        for q, (nodes, T) in enumerate(rings):
            X[nodes] = c + lam[q] * (T - c)
        return X, lam

    def fun(v):
        X, lam = unpack(v)
        E, G = energy_grad(p.net, X, inc, t, 1.0)
        gl = np.array([float(np.sum(G[nodes] * (T - c))) for nodes, T in rings]) - f * W
        return E - f * float(W @ lam), np.concatenate([G[free].ravel(), gl])
    return fun, unpack, W


def joint_radii(p: Piece, greedy: dict, maxiter: int = 20000) -> dict:
    """Minimise Phi over all particles and all ring scales at once, starting from the greedy state
    (every ring of `greedy`, the edge included). Rounds beyond the edge (tiers behind) are left out."""
    rows = [r for r in greedy["rows"] if r.get("pinned")]
    rings = [(r["nodes"], r["T"]) for r in rows]
    inc = p.inc & (p.prnd <= p.edge)
    pinned = np.zeros(p.net.n_particles, bool)
    for nodes, _ in rings:
        pinned[nodes] = True
    free = inc & ~pinned
    t = p.sub_terms(p.edge)
    Xg = greedy["X"].copy()
    fun, unpack, W = joint_phi(p, inc, t, rings, free, Xg)
    lam0 = np.array([r["lam"] for r in rows])
    v0 = np.concatenate([Xg[free].ravel(), lam0])
    bounds = [(None, None)] * (2 * int(free.sum())) + [_bracket(p, r["round"], r["nodes"], r["T"]) for r in rows]
    phi0, _ = fun(v0)
    t0 = time.perf_counter()
    opts = {"maxiter": maxiter, "maxcor": 20, "gtol": p.bc["gtol"], "ftol": 1e-15, "maxfun": 2 * maxiter}
    # first without the fan-order term (its near-singularity stalls line searches, see _solve), then
    # with every term from there
    fun0, _, _ = joint_phi(p, inc, Terms(t.bars, t.contact, None, t.rings), rings, free, Xg)
    r0 = minimize(fun0, v0, jac=True, method="L-BFGS-B", bounds=bounds, options=opts)
    res = minimize(fun, r0.x, jac=True, method="L-BFGS-B", bounds=bounds, options=opts)
    if res.fun > phi0:
        # never report a joint state worse than its start
        res = minimize(fun, v0, jac=True, method="L-BFGS-B", bounds=bounds, options=opts)
    X, lam = unpack(res.x)
    E1, _ = energy_grad(p.net, X, inc, t, 1.0)
    E0, _ = energy_grad(p.net, Xg, inc, t, 1.0)
    # pulls at the greedy end state and at the joint optimum, per ring (f_taut at an interior optimum)
    def pulls(Xs, s_):
        return [pin_pull(p.net, Xs, inc, nodes, T, p.c, t.order, s_, t.rings, t.contact) for nodes, T in rings]
    return {"rounds": [r["round"] for r in rows], "lam_greedy": lam0.tolist(), "lam_joint": lam.tolist(),
            "phi_greedy": phi0, "phi_joint": float(res.fun), "E_greedy": E0, "E_joint": E1,
            "pull_greedy": pulls(Xg, 1.0), "pull_joint": pulls(X, 1.0), "f_taut": p.f_taut,
            "converged": bool(res.success) or float(np.max(np.abs(res.jac))) <= 10 * p.bc["gtol"], "iters": int(res.nit), "seconds": time.perf_counter() - t0,
            "radius_greedy": round_stats(p, Xg, inc), "radius_joint": round_stats(p, X, inc), "X": X}


# ------------------------------------------------------------------------------------------------
# running block_flat under each mode, and what is reported
# ------------------------------------------------------------------------------------------------
def summarise(p: Piece, res: dict, sec: float) -> dict:
    net, g = p.net, p.net.graph
    rs = res["rounds"]
    s = res["shown_s"]
    E, _ = energy_grad(net, res["positions"][:, :2] if res["positions"].shape[1] > 2 else res["positions"], p.inc,
                       p.terms, s)
    per = {}
    radii = round_stats(p, res["positions"], p.inc)
    for r, v in rs.items():
        jc = None if r in p.skip else judged_compression(v, r in p.loops_r)
        per[int(r)] = {"course": v.get("course"), "wale": v.get("wale"), "judged": jc, "radius": radii.get(r)}

    def worst(key, sign, rounds=None):
        best, br = 0.0, -1
        for r, v in per.items():
            if rounds is not None and r not in rounds:
                continue
            x = v[key]
            if x is None or (key != "wale" and r in p.skip):
                continue
            if sign * x > best:
                best, br = sign * x, r
        return best, br
    inner = set(range(0, p.edge)) if p.edge >= 0 else set()
    folds = max((b / n for r, (b, n) in res["crossings"].items() if n and r not in p.skip), default=0.0)
    return {"verdict": res["verdict"], "reason": res["reason"], "needed": res["needed"], "needed_round": res["needed_round"],
            "s": res["s"], "shown_s": s, "natural": res["natural"], "converged": res["converged"],
            "compression": res["compression"], "compression_round": res["compression_round"],
            "stretch": res["stretch"], "stretch_round": res["stretch_round"],
            "wale_stretch": worst("wale", 1)[0], "wale_compression": worst("wale", -1)[0],
            "inner_compression": worst("judged", -1, inner)[0], "inner_compression_round": worst("judged", -1, inner)[1],
            "inner_wale_compression": worst("wale", -1, inner)[0],
            "wave": res["wave"], "folds": folds, "energy": E, "disagrees": res["disagrees"],
            "not_judged": len(res["not_judged"]), "message": res["message"], "solves": len(res["solves"]),
            "seconds": sec, "rounds": per}


def run_block(p: Piece, mode: str = "base", bstate: dict | None = None) -> tuple[dict, dict]:
    """block_flat on p.net with the solver of `mode` (base: unpatched). Returns (summary, raw result)."""
    t0 = time.perf_counter()
    log: list = []
    if mode == "base":
        res = B.block_flat(p.net, config=p.cfg)
    else:
        with patched(make_solver(p, mode, bstate, log)):
            res = B.block_flat(p.net, config=p.cfg)
    out = summarise(p, res, time.perf_counter() - t0)
    out["mode"] = mode
    return out, res


def same_s_energies(p: Piece, s: float, res_base: dict, greedy: dict | None = None) -> dict:
    """A at one pin-out size s with the edge pins of block_flat: the final energy and state from a
    cold all-at-once solve, from each staged variant, and (with `greedy`) from the B state with its
    inner pins then taken out ("unpinned B"); each against the cold solve (energy ratio, RMS and
    largest node displacement in sc widths)."""
    net = p.net
    nodes = res_base["pin_nodes"]
    T = (np.asarray(res_base["pin_targets"]) - p.c) / res_base["shown_s"] + p.c   # targets at scale 1
    pinned = np.zeros(net.n_particles, bool)
    pinned[nodes] = True
    X0 = p.Z.copy()
    X0[nodes] = p.c + (T - p.c) * s
    X0 = cold_start(p, X0, p.inc, pinned, s)
    t = p.terms
    out = {"s": s}
    t0 = time.perf_counter()
    Xc, Ec, okc, itc = _solve(net, X0, p.inc, pinned, p.bc["gtol"], order=t.order, s=s, rings=t.rings, contact=t.contact)
    out["cold"] = {"E": Ec, "ok": okc, "it": itc, "sec": time.perf_counter() - t0}
    w = float(net.params.width("sc"))
    real = p.inc.copy()
    real[net.n_nodes:] = False
    starts = {}
    for v in ("absent", "frozen"):
        starts[v] = lambda v=v: staged_solve(p, X0, pinned, s, v)
    if greedy is not None and len(greedy["nodes"]):
        def unpin():
            X1 = X0.copy()
            reg = greedy["region"] & ~pinned
            X1[reg] = greedy["X"][reg]
            # with every inner pin in, then out: the edge-only solve from that state
            pin2 = pinned.copy()
            pin2[greedy["nodes"]] = True
            X1[greedy["nodes"]] = greedy["pos"]
            Xb, _, _, it1 = _solve(net, X1, p.inc, pin2, p.bc["gtol"], order=t.order, s=s, rings=t.rings, contact=t.contact)
            Xu, Eu, oku, it2 = _solve(net, Xb, p.inc, pinned, p.bc["gtol"], order=t.order, s=s, rings=t.rings, contact=t.contact)
            return Xu, Eu, oku, it1 + it2, 2
        starts["unpinnedB"] = unpin
    for v, fn in starts.items():
        t0 = time.perf_counter()
        X, E, ok, it, _ = fn()
        d = np.hypot(X[real, 0] - Xc[real, 0], X[real, 1] - Xc[real, 1]) / w
        rs_c = round_strains(net, Xc, p.inc, t.bars)
        rs_v = round_strains(net, X, p.inc, t.bars)
        dstrain = max((abs((rs_v[r].get("course") or 0) - (rs_c[r].get("course") or 0)) for r in rs_c if r in rs_v),
                      default=0.0)
        out[v] = {"E": E, "ok": ok, "it": it, "sec": time.perf_counter() - t0, "ratio": E / Ec if Ec > 0 else float("nan"),
                  "rms": float(np.sqrt(np.mean(d * d))), "max": float(np.max(d)), "dcourse": dstrain}
    return out

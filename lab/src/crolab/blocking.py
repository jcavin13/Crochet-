"""Blocked solve (`spec/physics.md` §6): same network, different boundary conditions.

All particles are constrained to the plane through the shape-metric centroid c normal to the
axis n; the nodes of the outermost round are pinned at `block_stretch` x their relaxed distance
from the axis (angles about the axis preserved); the rest relax in-plane (L-BFGS, 2 dof each).

Reported: mean and max |strain| of all springs (tension-only springs count only when stretched),
and the fraction of course springs compressed by more than `block_buckle_strain` (tension-only
chain springs excluded: a slack loop is not compressed fabric).
"""
from __future__ import annotations

import math
import time

import numpy as np
from scipy.optimize import minimize

from .metrics import classify_result
from .params import load_sim_config
from .shawl import SHAWL_GTOL, SHAWL_S_MAX, SHAWL_S_MIN, SHAWL_STEPS, row_fit, shawl_tension
from .sim import SimResult, energy_and_grad, simulate

#: block_flat's error when the reference embedding leaves the piece undrawn or unpinned
NO_LAYOUT = "blocking from the reference: the chart layout does not draw this piece (no verdict)"


def align_pins(pins, cur) -> list[tuple[int, float, float]]:
    """Rigid 2D fit of pin targets [(node, x, y)] onto the current plane positions cur[node] (the
    TypeScript `alignPins`): reflect the targets when their winding in node order differs from the
    nodes' winding, then the best rotation + translation (no scaling)."""
    T = np.array([[x, y] for _, x, y in pins], float)
    P = np.array([cur[nd] for nd, _, _ in pins], float)
    tc, pc = T.mean(0), P.mean(0)
    order = np.argsort([nd for nd, _, _ in pins], kind="stable")
    To, Po = T[order] - tc, P[order] - pc
    wt = float(np.sum(To[:, 0] * np.roll(To[:, 1], -1) - To[:, 1] * np.roll(To[:, 0], -1)))
    wc = float(np.sum(Po[:, 0] * np.roll(Po[:, 1], -1) - Po[:, 1] * np.roll(Po[:, 0], -1)))
    refl = -1.0 if wt * wc < 0 else 1.0
    X, Y = T[:, 0] - tc[0], refl * (T[:, 1] - tc[1])
    a, b = P[:, 0] - pc[0], P[:, 1] - pc[1]
    A, B = float(np.sum(X * a + Y * b)), float(np.sum(X * b - Y * a))
    h = math.hypot(A, B) or 1.0
    co, si = A / h, B / h
    return [(nd, pc[0] + co * x - si * y, pc[1] + si * x + co * y) for (nd, _, _), x, y in zip(pins, X, Y)]


def block(res: SimResult, config: dict | None = None, gtol: float = 1e-8, pins=None) -> dict:
    """Blocked solve. Without `pins`: physics.md §6. With `pins` [(node, x, y)] (mm, any rigid
    frame): the plane is the PCA plane of the relaxed piece, the pin set is aligned to it
    (`align_pins`), the pinned nodes are fixed there and everything else relaxes in-plane; the
    result adds `pin_stretch` (largest stretch of course and wale springs per part: spines, slack
    chains, body)."""
    cfg = config or load_sim_config()
    net = res.network
    use_pins = pins is not None and len(pins) >= 2
    if use_pins:
        Xn = res.positions[: net.n_nodes]
        Xn = Xn[~np.isnan(Xn[:, 0])]
        c = Xn.mean(0)
        w, V = np.linalg.eigh(np.cov((Xn - c).T))
        n = V[:, 0]
    else:
        m = classify_result(res, cfg)
        c, n = m["centroid"], m["axis"]
    # orthonormal in-plane basis (deterministic)
    e = np.eye(3)[int(np.argmin(np.abs(n)))]
    u = np.cross(n, e)
    u /= np.linalg.norm(u)
    v = np.cross(n, u)
    X = res.positions
    P = np.stack([(X - c) @ u, (X - c) @ v], axis=1)       # projection to the plane
    last = max(int(r) for r in net.particle_round[: net.n_nodes])
    pinned = np.zeros(net.n_particles, bool)
    if use_pins:
        for nd, _, _ in pins:
            pinned[nd] = True
    else:
        pinned[: net.n_nodes] = net.particle_round[: net.n_nodes] == last
    # pinned targets: block_stretch * relaxed distance from the axis, angle preserved
    D = X - c
    radial = D - np.outer(D @ n, n)
    rdist = np.linalg.norm(radial, axis=1)
    ang = np.arctan2(P[:, 1], P[:, 0])
    s = cfg["block_stretch"]
    if use_pins:
        for nd, x, y in align_pins(pins, {nd: P[nd] for nd, _, _ in pins}):
            P[nd] = (x, y)
    else:
        P[pinned, 0] = s * rdist[pinned] * np.cos(ang[pinned])
        P[pinned, 1] = s * rdist[pinned] * np.sin(ang[pinned])
    free = ~pinned
    idx = np.nonzero(free)[0]
    N = net.n_particles
    kL = net.k / net.L

    def fun(x):
        Q = P.copy()
        Q[idx] = x.reshape(-1, 2)
        Y = np.zeros((N, 3))
        Y[:, :2] = Q
        E, g = energy_and_grad(Y.ravel(), net.i, net.j, net.L, kL, N, net.slack)
        return E, g.reshape(N, 3)[idx, :2].ravel()

    r = minimize(fun, P[idx].ravel(), jac=True, method="L-BFGS-B",
                 options={"maxiter": 50000, "gtol": gtol, "ftol": 1e-15, "maxfun": 100000})
    P[idx] = r.x.reshape(-1, 2)
    Y = c + np.outer(P[:, 0], u) + np.outer(P[:, 1], v)
    d = np.linalg.norm(Y[net.i] - Y[net.j], axis=1)
    strain = d / net.L - 1
    eff = np.where(net.slack & (strain < 0), 0.0, strain)
    course = (net.kind == 0) & ~net.slack
    thr = cfg["block_buckle_strain"]
    pin_stretch = None
    if use_pins:
        owner = {v: si for si, sp in enumerate(net.spines) for v in sp.pos}
        # N6 pointed loops count as arms; turning chains (N3) are left out (the TypeScript `block`)
        for li, pl in enumerate(net.pointed_loops):
            for v in pl.nodes:
                owner[v] = len(net.spines) + li
        g = net.graph

        # a round's travel stitches: its leading slip stitches and turning chains (not fabric, N3)
        travel = set()
        for rd in g.rounds:
            i = rd["first"]
            while 0 <= i <= rd["last"] and (g.nodes[i]["type"] == "slst" or (g.nodes[i].get("role") == "tch" and not g.nodes[i].get("countsAs"))):
                travel.add(i)
                i += 1
        for i in range(net.n_nodes):
            if g.nodes[i].get("role") == "tch" and not g.nodes[i].get("countsAs"):
                travel.add(i)

        def tch(i: int) -> bool:
            return i in travel
        pin_stretch = {"spines": 0.0, "chains": 0.0, "body": 0.0}
        w_ch = float(net.params.width("ch"))
        for q in range(net.m):
            if strain[q] <= 0 or net.kind[q] not in (0, 1):
                continue
            # stretch of a piece of thread at least one chain long (short slip-stitch springs scaled)
            st_q = float(strain[q]) if net.L[q] >= w_ch else float(strain[q]) * float(net.L[q]) / w_ch
            a, b = int(net.i[q]), int(net.j[q])
            if tch(a) or tch(b):
                continue
            part = "spines" if a in owner and owner[a] == owner.get(b) else ("chains" if net.slack[q] else "body")
            pin_stretch[part] = max(pin_stretch[part], st_q)
    return {
        "pin_stretch": pin_stretch,
        "positions": Y, "plane_coords": P, "energy": float(r.fun), "converged": bool(r.success),
        "strain": strain,
        "mean_abs_strain": float(np.mean(np.abs(eff))), "max_abs_strain": float(np.max(np.abs(eff))),
        "max_compression": float(-np.min(eff)), "max_stretch": float(np.max(eff)),
        "buckle_fraction": float(np.mean(strain[course] < -thr)) if course.any() else 0.0,
        "pinned": pinned,
    }


def blocked(pattern: dict, params=None, config=None) -> tuple[SimResult, dict]:
    res = simulate(pattern, params=params, config=config)
    return res, block(res, config)


# ------------------------------------------------------------------------------------------
# blocking from the reference embedding (physics.md §7): pins a blocker would use, the stretch
# search and the blocking verdict
# ------------------------------------------------------------------------------------------
VERDICTS = ("blocks flat", "firm pinning", "will not block flat")


def blocking_config(config: dict | None = None) -> dict:
    cfg = config or load_sim_config()
    b = dict(cfg.get("blocking", {}))
    b.setdefault("s_min", 0.85)
    b.setdefault("s_max", 1.35)
    b.setdefault("compression_tol", 0.10)
    b.setdefault("t1", 0.10)
    b.setdefault("t2", 0.20)
    b.setdefault("fold_tol", 0.20)
    b.setdefault("search_steps", 6)
    b.setdefault("gtol", 1e-5)
    b.setdefault("taut_strain", 0.02)
    b.setdefault("order_stiffness", 10.0)
    b.setdefault("ring_stiffness", 50.0)
    b.setdefault("wave_tol", 0.05)
    return b


# N29 (round 10): in-plane waves (= blockflat.ts WAVE_WINDOW, WAVE_SOLID, sinuosity, waveRounds)
WAVE_WINDOW = 16
WAVE_SOLID = 0.1


def sinuosity(ids: list, X: np.ndarray, k: int) -> float:
    """Windowed sinuosity of the closed polygon through the points `ids`: over every window of k
    steps, the summed path length over the summed chord."""
    n = len(ids)
    seg = [math.hypot(X[ids[(j + 1) % n], 0] - X[ids[j], 0], X[ids[(j + 1) % n], 1] - X[ids[j], 1]) for j in range(n)]
    run = 0.0
    for m in range(k):
        run += seg[m % n]
    path = chord = 0.0
    for j in range(n):
        a, b = ids[j], ids[(j + k) % n]
        path += run
        chord += math.hypot(X[b, 0] - X[a, 0], X[b, 1] - X[a, 1])
        run += seg[(j + k) % n] - seg[j]
    return path / chord if chord > 0 else math.inf


def wave_rounds(net, P: np.ndarray, inc: np.ndarray, skip: set, upto_round: int | None = None,
                config: dict | None = None) -> list[dict]:
    """The rounds judged for in-plane waves: closed rounds (not rows, not worked into a ring, not fans
    on chain loops) of solid fabric (at most WAVE_SOLID of their nodes plain chains) with at least 24
    drawn stitches, each with its window and its sinuosity in the reference embedding."""
    from .flatness import analyse
    g = net.graph
    out = []
    # only rounds the count rule calls too full (class ruffle): the measure confirms and sizes what the
    # count rule predicts (the lab's count rule has the circle rule only: issues F2)
    fl = analyse(g.pattern, net.params, config)
    full = {row["round"] for row in fl["rounds"] if row["class"] == "ruffle"}
    for r, rd in enumerate(g.rounds):
        if rd["first"] < 0 or rd["kind"] == "row" or r in skip or r not in full:
            continue
        if upto_round is not None and r > upto_round:
            continue
        ids, n_all, chains = [], 0, 0
        i = rd["first"]
        while i <= rd["last"] and i < net.n_nodes:
            n_all += 1
            cs = g.counts_as_stitch(i)
            if g.nodes[i]["type"] == "ch" and not cs:
                chains += 1
            if inc[i] and cs:
                ids.append(i)
            i += 1
        if len(ids) < 24 or chains > WAVE_SOLID * n_all:
            continue
        k = max(3, int(math.floor(len(ids) / WAVE_WINDOW + 0.5)))
        ref = sinuosity(ids, P, k)
        if math.isfinite(ref):
            out.append({"round": r, "ids": ids, "k": k, "ref": ref})
    return out


def fan_stitches(net) -> set:
    """Stitches of fans on chain loops (SPEC_NOTES N20): counting stitches worked into a chain space
    (`in next sp`) that holds at least FAN_ON_LOOP of them and more than its chains (blockflat.ts fanStitches)."""
    from .network import FAN_ON_LOOP
    g, n = net.graph, net.n_nodes
    members: dict[int, list[int]] = {}
    for i in range(n):
        if not g.counts_as_stitch(i):
            continue
        ks = {a["space"] for a in g.nodes[i]["into"]
              if "space" in a and g.spaces[a["space"]]["kind"] == "chsp" and g.spaces[a["space"]]["chains"]}
        for k in ks:
            members.setdefault(k, []).append(i)
    # fuller than its loop (N20): a loop filled stitch for chain lies along its chain
    return {i for k, m in members.items() if len(m) >= FAN_ON_LOOP and len(m) > len(g.spaces[k]["chains"]) for i in m}


def loop_rounds(net) -> set:
    """Rounds whose counting stitches (travel stitches left out) are all stitches of fans on chain
    loops: their stitches slide and bunch on their loops, so their compression is reported, not
    judged (physics.md §7.3)."""
    from .embedding import travel_nodes
    g = net.graph
    fans = fan_stitches(net)
    if not fans:
        return set()
    trav = travel_nodes(g)
    out = set()
    for r in range(len(g.rounds)):
        st = [i for i in g.stitch_nodes(r) if i not in trav]
        if st and all(i in fans for i in st):
            out.add(r)
    return out


def _turn(P, a: int, b: int, p: int, q: int, sg: float) -> float:
    mx, my = 0.5 * (P[p, 0] + P[q, 0]), 0.5 * (P[p, 1] + P[q, 1])
    ux, uy, vx, vy = P[a, 0] - mx, P[a, 1] - my, P[b, 0] - mx, P[b, 1] - my
    return math.atan2(sg * (ux * vy - uy * vx), ux * vx + uy * vy)


def bar_pairs(net, bars: dict, k_contact: float) -> dict | None:
    """Bar contact (2026-12-09; blockflat.ts barPairs): every chain bar's two end stitches cannot come
    closer than need = (w_a + w_b)/2; k = k_contact / need."""
    A, B, Nd, K = [], [], [], []
    if k_contact > 0:
        for bs in bars.values():
            for a, b, *_ in bs:
                need = 0.5 * (float(net.width[a]) + float(net.width[b]))
                if not need > 0:
                    continue
                A.append(a); B.append(b); Nd.append(need); K.append(k_contact / need)
    if not A:
        return None
    return {"a": np.array(A, dtype=int), "b": np.array(B, dtype=int), "need": np.array(Nd), "k": np.array(K)}


def bar_energy(bp: dict | None, X: np.ndarray) -> tuple[float, np.ndarray]:
    """Contact energy of `bar_pairs` over X [N, 2] and its gradient: 1/2 k (need - chord)^2 when
    chord < need, 0 otherwise (blockflat.ts barEnergy)."""
    G = np.zeros_like(X)
    if bp is None:
        return 0.0, G
    a, b = bp["a"], bp["b"]
    D = X[b] - X[a]
    d = np.hypot(D[:, 0], D[:, 1])
    gap = bp["need"] - d
    on = gap > 0
    if not on.any():
        return 0.0, G
    E = float(0.5 * np.sum(bp["k"][on] * gap[on] ** 2))
    ok = on & (d >= 1e-12)
    f = np.zeros_like(d)
    f[ok] = bp["k"][ok] * gap[ok] / d[ok]
    F = f[:, None] * D
    np.add.at(G, b, -F)
    np.add.at(G, a, F)
    return E, G


def order_pairs(net, emb, inc: np.ndarray, k_order: float, contact: dict | None = None) -> dict | None:
    """Fan contact (physics.md §7.3; blockflat.ts orderPairs): consecutive stitch tops (a, b) of a
    round, one of them a fan stitch (N20), worked into a loop's chain itself (N33), or worked into either, with their bases p, q (first anchors);
    kept when the reference turns from a's top to b's about the midpoint of p and q in the round's
    direction sigma (the sign of its angular sweep about the centre)."""
    from .embedding import travel_nodes
    g, n = net.graph, net.n_nodes
    out = {"a": [], "b": [], "p": [], "q": [], "sigma": [], "rho": [], "k": [], "thc": []}
    if emb.kind != "circle" or getattr(net, "project", None) is not None or not k_order > 0:
        return None
    fans = fan_stitches(net)
    if net.borne is not None:  # … and (N33) the stitches worked into a loop's chains one by one
        fans |= {i for i in range(n) if g.counts_as_stitch(i)
                 and any("node" in x and net.borne[x["node"]] for x in g.nodes[i]["into"])}
    if not fans:
        return None
    # a pair joined by a chain bar is held by bar contact instead (one contact energy per pair)
    held = set()
    if contact is not None:
        held = {(int(x), int(y)) for x, y in zip(contact["a"], contact["b"])}
    A = net.anchor_particles

    def near(i: int) -> bool:
        return i in fans or any(p in fans for p in A[i])
    trav = travel_nodes(g)
    arm = set()
    for sp in net.spines:
        arm.update(sp.pos.keys())
    for pl in net.pointed_loops:
        arm.update(pl.pos.keys())
    P = emb.P
    cx, cy = emb.centre

    def ang(i: int) -> float:
        return math.atan2(P[i, 1] - cy, P[i, 0] - cx)
    for r in range(len(g.rounds)):
        st = [i for i in g.round_nodes(r) if i < n and inc[i] and g.counts_as_stitch(i) and i not in trav
              and i not in arm and A[i] and inc[A[i][0]]]
        if len(st) < 3 or not any(near(i) for i in st):
            continue
        tot = 0.0
        for q in range(len(st) - 1):
            d = ang(st[q + 1]) - ang(st[q])
            d -= 2 * math.pi * _js_round(d / (2 * math.pi))
            tot += d
        sigma = -1.0 if tot < 0 else 1.0
        for q in range(len(st)):
            a, b = st[q], st[(q + 1) % len(st)]
            if not (near(a) or near(b)):
                continue
            if (a, b) in held or (b, a) in held:
                continue
            m1, m2 = A[a][0], A[b][0]
            th0 = _turn(P, a, b, m1, m2, sigma)
            if not th0 > 0:
                continue
            out["thc"].append(order_turn_cap(th0))
            mx, my = 0.5 * (P[m1, 0] + P[m2, 0]), 0.5 * (P[m1, 1] + P[m2, 1])
            out["a"].append(a)
            out["b"].append(b)
            out["p"].append(m1)
            out["q"].append(m2)
            out["sigma"].append(sigma)
            out["rho"].append(0.5 * (math.sqrt((P[a, 0] - mx) ** 2 + (P[a, 1] - my) ** 2)
                                     + math.sqrt((P[b, 0] - mx) ** 2 + (P[b, 1] - my) ** 2)))
            out["k"].append(k_order / (0.5 * (float(net.width[a]) + float(net.width[b]))))
    if not out["a"]:
        return None
    return {key: np.array(v, dtype=np.int64 if key in ("a", "b", "p", "q") else float) for key, v in out.items()}


def order_turn_cap(th0: float) -> float:
    """(audit 2026-12-08; blockflat.ts orderTurnCap) the angle beyond which a pair's forward turn pays
    too, so that the contact energy is continuous across atan2's branch cut: at least 3 pi/4 and half
    way from the pair's reference turn to pi (at most pi - 0.01)."""
    return min(math.pi - 0.01, max(0.75 * math.pi, 0.5 * (th0 + math.pi)))


def _js_round(x: float) -> float:
    """JavaScript's Math.round (halves up), for parity."""
    return math.floor(x + 0.5)


#: (2026-12-10, physics.md §7.3) the order contact fades in over the first ORDER_FADE x s x rho of
#: each arm's length: a top that comes within half its drawn reach of its pair's pivot m (the midpoint
#: of the two bases) has no meaningful turn about m, and the energy is C1 there instead of jumping
ORDER_FADE = 0.5


def order_fade(r: np.ndarray, d: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """psi(r/d) = smoothstep (3 t^2 - 2 t^3, t = min(r/d, 1)) and its derivative in r: 0 at r = 0 with
    zero slope, 1 from r = d on with zero slope (blockflat.ts orderFade)."""
    t = np.minimum(r / d, 1.0)
    return t * t * (3.0 - 2.0 * t), 6.0 * t * (1.0 - t) / d


def order_energy(op: dict | None, X: np.ndarray, s: float) -> tuple[float, np.ndarray]:
    """Contact energy of `order_pairs` at pin-out size s and its gradient over X [N, 2]: f(theta)
    psi(|u|/delta) psi(|v|/delta), theta the signed angle from a's top to b's about the midpoint m of
    their bases (u = a - m, v = b - m), f = 1/2 k (s rho theta)^2 for a pair turned back past its
    neighbour (sigma theta < 0), past the forward cap thc 1/2 k (s rho)^2 pi^2 ((theta - thc)/(pi - thc))^2,
    0 otherwise; delta = ORDER_FADE s rho (2026-12-10: without the fade the energy jumps where a top
    crosses m and its gradient grows as 1/|u|, which stalled the solve)."""
    G = np.zeros_like(X)
    if op is None:
        return 0.0, G
    a, b, p, q, sg = op["a"], op["b"], op["p"], op["q"], op["sigma"]
    m = 0.5 * (X[p] + X[q])
    u = X[a] - m
    v = X[b] - m
    th = np.arctan2(sg * (u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]), u[:, 0] * v[:, 0] + u[:, 1] * v[:, 1])
    tc = op["thc"]
    back, fwd = th < 0, th > tc
    nu = np.sqrt(np.sum(u * u, axis=1))
    nv = np.sqrt(np.sum(v * v, axis=1))
    act = (back | fwd) & (nu > 0) & (nv > 0)
    if not act.any():
        return 0.0, G
    r = s * op["rho"]
    kk = op["k"] * r * r
    # (audit 2026-12-08) past thc a forward turn pays 1/2 k (s rho)^2 pi^2 ((theta - thc)/(pi - thc))^2,
    # meeting the turned-back value at +-pi: no drop to 0 across the branch cut
    w = np.where(fwd, (th - tc) / (math.pi - tc), 0.0)
    f = np.where(back, 0.5 * kk * th ** 2, np.where(fwd, 0.5 * kk * math.pi ** 2 * w ** 2, 0.0))
    df = np.where(back, kk * th, np.where(fwd, kk * math.pi ** 2 * w / (math.pi - tc), 0.0))
    d = ORDER_FADE * r
    pu, dpu = order_fade(nu, d)
    pv, dpv = order_fade(nv, d)
    E = float(np.sum((f * pu * pv)[act]))
    nu = np.where(act, nu, 1.0)
    nv = np.where(act, nv, 1.0)
    # d theta/du = -sigma (-u_y, u_x)/|u|^2, d theta/dv = sigma (-v_y, v_x)/|v|^2; d|u|/du = u/|u|
    ft = np.where(act, df * sg * pu * pv, 0.0)
    cu = np.where(act, f * dpu * pv / nu, 0.0)
    cv = np.where(act, f * pu * dpv / nv, 0.0)
    u2, v2 = nu * nu, nv * nv
    gu = np.stack([ft * u[:, 1] / u2 + cu * u[:, 0], -ft * u[:, 0] / u2 + cu * u[:, 1]], axis=1)
    gv = np.stack([-ft * v[:, 1] / v2 + cv * v[:, 0], ft * v[:, 0] / v2 + cv * v[:, 1]], axis=1)
    gm = -0.5 * (gu + gv)
    for idx, gg in ((a, gu), (b, gv), (p, gm), (q, gm)):
        np.add.at(G, idx, gg)
    return E, G


# ---- ring contact (N9; blockflat.ts ringPairs / ringEnergy / ringOverlaps) ----------------------

#: a ring pair closer than this fraction of its contact distance is touching (pressed)
RING_TOUCH = 0.005


def mid_ring_covers(g) -> dict[int, list[int]]:
    """Rings made mid-round (`space.mid`): per ring space, the nodes of its round that cover it -- from
    the one after its last chain to the last node of the round worked into it (flatness/midring.ts
    midRingCovers)."""
    chain_ring = {c: s["id"] for s in g.spaces if s["kind"] == "ring" and s.get("mid") for c in s["chains"]}
    any_ring_chain = {c for s in g.spaces if s["kind"] == "ring" for c in s["chains"]}

    def into_mid(nd) -> int | None:
        for a in nd["into"]:
            if "space" in a:
                sp = g.spaces[a["space"]]
                if sp["kind"] == "ring" and sp.get("mid") and sp["chains"]:
                    return sp["id"]
            elif not a.get("part") and a["node"] in chain_ring:
                return chain_ring[a["node"]]
        return None
    out = {}
    for s in g.spaces:
        if s["kind"] != "ring" or not s.get("mid") or not s["chains"]:
            continue
        rd = g.rounds[s["round"]]
        end = s["chains"][-1]
        last = -1
        i = end + 1
        while i <= rd["last"] and i < g.n:
            if i in any_ring_chain or g.nodes[i]["round"] != s["round"]:
                break
            if into_mid(g.nodes[i]) == s["id"]:
                last = i
            i += 1
        out[s["id"]] = list(range(end + 1, last + 1))
    return out


def ring_pairs(net, inc: np.ndarray, k_ring: float) -> dict | None:
    """Neighbouring rings made mid-round (consecutive by first chain in one round; the last and the
    first of a closed round of three or more too). Each ring: its chains and cover particles, diameter
    D = (R+2)/pi times the mean width of its counting cover stitches (sc when none)."""
    g = net.graph
    if getattr(net, "project", None) is not None or not k_ring > 0:
        return None
    covers = mid_ring_covers(g)
    sc_w = float(net.params.width("sc"))
    rings = [s for s in g.spaces if s["kind"] == "ring" and s.get("mid") and s["chains"]
             and all(c < net.n_nodes and inc[c] for c in s["chains"])]
    rings.sort(key=lambda s: s["chains"][0])
    members, start, rd, D = [], [0], [], []
    for s in rings:
        cov = [i for i in covers.get(s["id"], []) if i < net.n_nodes and inc[i]]
        ws = [float(net.width[i]) for i in cov if g.counts_as_stitch(i)]
        w = sum(ws) / len(ws) if ws else sc_w
        members += list(s["chains"]) + cov
        start.append(len(members))
        rd.append(s["round"])
        D.append((len(s["chains"]) + 2) / math.pi * w)
    A, B, K = [], [], []
    by_round: dict[int, list[int]] = {}
    for k, r in enumerate(rd):
        by_round.setdefault(r, []).append(k)
    for r, ks in by_round.items():
        if len(ks) < 2:
            continue
        closed = g.rounds[r]["kind"] == "round" and len(ks) >= 3
        for q in range(len(ks)):
            if q + 1 == len(ks) and not closed:
                break
            i, j = ks[q], ks[(q + 1) % len(ks)]
            A.append(i)
            B.append(j)
            K.append(k_ring / (0.5 * (D[i] + D[j])))
    if not A:
        return None
    return {"members": np.array(members, np.int64), "start": np.array(start, np.int64), "round": np.array(rd, np.int64),
            "D": np.array(D, float), "a": np.array(A, np.int64), "b": np.array(B, np.int64), "k": np.array(K, float)}


def _ring_centres(rp: dict, X: np.ndarray) -> np.ndarray:
    st = rp["start"]
    return np.array([X[rp["members"][st[r]:st[r + 1]]].mean(axis=0) for r in range(len(st) - 1)])


def ring_energy(rp: dict | None, X: np.ndarray) -> tuple[float, np.ndarray]:
    """Contact energy of `ring_pairs` over X [N, 2] and its gradient: 1/2 k (dmin - d)^2 for a pair of
    ring centres closer than dmin = (Di + Dj)/2, the gradient shared equally among each ring's particles."""
    G = np.zeros_like(X)
    if rp is None:
        return 0.0, G
    C = _ring_centres(rp, X)
    st, mem = rp["start"], rp["members"]
    E = 0.0
    for k in range(len(rp["a"])):
        i, j = int(rp["a"][k]), int(rp["b"][k])
        dmin = 0.5 * (rp["D"][i] + rp["D"][j])
        dx, dy = C[j, 0] - C[i, 0], C[j, 1] - C[i, 1]
        d = math.sqrt(dx * dx + dy * dy)
        if not d < dmin:
            continue
        gap = dmin - d
        E += 0.5 * rp["k"][k] * gap * gap
        if d < 1e-12:
            dx, dy, d = 1.0, 0.0, 1.0
        f = np.array([-rp["k"][k] * gap * dx / d, -rp["k"][k] * gap * dy / d])
        for r, sg in ((j, 1.0), (i, -1.0)):
            idx = mem[st[r]:st[r + 1]]
            np.add.at(G, idx, sg * f / len(idx))
    return E, G


def ring_overlaps(rp: dict | None, X: np.ndarray) -> list[float]:
    """Per pair of `ring_pairs`: how far the rings overlap at X, as a fraction of (Di + Dj)/2."""
    if rp is None:
        return []
    C = _ring_centres(rp, X)
    out = []
    for k in range(len(rp["a"])):
        i, j = int(rp["a"][k]), int(rp["b"][k])
        dmin = 0.5 * (rp["D"][i] + rp["D"][j])
        out.append(max(0.0, dmin - math.hypot(C[j, 0] - C[i, 0], C[j, 1] - C[i, 1])) / dmin)
    return out


def standing_seams(net, inc: np.ndarray, pinned: np.ndarray) -> np.ndarray:
    """N53 (2026-12-23, blockflat.ts `standingSeams`): the crocheted seam stitches of a project that stand up out of the
    blocked plane, over the two touching edges they join, rows (stitch, its two anchors). A slip stitch (a slip-stitch
    seam, a sewn one's thread) has no post to stand on and lies on the join; a pinned stitch lies where its pin is."""
    pr, out, n = getattr(net, "project", None), [], net.n_nodes
    if pr is not None:
        for i in range(n):
            A = net.anchor_particles[i]
            if pr.seam[i] and inc[i] and not pinned[i] and net.graph.nodes[i]["type"] != "slst" and len(A) == 2 \
                    and all(p < n and inc[p] and not pr.seam[p] for p in A):
                out.append((i, A[0], A[1]))
    return np.array(out, int).reshape(-1, 3)


def _stand(Y: np.ndarray, stands) -> None:
    """A standing seam stitch is midway between the two edge stitches it holds (N53), in place."""
    if stands is not None and len(stands):
        Y[stands[:, 0], :2] = 0.5 * (Y[stands[:, 1], :2] + Y[stands[:, 2], :2])


def _stand_pull(g: np.ndarray, stands) -> None:
    """... and shares its pull between them, in place."""
    if stands is not None and len(stands):
        f = 0.5 * g[stands[:, 0], :2]
        np.add.at(g, (stands[:, 1], slice(0, 2)), f)
        np.add.at(g, (stands[:, 2], slice(0, 2)), f)


def _plane_springs(net, inc: np.ndarray, stands) -> np.ndarray:
    """The springs of the blocked solve: those between included particles, but the legs of standing stitches (N53)."""
    both = inc[net.i] & inc[net.j]
    if stands is not None and len(stands):
        up = {(int(s), int(p)) for s, a, b in stands for p in (a, b)}
        for q in np.nonzero(both & (net.kind == 1))[0]:
            a, b = int(net.i[q]), int(net.j[q])
            if (a, b) in up or (b, a) in up:
                both[q] = False
    return both


def _solve_springs(net, inc: np.ndarray, stands, sewn):
    """(I, J, L, k, slack) of the blocked solve: `_plane_springs`, then the sewn ends (N54), as stiff as a
    seam stitch's legs (N14)."""
    both = _plane_springs(net, inc, stands)
    out = net.i[both], net.j[both], net.L[both], net.k[both], net.slack[both]
    if not sewn:
        return out
    a, b, gap = (np.array(v) for v in zip(*sewn))
    k = float(load_sim_config()["k_wale"]) * float(net.params.stiffness("sc"))
    more = a, b, gap.astype(float), np.full(len(sewn), k), np.zeros(len(sewn), net.slack.dtype)
    return tuple(np.concatenate([x, y.astype(x.dtype)]) for x, y in zip(out, more))


def pin_pull(net, Y: np.ndarray, inc: np.ndarray, nodes: list, T: np.ndarray, c: np.ndarray,
             order=None, s: float = 1.0, rings=None, contact=None, stands=None, sewn=None) -> float:
    """Mean outward pull of the pins (physics.md §7.3): dE/ds = sum over pins of dE/dx_pin . (T - c),
    divided by the sum of the pins' distances |T - c| from the centre."""
    if not nodes:
        return 0.0
    N = net.n_particles
    I, J, L, k, sl = _solve_springs(net, inc, stands, sewn)
    Z = np.zeros((N, 3))
    Z[:, :2] = np.where(np.isnan(Y), 0.0, Y)
    _, g = energy_and_grad(Z.ravel(), I, J, L, k / L, N, sl)
    g = g.reshape(N, 3)
    if order is not None:
        g[:, :2] += order_energy(order, Z[:, :2], s)[1]
    if rings is not None:
        g[:, :2] += ring_energy(rings, Z[:, :2])[1]
    if contact is not None:
        g[:, :2] += bar_energy(contact, Z[:, :2])[1]
    _stand_pull(g, stands)
    arm = T - c
    dEds = float(np.sum(g[nodes, 0] * arm[:, 0] + g[nodes, 1] * arm[:, 1]))
    tot = float(np.sum(np.hypot(arm[:, 0], arm[:, 1])))
    return dEds / tot if tot > 0 else 0.0


#: (2026-12-10) evaluations allowed per line search (scipy's default 20). A line search that needs more
#: has failed at 20: L-BFGS-B refreshes its memory and, with none, stops ABNORMAL. Raising the cap
#: changes nothing for a solve whose line searches all end within 20 evaluations; past the cap the
#: contact walls (the order energy's forward cap, physics.md section 7.3) are steep enough that 20 halvings
#: and interpolations do not always reach the accepted step (blockflat.ts LINE_SEARCH_MAX)
LINE_SEARCH_MAX = 50

def solve_pinned(net, X0: np.ndarray, inc: np.ndarray, pinned: np.ndarray, gtol: float, maxiter: int = 40000,
                 order=None, s: float = 1.0, rings=None, contact=None, report: dict | None = None, stands=None, sewn=None):
    """In-plane relaxation (2 dof per particle) of the included particles with the pinned ones fixed:
    L-BFGS on the spring energy (tension-only springs as in the free solve). Returns (positions,
    energy, converged, iterations); `report`, when given, is filled with the convergence report
    (`_solve_once`): grad (the final largest gradient component over the free coordinates — the
    projected gradient of an unbounded problem), status (converged, line search, iteration cap) and
    iterations."""
    out = _solve_once(net, X0, inc, pinned, gtol, maxiter, order, s, rings, contact, stands, sewn)
    rep = out[4]
    if report is not None:
        report.update(rep)
    return out[0], out[1], out[2], int(rep["iters"])


def _solve_once(net, X0, inc, pinned, gtol, maxiter, order, s, rings, contact, stands=None, sewn=None):
    """One L-BFGS-B run of `solve_pinned`: (positions, energy, converged, iterations, report)."""
    N = net.n_particles
    I, J, L, k, sl = _solve_springs(net, inc, stands, sewn)
    kL = k / L
    loose = inc & ~pinned
    if stands is not None:
        loose[stands[:, 0]] = False
    free = np.nonzero(loose)[0]
    P = np.where(np.isnan(X0), 0.0, X0)

    def fun(x):
        Q = P.copy()
        Q[free] = x.reshape(-1, 2)
        _stand(Q, stands)
        Y = np.zeros((N, 3))
        Y[:, :2] = Q
        E, g = energy_and_grad(Y.ravel(), I, J, L, kL, N, sl)
        g = g.reshape(N, 3)
        if order is not None:
            Eo, Go = order_energy(order, Q, s)
            E += Eo
            g[:, :2] += Go
        if rings is not None:
            Er, Gr = ring_energy(rings, Q)
            E += Er
            g[:, :2] += Gr
        if contact is not None:
            Eb, Gb = bar_energy(contact, Q)
            E += Eb
            g[:, :2] += Gb
        _stand_pull(g, stands)
        return E, g[free, :2].ravel()
    r = minimize(fun, P[free].ravel(), jac=True, method="L-BFGS-B",
                 options={"maxiter": maxiter, "maxcor": 20, "gtol": gtol, "ftol": 1e-15, "maxfun": 2 * maxiter,
                          "maxls": LINE_SEARCH_MAX})
    out = X0.copy()
    out[free] = r.x.reshape(-1, 2)
    _stand(out, stands)
    # (audit 2 section 6) no free particles: nothing to solve, trivially converged (np.max of an empty jac raises)
    grad = 0.0 if r.jac is None or r.jac.size == 0 else float(np.max(np.abs(r.jac)))
    ok = bool(r.success or grad <= 10 * gtol)
    msg = str(r.message)
    status = ("converged" if r.success else "iteration cap" if r.status == 1 else
              "line search" if "ABNORMAL" in msg else "stopped")
    rep = {"grad": grad, "status": status, "iters": int(r.nit)}
    return out, float(r.fun), ok, int(r.nit), rep


_SOLVE_PINNED = solve_pinned


def _rest_next(net) -> dict[int, float]:
    """Rest length of the spring from node i to node i + 1 (the shortest, if several)."""
    out: dict[int, float] = {}
    for q in range(net.m):
        a, b = int(net.i[q]), int(net.j[q])
        if b == a + 1 and b < net.n_nodes:
            out[a] = min(out.get(a, math.inf), float(net.L[q]))
    return out


def chain_bars(net, inc: np.ndarray, P: np.ndarray | None = None) -> dict[int, list[tuple[int, int, float, bool]]]:
    """(audit 2026-12-08; blockflat.ts chainBars) The chain bars of each round: in working order, the
    stretches of yarn from one stitch (a node worked into something, or a counting stitch) to the next
    across one or more chains, as (a, b, rest length). Left out: a loop whose two ends are worked into
    one place with more yarn than the two stitches' heights (an arch standing out from one stitch), or
    that an end of it closes on a chain of it (a picot); a bar with an end worked into a chain stitch of
    a tension-only chain (the network lets it crumple); a stretch through a travel stitch; two counting
    stitches side by side (fabric, measured by the course)."""
    from .embedding import travel_nodes
    g, n = net.graph, net.n_nodes
    trav = travel_nodes(g)
    Lof = _rest_next(net)

    def into(i):
        return [("n", x["node"]) if "node" in x else ("s", x["space"]) for x in g.nodes[i]["into"]]
    # chain nodes on tension-only yarn (a slack course spring touches them)
    loose = set()
    for q in range(net.m):
        if int(net.kind[q]) == 0 and net.slack[q]:   # a slack course spring
            for x in (int(net.i[q]), int(net.j[q])):
                if x < n and g.nodes[x]["type"] == "ch":
                    loose.add(x)
    out: dict[int, list] = {}
    for r, R in enumerate(g.rounds):
        if R["first"] < 0:
            continue
        ends = [i for i in range(R["first"], min(R["last"], n - 1) + 1) if g.nodes[i]["into"] or g.counts_as_stitch(i)]
        bars = []
        for k in range(len(ends) - 1):
            a, b = ends[k], ends[k + 1]
            if b == a + 1:   # at least one chain between (a stitch next to a join is no bar)
                continue
            ok, rest = bool(inc[a] and inc[b]), 0.0
            i = a
            while ok and i <= b:
                if i in trav or not inc[i]:
                    ok = False
                elif a < i < b and g.nodes[i]["type"] != "ch":
                    ok = False
                if ok and i < b:
                    L = Lof.get(i)
                    if L is None:
                        ok = False
                    else:
                        rest += L
                i += 1
            if not ok or not rest > 0:
                continue
            ia, ib = into(a), into(b)
            if any(x in ib for x in ia) and rest > float(net.height[a]) + float(net.height[b]):
                continue
            if any("node" in x and a < x["node"] < b for x in g.nodes[a]["into"] + g.nodes[b]["into"]):
                continue
            # an end worked into a chain stitch of a loose chain: its spacing is not modelled
            if any("node" in x and x["node"] in loose for x in g.nodes[a]["into"] + g.nodes[b]["into"]):
                continue
            # (audit 2 section 6) drawn as a loop by the design: more chain than a half circle over the
            # span the reference embedding P gives it -- neither its crowding nor its length is judged
            sw = 0.5 * (float(net.width[a]) + float(net.width[b]))
            loop = (P is not None and b - a - 1 >= 2
                    and rest > 0.5 * math.pi * max(math.hypot(P[b, 0] - P[a, 0], P[b, 1] - P[a, 1]), sw))
            bars.append((a, b, rest, loop))
        if bars:
            out[r] = bars
    return out


def bar_strain(net, Y: np.ndarray, a: int, b: int, rest: float, rest_next: dict[int, float]) -> dict:
    """What a chain bar a..b says at Y (blockflat.ts barStrain; reworked after audit 2 section 6).
    Read every time: crowd = min(0, chord - need), its two stitches pushed into each other (their tops
    need (w_a + w_b)/2; a single chain, a spacer, its whole rest length), and when taut, stretch =
    path / rest - 1. Judged: a slack bar's crowding. Named, not judged: a taut bar (nominal chain
    lengths, no contact); a bar the design draws as a loop is left out by round_strains (chain_bars).
    Returns {crowd, need, stretch, taut}."""
    taut, path = False, 0.0
    for i in range(a, b):
        d = math.hypot(Y[i + 1, 0] - Y[i, 0], Y[i + 1, 1] - Y[i, 1])
        path += d
        if d > rest_next.get(i, math.inf) * (1 + 1e-9):
            taut = True
    # the room the two stitches take; never a network rest length (2026-12-09; blockflat.ts barStrain)
    need = 0.5 * (float(net.width[a]) + float(net.width[b]))
    chord = math.hypot(Y[b, 0] - Y[a, 0], Y[b, 1] - Y[a, 1])
    return {"crowd": min(0.0, chord - need), "need": need,
            "stretch": max(0.0, path / rest - 1) if taut else 0.0, "taut": taut}


def judged_compression(v: dict, bars_only: bool = False):
    """A round's judged compression (audit 2 section 6): with both a fabric course and chain bars, the
    two together (its whole course, springs and bars in series, length-weighted: "whole"); else
    whichever it has; a loop round's by its bars only. None: nothing to judge."""
    b = v.get("bars")
    if bars_only or v["course"] is None:
        return b
    if b is None:
        return v["course"]
    w = v.get("whole")
    return min(v["course"], b) if w is None else w


def judged_stretch(v: dict):
    """A round's judged stretch: its fabric course's (a bar's chain stretch is not judged)."""
    return v["course"]


def is_judged(v: dict) -> bool:
    return v["course"] is not None or v.get("bars") is not None


def round_strains(net, Y: np.ndarray, inc: np.ndarray, bars: dict | None = None, stands=None) -> dict[int, dict]:
    """Per round (physics.md §7.3): length-weighted strain sum|d| / sum L - 1 of (a) its fabric's course
    springs — non-slack course springs with both ends real nodes of the round, travel stitches left
    out — and (b) its wales — wale springs from a stitch-counting node of the round to its anchors;
    and (c) the course of its chain loops (slack course springs of the round), for information.
    Rounds with nothing to measure are left out of (a) / (b)."""
    from .embedding import travel_nodes
    g, n = net.graph, net.n_nodes
    trav = travel_nodes(g)
    acc: dict[int, list] = {}
    # N53: a standing stitch's legs are as long as they are, the plane shows only their feet
    up = set() if stands is None else {int(s) for s in stands[:, 0]}
    for q in range(net.m):
        a, b = int(net.i[q]), int(net.j[q])
        if not (inc[a] and inc[b]):
            continue
        t = int(net.kind[q])
        d = math.hypot(Y[a, 0] - Y[b, 0], Y[a, 1] - Y[b, 1])
        L = float(net.L[q])
        if t == 0:
            if a >= n or b >= n or a in trav or b in trav:
                continue
            if not net.slack[q] and not (g.counts_as_stitch(a) and g.counts_as_stitch(b)):
                continue
            r = g.nodes[a]["round"]
            if g.nodes[b]["round"] != r:
                continue
            slot = 4 if net.slack[q] else 0
        elif t == 1:
            node = b if b < n else a
            if node >= n or not g.counts_as_stitch(node):
                continue
            r = g.nodes[node]["round"]
            slot = 2
            if a in up or b in up:
                d = max(d, L)
        else:
            continue
        e = acc.setdefault(r, [0.0, 0.0, 0.0, 0.0, 0.0, 0.0])
        e[slot] += d
        e[slot + 1] += L
    bs = chain_bars(net, inc) if bars is None else bars
    rn = _rest_next(net)
    out = {}
    for r in sorted(set(acc) | set(bs)):
        e = acc.get(r, [0.0] * 6)
        bd = bl = 0.0
        bst, btc, nl = None, None, 0
        for a, b, L, loop in bs.get(r, []):
            if loop:
                nl += 1
                continue
            x = bar_strain(net, Y, a, b, L, rn)
            # judged: a slack bar's crowding; a taut bar counts as not compressed, its readings reported
            if not x["taut"]:
                bd += x["crowd"]
            bl += x["need"]
            if x["taut"]:
                bst = max(bst or 0.0, x["stretch"])
                btc = min(btc or 0.0, x["crowd"] / x["need"])
        out[r] = {"course": e[0] / e[1] - 1 if e[1] > 0 else None,
                  "bars": bd / bl if bl > 0 else None,
                  "whole": (e[0] - e[1] + bd) / (e[1] + bl) if e[1] > 0 and bl > 0 else None, "bar_stretch": bst, "bar_taut_crowd": btc, "long_bars": nl,
                  "wale": e[2] / e[3] - 1 if e[3] > 0 else None,
                  "loops": e[4] / e[5] - 1 if e[5] > 0 else None}
    return out


def row_fullness(net, Y: np.ndarray, inc: np.ndarray) -> list[tuple[int, float]]:
    """N50 (= blockflat.ts rowFullness): how much too full each row is for the row it is worked into, in the
    plane (> 0 only). A strip of height h that turns a whole turn has its outer edge 2 pi h longer than its
    inner; what a row has beyond that it cannot lay down, though its stitches lean. Judged: rows of 3 or more
    counting stitches, each worked into stitches of one other round (none into a chain space, ring or row end)."""
    g, out = net.graph, []
    for index, R in enumerate(g.rounds):
        if R.get("kind") != "row" or R["first"] < 0:
            continue
        W = h = 0.0
        k, below, ok = 0, -1, True
        for i in range(R["first"], min(R["last"], net.n_nodes - 1) + 1):
            if not g.counts_as_stitch(i):
                continue
            if not inc[i]:
                ok = False
                break
            W, h, k = W + float(net.width[i]), h + float(net.height[i]), k + 1
            for a in g.nodes[i].get("into") or []:
                r = g.nodes[a["node"]]["round"] if "node" in a and a.get("part") != "side" else -1
                if r < 0 or r == index or (below >= 0 and r != below):
                    ok = False
                else:
                    below = r
        if not ok or below < 0 or k < 3:
            continue
        ids = [i for i in range(max(0, g.rounds[below]["first"]), g.rounds[below]["last"] + 1)
               if inc[i] and not np.isnan(Y[i, 0]) and g.nodes[i]["type"] != "slst"]
        E = float(sum(math.hypot(Y[b, 0] - Y[a, 0], Y[b, 1] - Y[a, 1]) for a, b in zip(ids[:-1], ids[1:])))
        f = (W - 2 * math.pi * (h / k)) / E - 1 if E > 0 else 0.0
        if f > 0:
            out.append((index, f))
    return out


def ring_rounds(g) -> set:
    """Rounds whose stitch-counting nodes are all worked into a ring (a magic ring or a chain ring):
    their stitches are worked over the ring and slide along it, a compliance the spring network does
    not have, so they are reported but not judged (physics.md §7.3)."""
    out = set()
    for r in range(len(g.rounds)):
        st = g.stitch_nodes(r)
        if st and all(any("space" in a and g.spaces[a["space"]]["kind"] == "ring" for a in g.nodes[i]["into"]) for i in st):
            out.add(r)
    return out


def _compression(rs: dict, bars_only: set | frozenset = frozenset()) -> tuple[float, int]:
    worst, wr = 0.0, -1
    for r, v in rs.items():
        x = judged_compression(v, r in bars_only)
        if x is not None and -x > worst:
            worst, wr = -x, r
    return worst, wr


def _stretch(rs: dict) -> tuple[float, int]:
    worst, wr = 0.0, -1
    for r, v in rs.items():
        x = judged_stretch(v)
        if x is not None and x > worst:
            worst, wr = x, r
    return worst, wr


def course_crossings(net, Y: np.ndarray, inc: np.ndarray, bars: dict | None = None) -> dict[int, tuple[int, int]]:
    """Per round: (number of crossing pairs among its fabric's course segments, number of segments).
    Segments: the non-slack course springs between two stitch-counting nodes of the round. Two
    segments sharing a node never cross. A uniform grid (cell = the longest segment) finds the
    candidate pairs."""
    from .embedding import _seg_cross, travel_nodes
    g, n = net.graph, net.n_nodes
    trav = travel_nodes(g)
    by_round: dict[int, list[tuple[int, int]]] = {}
    for q in range(net.m):
        if int(net.kind[q]) != 0:
            continue
        a, b = int(net.i[q]), int(net.j[q])
        if a >= n or b >= n or not (inc[a] and inc[b]) or a in trav or b in trav or net.slack[q]:
            continue
        if not (g.counts_as_stitch(a) and g.counts_as_stitch(b)):
            continue
        r = g.nodes[a]["round"]
        if g.nodes[b]["round"] != r:
            continue
        by_round.setdefault(r, []).append((a, b))
    # (audit 2026-12-08) a round with no fabric segments is checked on its chain bars' straight segments
    for r, bs in (chain_bars(net, inc) if bars is None else bars).items():
        if r not in by_round and len(bs) >= 2:
            by_round[r] = [(a, b) for a, b, *_ in bs]
    out = {}
    for r, segs in sorted(by_round.items()):
        cell = max(math.hypot(Y[a, 0] - Y[b, 0], Y[a, 1] - Y[b, 1]) for a, b in segs) or 1.0
        grid: dict[tuple[int, int], list[int]] = {}
        for k, (a, b) in enumerate(segs):
            x0, x1 = sorted((Y[a, 0], Y[b, 0]))
            y0, y1 = sorted((Y[a, 1], Y[b, 1]))
            for gx in range(int(math.floor(x0 / cell)), int(math.floor(x1 / cell)) + 1):
                for gy in range(int(math.floor(y0 / cell)), int(math.floor(y1 / cell)) + 1):
                    grid.setdefault((gx, gy), []).append(k)
        seen = set()
        bad = 0
        for ks in grid.values():
            for u in range(len(ks)):
                for v in range(u + 1, len(ks)):
                    k1, k2 = ks[u], ks[v]
                    key = (k1, k2) if k1 < k2 else (k2, k1)
                    if key in seen:
                        continue
                    seen.add(key)
                    (a, b), (c, d) = segs[key[0]], segs[key[1]]
                    if len({a, b, c, d}) < 4:
                        continue
                    if _seg_cross(Y[a], Y[b], Y[c], Y[d]):
                        bad += 1
        out[r] = (bad, len(segs))
    return out


def block_flat(net, upto_round: int | None = None, mode: str = "auto", config: dict | None = None,
               pins_override=None) -> dict:
    """Blocking from the reference embedding (physics.md §7). Pins: `select_pins` (or `pins_override`,
    a list [(node, x, y)] in the reference frame). For a stretch s the pins go to c + s (T - c), the
    rest starts at c + s (E - c) and relaxes in the plane. s* = the smallest s in [s_min, s_max] at
    which no round is compressed by more than `compression_tol` (bisection, `search_steps` halvings).
    Verdict: `will not block flat` when compression remains at s_max (it would ruffle even pinned) or
    when the largest round stretch at s* exceeds t2 (it would cup / strain the thread); `blocks flat`
    when it is at most t1; else `firm pinning`."""
    from .embedding import reference_embedding, select_pins
    t0 = time.perf_counter()
    bc = blocking_config(config)
    emb = reference_embedding(net, upto_round)
    inc = ~np.isnan(emb.P[:, 0])
    Z = emb.P
    c = np.array(emb.centre, float)
    if pins_override is not None:
        nodes = [int(p[0]) for p in pins_override]
        T = np.array([[p[1], p[2]] for p in pins_override], float)
        pins = None
    else:
        from .embedding import pin_targets
        pins = select_pins(net, emb, mode, config)
        nodes = pins.nodes
        T = pins.targets if pins.shawl is not None else pin_targets(pins, Z, (float(c[0]), float(c[1])))
    # (7.9) a shawl has thousands of loops that hang free: solved to a tenth of a millimetre, in fewer steps; taut is read from its yarn
    shawl = pins is not None and pins.shawl is not None
    gtol, steps = (SHAWL_GTOL, SHAWL_STEPS) if shawl else (bc["gtol"], bc["search_steps"])
    # N54: the two ends of a strip that closes into a frame are drawn sewn together (the whole piece only): each two
    # stitches that meet are held as far apart as they are when the ends touch; two pins on such a pair stand at the seam likewise
    sewn = list(net.outline.sewn) if net.outline is not None else []
    if not all(inc[a] and inc[b] for a, b, _ in sewn):
        sewn = []
    for a, b, gap in sewn:
        if a in nodes and b in nodes:
            i, j = nodes.index(a), nodes.index(b)
            v = T[i] - T[j]
            d = math.hypot(*v)
            if d > gap:
                m = 0.5 * (T[i] + T[j])
                T[i], T[j] = m + 0.5 * gap * v / d, m - 0.5 * gap * v / d
    # no verdict without a layout (= blockflat.ts NO_LAYOUT)
    if getattr(net, "project", None) is None:
        g = net.graph
        st = [i for i in range(net.n_nodes) if g.counts_as_stitch(i)
              and (upto_round is None or g.nodes[i]["round"] <= upto_round)]
        drawn = sum(1 for i in st if inc[i])
        if not st or drawn < 0.9 * len(st):
            raise ValueError(NO_LAYOUT)
    # fewer than two pins hold nothing out (a project's too, audit 2026-12-08): no verdict
    if len(nodes) < 2:
        raise ValueError(NO_LAYOUT)
    pinned = np.zeros(net.n_particles, bool)
    pinned[nodes] = True
    # N53: a crocheted seam's stitches stand over the join, out of the plane
    stands = standing_seams(net, inc, pinned)
    solves = []
    skip = ring_rounds(net.graph)
    # a round of fans on chain loops is not judged for compression: its stitches slide and bunch on
    # their loops (N20), a compliance the network lacks -- as a ring round's do on the ring
    loops_r = loop_rounds(net)
    skip_c = skip | loops_r
    # (audit 2026-12-08) its chain bars between fans are judged for compression: sliding moves the
    # yarn, it does not shorten it
    bars = chain_bars(net, inc, emb.P)
    # fan contact (physics.md §7.3): consecutive fan stitch tops keep their angular order
    k_course = float(load_sim_config()["k_course"] if config is None else config["k_course"])
    contact = bar_pairs(net, bars, k_course * bc["order_stiffness"])
    order = order_pairs(net, emb, inc, k_course * bc["order_stiffness"], contact)
    # ring contact (N9): neighbouring rings made mid-round do not pass through each other
    rings = ring_pairs(net, inc, k_course * bc["ring_stiffness"])
    # N29 (round 10): in-plane waves -- a round with more stitches than the room the pins give it waves
    # in the plane, its springs at rest: its windowed sinuosity against the reference's, less what its
    # own course stretch accounts for (a round pinned taut into points)
    wave_sets = wave_rounds(net, Z, inc, skip_c, upto_round, config)

    def wave_of(Y, rs) -> tuple[float, int]:
        w, wr = 0.0, -1
        for ws in wave_sets:
            v = rs.get(ws["round"])
            course = v["course"] if v is not None else None
            if course is None:
                continue
            x = sinuosity(ws["ids"], Y, ws["k"]) / ws["ref"] / (1 + max(0.0, course)) - 1
            if x > w:
                w, wr = x, ws["round"]
        return w, wr

    def solve(s: float, start: np.ndarray | None, s_start: float):
        X0 = c + (Z - c) * s if start is None else c + (start - c) * (s / s_start)
        X0[nodes] = c + (T - c) * s
        # (2026-12-10) the convergence report of each solve; a stand-in solver (the experiments patch
        # solve_pinned) gives none
        rep: dict = {}
        kw = {"report": rep} if solve_pinned is _SOLVE_PINNED else {}
        Y, E, ok, it = solve_pinned(net, X0, inc, pinned, gtol, order=order, s=s, rings=rings, contact=contact, **kw,
                                    **({"stands": stands} if len(stands) else {}), **({"sewn": sewn} if sewn else {}))
        rs = round_strains(net, Y, inc, bars, stands)
        judged = {r: v for r, v in rs.items() if r not in skip}
        rec = {"s": s, "Y": Y, "E": E, "converged": ok, "iters": it, "rounds": rs, "report": rep,
               "compression": _compression(judged, loops_r), "stretch": _stretch(judged),
               "pull": shawl_tension(net, Y, _plane_springs(net, inc, stands), k_course) if shawl
               else pin_pull(net, Y, inc, nodes, T, c, order, s, rings, contact, stands, sewn), "wave": wave_of(Y, rs)}
        solves.append(rec)
        return rec

    tol, w_tol = bc["compression_tol"], bc["wave_tol"]
    # the floor of the pin-out size: s_min of the pinned round's flat size by the count rule (v0.4.1
    # fit.rho), never above s_min of its drawn size (physics.md §7.3)
    from .embedding import pin_round
    pr = pin_round(net, emb) if emb.kind == "circle" else -1
    edge = emb.radii.get(pr)
    floor = min(1.0, edge[1] / edge[0]) if edge is not None and edge[0] > 0 and edge[1] > 0 else 1.0
    # N25: a pin on a stitch worked into the tip of an arm is never drawn inside that tip's reach
    arm_floor = arm_reach_floor(net, Z, c, nodes, T)
    lo_s, hi_s = max(bc["s_min"] * floor, arm_floor), bc["s_max"]
    if shawl:   # (7.9) drawn at the lengths of its own stitches: never taut much inside that
        lo_s, hi_s = max(lo_s, SHAWL_S_MIN), SHAWL_S_MAX

    def absorbs(r) -> bool:
        # fullness inside an edge the count rule calls flat is pressed out at the natural size, not
        # pulled out by stretching the whole piece: within t2, a judged round other than the pinned one
        return edge is not None and not edge[2] and r["compression"][0] <= bc["t2"] and r["compression"][1] != pr
    # the pins are taut when each pulls outward with the force that stretches a chain by taut_strain
    f_taut = float(load_sim_config()["k_course"] if config is None else config["k_course"]) * \
        float(net.params.stiffness("ch")) * bc["taut_strain"]

    def taut(r) -> bool:
        return r["pull"] >= f_taut

    def bisect(lo: float, hi: dict, ok) -> dict:
        """The smallest tested s in (lo, hi.s] for which ok holds (search_steps halvings, each
        warm-started from the nearest s where it holds)."""
        for _ in range(steps):
            mid = 0.5 * (lo + hi["s"])
            rm = solve(mid, hi["Y"], hi["s"])
            if ok(rm):
                hi = rm
            else:
                lo = mid
        return hi

    # 1. the natural size: the smallest s in [s_min, s_max] at which the pins are taut
    r1 = solve(1.0, None, 1.0)
    if taut(r1):
        rlo = solve(lo_s, r1["Y"], 1.0)
        natural = rlo if taut(rlo) else bisect(lo_s, r1, taut)
    else:
        rhi = solve(hi_s, r1["Y"], 1.0)
        natural = bisect(1.0, rhi, taut) if taut(rhi) else r1   # never taut: the reference size
    # 2. the pin-out size s* >= the natural size at which no judged round is compressed beyond tol
    at_hi = None   # the solve at s_max that found the piece still compressed
    if natural["compression"][0] <= tol or absorbs(natural):
        best = natural
    elif natural["s"] >= hi_s:
        best, at_hi = None, natural
    else:
        rhi = solve(hi_s, natural["Y"], natural["s"])
        if rhi["compression"][0] > tol:
            best, at_hi = None, rhi
        else:
            best = bisect(natural["s"], rhi, lambda r: r["compression"][0] <= tol)
    g = net.graph
    # no size works: the solve at s_max (audit 2026-12-08: not the last bisection step below it)
    shown = best if best is not None else (at_hi if at_hi is not None else solves[-1])
    cross = course_crossings(net, shown["Y"], inc, bars)
    # a round worked into a ring is reported, not judged (its stitches slide on the ring): its crossings neither
    folds = {r: c_ for r, c_ in cross.items() if c_[1] and c_[0] / c_[1] > bc["fold_tol"] and r not in skip}
    lab = lambda r: g.rounds[r]["label"] if r >= 0 else "The piece"  # noqa: E731
    needed, need_round = 0.0, -1
    nat_w = natural["wave"]
    if best is None:
        comp, wr = shown["compression"]
        verdict, reason = "will not block flat", "ruffle"
        # needed: at least the stretch tried (a lower bound — no size in range takes the fullness out), not 0
        needed, need_round = max(0.0, shown["s"] / natural["s"] - 1), wr
        message = (f"{lab(wr)} stays {round(comp * 100)} % too full even when pinned out "
                   f"{round((shown['s'] / natural['s'] - 1) * 100)} % beyond its natural size: it would ruffle.")
    else:
        st, wr = shown["stretch"]
        comp, cr = shown["compression"]
        # beyond the natural size (audit 2026-12-08: not beyond the reference size)
        edge = shown["s"] / natural["s"] - 1.0
        if edge >= st:
            # the round that holds the edge out: the most compressed at the natural size (audit 2: not s = 1)
            needed, need_round = max(0.0, edge), natural["compression"][1]
        else:
            needed, need_round = st, wr
        # fullness pressed out at the natural size is blocking work too
        pressed = comp > tol and comp > needed
        if pressed:
            needed, need_round = comp, cr
        # ring contact (N9): rings that still overlap, or that hold the piece out beyond what a
        # blocker can pin, are crowded -- they stand up out of the plane: a ruffle
        ov = ring_overlaps(rings, shown["Y"])
        ring_max: dict[int, float] = {}
        touch: dict[int, list[int]] = {}
        for k, o in enumerate(ov):
            r = int(rings["round"][rings["a"][k]])
            ring_max[r] = max(ring_max.get(r, 0.0), o)
            t = touch.setdefault(r, [0, 0])
            t[0] += 1 if o > RING_TOUCH else 0
            t[1] += 1
        ring_r, ring_o = -1, 0.0
        for r, o in ring_max.items():
            if o > ring_o:
                ring_o, ring_r = o, r
        press_r = -1
        for r, (nt, m) in touch.items():
            if 2 * nt >= m and (press_r < 0 or ring_max.get(r, 0.0) > ring_max.get(press_r, 0.0)):
                press_r = r
        overlap = ring_o > bc["fold_tol"]
        row_f, row_r = 0.0, -1
        for r, f in row_fullness(net, shown["Y"], inc):
            if f > row_f:
                row_f, row_r = f, r
        crowded = needed > bc["t1"] and press_r >= 0
        if overlap or crowded:
            r = ring_r if overlap else press_r
            verdict = "will not block flat" if overlap or needed > bc["t2"] else "firm pinning"
            reason = "rings"
            if overlap:
                message = (f"{lab(r)}: its rings are crowded — neighbouring rings overlap by {round(ring_o * 100)} % "
                           "even when pinned out: they stand up, it would ruffle.")
            elif verdict == "will not block flat":
                message = (f"{lab(r)}: its rings are crowded — side by side they push the piece out "
                           f"{round(needed * 100)} %: they stand up, it would ruffle.")
            else:
                message = (f"Blocks flat with firm pinning: {lab(r)}'s rings are crowded — side by side they push "
                           f"the piece out {round(needed * 100)} %.")
        elif row_f > tol and row_f > bc["t1"]:
            # N50: a row with more stitches than it has room for on the row it is worked into
            verdict = "will not block flat" if row_f > bc["t2"] else "firm pinning"
            reason = "ruffle" if row_f > bc["t2"] else "full"
            needed, need_round = max(needed, row_f), row_r
            message = (f"{lab(row_r)} is {_js_round(row_f * 100)} % too full for the row it is worked into: it would ruffle."
                       if verdict == "will not block flat" else
                       f"Blocks flat with firm pinning: {lab(row_r)} is {_js_round(row_f * 100)} % too full for the row it is worked into.")
        elif folds:
            fr = max(folds, key=lambda r: (folds[r][0] / folds[r][1], -r))
            verdict, reason = "will not block flat", "folds"
            message = f"{lab(fr)} folds over itself even when pinned out: it would ruffle."
        elif shown["wave"][0] > w_tol and shown["wave"][0] > needed and needed <= bc["t2"]:
            # N29: a round waving in the plane has more stitches than its room; pinned, its fullness is
            # pressed out: firm pinning beyond t1, never on its own a ruffle
            wv, wvr = shown["wave"]
            needed, need_round = wv, wvr
            if edge > 1e-9 and wv > bc["t2"]:
                # (2026-12-08, follow-up to audit 1.1) the pins press a wave out at the natural size; a
                # round still waving with the edge pulled out beyond it is fullness they did not take up
                verdict, reason = "will not block flat", "ruffle"
                message = (f"{lab(wvr)} still waves in the plane with the edge pinned out {_js_round(edge * 100)} % beyond "
                           f"its natural size — its outline {_js_round(wv * 100)} % longer than its shape: it would ruffle.")
            elif wv > bc["t1"]:
                verdict, reason = "firm pinning", "full"
                message = (f"Blocks flat with firm pinning: {lab(wvr)} waves in the plane — its outline {_js_round(wv * 100)} % "
                           "longer than its shape: it has more stitches than its room, pressed out by the pins.")
            else:
                verdict, reason = "blocks flat", ""
                message = (f"Blocks flat. ({lab(wvr)} waves a little in the plane: its outline {_js_round(wv * 100)} % "
                           "longer than its shape.)")
        elif pressed and needed > bc["t1"]:
            verdict, reason = "firm pinning", "full"
            message = (f"Blocks flat with firm pinning: {lab(need_round)} is {round(needed * 100)} % too full — "
                       "pinned at its natural size, the fullness is pressed out.")
        elif needed > bc["t2"]:
            verdict = "will not block flat"
            reason = "stretch" if edge >= st else "cup"
            message = (f"The edge would have to be pinned out {round(needed * 100)} % beyond its natural size "
                       f"({lab(need_round)} is too full)." if edge >= st else
                       f"{lab(need_round)} would have to stretch {round(needed * 100)} % to lie flat: it would cup.")
        elif needed > bc["t1"]:
            verdict, reason = "firm pinning", "stretch"
            message = (f"Blocks flat with firm pinning: pin the edge out {round(needed * 100)} % ({lab(need_round)} is full)."
                       if edge >= st else f"Blocks flat with firm pinning: {lab(need_round)} stretches {round(needed * 100)} %.")
        else:
            verdict, reason = "blocks flat", ""
            message = "Blocks flat."
    # (audit 2026-12-08) the rounds the verdict could not judge, named in the message; none judged: no verdict
    not_judged, any_judged = [], False
    fit = row_fit(net.shawl) if shawl and upto_round is None else []
    for r, R in enumerate(g.rounds):
        if R["first"] < 0 or (upto_round is not None and r > upto_round):
            continue
        st = sum(1 for i in range(R["first"], min(R["last"], net.n_nodes - 1) + 1) if inc[i] and g.counts_as_stitch(i))
        if st < 2:
            continue
        v = shown["rounds"].get(r)
        if r in skip:
            not_judged.append((r, "ring"))
        elif v is None or not is_judged(v):
            not_judged.append((r, "loop length" if v is not None and v.get("long_bars", 0) > 0 else "unmeasured"))
        else:
            any_judged = True
            if r in loops_r and v.get("bars") is None:
                not_judged.append((r, "loops"))
            # partly judged (audit 2 section 6): what the chain bars cannot say
            if (v.get("bar_stretch") or 0.0) > bc["t1"] or -(v.get("bar_taut_crowd") or 0.0) > tol:
                not_judged.append((r, "taut chains"))
            if v.get("long_bars", 0) > 0:
                not_judged.append((r, "loop length"))
    why = {"ring": "worked into a ring, its stitches slide on it",
           "loops": "fans on chain loops with no chain between them, judged for stretch only",
           "unmeasured": "nothing to measure its course by",
           "taut chains": ("its chains are pulled taut: their stretch, and how close they draw its stitches, are not judged "
                           "— nominal chain lengths, no contact"),
           "loop length": ("chain loops longer than a half circle over their span: neither their length nor how close they "
                           "draw its stitches is judged — the plane cannot tell a designed arch from excess chain")}
    if not_judged:
        groups: dict[str, list[int]] = {}
        for r, w in not_judged:
            groups.setdefault(w, []).append(r)
        lst = "Not judged: " + "; ".join(f"{', '.join(lab(r) for r in rs)} ({why[w]})" for w, rs in groups.items()) + "."
        if fit:   # (7.9) a shawl's rows are judged by their length, below
            message += " Rows of groups worked into chain spaces and rows of chain loops are judged only by how long they are for their place."
        elif not any_judged:
            verdict, reason, needed, need_round = "not judged", "", 0.0, -1
            message = f"{lst} No round of this piece can be judged blocked."
        else:
            message += " " + lst
    elif not any_judged:
        verdict, reason, needed, need_round = "not judged", "", 0.0, -1
        message = "Not judged: no round of this piece can be judged blocked."
    # (7.9) a shawl's rows against their places in the drawing: four rows on end with more stitches than room, by more than t2, ruffle
    if fit and min(fit) < 1 - bc["t2"]:
        k = fit.index(min(fit))
        verdict, reason, needed, need_round = "will not block flat", "ruffle", 1 / fit[k] - 1, k + 4
        message = f"{lab(k + 4)} to {lab(k + 7)} have {round(needed * 100)} % more stitches than room: they would ruffle."
    # (2026-12-09; blockflat.ts) the sim and the stitch-count rule disagree: flagged, no verdict changed
    # (the lab's count rule reads circles only, issues F2: rows and polygons give no reading here)
    disagrees = []
    if verdict != "not judged":
        from .flatness import analyse
        judged_r = [r for r, v in shown["rounds"].items() if r not in skip and is_judged(v)
                    and (upto_round is None or r <= upto_round)]
        fl = analyse(g.pattern, net.params, config, rule="v0.4.4")
        by_r = {row["round"]: row for row in fl["rounds"]}
        read = [by_r[r] for r in judged_r if r in by_r and by_r[r]["class"] != "n/a"]
        if verdict in ("blocks flat", "firm pinning"):
            for x in read:
                if x["class"] in ("ruffle", "cup"):
                    disagrees.append({"round": x["round"], "count_class": x["class"], "e": float(x["e"])})
            if disagrees:
                say = ", ".join(f"{lab(d['round'])} as {round(abs(d['e']) * 100)} % "
                                f"{'over flat (ruffles)' if d['count_class'] == 'ruffle' else 'short of flat (cups)'}"
                                for d in disagrees)
                message += (f" The stitch-count rule reads {say}; the simulation finds room for "
                            f"{'them' if len(disagrees) > 1 else 'it'} in the plane. The two disagree — a swatch would settle it.")
        elif read and all(x["class"] == "flat" for x in read):
            x = next((y for y in read if y["round"] == need_round), read[-1])
            disagrees.append({"round": x["round"], "count_class": "flat", "e": float(x["e"])})
            message += (" The stitch-count rule reads every judged round as flat; the simulation does not find it "
                        "blocks. The two disagree — a swatch would settle it.")
    Y = shown["Y"]
    return {
        "verdict": verdict, "reason": reason, "message": message,
        "s": shown["s"] if best is not None else None, "shown_s": shown["s"],
        "not_judged": not_judged, "disagrees": disagrees,
        "stretch": shown["stretch"][0], "stretch_round": shown["stretch"][1],
        "compression": shown["compression"][0], "compression_round": shown["compression"][1],
        "rounds": shown["rounds"], "positions": Y, "stands": stands, "sewn_ends": bool(sewn), "embedding": emb, "pins": pins, "pin_nodes": list(nodes),
        "pin_targets": c + (T - c) * shown["s"],
        "solves": [(r["s"], r["compression"][0], r["stretch"][0], r["iters"], r["converged"]) for r in solves],
        "converged": shown["converged"], "seconds": time.perf_counter() - t0,
        "convergence": convergence_report(shown, solves, f_taut),
        "solve_reports": [solve_report(r, f_taut) for r in solves],
        "crossings": cross, "needed": needed, "needed_round": need_round, "natural": natural["s"],
        "wave": shown["wave"][0], "wave_round": shown["wave"][1],
        "natural_wave": nat_w[0], "natural_wave_round": nat_w[1],
    }


def solve_report(r: dict, f_taut: float) -> dict:
    """One solve's convergence: s, converged, iterations, the final largest gradient component over the
    free coordinates relative to the force scale f_taut (None from a stand-in solver), status."""
    rep = r.get("report") or {}
    g = rep.get("grad")
    return {"s": float(r["s"]), "converged": bool(r["converged"]), "iters": int(r["iters"]),
            "grad_rel": None if g is None or not f_taut > 0 else g / f_taut,
            "status": rep.get("status")}


def convergence_report(shown: dict, solves: list, f_taut: float) -> dict:
    """(2026-12-10) The blocked result's convergence report (= blockflat.ts `convergence`): the shown
    solve's success flag, its final largest gradient component relative to f_taut (k_course x chain
    stiffness x taut_strain, the pins' taut force) and its iterations; and over every solve of the
    search, how many there were and how many converged (each step's choice rests on one)."""
    sh = solve_report(shown, f_taut)
    return {"converged": sh["converged"], "grad_rel": sh["grad_rel"], "iters": sh["iters"],
            "status": sh["status"],
            "solves": len(solves), "solves_converged": sum(1 for r in solves if r["converged"])}


def arm_reach_floor(net, P, c, nodes, T) -> float:
    """N25: the arm-reach floor of the pin-out size: over the pins whose node is a stitch of a later
    round worked into a node of an arm (`on_arm` of a spine whose stem no round works on its other
    side -- not a leaf -- the pinned node not itself on that arm), the median of |tip - c| /
    |target - c|, at most 1; 0 without such pins (TypeScript `armReachFloor`)."""
    from .spine import on_arm
    # a leaf (its chain worked on the other side, N17) is fabric, not an arm
    other = {an["node"] for nd in net.graph.nodes for an in nd["into"] if "node" in an and an.get("part") == "base"}
    arms = [sp for sp in net.spines if not any(v in other for v in sp.stem)]
    if not arms:
        return 0.0
    r = []
    for k, i in enumerate(nodes):
        an = net.anchor_particles[i]
        if not an:
            continue
        a = an[0]
        # a stitch of a later round worked into the arm (a frame on the tips), not the arm's own stitch
        if not any(on_arm(sp, a) and not on_arm(sp, i) for sp in arms):
            continue
        if np.isnan(P[a][0]):
            continue
        dt = math.hypot(T[k][0] - c[0], T[k][1] - c[1])
        if dt > 0:
            r.append(math.hypot(P[a][0] - c[0], P[a][1] - c[1]) / dt)
    if not r:
        return 0.0
    r.sort()
    m = len(r) // 2
    return min(1.0, r[m] if len(r) % 2 else 0.5 * (r[m - 1] + r[m]))

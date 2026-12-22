"""Shape per region of a piece with an outline (rows + border, polygons from the centre): body
flat / curling, each side flat / waves / puckers, each corner flat / cup / ruffle (SPEC_NOTES
"Per-region shape"). `app/src/core/sim/regions.ts` (`regionShape`) is a line-by-line port; see its
header for the definitions. physics.md §5's cup/ruffle metric assumes rounds round an axis; a
blanket has none, so `simulate()` keeps that metric (with the PCA axis for row pieces) and this
report says where a bordered piece is not flat.
"""
from __future__ import annotations

import math

import numpy as np

from .params import load_sim_config

REGION_TAU = {"body": 0.1, "wave": 0.3, "pull": 0.04, "lift": 0.3, "excess": 0.02}
RECT_SIDE_LABELS = ["Top edge", "Left side", "Bottom edge", "Right side"]
RECT_CORNER_LABELS = ["Top right", "Top left", "Bottom left", "Bottom right"]


def _mean(xs) -> float:
    return float(np.mean(np.asarray(xs, dtype=float)))


def _fit_frame(ps, qx, qy, X):
    if len(ps) < 3:
        return None
    mx, my = _mean([qx[p] for p in ps]), _mean([qy[p] for p in ps])
    c = np.array([_mean([X[p, d] for p in ps]) for d in range(3)])
    sxx = sxy = syy = 0.0
    cx, cy = np.zeros(3), np.zeros(3)
    for p in ps:
        ux, uy = qx[p] - mx, qy[p] - my
        sxx += ux * ux
        sxy += ux * uy
        syy += uy * uy
        for d in range(3):
            v = X[p, d] - c[d]
            cx[d] += v * ux
            cy[d] += v * uy
    det = sxx * syy - sxy * sxy
    if not det > 1e-9 * (sxx + syy) * (sxx + syy):
        return None
    m1 = np.array([(cx[d] * syy - cy[d] * sxy) / det for d in range(3)])
    m2 = np.array([(cy[d] * sxx - cx[d] * sxy) / det for d in range(3)])
    n1 = math.sqrt(m1[0] ** 2 + m1[1] ** 2 + m1[2] ** 2)
    if not n1 > 0:
        return None
    e1 = m1 / n1
    k = m2[0] * e1[0] + m2[1] * e1[1] + m2[2] * e1[2]
    u = m2 - k * e1
    n2 = math.sqrt(u[0] ** 2 + u[1] ** 2 + u[2] ** 2)
    if not n2 > 0:
        return None
    e2 = u / n2
    nrm = np.array([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]])
    return c, (mx, my), e1, e2, nrm


def _rms(xs) -> float:
    return math.sqrt(sum(v * v for v in xs) / len(xs)) if len(xs) else 0.0


def _detrend(t, xs):
    mt, mz = _mean(t), _mean(xs)
    stt = stz = 0.0
    for q, v in enumerate(t):
        stt += (v - mt) * (v - mt)
        stz += (v - mt) * (xs[q] - mz)
    b = stz / stt if stt > 0 else 0.0
    return [v - mz - b * (t[q] - mt) for q, v in enumerate(xs)]


def region_shape(net, X, config: dict | None = None) -> dict | None:
    """Per-region shape of the relaxed positions X ([n_particles, 3]) of a network with an outline,
    or None. Returns {kind, body: {class, curl}, sides: [...], corners: [...], overall}."""
    o = net.outline
    if o is None:
        return None
    cfg = config or load_sim_config()
    tol = cfg.get("flatness", {}).get("tol", 0.1)
    X = np.asarray(X, float)
    n = net.n_nodes
    g = net.graph

    def ok(i):
        return o.has[i] == 1 and o.c[i] > 0 and math.isfinite(X[i, 0])

    def counting(i):
        nd = g.nodes[i]
        return bool(nd.get("countsAs")) or (nd.get("role") != "tch" and nd["type"] not in ("ch", "slst", "picot"))
    rounds = sorted(o.courses)
    last_r = rounds[-1] if rounds else math.inf
    prow = net.particle_round
    body = [i for i in range(n) if ok(i) and (o.region[i] == 1 if o.body is not None else prow[i] < last_r)]
    F = _fit_frame(body, o.qx, o.qy, X)
    if F is None:
        return None
    c, q0, e1, e2, nrm = F

    def z(i):
        return (X[i, 0] - c[0]) * nrm[0] + (X[i, 1] - c[1]) * nrm[1] + (X[i, 2] - c[2]) * nrm[2]

    def in_plane(i):
        d = X[i] - c
        return (d[0] * e1[0] + d[1] * e1[1] + d[2] * e1[2], d[0] * e2[0] + d[1] * e2[1] + d[2] * e2[2])
    rg = math.sqrt(_mean([(o.qx[i] - q0[0]) ** 2 + (o.qy[i] - q0[1]) ** 2 for i in body]))
    curl = _rms([z(i) for i in body]) / rg if rg > 0 else 0.0
    body_cls = "curling" if curl > REGION_TAU["body"] else "flat"
    sides, corners = [], []
    kind = "rows" if o.body is not None else "polygon"
    K = o.K
    if rounds and K >= 3:
        last = o.courses[rounds[-1]]
        outer = [i for i in last.order if ok(i)]
        wbar = _mean([o.c[i] for i in outer if o.c[i] > 0])
        B = sum(o.courses[r].h for r in rounds)

        def d3(a, b):
            return math.sqrt((X[b, 0] - X[a, 0]) ** 2 + (X[b, 1] - X[a, 1]) ** 2 + (X[b, 2] - X[a, 2]) ** 2)

        def d2(a, b):
            return math.sqrt((o.qx[b] - o.qx[a]) ** 2 + (o.qy[b] - o.qy[a]) ** 2)

        def along(ns):
            path = ref = 0.0
            for k in range(1, len(ns)):
                if ns[k] == ns[k - 1] + 1:
                    path += d3(ns[k - 1], ns[k])
                    ref += d2(ns[k - 1], ns[k])
            return path, ref
        side_z = {}
        for q in range(K):
            excess = 0.0
            for r in rounds:
                ns = [i for i in o.courses[r].order if ok(i) and counting(i) and o.region[i] == 2 and o.region_index[i] == q]
                path, ref = along(ns)
                x = path / ref - 1 if ref > 0 else 0.0
                if abs(x) > abs(excess):
                    excess = x
            sn = [i for i in outer if o.region[i] == 2 and o.region_index[i] == q]
            if len(sn) < 2:
                continue
            t = [0.0]
            for k in range(1, len(sn)):
                t.append(t[k - 1] + d2(sn[k - 1], sn[k]))
            zs = [z(i) for i in sn]
            side_z[q] = _mean(zs)
            wave = _rms(_detrend(t, zs)) / wbar
            a, b = sn[0], sn[-1]
            pa, pb = in_plane(a), in_plane(b)
            ref = d2(a, b)
            pull = 1 - math.sqrt((pa[0] - pb[0]) ** 2 + (pa[1] - pb[1]) ** 2) / ref if ref > 0 else 0.0
            if excess > REGION_TAU["excess"] and wave > REGION_TAU["wave"]:
                cls = "waves"
            elif excess < -REGION_TAU["excess"] and (pull > REGION_TAU["pull"] or wave > REGION_TAU["wave"]):
                cls = "puckers"
            else:
                cls = "flat"
            sides.append({"index": q, "label": RECT_SIDE_LABELS[q] if kind == "rows" and K == 4 else f"Side {q + 1}",
                          "class": cls, "wave": wave, "pull": pull, "excess": excess, "nodes": len(sn)})
        for q in range(K):
            E = grown = 0.0
            cn_last: list = []
            for r in rounds:
                C = o.courses[r]
                ordl = [i for i in C.order if ok(i) and counting(i)]
                idx = [k for k, i in enumerate(ordl) if o.region[i] == 3 and o.region_index[i] == q]
                if not idx:
                    continue
                m = len(ordl)
                run = [ordl[(idx[0] + m - 1) % m]] + [ordl[k] for k in idx] + [ordl[(idx[-1] + 1) % m]]
                path, ref = along(run)
                E += path - ref
                tp, tn = C.poly.t[(q + K - 1) % K], C.poly.t[q]
                cr = abs(tp[0] * tn[1] - tp[1] * tn[0])
                dt = tp[0] * tn[0] + tp[1] * tn[1]
                grown += 2 * C.h * cr / (1 + dt) if 1 + dt > 1e-12 else 0.0
                if r == rounds[-1]:
                    cn_last = [ordl[k] for k in idx]
            if not cn_last:
                continue
            per_corner = E / wbar
            tol_st = max(1.0, tol * grown / wbar)
            zs = [z(i) for i in cn_last]
            mz = _mean(zs)
            nb = [side_z[x] for x in (q, (q + K - 1) % K) if x in side_z]
            lift = abs(mz - (_mean(nb) if nb else 0.0)) / B if B > 0 else 0.0
            wave = _rms([v - mz for v in zs]) / wbar
            if per_corner < -tol_st and lift > REGION_TAU["lift"]:
                cls = "cup"
            elif per_corner > tol_st and (wave > REGION_TAU["wave"] or lift > REGION_TAU["lift"]):
                cls = "ruffle"
            else:
                cls = "flat"
            corners.append({"index": q, "label": RECT_CORNER_LABELS[q] if kind == "rows" and K == 4 else f"Corner {q + 1}",
                            "class": cls, "lift": lift, "wave": wave, "perCorner": per_corner, "nodes": len(cn_last)})
    overall = "flat" if body_cls == "flat" and all(s["class"] == "flat" for s in sides) and all(c_["class"] == "flat" for c_ in corners) else "not flat"
    return {"kind": kind, "body": {"class": body_cls, "curl": curl}, "sides": sides, "corners": corners, "overall": overall}


# ------------------------------------------------------------------------------------------
# projects (SPEC_NOTES N16): TypeScript projectReport.ts, line by line
# ------------------------------------------------------------------------------------------
JOIN_TAU = {"gap": 0.25, "wave": 0.4, "strain": 0.08}


def _detrend2(t, xs):
    """Residuals about the least-squares parabola in t (TypeScript `detrend2`)."""
    n = len(t)
    mt = _mean(t)
    u = [v - mt for v in t]
    s0, s1, s2, s3, s4 = float(n), 0.0, 0.0, 0.0, 0.0
    y0 = y1 = y2 = 0.0
    for v, z in zip(u, xs):
        s1 += v
        s2 += v * v
        s3 += v * v * v
        s4 += v * v * v * v
        y0 += z
        y1 += v * z
        y2 += v * v * z

    def det3(a):
        return (a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0])
                + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]))
    M = [[s0, s1, s2], [s1, s2, s3], [s2, s3, s4]]
    D = det3(M)
    if not abs(D) > 1e-12 * max(1.0, s4 * s0 * s2):
        m = _mean(xs)
        return [v - m for v in xs]
    y = [y0, y1, y2]

    def col(k):
        return [[(y[i] if j == k else v) for j, v in enumerate(row)] for i, row in enumerate(M)]
    c0, c1, c2 = det3(col(0)) / D, det3(col(1)) / D, det3(col(2)) / D
    return [v - c0 - c1 * uu - c2 * uu * uu for v, uu in zip(xs, u)]


def _d3(X, a, b):
    return float(np.linalg.norm(X[a] - X[b]))


def _side_corners(net, piece, side):
    pr = net.project
    pn = pr.nets[piece]
    if pn is None or pn.net.outline is None or not pn.corners or side is None or side < 1 or side > len(pn.corners):
        return None
    o = pn.net.outline
    c0, c1 = pn.corners[side - 1]["local"], pn.corners[side % len(pn.corners)]["local"]
    q0 = (_mean([o.qx[l] for l in c0]), _mean([o.qy[l] for l in c0]))
    q1 = (_mean([o.qx[l] for l in c1]), _mean([o.qy[l] for l in c1]))
    return ([int(pn.to_global[l]) for l in c0], [int(pn.to_global[l]) for l in c1]), math.hypot(q0[0] - q1[0], q0[1] - q1[1])


def _side_span(X, ends):
    a = np.array([_mean([X[i, d] for i in ends[0]]) for d in range(3)])
    b = np.array([_mean([X[i, d] for i in ends[1]]) for d in range(3)])
    return float(np.linalg.norm(a - b))


def _flat_layout(net):
    """The piece's own flat reference layout (`reference_embedding`; NaN where a node is not drawn), solved once."""
    if not hasattr(net, "_flat_layout"):
        from .embedding import reference_embedding
        net._flat_layout = reference_embedding(net).P
    return net._flat_layout


def _flat_point(net, i):
    """Where the particle i stands in its piece's own flat reference layout. A stitch the piece alone
    does not have (a slip stitch made into the neighbour) stands at the stitch made before it in its
    round (TypeScript `flatPoint`)."""
    pr, nodes = net.project, net.graph.nodes
    pn = pr.nets[int(pr.piece_of[i])]
    if pn is None:
        return None
    P = _flat_layout(pn.net)

    def local(p):
        l = pn.view["local"].get(p)
        return l if l is not None and not math.isnan(P[l][0]) else None
    l, p = local(i), i - 1
    while l is None and i < net.n_nodes and p >= 0 and nodes[p]["round"] == nodes[i]["round"]:
        l, p = local(p), p - 1
    return None if l is None else (float(P[l][0]), float(P[l][1]))


def _ref_path(net, edge):
    """Reference path along an edge's particles: their distances in the piece's own flat layout.
    Consecutive join points need not be neighbours (joined at loops they are a side apart). Two stitches
    made one after the other are a stitch width apart whatever shape the piece takes: a tube or a ball
    has no true flat layout. Widths also stand in where the layout does not draw a stitch (TypeScript
    `refPath`)."""
    pr = net.project
    L = 0.0
    for k in range(1, len(edge)):
        a, b = edge[k - 1], edge[k]
        if abs(a - b) == 1 and max(a, b) < net.n_nodes and net.graph.nodes[a]["round"] == net.graph.nodes[b]["round"]:
            L += 0.5 * (net.width[a] + net.width[b])
            continue
        pn = pr.nets[int(pr.piece_of[a])]
        o = pn.net.outline if pn is not None else None
        la = pn.view["local"].get(a) if pn is not None else None
        lb = pn.view["local"].get(b) if pn is not None else None
        if o is not None and la is not None and lb is not None and o.has[la] and o.has[lb]:
            L += math.hypot(o.qx[la] - o.qx[lb], o.qy[la] - o.qy[lb])
            continue
        p, q = _flat_point(net, a), _flat_point(net, b)
        L += math.hypot(p[0] - q[0], p[1] - q[1]) if p is not None and q is not None else 0.5 * (net.width[a] + net.width[b])
    return L


def _path(X, edge):
    return sum(_d3(X, edge[k - 1], edge[k]) for k in range(1, len(edge)))


def join_report(net, X, J) -> dict:
    """TypeScript `joinReport`."""
    pr = net.project
    wbar = _mean(net.width)
    gaps = []
    if J.seam < 0:
        for i in J.nodes:
            for s in range(net.m):
                a, b = int(net.i[s]), int(net.j[s])
                if net.kind[s] != 1 or (a != i and b != i):
                    continue
                p = b if a == i else a
                if p >= net.n_nodes or pr.piece_of[p] == pr.piece_of[i]:
                    continue
                gaps.append(max(0.0, _d3(X, i, p) - float(net.L[s])))
    else:
        base = net.params.height("slst")
        for i in J.nodes:
            A = net.anchor_particles[i]
            if len(A) >= 2:
                gaps.append(max(0.0, _d3(X, A[0], A[1]) - base))
    gap = _mean(gaps) / wbar if gaps else 0.0
    ids = []
    for P in (pr.pieces[J.a], pr.pieces[J.b]):
        if P["firstNode"] >= 0:
            ids += list(range(P["firstNode"], P["lastNode"] + 1))
    c = np.array([_mean([X[i, d] for i in ids]) for d in range(3)])
    C = np.zeros((3, 3))
    for i in ids:
        d = X[i] - c
        C += np.outer(d, d)
    vals, vecs = np.linalg.eigh(C)
    nv = vecs[:, int(np.argmin(vals))]
    res = []
    for e in (J.edge_a, J.edge_b):
        if len(e) < 3:
            continue
        t = [0.0]
        for k in range(1, len(e)):
            t.append(t[k - 1] + _d3(X, e[k - 1], e[k]))
        res += _detrend2(t, [float((X[i] - c) @ nv) for i in e])
    wave = math.sqrt(sum(v * v for v in res) / len(res)) / wbar if res else 0.0
    ca0, cb0 = _side_corners(net, J.a, J.side_a), _side_corners(net, J.b, J.side_b)
    both = ca0 is not None and cb0 is not None
    ra = ca0[1] if both else _ref_path(net, J.edge_a)
    rb = cb0[1] if both else _ref_path(net, J.edge_b)
    ma = _side_span(X, ca0[0]) if both else _path(X, J.edge_a)
    mb = _side_span(X, cb0[0]) if both else _path(X, J.edge_b)
    sa = ma / ra - 1 if ra > 0 else 0.0
    sb = mb / rb - 1 if rb > 0 else 0.0
    strain = abs(sa - sb)
    mismatch = ra / rb - 1 if rb > 0 else 0.0
    verdict = "gapes" if gap > JOIN_TAU["gap"] else "puckers" if (wave > JOIN_TAU["wave"] or strain > JOIN_TAU["strain"]) else "flat"
    return {"a": J.a, "b": J.b, "seam": J.seam, "method": J.method, "verdict": verdict, "gap": gap, "wave": wave,
            "strain": strain, "mismatch": mismatch}


def project_report(net, X, config: dict | None = None, rested=None) -> dict | None:
    """Per piece shape, per join verdict, the border's regions, overall (TypeScript `projectReport`).
    `rested` (SPEC_NOTES P12, project.rest_on_table): X laid on a table; when given, each piece's
    class is judged on it, the joins, border and assembly on the free state X."""
    from .metrics import shape_metric
    pr = getattr(net, "project", None)
    if pr is None:
        return None
    X = np.asarray(X, float)
    Xp = X if rested is None else np.asarray(rested, float)
    g = net.graph
    pieces = []
    for P in pr.pieces:
        if P["firstNode"] < 0:
            continue
        ids = [i for i in range(P["firstNode"], P["lastNode"] + 1) if not np.isnan(Xp[i, 0])]
        if not ids:
            continue
        pca = P["role"] != "piece" or any(r["kind"] == "row" for r in g.rounds[P["firstRound"]:P["lastRound"] + 1])
        m = shape_metric(Xp[ids], net.particle_round[ids], config, pca=pca)
        pieces.append({"piece": P["id"], "name": P["name"], "role": P["role"], "class": m["class"], "A": m["A"], "W": m["W"], "Rg": m["Rg"]})
    joins = [join_report(net, X, J) for J in pr.joins if all(not np.isnan(X[i, 0]) for i in J.nodes)]
    border = None
    if net.outline is not None and pr.border >= 0 and not np.isnan(X[pr.pieces[pr.border]["lastNode"], 0]):
        border = region_shape(net, X)
    alln = [i for i in range(net.n_nodes) if not np.isnan(X[i, 0])]
    asm = shape_metric(X[alln], net.particle_round[alln], config, pca=True)
    overall = "flat" if (all(p["class"] == "flat" for p in pieces) and all(j["verdict"] == "flat" for j in joins)
                         and (border is None or border["overall"] == "flat")) else "not flat"
    return {"pieces": pieces, "joins": joins, "border": border,
            "assembly": {k: asm[k] for k in ("class", "A", "W", "Rg")}, "overall": overall}

"""Multi-piece patterns ("projects", spec/project.md section 5) in the reference sim:
lab/SPEC_NOTES.md N11-N15 and P10-P11. `app/src/core/sim/project.ts` (network, assembly frame,
border layout) and `projectGrow.ts` (growth) are its line-by-line twins; both are pinned by the
reference networks `spec/fixtures/extra/projects/*.network.json`.

N11  no yarn across pieces (graph.yarn_prev / yarn_next everywhere);
N12  every piece (role "piece") gets the network of its standalone graph (graph.piece_graph), mapped
     to global ids: a motif inside a project has exactly the springs of the same motif alone;
N13  a join-as-you-go slip stitch keeps the springs of the chain it replaced; its anchor in the
     neighbour is a (two-sided) wale spring of the slip stitch's own height (chain-space rule over
     the space's own occupants); a join after a stitch of a solid side gets tension-only course
     springs to its yarn neighbours; no shear / bend spring crosses a piece boundary;
N14  seam stitches: two wale springs (the stitch's height; sewn: SEWN_FRACTION * w_sc), tension-only
     course springs along the seam's yarn with the spacing of the edge points they join;
N15  the border: N9 round the assembly's outline;
P10  a seam stitch starts at the mean of its anchors, its wale rest length above them;
P11  pieces grown alone, levelled, placed rigidly (place / joins), then everything relaxed.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

from . import graph as G
from .borders import anchor_key, corner_targets, entry_key
from .graph import Graph, turn_parity
from .outline import _tch_columns, empty_outline, locate, make_poly, outline_round

SEWN_FRACTION = 0.2
NON_COUNTING = ("ch", "slst", "picot")


def _np_mean(xs) -> float:
    return float(np.mean(np.asarray(xs, dtype=float)))


@dataclass
class Rigid:
    c: float = 1.0
    s: float = 0.0
    tx: float = 0.0
    ty: float = 0.0
    flip: bool = False
    tz: float = 0.0
    pre: tuple | None = None  # (R as 9 floats, o as 3 floats): levelling, x -> o + R (x - o)


def apply_rigid(T: Rigid, x: float, y: float) -> tuple[float, float]:
    yy = -y if T.flip else y
    return (T.c * x - T.s * yy + T.tx, T.s * x + T.c * yy + T.ty)


@dataclass
class PieceNet:
    piece: int
    view: dict
    net: object
    to_global: np.ndarray
    corners: list | None
    ref: Rigid | None = None
    #: corners that orient the piece at its `place` (P11): `corners`, or the last polygon round the
    #: outline follows when it stops below the last round (TypeScript `PieceNet.orient`)
    orient: list | None = None
    #: E6c: (first round, positions [n_nodes, 2]) of the rounds past the outline (`outer_layout`)
    outer: tuple | None = None


@dataclass
class ProjectJoin:
    a: int
    b: int
    seam: int
    method: str
    nodes: list = field(default_factory=list)
    edge_a: list = field(default_factory=list)
    edge_b: list = field(default_factory=list)
    side_a: int | None = None
    side_b: int | None = None


@dataclass
class ProjectNet:
    pieces: list
    nets: list
    join_nodes: list
    dropped: list
    seam: np.ndarray
    border: int
    piece_of: np.ndarray
    qx: np.ndarray
    qy: np.ndarray
    has_q: np.ndarray
    joins: list
    border_problem: str | None = None


# ------------------------------------------------------------------------------------------
# anchors over the whole project
# ------------------------------------------------------------------------------------------
def global_legs(gd: dict, space_particle: dict) -> list[list[int]]:
    """physics.md "Anchor -> particle" per leg over the project graph (TypeScript `globalLegs`): a
    chain space's occupants are every node of any piece anchored in it, in working order."""
    occ: dict[int, dict[int, int]] = {}
    for nd in gd["nodes"]:
        for a in nd["into"]:
            if "space" not in a:
                continue
            m = occ.setdefault(a["space"], {})
            if nd["id"] not in m:
                m[nd["id"]] = len(m) + 1
    flips = turn_parity(gd["rounds"])
    out = []
    for nd in gd["nodes"]:
        ps = []
        for a in nd["into"]:
            if "node" in a:
                ps.append(a["node"])
                continue
            sp = gd["spaces"][a["space"]]
            ord_ = occ[a["space"]]
            m, jj = len(ord_), ord_[nd["id"]]
            n = len(sp["chains"])
            if sp["kind"] == "ring" and n == 0:
                ps.append(space_particle[a["space"]])
            elif sp["kind"] == "ring":
                ps.append(sp["chains"][(jj - 1) * n // m])
            else:
                q = min(max(int(math.floor(jj * (n + 1) / (m + 1) + 0.5)), 1), n)
                ps.append(sp["chains"][n - q if flips(sp["round"], nd["round"]) else q - 1])
        out.append(ps)
    return out


def distinct(ps: list[int]) -> list[int]:
    out = []
    for p in ps:
        if p not in out:
            out.append(p)
    return out


# ------------------------------------------------------------------------------------------
# rigid fits
# ------------------------------------------------------------------------------------------
def fit_rigid(P: list, Q: list, allow_flip: bool = False) -> Rigid:
    """Least-squares rigid motion P -> Q in 2D (TypeScript `fitRigid`)."""
    def one(flip):
        Pf = [(x, -y if flip else y) for x, y in P]
        px, py = _np_mean([p[0] for p in Pf]), _np_mean([p[1] for p in Pf])
        qx, qy = _np_mean([p[0] for p in Q]), _np_mean([p[1] for p in Q])
        a = b = 0.0
        for p, q in zip(Pf, Q):
            ux, uy, vx, vy = p[0] - px, p[1] - py, q[0] - qx, q[1] - qy
            a += ux * vx + uy * vy
            b += ux * vy - uy * vx
        r = math.sqrt(a * a + b * b)
        c, s = (a / r, b / r) if r > 1e-12 else (1.0, 0.0)
        T = Rigid(c, s, qx - (c * px - s * py), qy - (s * px + c * py), flip, 0.0)
        res = 0.0
        for p, q in zip(P, Q):
            m = apply_rigid(T, p[0], p[1])
            res += (m[0] - q[0]) ** 2 + (m[1] - q[1]) ** 2
        return T, res
    A = one(False)
    if not allow_flip or len(P) < 3:
        return A[0]
    B = one(True)
    return B[0] if B[1] < 0.5 * A[1] else A[0]


def place_rigid(corners: list | None, centre, place: dict) -> Rigid:
    """P11 `place` (TypeScript `placeRigid`)."""
    target = (place["x"], -place["y"])
    if not corners or len(corners) < 3:
        return Rigid(1.0, 0.0, target[0] - centre[0], target[1] - centre[1], False, 0.0)
    n = len(corners)
    A2 = 0.0
    for k in range(n):
        a, b = corners[k], corners[(k + 1) % n]
        A2 += a[0] * b[1] - a[1] * b[0]
    flip = A2 < 0
    C = [(x, -y if flip else y) for x, y in corners]
    cx, cy = _np_mean([p[0] for p in C]), _np_mean([p[1] for p in C])
    a = b = 0.0
    for k in range(n):
        m0 = 0.5 * (C[k][0] + C[(k + 1) % n][0]) - cx
        m1 = 0.5 * (C[k][1] + C[(k + 1) % n][1]) - cy
        ln = math.sqrt(m0 * m0 + m1 * m1)
        if not ln > 0:
            continue
        th = (90 - (k * 360) / n + place.get("rot", 0)) * math.pi / 180
        v0, v1 = math.cos(th), -math.sin(th)
        a += (m0 * v0 + m1 * v1) / ln
        b += (m0 * v1 - m1 * v0) / ln
    r = math.sqrt(a * a + b * b)
    c, s = (a / r, b / r) if r > 1e-12 else (1.0, 0.0)
    return Rigid(c, s, target[0] - (c * cx - s * cy), target[1] - (s * cx + c * cy), flip, 0.0)


# ------------------------------------------------------------------------------------------
# corners of a piece
# ------------------------------------------------------------------------------------------
def _counts(nd: dict) -> bool:
    if nd.get("countsAs"):
        return True
    if nd.get("role") == "tch":
        return False
    return nd["type"] not in NON_COUNTING


def piece_corners(view: dict, net, orient: bool = False) -> list | None:
    """TypeScript `pieceCorners`: the corner groups of the last outline round, their targets, sorted
    by the target's position (corner 1 first). Each: {key, local, vertex, angle}. orient: when the
    last round is not an outline polygon round, the last polygon round the outline follows."""
    o = net.outline
    g = view["graph"]
    last = len(g["rounds"]) - 1
    if orient and o is not None and (o.courses.get(last) is None or o.courses.get(last).kind != "polygon"):
        ks = [r for r, c in o.courses.items() if c.kind == "polygon"]
        if ks:
            last = max(ks)
    course = o.courses.get(last) if o is not None else None
    if course is None or course.kind != "polygon":
        return None
    K = len(course.corners)
    out = []
    for cn in course.corners:
        nodes = cn["nodes"]
        st = set(nodes)
        inside = [sp for sp in g["spaces"] if sp["round"] == last and sp["kind"] == "chsp" and sp["chains"]
                  and all(ch in st for ch in sp["chains"]) and sp["chains"][0] != nodes[0] and sp["chains"][-1] != nodes[-1]]
        if inside:
            sp = inside[(len(inside) - 1) // 2]
            ga = view["spaces"][sp["id"]]
            key = f"s{ga['space']}" if "space" in ga else f"n{ga['node']}"
            local = list(sp["chains"])
            pos = sp["chains"][0]
        else:
            cnt = [i for i in nodes if _counts(g["nodes"][i])]
            mid = cnt[len(cnt) // 2] if cnt else nodes[len(nodes) // 2]
            key = f"n{view['nodes'][mid]}"
            local = [mid]
            pos = mid
        v = cn["vertex"]
        tp, tn = course.poly.t[(v + K - 1) % K], course.poly.t[v]
        cr = tp[0] * tn[1] - tp[1] * tn[0]
        dt = tp[0] * tn[0] + tp[1] * tn[1]
        turn = math.atan2(cr * course.poly.sgn, dt) * 180 / math.pi
        out.append((pos, {"key": key, "local": local, "vertex": tuple(course.poly.V[v]), "angle": 180 - turn}))
    out.sort(key=lambda x: x[0])
    return [c for _, c in out]


def corner_point(X, Y, ids) -> tuple[float, float]:
    return (_np_mean([X[i] for i in ids]), _np_mean([Y[i] for i in ids]))


def outer_layout(net):
    """E6c (TypeScript `outerLayout`, physics.md §7.1): a polygon piece whose outline stops below its
    last round has those rounds drawn outward from the outline, round by round in its own frame: a
    stitch whose anchors are all drawn stands its mean wale rest length out from their mean, along the
    outward normal of the outline's last polygon at the nearest point (beyond a corner: away from
    the corner); the round's other nodes evenly between the drawn ones around them (cyclic).
    Returns (first round, positions [n_nodes, 2], NaN elsewhere) or None."""
    from .network import WALE
    o, g, nl = net.outline, net.graph, net.n_nodes
    if o is None:
        return None
    ks = [r for r, c in o.courses.items() if c.kind == "polygon"]
    k = max(ks) if ks else -1
    if k < 0 or k + 1 >= len(g.rounds):
        return None
    V = [(float(v[0]), float(v[1])) for v in o.courses[k].poly.V]
    K = len(V)
    cx = sum(v[0] for v in V) / K
    cy = sum(v[1] for v in V) / K
    nrm = []
    for q in range(K):
        a, b = V[q], V[(q + 1) % K]
        nx, ny = b[1] - a[1], -(b[0] - a[0])
        ln = math.sqrt(nx * nx + ny * ny) or 1.0
        nx, ny = nx / ln, ny / ln
        if nx * (0.5 * (a[0] + b[0]) - cx) + ny * (0.5 * (a[1] + b[1]) - cy) < 0:
            nx, ny = -nx, -ny
        nrm.append((nx, ny))

    def outward(x: float, y: float):
        best, bq, bt, inside = math.inf, 0, 0.0, True
        for q in range(K):
            a, b = V[q], V[(q + 1) % K]
            if (x - a[0]) * nrm[q][0] + (y - a[1]) * nrm[q][1] > 0:
                inside = False
            ex, ey = b[0] - a[0], b[1] - a[1]
            t = min(1.0, max(0.0, ((x - a[0]) * ex + (y - a[1]) * ey) / ((ex * ex + ey * ey) or 1.0)))
            d = (x - a[0] - t * ex) ** 2 + (y - a[1] - t * ey) ** 2
            if d < best:
                best, bq, bt = d, q, t
        if not inside and (bt <= 0 or bt >= 1):
            v = V[bq if bt <= 0 else (bq + 1) % K]
            dx, dy = x - v[0], y - v[1]
            ln = math.sqrt(dx * dx + dy * dy)
            if ln > 1e-9:
                return (dx / ln, dy / ln)
        return nrm[bq]
    wale = {}
    for a, b, L, t in zip(net.i, net.j, net.L, net.kind):
        if int(t) == WALE:
            wale[(min(int(a), int(b)), max(int(a), int(b)))] = float(L)
    X = np.full((nl, 2), np.nan)
    for l in range(nl):
        if o.has[l]:
            X[l] = (o.qx[l], o.qy[l])
    for r in range(k + 1, len(g.rounds)):
        rd = g.rounds[r]
        ids = list(range(rd["first"], rd["last"] + 1)) if rd["first"] >= 0 else []
        for l in ids:
            A = [a for a in net.anchor_particles[l] if a < nl]
            if not A or any(np.isnan(X[a, 0]) for a in A):
                continue
            fx = _np_mean([float(X[a, 0]) for a in A])
            fy = _np_mean([float(X[a, 1]) for a in A])
            hw = _np_mean([wale.get((min(l, a), max(l, a)), float(net.height[l])) for a in A])
            ux, uy = outward(fx, fy)
            X[l] = (fx + hw * ux, fy + hw * uy)
        m = len(ids)
        have = [q for q, l in enumerate(ids) if not np.isnan(X[l, 0])]
        if not have:
            break
        for q in range(len(have)):
            a = have[q]
            b = have[q + 1] if q + 1 < len(have) else have[0] + m
            la, lb = ids[a], ids[b % m]
            for j in range(a + 1, b):
                t = (j - a) / (b - a)
                l = ids[j % m]
                X[l] = (X[la, 0] + t * (X[lb, 0] - X[la, 0]), X[la, 1] + t * (X[lb, 1] - X[la, 1]))
    for l in range(nl):
        if o.has[l]:
            X[l] = (np.nan, np.nan)
    return (k + 1, X)


def side_joins(pieces: list, pid: int) -> list:
    """TypeScript `sideJoins`: joined side pairs of piece pid from `piece.joins`."""
    out = []
    for Q in pieces:
        for j in Q.get("joins") or []:
            if j.get("point") is not None:
                continue
            if Q["role"] == "seam" or Q["id"] == pid:
                if j["piece"] == pid:
                    out.append((j["side"], j["to"], j["toSide"]))
                elif j["to"] == pid:
                    out.append((j["toSide"], j["piece"], j["side"]))
    return out


# ------------------------------------------------------------------------------------------
# network
# ------------------------------------------------------------------------------------------
def build_project_network(pattern: dict, params, cfg: dict, build):
    """N11-N15 (TypeScript `buildProjectNetwork`). `build` is network.build_network."""
    from .network import Network
    gd = pattern["graph"]
    g = Graph(pattern)
    pieces = gd["pieces"]
    nodes = gd["nodes"]
    n = len(nodes)
    eff = [nd.get("countsAs") or nd["type"] for nd in nodes]
    w = np.array([params.width(t) for t in eff])
    h = np.array([params.height(t) for t in eff])
    s_course = np.array([params.stiffness(nd["type"]) for nd in nodes])
    s_wale = np.array([params.stiffness(t) for t in eff])
    counting = [_counts(nd) for nd in nodes]
    tch_chain = [nd.get("role") == "tch" and not nd.get("countsAs") for nd in nodes]
    chsp = np.zeros(n, bool)
    for sp in gd["spaces"]:
        if sp["kind"] == "chsp":
            chsp[sp["chains"]] = True
    piece_of = np.zeros(n, np.int64)
    for P in pieces:
        if P["firstNode"] >= 0:
            piece_of[P["firstNode"]:P["lastNode"] + 1] = P["id"]

    def prev(i):
        return G.yarn_prev(gd, i)

    def nxt(i):
        return G.yarn_next(gd, i)
    kc, kw, ks, kb = cfg["k_course"], cfg["k_wale"], cfg["k_shear"], cfg["k_bend"]

    def Lc(a, b):
        return 0.5 * (w[a] + w[b])
    space_particle: dict[int, int] = {}
    virtual_space: dict[int, int] = {}
    prounds = [nd["round"] for nd in nodes]
    for s in gd["spaces"]:
        if not (s["kind"] == "ring" and not s["chains"]):
            continue
        p = n + len(space_particle)
        space_particle[s["id"]] = p
        virtual_space[p] = s["id"]
        prounds.append(s["round"])
    n_particles = n + len(space_particle)
    legs = global_legs(gd, space_particle)
    glob = [distinct(x) for x in legs]
    anchors: list[list[int]] = [[] for _ in range(n)]
    gen: list[tuple] = []

    def push(a, b, L, k, t, sl):
        gen.append((int(a), int(b), float(L), float(k), int(t), int(sl)))

    def piece_of_anchor(a):
        if "node" in a:
            return int(piece_of[a["node"]])
        return G.piece_of_round(gd, gd["spaces"][a["space"]]["round"])

    nets: list = [None] * len(pieces)
    join_nodes: list[int] = []
    dropped: list[int] = []
    for P in pieces:
        if P["role"] != "piece" or P["firstNode"] < 0:
            continue
        view = G.piece_view(gd, P["id"])
        net = build({"meta": pattern.get("meta", {}), "graph": view["graph"]}, params, cfg)
        to_global = np.zeros(net.n_particles, np.int64)
        for l in range(net.n_nodes):
            to_global[l] = view["nodes"][l]
        for p, s in net.virtual_space.items():
            a = view["spaces"][s]
            if "space" not in a or a["space"] not in space_particle:
                raise ValueError(f"{P['name']}: magic ring {s} has no project particle")
            to_global[p] = space_particle[a["space"]]
        for a, b, L, k, t, sl in zip(net.i, net.j, net.L, net.k, net.kind, net.slack):
            push(to_global[a], to_global[b], L, k, t, 1 if sl else 0)
        for l in range(net.n_nodes):
            anchors[view["nodes"][l]] = [int(to_global[p]) for p in net.anchor_particles[l]]
        corners = piece_corners(view, net)
        nets[P["id"]] = PieceNet(P["id"], view, net, to_global, corners,
                                 orient=corners if corners is not None else piece_corners(view, net, True),
                                 outer=outer_layout(net))
        for i in range(P["firstNode"], P["lastNode"] + 1):
            nd = nodes[i]
            other = []
            for q, a in enumerate(nd["into"]):
                if piece_of_anchor(a) == P["id"]:
                    continue
                p = legs[i][q]
                if p not in other:
                    other.append(p)
            if not other:
                continue
            join_nodes.append(i)
            if i not in view["local"]:
                dropped.append(i)
                a, b = prev(i), nxt(i)
                if a is not None:
                    push(a, i, Lc(a, i), kc * min(s_course[a], s_course[i]), 0, 1)
                if b is not None:
                    push(i, b, Lc(i, b), kc * min(s_course[i], s_course[b]), 0, 1)
            for p in other:
                push(i, p, h[i], kw * s_wale[i], 1, 0)
                if p not in anchors[i]:
                    anchors[i].append(p)

    def local_q(p):
        if p >= n:
            return None
        pn = nets[int(piece_of[p])]
        if pn is None or pn.net.outline is None:
            return None
        l = pn.view["local"].get(p)
        o = pn.net.outline
        if l is None or not o.has[l]:
            return None
        return (float(o.qx[l]), float(o.qy[l]))

    seam = np.zeros(n, np.uint8)
    w_sc = params.width("sc")
    h_slst = params.height("slst")
    for P in pieces:
        if P["role"] != "seam" or P["firstNode"] < 0:
            continue
        for i in range(P["firstNode"], P["lastNode"] + 1):
            seam[i] = 1
            anchors[i] = list(glob[i])
            nd = nodes[i]
            L = SEWN_FRACTION * w_sc if nd.get("tag") == "sewn" else h[i]
            for p in anchors[i]:
                push(i, p, L, kw * s_wale[i], 1, 0)
            # the seam stitch's base loop goes through both edges: a tension-only tie between its two
            # anchors, a slip stitch's height long (N14)
            if len(anchors[i]) >= 2 and anchors[i][0] < n and anchors[i][1] < n:
                push(anchors[i][0], anchors[i][1], h_slst, kw * s_wale[i], 1, 1)
            a = prev(i)
            if a is None:
                continue
            ds = []
            A, B = nodes[a]["into"], nd["into"]
            for q in range(min(len(A), len(B))):
                pa, pb = legs[a][q], legs[i][q]
                if pa >= n or pb >= n or piece_of[pa] != piece_of[pb]:
                    continue
                qa, qb = local_q(pa), local_q(pb)
                if qa and qb:
                    ds.append(math.sqrt((qa[0] - qb[0]) ** 2 + (qa[1] - qb[1]) ** 2))
            Ls = _np_mean(ds) if ds else Lc(a, i)
            if not Ls > 1e-6:
                Ls = Lc(a, i)
            push(a, i, Ls, kc * min(s_course[a], s_course[i]), 0, 1)

    ref = assembly_reference(gd, pieces, nets, glob, piece_of, seam, n)
    border = next((P["id"] for P in pieces if P["role"] == "border" and P["firstNode"] >= 0), -1)
    outline = None
    border_problem = None
    if border >= 0:
        B = pieces[border]
        join_set = list(join_nodes) + [i for i in range(n) if seam[i]]
        fl = cfg.get("flatness", {})
        outline, border_problem = border_outline(g, B, nets, ref, join_set, w, h, counting,
                                                 fl.get("chain_nominal", 0.85), fl.get("tol", 0.1))
        Bn = list(range(B["firstNode"], B["lastNode"] + 1))
        bg: list = []

        def bpush(a, b, L, k, t, sl):
            bg.append([int(a), int(b), float(L), float(k), int(t), int(sl)])
        for i in Bn:
            anchors[i] = list(glob[i])
        for i in Bn:
            a = prev(i)
            if a is not None:
                bpush(a, i, Lc(a, i), kc * min(s_course[a], s_course[i]), 0, 1 if (chsp[a] or chsp[i]) else 0)
        for i in Bn:
            for p in anchors[i]:
                bpush(i, p, h[i], kw * s_wale[i], 1, 0)
        for i in Bn:
            if not counting[i]:
                continue
            for a in anchors[i]:
                if a >= n or chsp[a]:
                    continue
                for nb in (prev(a), nxt(a)):
                    if nb is not None and prounds[nb] == prounds[a] and nb != i and not (tch_chain[nb] or chsp[nb]):
                        bpush(i, nb, math.hypot(h[i], Lc(a, nb)), ks * s_wale[i], 2, 0)
        for i in Bn:
            a = prev(i)
            b = None if a is None else prev(a)
            if a is None or b is None or tch_chain[b] or tch_chain[a] or tch_chain[i]:
                continue
            bpush(b, i, Lc(b, a) + Lc(a, i), kb, 3, 1 if (chsp[b] or chsp[a] or chsp[i]) else 0)
        for i in Bn:
            if not anchors[i]:
                continue
            a = anchors[i][0]
            if a >= n or not anchors[a]:
                continue
            b = anchors[a][0]
            if b >= n or b == i:
                continue
            bpush(i, b, h[i] + h[a], kb, 4, 0)
        if outline is not None:
            _apply_border_outline(outline, prounds, counting, chsp, Lc, bg)
        for row in bg:
            push(*row)

    best: dict = {}
    for idx, (a, b, L, k, t, sl) in enumerate(gen):
        if a == b:
            continue
        key = (min(a, b), max(a, b))
        cur = best.get(key)
        if cur is None or k > gen[cur][3]:
            best[key] = idx
    keep = sorted(best.values())
    arr = [gen[x] for x in keep]
    project = ProjectNet(pieces=pieces, nets=nets, join_nodes=join_nodes, dropped=dropped, seam=seam, border=border,
                         piece_of=piece_of, qx=ref["qx"], qy=ref["qy"], has_q=ref["has"],
                         joins=project_joins(gd, pieces, glob, piece_of, seam, join_nodes), border_problem=border_problem)
    net = Network(
        n_nodes=n, n_particles=n_particles,
        i=np.array([min(a[0], a[1]) for a in arr], dtype=np.int64), j=np.array([max(a[0], a[1]) for a in arr], dtype=np.int64),
        L=np.array([a[2] for a in arr], dtype=float), k=np.array([a[3] for a in arr], dtype=float),
        kind=np.array([a[4] for a in arr], dtype=np.int64), particle_round=np.array(prounds, dtype=np.int64),
        virtual_space=virtual_space, space_particle=space_particle, anchor_particles=anchors, width=w, height=h,
        graph=g, params=params, slack=np.array([bool(a[5]) for a in arr], dtype=bool), spines=[], pointed_loops=[],
        outline=outline)
    net.project = project
    return net


def _apply_border_outline(o, rounds, counting, chsp, Lc, bg: list) -> None:
    """TypeScript `applyBorderOutline`: applyOutline's rules on the border's springs."""
    n = len(counting)

    def has(p):
        return p < n and o.has[p] == 1

    def dist(a, b):
        return math.sqrt((o.qx[a] - o.qx[b]) ** 2 + (o.qy[a] - o.qy[b]) ** 2)
    for row in bg:
        a, b, L, k, t, sl = row
        if t in (1, 2, 4):
            if counting[a] and has(a) and has(b) and not o.col_scale[b] > 0:
                row[2] = dist(a, b)
            continue
        lo, hi = min(a, b), max(a, b)
        if t == 0 and (o.col_scale[lo] > 0 or o.col_scale[hi] > 0):
            row[2] = Lc(lo, hi) * (o.col_scale[lo] if o.col_scale[lo] > 0 else o.col_scale[hi])
            continue
        if not has(lo) or not has(hi):
            continue
        if rounds[lo] != rounds[hi]:
            if counting[lo] and counting[hi]:
                row[2] = dist(lo, hi)
            continue
        if o.round_kind[rounds[lo]] != "border" or sl:
            continue
        crs = o.courses.get(rounds[lo])
        if crs is None:
            continue
        poly = crs.poly
        Sa, Sb = o.S[lo], o.S[hi]
        if not (math.isfinite(Sa) and math.isfinite(Sb)):
            continue
        path = Sb - Sa
        path -= poly.P * math.floor(path / poly.P + 0.5)
        path = abs(path)
        if path < 1e-9:
            continue
        arc = 0.0
        for q in range(lo, hi):
            arc += 0.5 * (Lc(q, q) * o.lam[q] + Lc(q + 1, q + 1) * o.lam[q + 1])
        row[2] = dist(lo, hi) * arc / path


# ------------------------------------------------------------------------------------------
# the assembly frame
# ------------------------------------------------------------------------------------------
def assembly_reference(gd: dict, pieces: list, nets: list, glob: list, piece_of, seam, n: int) -> dict:
    """TypeScript `assemblyReference`."""
    ref = {"qx": np.full(n, np.nan), "qy": np.full(n, np.nan), "has": np.zeros(n, np.uint8), "c": np.zeros(n)}

    def local(p):
        pn = nets[int(piece_of[p])]
        if pn is None or pn.net.outline is None:
            return None
        o = pn.net.outline
        l = pn.view["local"].get(p)
        if l is None:
            return None
        if o.has[l]:
            return (float(o.qx[l]), float(o.qy[l]))
        if pn.outer is not None and not np.isnan(pn.outer[1][l, 0]):
            return (float(pn.outer[1][l, 0]), float(pn.outer[1][l, 1]))
        return None
    done: set[int] = set()
    for P in pieces:
        pn = nets[P["id"]]
        if pn is None or pn.net.outline is None:
            continue
        A: list = []
        B: list = []

        def pair(mine, theirs):
            if theirs >= n or int(piece_of[theirs]) not in done or not ref["has"][theirs]:
                return
            q = local(mine)
            if q:
                A.append(q)
                B.append((float(ref["qx"][theirs]), float(ref["qy"][theirs])))
        for side, other, other_side in side_joins(pieces, P["id"]):
            qn = nets[other] if 0 <= other < len(nets) else None
            if other not in done or qn is None or qn.ref is None or not pn.corners or not qn.corners:
                continue
            na, nb = len(pn.corners), len(qn.corners)
            if side < 1 or side > na or other_side < 1 or other_side > nb:
                continue
            a0, a1 = pn.corners[side - 1]["vertex"], pn.corners[side % na]["vertex"]
            b0, b1 = qn.corners[other_side - 1]["vertex"], qn.corners[other_side % nb]["vertex"]
            A += [a0, a1]
            B += [apply_rigid(qn.ref, b1[0], b1[1]), apply_rigid(qn.ref, b0[0], b0[1])]
        if len(A) < 2:
            for i in range(P["firstNode"], P["lastNode"] + 1):
                own = i if i in pn.view["local"] else (G.yarn_prev(gd, i) if G.yarn_prev(gd, i) is not None else i)
                for p in glob[i]:
                    if p < n and piece_of[p] != P["id"]:
                        pair(own, p)
            for i in range(n):
                if not seam[i] or len(glob[i]) < 2:
                    continue
                a, b = glob[i][0], glob[i][1]
                if piece_of[a] == P["id"] and piece_of[b] != P["id"]:
                    pair(a, b)
                elif piece_of[b] == P["id"] and piece_of[a] != P["id"]:
                    pair(b, a)
        o = pn.net.outline
        pts = [(float(o.qx[l]), float(o.qy[l])) for l in range(pn.net.n_nodes) if o.has[l]]
        if len(A) >= 2:
            T = fit_rigid(A, B, False)
        elif P.get("place"):
            cs = pn.orient if pn.orient is not None else pn.corners
            C = [corner_point(o.qx, o.qy, c["local"]) for c in cs] if cs else None
            T = place_rigid(C, (_np_mean([p[0] for p in pts]), _np_mean([p[1] for p in pts])), P["place"])
        elif not done:
            T = Rigid()
        else:
            hs = [i for i in range(n) if ref["has"][i]]
            xmax = max(float(ref["qx"][i]) for i in hs)
            ymid = sum(float(ref["qy"][i]) for i in hs) / len(hs) if hs else 0.0
            xmin = min(p[0] for p in pts)
            yc = _np_mean([p[1] for p in pts])
            T = Rigid(1.0, 0.0, xmax - xmin + 20, ymid - yc, False, 0.0)
        pn.ref = T
        X = pn.outer[1] if pn.outer is not None else None
        for l in range(pn.net.n_nodes):
            if o.has[l]:
                q = (float(o.qx[l]), float(o.qy[l]))
            elif X is not None and not np.isnan(X[l, 0]):
                q = (float(X[l, 0]), float(X[l, 1]))
            else:
                continue
            gid = pn.view["nodes"][l]
            x, y = apply_rigid(T, q[0], q[1])
            ref["qx"][gid], ref["qy"][gid], ref["has"][gid], ref["c"][gid] = x, y, 1, o.c[l]
        done.add(P["id"])
    for i in range(n):
        if not seam[i]:
            continue
        ps = [p for p in glob[i] if p < n and ref["has"][p]]
        if len(ps) < 2:
            continue
        ref["qx"][i] = _np_mean([ref["qx"][p] for p in ps])
        ref["qy"][i] = _np_mean([ref["qy"][p] for p in ps])
        ref["has"][i] = 1
    return ref


# ------------------------------------------------------------------------------------------
# the border's layout (N15)
# ------------------------------------------------------------------------------------------
def _anchor_of_key(k: str) -> dict:
    return {"space": int(k[1:])} if k.startswith("s") else {"node": int(k[1:].split(":")[0])}


def border_outline(g: Graph, B: dict, nets: list, ref: dict, join_set: list, w, h, counting, chain_nominal: float, tol: float):
    """TypeScript `borderOutline`. Returns (outline or None, problem or None)."""
    gd = g.pattern["graph"]
    n = g.n
    out = empty_outline(n, len(g.rounds))
    for i in range(n):
        if ref["has"][i]:
            out.qx[i], out.qy[i], out.has[i], out.c[i], out.region[i] = ref["qx"][i], ref["qy"][i], 1, ref["c"][i], 1

    def bset(i):
        return B["firstNode"] <= i <= B["lastNode"]
    for i in range(B["firstNode"], B["lastNode"] + 1):
        out.has[i], out.qx[i], out.qy[i], out.region[i] = 0, np.nan, np.nan, 0
        nd = g.nodes[i]
        if counting[i]:
            out.c[i] = w[i]
        else:
            sp = next((s for s in g.spaces if s["kind"] == "chsp" and s["round"] == nd["round"] and i in s["chains"]), None)
            out.c[i] = chain_nominal * w[i] if sp is not None else 0.0
    cs = []
    for pn in nets:
        if pn is None or pn.ref is None or not pn.corners:
            continue
        for c in pn.corners:
            if c["vertex"] is not None:
                cs.append({"piece": pn.piece, "key": c["key"], "V": apply_rigid(pn.ref, c["vertex"][0], c["vertex"][1]), "angle": c["angle"]})
    if not cs:
        return None, "the pieces have no polygon outline"
    wch = [float(w[i]) for i in range(n) if g.nodes[i]["type"] == "ch"]
    tolc = 2 * (_np_mean(wch) if wch else 4.0)
    clusters: list[list] = []
    for c in cs:
        hit = next((cl for cl in clusters if math.hypot(cl[0]["V"][0] - c["V"][0], cl[0]["V"][1] - c["V"][1]) <= tolc), None)
        if hit is not None:
            hit.append(c)
        else:
            clusters.append([c])
    r1 = B["firstRound"]
    R1 = g.rounds[r1]
    ids1 = list(range(R1["first"], R1["last"] + 1)) if R1["first"] >= 0 else []
    verts = []
    for cl in clusters:
        angle = sum(c["angle"] for c in cl)
        if angle >= 359 or 179 <= angle <= 181:
            continue
        cand: list[str] = []
        for c in cl:
            if c["key"] not in cand:
                cand.append(c["key"])
        for j in join_set:
            if any(anchor_key(a) in cand for a in g.nodes[j]["into"]) and f"n{j}" not in cand:
                cand.append(f"n{j}")
        best_key, best_n, best_at = "", 0, math.inf
        for k in cand:
            hits = [i for i in ids1 if any(anchor_key(a) == k for a in g.nodes[i]["into"])]
            if len(hits) > best_n or (len(hits) == best_n and hits and hits[0] < best_at):
                best_key, best_n, best_at = k, len(hits), hits[0]
        if not best_n:
            return None, "the border's first round does not work into a corner of the assembly"
        verts.append({"at": best_at, "key": best_key,
                      "V": (_np_mean([c["V"][0] for c in cl]), _np_mean([c["V"][1] for c in cl])), "angle": angle})
    if len(verts) < 3:
        return None, "the assembly's outline has fewer than three corners"
    verts.sort(key=lambda v: v["at"])
    O0 = make_poly([v["V"] for v in verts])
    K = len(verts)
    shares: dict = {}

    def share_of(i):
        if not out.has[i]:
            return
        S = locate(O0, (out.qx[i], out.qy[i]))
        c = out.c[i] if out.c[i] > 0 else w[i]
        shares[i] = (S - 0.5 * c, S + 0.5 * c)
    for v in verts:
        if v["key"].startswith("s"):
            for ch in g.spaces[int(v["key"][1:])]["chains"]:
                share_of(ch)
        else:
            share_of(int(v["key"][1:]))

    def hbar(r):
        R = g.rounds[r]
        st = [h[i] for i in range(R["first"], R["last"] + 1) if counting[i]] if R["first"] >= 0 else []
        return _np_mean(st) if st else 0.0
    acc: dict = {}
    keys = [v["key"] for v in verts]
    prev_poly, sh = O0, shares
    for r in range(r1, B["lastRound"] + 1):
        if r > r1:
            lst = corner_targets(gd["nodes"], gd["spaces"], r - 1, g.rounds[r - 1], [_anchor_of_key(k) for k in keys])
            if g.rounds[r].get("turned") or g.rounds[r].get("reversed"):   # crab stitch walks it backwards too
                lst = lst[::-1]
            keys = [entry_key(e) for e in lst if e.get("corner")]
        res = outline_round(g, out, r, "border", keys, prev_poly, sh, K, h, hbar(r), tol, acc)
        if res is None:
            break
        prev_poly, sh = res
    if not out.courses:
        return None, "the border's corners do not match the assembly's outline"
    out.K = K
    _tch_columns(g, out, w, h, (lambda i: G.yarn_prev(gd, i), lambda i: G.yarn_next(gd, i), bset))
    return out, None


# ------------------------------------------------------------------------------------------
# joined side pairs
# ------------------------------------------------------------------------------------------
def project_joins(gd: dict, pieces: list, glob: list, piece_of, seam, join_nodes: list) -> list:
    """TypeScript `projectJoins`."""
    out: list[ProjectJoin] = []
    n = len(gd["nodes"])

    def find(a, b, s):
        return next((J for J in out if J.a == a and J.b == b and J.seam == s), None)
    for i in join_nodes:
        own = int(piece_of[i])
        for p in glob[i]:
            if p >= n or piece_of[p] == own:
                continue
            a, b = min(own, int(piece_of[p])), max(own, int(piece_of[p]))
            J = find(a, b, -1)
            if J is None:
                pj = next((x for x in (pieces[own].get("joins") or []) if x["to"] == piece_of[p]), None)
                J = ProjectJoin(a, b, -1, pj["method"] if pj else "as you go")
                if pj:
                    if own == a:
                        J.side_a, J.side_b = pj["side"], pj["toSide"]
                    else:
                        J.side_a, J.side_b = pj["toSide"], pj["side"]
                out.append(J)
            if i not in J.nodes:
                J.nodes.append(i)
            mine, theirs = (J.edge_a, J.edge_b) if own == a else (J.edge_b, J.edge_a)
            if i not in mine:
                mine.append(i)
            if p not in theirs:
                theirs.append(p)
    for P in pieces:
        if P["role"] != "seam" or P["firstNode"] < 0:
            continue
        pj = (P.get("joins") or [None])[0]
        J = None
        for i in range(P["firstNode"], P["lastNode"] + 1):
            if not seam[i] or len(glob[i]) < 2:
                continue
            x, y = glob[i][0], glob[i][1]
            px, py = int(piece_of[x]), int(piece_of[y])
            if J is None:
                J = ProjectJoin(min(px, py), max(px, py), P["id"], pj["method"] if pj else "sc seam")
                if pj:
                    if pj["piece"] == J.a:
                        J.side_a, J.side_b = pj["side"], pj["toSide"]
                    else:
                        J.side_a, J.side_b = pj["toSide"], pj["side"]
                out.append(J)
            J.nodes.append(i)
            ea, eb = (x, y) if px == J.a else (y, x)
            if ea not in J.edge_a:
                J.edge_a.append(ea)
            if eb not in J.edge_b:
                J.edge_b.append(eb)
    return out


# ------------------------------------------------------------------------------------------
# growth (P10-P11): TypeScript projectGrow.ts
# ------------------------------------------------------------------------------------------
def _eig_least(C) -> np.ndarray:
    """Least-variance eigenvector of a symmetric 3x3 matrix (sign free)."""
    vals, vecs = np.linalg.eigh(np.asarray(C, float))
    return vecs[:, int(np.argmin(vals))]


def level_of(Y: np.ndarray, n_nodes: int) -> tuple:
    """TypeScript `levelOf`: rotation taking the piece's least-variance direction (n_z >= 0) to +z,
    about the centroid of its node particles. Returns (R [9], o [3])."""
    ids = [i for i in range(n_nodes) if not np.isnan(Y[i, 0])]
    o = [_np_mean([Y[i, d] for i in ids]) for d in range(3)]
    C = np.zeros((3, 3))
    for i in ids:
        d = Y[i] - np.array(o)
        C += np.outer(d, d)
    nv = _eig_least(C)
    if nv[2] < 0:
        nv = -nv
    v = (float(nv[1]), float(-nv[0]), 0.0)
    s2 = v[0] * v[0] + v[1] * v[1]
    c = float(nv[2])
    if not s2 > 1e-24:
        return ([1.0, 0, 0, 0, 1.0, 0, 0, 0, 1.0], o)
    f = (1 - c) / s2
    R = [1 - f * v[1] * v[1], f * v[0] * v[1], v[1],
         f * v[0] * v[1], 1 - f * v[0] * v[0], -v[0],
         -v[1], v[0], 1 - f * s2]
    return (R, o)


def levelled(Y: np.ndarray, pre: tuple) -> np.ndarray:
    R, o = pre
    M = np.array(R, float).reshape(3, 3)
    out = np.full_like(Y, np.nan)
    ok = ~np.isnan(Y[:, 0])
    out[ok] = np.array(o) + (Y[ok] - np.array(o)) @ M.T
    return out


def piece_transform(net, pn: PieceNet, Y0: np.ndarray, X: np.ndarray) -> Rigid:
    """TypeScript `pieceTransform` (P11)."""
    pre = level_of(Y0, pn.net.n_nodes)
    Y = levelled(Y0, pre)
    T = _plane_transform(net, pn, Y, X)
    T.pre = pre
    return T


def _plane_transform(net, pn: PieceNet, Y: np.ndarray, X: np.ndarray) -> Rigid:
    pr = net.project
    P = pr.pieces[pn.piece]
    nl = pn.net.n_nodes
    gd = net.graph.pattern["graph"]
    ids = [l for l in range(nl) if not np.isnan(Y[l, 0])]

    def z_of(flip):
        return _np_mean([(-Y[l, 2] if flip else Y[l, 2]) for l in ids])
    A, B, za, zb = [], [], [], []

    def pair(mine, theirs):
        l = pn.view["local"].get(mine)
        if l is None or np.isnan(Y[l, 0]) or np.isnan(X[theirs, 0]):
            return
        A.append((float(Y[l, 0]), float(Y[l, 1])))
        B.append((float(X[theirs, 0]), float(X[theirs, 1])))
        za.append(float(Y[l, 2]))
        zb.append(float(X[theirs, 2]))
    for i in pr.join_nodes:
        if pr.piece_of[i] != P["id"]:
            continue
        if i in pn.view["local"]:
            own = i
        else:
            own = G.yarn_prev(gd, i)
            if own is None:
                own = G.yarn_next(gd, i)
            if own is None:
                own = i
        for p in net.anchor_particles[i]:
            if p < net.n_nodes and pr.piece_of[p] != P["id"]:
                pair(own, p)
    for i in range(net.n_nodes):
        if not pr.seam[i] or len(net.anchor_particles[i]) < 2:
            continue
        a, b = net.anchor_particles[i][0], net.anchor_particles[i][1]
        if pr.piece_of[a] == P["id"] and pr.piece_of[b] != P["id"]:
            pair(a, b)
        elif pr.piece_of[b] == P["id"] and pr.piece_of[a] != P["id"]:
            pair(b, a)
    if P.get("place"):
        # place: orientation and position; the position corrected by the joins into placed pieces
        cs = pn.orient if pn.orient is not None else pn.corners
        C = [corner_point(Y[:, 0], Y[:, 1], c["local"]) for c in cs] if cs else None
        T = place_rigid(C, (_np_mean([Y[l, 0] for l in ids]), _np_mean([Y[l, 1] for l in ids])), P["place"])
        if not A:
            T.tz = -z_of(T.flip)
            return T
        M = [apply_rigid(T, a[0], a[1]) for a in A]
        T.tx += _np_mean([b[0] - m[0] for b, m in zip(B, M)])
        T.ty += _np_mean([b[1] - m[1] for b, m in zip(B, M)])
        T.tz = _np_mean(zb) - _np_mean([(-z if T.flip else z) for z in za])
        return T
    if len(A) >= 2:
        T = fit_rigid(A, B, True)
        T.tz = _np_mean(zb) - _np_mean([(-z if T.flip else z) for z in za])
        return T
    if len(A) == 1:
        return Rigid(1.0, 0.0, B[0][0] - A[0][0], B[0][1] - A[0][1], False, zb[0] - za[0])
    placed = [p for p in range(net.n_nodes) if not np.isnan(X[p, 0])]
    if not placed:
        return Rigid()
    xmax = max(float(X[p, 0]) for p in placed)
    ysum = sum(float(X[p, 1]) for p in placed)
    xmin = min(float(Y[l, 0]) for l in ids)
    wbar = _np_mean(net.width)
    return Rigid(1.0, 0.0, xmax - xmin + 2 * wbar, ysum / len(placed) - _np_mean([Y[l, 1] for l in ids]), False, -z_of(False))


def place_piece(net, pn: PieceNet, Y0: np.ndarray, X: np.ndarray, T: Rigid) -> list[int]:
    """TypeScript `placePiece`: write a piece grown alone into X (in place)."""
    Y = levelled(Y0, T.pre) if T.pre is not None else Y0
    out = []
    for p in range(pn.net.n_particles):
        if np.isnan(Y[p, 0]):
            continue
        q = int(pn.to_global[p])
        x, y = apply_rigid(T, float(Y[p, 0]), float(Y[p, 1]))
        X[q] = (x, y, (-Y[p, 2] if T.flip else Y[p, 2]) + T.tz)
        out.append(q)
    pr = net.project
    gd = net.graph.pattern["graph"]
    for i in pr.dropped:
        if pr.piece_of[i] != pn.piece:
            continue
        b = G.yarn_prev(gd, i)
        if b is None:
            b = G.yarn_next(gd, i)
        if b is None or np.isnan(X[b, 0]):
            continue
        X[i] = X[b] + np.array([0.0, 0.0, float(net.height[i])])
        out.append(i)
    return sorted(out)


def _structure_key(gd: dict) -> str:
    import json
    return json.dumps([[[n["type"], n["round"], n.get("role", ""), n.get("countsAs", ""), n["into"]] for n in gd["nodes"]],
                       [[s["kind"], s["round"], s["chains"]] for s in gd["spaces"]],
                       [[r["kind"], r["first"], r["last"], bool(r.get("turned")), bool(r.get("reversed"))] for r in gd["rounds"]],
                       gd.get("shape")], sort_keys=True)


def grow_piece_alone(pn: PieceNet, cfg: dict, gtol_round: float, cache: dict):
    """The piece grown alone, rounds only (no final pass); cached per structure. Returns (Y, snapshots)."""
    from .sim import _Placer, _relax_placed
    key = _structure_key(pn.view["graph"])
    if key in cache:
        return cache[key]
    net = pn.net
    pl = _Placer(net, cfg)
    snaps = []
    for r in range(len(net.graph.rounds)):
        pl.place_round(r)
        mask = pl.placed_mask()
        Xr, _, _, _ = _relax_placed(net, pl.X, mask, gtol_round)
        pl.X[mask] = Xr[mask]
        snaps.append(pl.X.copy())
    cache[key] = (pl.X.copy(), snaps)
    return cache[key]


def simulate_project(net, cfg: dict, gtol_round: float = 1e-6, gtol_final: float = 1e-8, upto_round: int | None = None,
                     trace: dict | None = None):
    """P10-P11 (TypeScript `ProjectGrower`): returns (X, energy, converged, snapshots, iterations).
    `trace` (optional dict) receives {piece: (before, local Y, T, after)} per piece and
    {round: (before, after)} per seam / border round, for the reference placement records."""
    from .sim import _Placer, _relax_placed
    pr = net.project
    R = len(net.graph.rounds)
    last = R - 1 if upto_round is None else min(upto_round, R - 1)
    pl = _Placer(net, cfg)
    snaps: list = []
    cache: dict = {}
    iters = 0
    E = 0.0
    for P in pr.pieces:
        if len(snaps) > last:
            break
        pn = pr.nets[P["id"]]
        if pn is not None:
            Y, local_snaps = grow_piece_alone(pn, cfg, gtol_round, cache)
            before = pl.X.copy()
            T = piece_transform(net, pn, Y, pl.X)
            placed = place_piece(net, pn, Y, pl.X, T)
            if trace is not None:
                trace.setdefault("pieces", {})[P["id"]] = (before, Y, T, {q: pl.X[q].copy() for q in placed})
            mask = pl.placed_mask()
            Xr, E, ok, it = _relax_placed(net, pl.X, mask, gtol_round)
            iters += it
            pl.X[mask] = Xr[mask]
            nr = P["lastRound"] - P["firstRound"] + 1
            for k in range(nr - 1):
                S = before.copy()
                if k < len(local_snaps):
                    place_piece(net, pn, local_snaps[k], S, T)
                snaps.append(S)
            snaps.append(pl.X.copy())
        else:
            for r in range(P["firstRound"], P["lastRound"] + 1):
                if len(snaps) > last:
                    break
                before = pl.X.copy()
                new = pl.place_round(r)
                if trace is not None:
                    trace.setdefault("rounds", {})[r] = (before, {q: pl.X[q].copy() for q in new})
                mask = pl.placed_mask()
                Xr, E, ok, it = _relax_placed(net, pl.X, mask, gtol_round)
                iters += it
                pl.X[mask] = Xr[mask]
                snaps.append(pl.X.copy())
    mask = pl.placed_mask()
    Xr, E, ok, it = _relax_placed(net, pl.X, mask, gtol_final)
    iters += it
    pl.X[mask] = Xr[mask]
    return pl.X, E, ok, snaps, iters


# ---------------------------------------------------------------------------------------------
# P12 -- an assembled project resting on a table (TypeScript core/sim/rest.ts `restOnTable`)
# ---------------------------------------------------------------------------------------------
#: weight per particle (spring-force units) and the table's one-sided stiffness (app core/sim/table.ts)
TABLE_GRAVITY = 0.002
TABLE_STIFFNESS = 2.0


def rest_on_table(net, X: np.ndarray, gtol: float = 1e-8, maxiter: int = 50000) -> np.ndarray:
    """The relaxed assembly X laid on a table and relaxed again (SPEC_NOTES P12): levelled (its
    nodes' least-variance direction to +z), the table plane at its lowest particle, a weak uniform
    weight f per particle (energy f z) and the one-sided penalty 1/2 k_t min(0, z)^2 added to the
    springs. Zero-energy hinge modes about the joins lie down; real cups and ruffles stay."""
    from scipy.optimize import minimize
    from .sim import energy_and_grad
    Y = levelled(X, level_of(X, net.n_nodes))
    ok = ~np.isnan(Y[:, 0])
    if not ok.any():
        return X.copy()
    Y[ok, 2] -= float(np.min(Y[ok, 2]))
    idx = np.nonzero(ok)[0]
    remap = -np.ones(net.n_particles, dtype=np.int64)
    remap[idx] = np.arange(len(idx))
    both = ok[net.i] & ok[net.j]
    I, J = remap[net.i[both]], remap[net.j[both]]
    L, k = net.L[both], net.k[both]
    kL = k / L
    slack = net.slack[both]
    m = len(idx)

    def fun(x):
        E, g = energy_and_grad(x, I, J, L, kL, m, slack)
        z = x[2::3]
        E += TABLE_GRAVITY * float(np.sum(z))
        gz = np.full(m, TABLE_GRAVITY)
        below = z < 0
        E += 0.5 * TABLE_STIFFNESS * float(np.sum(z[below] ** 2))
        gz[below] += TABLE_STIFFNESS * z[below]
        g = g.copy()
        g[2::3] += gz
        return E, g
    res = minimize(fun, Y[idx].ravel(), jac=True, method="L-BFGS-B",
                   options={"maxiter": maxiter, "maxcor": 20, "gtol": gtol, "ftol": 1e-15, "maxfun": maxiter * 2})
    out = Y.copy()
    out[idx] = res.x.reshape(-1, 3)
    return out

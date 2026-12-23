"""Planar reference layouts for pieces with corners (SPEC_NOTES.md N8-N10, P9): rows, the border
rounds worked around them (notation.md 3.9), and polygons worked from the centre with their
increases at the corners. `app/src/core/sim/outline.ts` is a line-by-line port of this module; see
its header (and SPEC_NOTES) for the rules. Only pieces with rows, `part` anchors or a run of polygon
rounds get a layout: every canonical fixture, snowflake and corpus doily has none (`build_outline`
returns None), so their networks are unchanged.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

from .borders import anchor_key, border_lists, entry_key
from .graph import Graph, is_project
from .spine import c2c_positions, c2c_tiles

POLY_MIN_RUN = 2
#: N8d: a fan of this many stitches or more in one stitch of a piece's last row is a rounded scallop
EDGE_FAN = 5


def _mod(x: float, P: float) -> float:
    return x - P * math.floor(x / P)


def _wrapc(x: float, P: float) -> float:
    return x - P * math.floor(x / P + 0.5)


@dataclass
class Poly:
    V: list
    L: list
    cum: list
    P: float
    t: list
    n: list
    sgn: int = 1  # orientation: +1 counter-clockwise (positive area), -1 clockwise


def make_poly(V: list) -> Poly:
    K = len(V)
    A2 = 0.0
    for j in range(K):
        a, b = V[j], V[(j + 1) % K]
        A2 += a[0] * b[1] - a[1] * b[0]
    L, cum, t, nn = [], [], [], []
    s = 0.0
    for j in range(K):
        a, b = V[j], V[(j + 1) % K]
        dx, dy = b[0] - a[0], b[1] - a[1]
        ln = math.sqrt(dx * dx + dy * dy)
        L.append(ln)
        cum.append(s)
        s += ln
        tj = (dx / ln, dy / ln) if ln > 0 else (1.0, 0.0)
        t.append(tj)
        nn.append((tj[1], -tj[0]) if A2 > 0 else (-tj[1], tj[0]))
    return Poly(V, L, cum, s, t, nn, 1 if A2 > 0 else -1)


def _norm(poly: Poly, S: float) -> float:
    s = _mod(S, poly.P)
    if not s < poly.P:
        s = 0.0
    if s < 0:
        s = 0.0
    return s


def _edge_at(poly: Poly, S: float) -> int:
    s = _norm(poly, S)
    j = len(poly.V) - 1
    for q in range(len(poly.V)):
        if s < poly.cum[q] + poly.L[q]:
            j = q
            break
    return j


def point_at(poly: Poly, S: float) -> tuple[float, float]:
    s = _norm(poly, S)
    j = _edge_at(poly, s)
    u = min(max(s - poly.cum[j], 0.0), poly.L[j])
    return (poly.V[j][0] + poly.t[j][0] * u, poly.V[j][1] + poly.t[j][1] * u)


def _normal_at(poly: Poly, S: float):
    return poly.n[_edge_at(poly, S)]


def locate(poly: Poly, p) -> float:
    best, S = math.inf, 0.0
    for j in range(len(poly.V)):
        v = poly.V[j]
        u = (p[0] - v[0]) * poly.t[j][0] + (p[1] - v[1]) * poly.t[j][1]
        u = min(max(u, 0.0), poly.L[j])
        d = math.sqrt((p[0] - v[0] - poly.t[j][0] * u) ** 2 + (p[1] - v[1] - poly.t[j][1] * u) ** 2)
        if d < best - 1e-12:
            best, S = d, poly.cum[j] + u
    return S


def _extensions(poly: Poly, h: float) -> list:
    """Corner extension h tan(theta/2) per vertex; negative at an inward (reflex) vertex of an
    assembly's outline (SPEC_NOTES N15). Convex polygons: unchanged."""
    K = len(poly.V)
    e = []
    for j in range(K):
        a, b = poly.t[(j + K - 1) % K], poly.t[j]
        c0 = a[0] * b[1] - a[1] * b[0]
        cr = -abs(c0) if c0 * poly.sgn < 0 else abs(c0)
        dt = a[0] * b[0] + a[1] * b[1]
        e.append(h * cr / (1 + dt) if 1 + dt > 1e-12 else 0.0)
    return e


def offset_poly(poly: Poly, h: float):
    K = len(poly.V)
    V = []
    for j in range(K):
        a, b = poly.n[(j + K - 1) % K], poly.n[j]
        d = 1 + a[0] * b[0] + a[1] * b[1]
        V.append((poly.V[j][0] + h * (a[0] + b[0]) / d, poly.V[j][1] + h * (a[1] + b[1]) / d))
    return make_poly(V), _extensions(poly, h)


def _project(old: Poly, neu: Poly, e: list, S: float, end: bool) -> float:
    K = len(old.V)
    s = _norm(old, S)
    j = _edge_at(old, s)
    u = s - old.cum[j]
    if end and u < 1e-9 * max(1.0, old.P):
        j = (j + K - 1) % K
        u = old.L[j]
    return neu.cum[j] + e[j] + u


def arc_frame(ax, ay, bx, by, L):
    """A circular arc of length L from A to B bulging away from the rows below (+y; a vertical
    chord: +x); app/src/core/sim/outline.ts arcFrame. Returns (R, at(t, rad))."""
    d = math.hypot(bx - ax, by - ay)
    mx, my = 0.5 * (ax + bx), 0.5 * (ay + by)
    th = 2 * math.pi - 1e-6
    if d > 1e-9 and L > d:
        lo_, hi_ = 1e-9, 2 * math.pi - 1e-9
        for _ in range(80):
            m = 0.5 * (lo_ + hi_)
            if m / 2 / math.sin(m / 2) < L / d:
                lo_ = m
            else:
                hi_ = m
        th = 0.5 * (lo_ + hi_)
    elif d > 1e-9:
        th = 1e-6
    R = L / th
    if d > 1e-9:
        nx, ny = -(by - ay) / d, (bx - ax) / d
        if ny < 0 or (ny == 0 and nx < 0):
            nx, ny = -nx, -ny
    else:
        nx, ny = 0.0, 1.0
    ox, oy = mx - nx * R * math.cos(th / 2), my - ny * R * math.cos(th / 2)
    pa = math.atan2(ay - oy, ax - ox)
    mid = math.atan2(ny, nx)
    dd = (mid - pa + math.pi) % (2 * math.pi) - math.pi
    sg = 1.0 if dd >= 0 else -1.0

    def at(t, rad):
        return (ox + rad * math.cos(pa + sg * th * t), oy + rad * math.sin(pa + sg * th * t))
    return R, at


def loop_frame(ax, ay, bx, by, L):
    """A chain loop of length L from A to B standing up (+y): `arc_frame` while at most a half
    circle on AB, else a hairpin (legs drawing in to a half circle half AB wide); outline.ts loopFrame."""
    d = math.hypot(bx - ax, by - ay)
    if not d > 1e-9 or L <= 0.5 * math.pi * d:
        R, at = arc_frame(ax, ay, bx, by, L)
        return lambda t: at(t, R)
    ux, uy = (bx - ax) / d, (by - ay) / d
    nx, ny = -uy, ux
    if ny < 0 or (abs(ny) < 1e-12 and nx < 0):
        nx, ny = -nx, -ny
    r = 0.25 * d
    leg = 0.5 * (L - math.pi * r)
    H = math.sqrt(max(0.0, leg * leg - (0.5 * d - r) ** 2))
    mx, my = 0.5 * (ax + bx), 0.5 * (ay + by)
    a2x, a2y = mx - ux * r + nx * H, my - uy * r + ny * H
    b2x, b2y = mx + ux * r + nx * H, my + uy * r + ny * H
    cx, cy = mx + nx * H, my + ny * H
    pa = math.atan2(a2y - cy, a2x - cx)
    sg = -1.0 if ux * ny - uy * nx > 0 else 1.0

    def at(t):
        u = t * L
        if u <= leg:
            f = u / leg
            return (ax + f * (a2x - ax), ay + f * (a2y - ay))
        if u >= L - leg:
            f = (L - u) / leg
            return (bx + f * (b2x - bx), by + f * (b2y - by))
        th = pa + sg * ((u - leg) / r)
        return (cx + r * math.cos(th), cy + r * math.sin(th))
    return at


def _counts(g: Graph, i: int) -> bool:
    return g.counts_as_stitch(i)


def _round_ids(g: Graph, r: int) -> list[int]:
    return g.round_nodes(r)


def _cyclic_arc(pos: list[int], m: int) -> tuple[int, int]:
    if len(pos) == 1:
        return pos[0], pos[0]
    gap_at, gap = len(pos) - 1, pos[0] + m - pos[-1]
    for q in range(len(pos) - 1):
        d = pos[q + 1] - pos[q]
        if d > gap:
            gap, gap_at = d, q
    return pos[(gap_at + 1) % len(pos)], pos[gap_at]


def _entry_share(g: Graph, key: str, sh: dict, P: float):
    if key.startswith("s"):
        xs = [sh[ch] for ch in g.spaces[int(key[1:])]["chains"] if ch in sh]
        if not xs:
            return None
        ref = xs[0][0]
        lo, hi = ref, xs[0][1]
        for x in xs[1:]:
            a = ref + _wrapc(x[0] - ref, P)
            lo = min(lo, a)
            hi = max(hi, a + (x[1] - x[0]))
        return (lo, hi)
    return sh.get(int(key[1:].split(":")[0]))


@dataclass
class OutlineCourse:
    round: int
    kind: str
    poly: Poly
    dir: int
    h: float
    corners: list
    order: list
    segments: list


@dataclass
class Outline:
    qx: np.ndarray
    qy: np.ndarray
    has: np.ndarray
    c: np.ndarray
    S: np.ndarray
    round_kind: list
    courses: dict = field(default_factory=dict)
    region: np.ndarray = None
    region_index: np.ndarray = None
    body: Poly | None = None
    base: Poly | None = None
    K: int = 0
    span: list = field(default_factory=list)
    col_scale: np.ndarray = None
    lam: np.ndarray = None
    #: corner-to-corner tiles under a border (N23): their nodes' places on the grid the border was laid round
    tiles: dict = field(default_factory=dict)
    #: a row's mid rings covered with stitches only (N30): (the cover in working order, the radius of the
    #: circle its tops are drawn on, the part of their widths its stitches have there)
    rings: list = field(default_factory=list)
    #: a mitred frame (`_even_mitre`): how far each node stands out from its side's inner line, NaN elsewhere (N41), and
    #: its last row's nodes on a mitre, the frame's corners
    rise: np.ndarray | None = None
    mitre: list = field(default_factory=list)
    #: N54: a strip that closes into a frame, its two ends side by side at the last corner: (a, b, how far apart the two are
    #: when the ends touch). The seam is not in the pattern: the blocked view draws it and says so
    sewn: list = field(default_factory=list)


#: a ring's cover packs to this part of its stitch widths and no further (`flatness.pack_min`, R3)
RING_PACK_MIN = 0.6


def build_outline(g: Graph, w_eff, w, h, chain_nominal: float, tol: float, opts: dict | None = None) -> Outline | None:
    """`opts` (TypeScript `OutlineOptions`, round 11): `even_sides` (a mitred strip laid side by side
    from mitre to mitre), `wedges` (crosswise short-row wedges turn the strip), `round_fans` (a row
    worked round a side fan in a chain loop goes round it). The app passes all three for every network
    but the version-1 one; the lab (no version 1) passes all three from `network.build_network`."""
    out = _build_layout(g, w_eff, w, h, chain_nominal, tol, opts or {})
    if out is not None:
        _tch_columns(g, out, w, h)
    return out


def empty_outline(n: int, nR: int) -> Outline:
    """An outline with no layout yet (TypeScript `emptyOutline`)."""
    return Outline(qx=np.full(n, np.nan), qy=np.full(n, np.nan), has=np.zeros(n, np.uint8), c=np.zeros(n),
                   S=np.full(n, np.nan), round_kind=[None] * nR, region=np.zeros(n, np.uint8),
                   region_index=np.full(n, -1, np.int16), col_scale=np.zeros(n), lam=np.ones(n))


def _tch_columns(g: Graph, out: Outline, w, h, yarn=None) -> None:
    """`yarn`: (prev, next, only) for a project graph (SPEC_NOTES N11): yarn neighbours and the nodes
    it may lay out; None: i - 1 / i + 1 and every node, as before (TypeScript `tchColumns`)."""
    n = g.n
    if yarn is None:
        def prev_of(i):
            return i - 1

        def next_of(i):
            return i + 1
        only = None
    else:
        def prev_of(i):
            p = yarn[0](i)
            return -1 if p is None else p

        def next_of(i):
            p = yarn[1](i)
            return n if p is None else p
        only = yarn[2]
    for i in range(n):
        nd = g.nodes[i]
        k = out.round_kind[nd["round"]]
        if only is not None and not only(i):
            continue
        if nd["type"] != "slst" or out.has[i] or k not in ("border", "polygon") or len(nd["into"]) != 1:
            continue
        a = nd["into"][0]
        if "node" not in a or a.get("part") or not out.has[a["node"]] or g.nodes[a["node"]]["round"] != nd["round"]:
            continue
        p = a["node"]
        ux = uy = 0.0
        ip = prev_of(i)
        if ip >= 0 and out.has[ip]:
            dx, dy = out.qx[ip] - out.qx[p], out.qy[ip] - out.qy[p]
            dd = math.sqrt(dx * dx + dy * dy)
            if dd > 0:
                f = min(float(h[i]), dd) / dd
                ux, uy = f * dx, f * dy
        out.qx[i] = out.qx[p] + ux
        out.qy[i] = out.qy[p] + uy
        out.has[i] = 1

    def tch(i):
        nd = g.nodes[i]
        return nd["type"] == "ch" and nd.get("role") == "tch" and not nd.get("countsAs")
    i = 0
    while i < n:
        if not tch(i) or (only is not None and not only(i)):
            i += 1
            continue
        j = i
        while j + 1 < n and tch(j + 1) and next_of(j) == j + 1:
            j += 1
        a, b = prev_of(i), next_of(j)
        if (a >= 0 and b < n and out.has[a] and out.has[b] and not out.has[i]
                and g.nodes[a]["round"] <= g.nodes[b]["round"] <= g.nodes[a]["round"] + 1):
            D = math.sqrt((out.qx[b] - out.qx[a]) ** 2 + (out.qy[b] - out.qy[a]) ** 2)
            S = 0.0
            for q in range(a, b):
                S += 0.5 * (w[q] + w[q + 1])
            if S > 0:
                f = D / S
                cum = 0.0
                for q in range(i, j + 1):
                    cum += 0.5 * (w[q - 1] + w[q])
                    t = cum / S
                    out.qx[q] = out.qx[a] + t * (out.qx[b] - out.qx[a])
                    out.qy[q] = out.qy[a] + t * (out.qy[b] - out.qy[a])
                    out.has[q] = 1
                    out.col_scale[q] = f
                    out.region[q] = 1 if (out.region[a] == 1 or out.region[b] == 1) else 0
        i = j + 1


def _build_layout(g: Graph, w_eff, w, h, chain_nominal: float, tol: float, opts: dict | None = None) -> Outline | None:
    opts = opts or {}
    n, nR = g.n, len(g.rounds)
    out = empty_outline(n, nR)
    chsp = {}
    for s in g.spaces:
        if s["kind"] == "chsp":
            for ch in s["chains"]:
                chsp[ch] = s["round"]
    # (notation 3.13 N1; outline.ts) a ring made in the middle of a row stands on the row where its
    # first chain is made: its chains take its diameter of the row, and the chains it stands on (its
    # stem, and the chains back down after its cover) none but their feet (drawn after the row,
    # `mid_rings` below); (round 9) its cover goes round the ring and takes no room on the row's line.
    # Chain loops closed back on their row (outline.ts closedRowLoops) are not modelled here.
    from .blocking import mid_ring_covers
    from .flatness import mid_ring_stalks
    mid_ring: dict[int, list[int]] = {}
    for sp_ in g.spaces:
        if sp_["kind"] == "ring" and sp_.get("mid") and sp_["chains"]:
            for ch in sp_["chains"]:
                mid_ring[ch] = list(sp_["chains"])
    stalk = mid_ring_stalks(g)
    covers = mid_ring_covers(g)
    ring_cover = {v for sid, cov in covers.items() if g.rounds[g.spaces[sid]["round"]]["kind"] == "row" for v in cov}
    for i in range(n):
        if i in stalk or i in ring_cover:
            continue
        if _counts(g, i):
            out.c[i] = w_eff[i]
        elif chsp.get(i) == g.nodes[i]["round"]:
            out.c[i] = chain_nominal * w[i]
        elif i in mid_ring:
            out.c[i] = w[i] / math.pi
        # a knot stitch's loop lies along its row at its drawn-out length where it fits (standing_gaps)
        elif g.nodes[i].get("tag") == "knot":
            out.c[i] = float(w[i])

    def setq(i, x, y):
        out.qx[i], out.qy[i], out.has[i] = x, y, 1

    def mid_rings(ids, f):
        """A row's mid rings (outline.ts midRings): each stands on its stem straight up from the row's
        line at its place, a circle of its chains' length, its first chain at the top of the stem and the
        others round it against the row's direction f; its cover round it half a stitch out; the chains
        after its cover straight from the stem's top back down to the node after them."""
        done = set()
        for i in ids:
            ch = mid_ring.get(i)
            if not ch or ch[0] in done or not all(out.has[c] for c in ch):
                continue
            done.add(ch[0])
            C = 0.0
            for c in ch:
                C += float(w[c])
            rr = C / (2 * math.pi)
            xm = float(np.mean([out.qx[c] for c in ch]))
            y0 = float(np.mean([out.qy[c] for c in ch]))
            stem = []
            q = ch[0] - 1
            while q in stalk:
                stem.insert(0, q)
                q -= 1
            up = 0.0
            for q in stem:
                up += float(w[q])
                setq(q, xm, y0 + up - 0.5 * float(w[q]))
                out.region[q] = 1
            for j, c in enumerate(ch):
                th = -0.5 * math.pi - f * (2 * math.pi * j) / len(ch)
                setq(c, xm + rr * math.cos(th), y0 + up + rr + rr * math.sin(th))
            z0 = ch[-1] + 1
            if z0 < n and g.nodes[z0]["type"] == "slst" and any("node" in a and a["node"] == ch[0] for a in g.nodes[z0]["into"]):
                setq(z0, xm, y0 + up + 0.4 * rr)
                out.region[z0] = 1
            sp_ = next(x for x in g.spaces if x["chains"] and x["chains"][0] == ch[0])
            cov = covers.get(sp_["id"], [])
            rnd = [v for v in cov if v != z0]
            # (N30) a cover of stitches only stands its full height out from the ring, where its tops have
            # the room of that circle; its course and bend springs follow it there (`apply_outline`)
            plain = len(rnd) >= 3 and all(_counts(g, v) for v in rnd)
            if plain:
                Ct = 0.0
                for v in rnd:
                    Ct += float(w[v])
                R = rr + float(np.mean([h[v] for v in rnd]))
                out.rings.append((rnd, R, min(1.0, max(RING_PACK_MIN, 2 * math.pi * R / Ct))))
            for k, v in enumerate(rnd):
                th = -0.5 * math.pi - f * (2 * math.pi * (k + 0.5)) / len(rnd)
                rc = rr + (1.0 if plain else 0.5) * float(h[v])
                setq(v, xm + rc * math.cos(th), y0 + up + rr + rc * math.sin(th))
                out.region[v] = 1
            back = []
            q = (cov[-1] if cov else ch[-1]) + 1
            while q in stalk:
                back.append(q)
                q += 1
            z = back[-1] + 1 if back else -1
            if back and out.has[z]:
                x1, y1 = out.qx[ch[0]], out.qy[ch[0]]
                for k, q in enumerate(back):
                    t = (k + 1) / (len(back) + 1)
                    setq(q, x1 + t * (out.qx[z] - x1), y1 + t * (out.qy[z] - y1))
                    out.region[q] = 1

    def hbar(r):
        st = [i for i in _round_ids(g, r) if _counts(g, i)]
        return float(np.mean([float(h[i]) for i in st])) if st else 0.0

    acc: dict = {}
    # ---------------- rows (N8) ----------------
    # a row piece: rows on a foundation round, or (N8a) a first row begun on its own chains (not
    # corner-to-corner tiles, N23): its chains up to the last one worked into are the foundation,
    # the rest of the round is Row 1
    def plain_ch(i):
        nd = g.nodes[i]
        return nd["type"] == "ch" and not nd.get("countsAs") and not nd.get("role")

    own = -1
    if nR >= 1 and g.rounds[0]["kind"] == "row" and not is_project(g) and c2c_tiles(g) is None:
        ids0 = _round_ids(g, 0)
        hi0 = -1
        for i in ids0:
            if plain_ch(i):
                continue
            for a in g.nodes[i]["into"]:
                if ("node" in a and not a.get("part") and a["node"] < i
                        and g.nodes[a["node"]]["round"] == 0 and plain_ch(a["node"])):
                    hi0 = max(hi0, a["node"])
        if (hi0 >= 0 and all(i > hi0 or plain_ch(i) for i in ids0)
                and any(i > hi0 and _counts(g, i) for i in ids0)):
            own = hi0
    r1 = 0 if own >= 0 else 1

    def row_ids(r):
        return [i for i in _round_ids(g, 0) if i > own] if (r == 0 and own >= 0) else _round_ids(g, r)

    row_piece = own >= 0 or (nR >= 2 and g.rounds[0]["kind"] == "foundation" and g.rounds[1]["kind"] == "row")
    if row_piece:
        last = r1
        while last + 1 < nR and g.rounds[last + 1]["kind"] == "row":
            last += 1
        worked = []
        for i in row_ids(r1):
            nd = g.nodes[i]
            if nd["type"] == "ch" and not nd.get("countsAs"):
                continue
            for a in nd["into"]:
                if ("node" in a and not a.get("part") and g.nodes[a["node"]]["round"] == 0
                        and g.nodes[a["node"]]["type"] == "ch" and not g.nodes[a["node"]].get("countsAs")
                        and (own < 0 or a["node"] <= own)):
                    worked.append(a["node"])
        if not worked:
            return None
        # a chain space in a row sits over the stitches it skips: each of its chains takes the
        # row's mean stitch width (the blanket library's convention)
        for r in range(r1, last + 1):
            ids = row_ids(r)
            st = [i for i in ids if _counts(g, i)]
            if not st:
                continue
            wr = float(np.mean([float(w_eff[i]) for i in st]))
            for i in ids:
                if not _counts(g, i) and chsp.get(i) == r and i not in stalk:
                    out.c[i] = wr
        lo, hi = min(worked), max(worked)
        span = [i for i in range(lo, hi + 1) if g.nodes[i]["type"] == "ch"]
        # N8c (outline.ts): chains of a row's own chain spaces between two of its stitches that span
        # less than their own length between those stitches' legs (less half of each stitch) stand
        # up as a loop between them (`loop_frame`) and take only that room of the row; in the first
        # row only between stitches in the same or adjacent chains, the foundation then no shorter
        # than its chains (the lack where the row skips chains). A mid ring between two stitches hangs on
        # its stem over what lies between their legs.
        standing = set()
        extra = {}
        course = set()

        def first_room(p, q):
            def fa(i):
                return next((a["node"] for a in g.nodes[i]["into"] if "node" in a and not a.get("part")
                             and g.nodes[a["node"]]["round"] == 0 and g.nodes[a["node"]]["type"] == "ch"), -1)
            a, b = fa(p), fa(q)
            return 0.0 if a >= 0 and b >= 0 and abs(a - b) <= 1 else math.nan

        def v_rooms(ids, r):
            """N48 (TypeScript vRoom): the chain in the middle of a V (`sk next st, (dc, ch 1, dc) in next st, sk next st`)
            has no room between its legs, which stand in one stitch: it opens over what the V's neighbours leave free
            of the stitches skipped beside it, half of that where the neighbour is a V too, and no further than its own
            width. The share of its chains' width each V has, by the node it is worked into."""
            def foot(i):
                an = g.nodes[i]["into"]
                return an[0]["node"] if len(an) == 1 and "node" in an[0] and not an[0].get("part") and an[0]["node"] in course and out.has[an[0]["node"]] else -1
            grp, gap, run = [], [], []
            for i in ids:
                if not _counts(g, i) or i in ring_cover:
                    run.append(i)
                    continue
                a = foot(i)
                if grp and a >= 0 and grp[-1]["a"] == a:
                    grp[-1]["ch"].extend(run)
                    grp[-1]["W"] += out.c[i]
                else:
                    grp.append({"a": a, "ch": [], "W": out.c[i]})
                    L = 0.0
                    for x in run:
                        L += out.c[x]
                    gap.append(L)
                run = []

            def is_v(e):
                return len(e["ch"]) > 0 and all(chsp.get(x) == r and g.nodes[x]["type"] == "ch" for x in e["ch"])

            def side(k, j):
                if not 0 <= j < len(grp) or grp[j]["a"] < 0:
                    return 0.0
                e, f = grp[k], grp[j]
                free = math.hypot(out.qx[f["a"]] - out.qx[e["a"]], out.qy[f["a"]] - out.qy[e["a"]]) - 0.5 * (e["W"] + f["W"]) - gap[max(k, j)]
                return free * (0.5 if is_v(f) else 1.0)   # (less than nothing where the stitches beside it need its room)
            res = {}
            for k, e in enumerate(grp):
                if e["a"] < 0 or not is_v(e):
                    continue
                have = 0.0
                for x in e["ch"]:
                    have += out.c[x]
                res[e["a"]] = min(1.0, max(0.0, side(k, k - 1) + side(k, k + 1)) / have)
            return res

        def standing_gaps(ids, r, first=False):
            res = []

            def ax(i, via_space=False):
                for a in g.nodes[i]["into"]:
                    if "node" in a and not a.get("part") and a["node"] in course and out.has[a["node"]]:
                        return (out.qx[a["node"]], out.qy[a["node"]])
                # (round 10, knots only) a stitch into a chain space of the row below: the middle of its chains
                if via_space:
                    for a in g.nodes[i]["into"]:
                        if "space" not in a:
                            continue
                        cs = [c for c in g.spaces[a["space"]]["chains"] if c in course and out.has[c]]
                        if cs:
                            return (float(np.mean([out.qx[c] for c in cs])), float(np.mean([out.qy[c] for c in cs])))
                return None
            pos = {i: k for k, i in enumerate(ids)}

            def ring_room(kp, kq):
                # a ring beside a stitch worked into a chain space (`sc in next ch-3 sp, ch 7, sl st in 6th
                # ch from hook, 10 sc in ring, ch 1, sc in next st`): the room between the nearest stitches
                # either side that are worked into stitches, less what the row's other nodes take of it,
                # shared among the rings there (outline.ts ringRoom)
                def on(k):
                    return _counts(g, ids[k]) and ids[k] not in ring_cover and ax(ids[k]) is not None
                a, b = kp, kq
                while a >= 0 and not on(a):
                    a -= 1
                while b < len(ids) and not on(b):
                    b += 1
                if a < 0 or b >= len(ids):
                    return math.nan
                xa, xb = ax(ids[a]), ax(ids[b])
                left, rings = math.hypot(xb[0] - xa[0], xb[1] - xa[1]) - 0.5 * (out.c[ids[a]] + out.c[ids[b]]), 0
                k = a + 1
                while k < b:
                    e, own, has = k, 0.0, False
                    while e < b and (not _counts(g, ids[e]) or ids[e] in ring_cover):
                        own += out.c[ids[e]]
                        has = has or ids[e] in mid_ring
                        e += 1
                    if has:
                        rings += 1
                    else:
                        left -= own
                    if e < b:
                        left -= out.c[ids[e]]
                    k = e + 1
                return left / rings if rings else math.nan
            v_room = {} if first or not opts.get("spread") else v_rooms(ids, r)
            halves = []
            p = -1
            for i in ids:
                # (a ring's covering stitches are on the ring, not the row: the gap is stitch to stitch of the row)
                if not _counts(g, i) or i in ring_cover:
                    continue
                if p >= 0:
                    between = ids[pos[p] + 1:pos[i]]
                    # (round 10) a knot stitch's drawn-out loop stands as a loop between the stitches too
                    ch = [x for x in between if chsp.get(x) == r or g.nodes[x].get("tag") == "knot"]
                    if first:
                        room = first_room(p, i)
                    else:
                        knots = any(g.nodes[x].get("tag") == "knot" for x in between)
                        xp, xq = ax(p, knots), ax(i, knots)
                        room = math.hypot(xq[0] - xp[0], xq[1] - xp[1]) - 0.5 * (out.c[p] + out.c[i]) if xp and xq else math.nan
                        if not (xp and xq) and any(x in mid_ring for x in between):
                            room = ring_room(pos[p], pos[i])
                        an = g.nodes[i]["into"]
                        v = v_room.get(an[0]["node"]) if an and "node" in an[0] and between else None
                        if v is not None and len(ch) == len(between) and any(b.get("node") == an[0]["node"] for b in g.nodes[p]["into"]):
                            room = 0.0
                            for x in ch:
                                room += out.c[x]
                            room *= v
                    ring = [x for x in between if x in stalk or x in mid_ring]
                    if ring and math.isfinite(room) and all(not _counts(g, x) or x in ring_cover for x in between):
                        # a mid ring between them: the row keeps that room (at most its stem and back
                        # chains lying along it), the ring midway
                        have, mat = 0.0, 0.0
                        for x in between:
                            have += out.c[x]
                            if x in stalk:
                                mat += float(w[x])
                        e = min(max(0.0, room - have), mat)
                        if e > 0:
                            extra[between[0]] = extra.get(between[0], 0.0) + 0.5 * e
                            extra[i] = extra.get(i, 0.0) + 0.5 * e
                            halves.append(0.5 * e)
                        # (round 10) ... and no more: a ring on its stem and back chains over skipped
                        # stitches stands over their room, its own chains taking none of the row beyond it
                        if have > room and room > 0:
                            for x in between:
                                out.c[x] *= room / have
                    if ch and not any(x in mid_ring or x in stalk for x in between) and math.isfinite(room):
                        Lch = 0.0
                        for c in ch:
                            Lch += float(w[c])
                        if room < Lch:
                            for c in ch:
                                out.c[c] = max(0.0, room) / len(ch)
                            standing.update(between)
                            res.append((p, i, between))
                        elif opts.get("spread") and not first and not any(_counts(g, x) for x in between):
                            # (N42) chains lie over the stitches they skip: they take that room and no more, where the
                            # row's stitches are wider than those (`ch 2, sk next 2 sts` between puffs over dc)
                            have = 0.0
                            for c in ch:
                                have += out.c[c]
                            if have > room * (1 + 1e-9):
                                for c in ch:
                                    out.c[c] *= room / have
                p = i
            # a mid ring after the row's last stitch (or before its first) as far out as the others
            if halves and p >= 0:
                tail = ids[pos[p] + 1:]
                if any(x in stalk or x in mid_ring for x in tail):
                    extra[tail[0]] = extra.get(tail[0], 0.0) + float(np.mean(halves))
                first_st = next((x for x in ids if _counts(g, x)), None)
                if first_st is not None and any(x in stalk or x in mid_ring for x in ids[:pos[first_st]]):
                    extra[first_st] = extra.get(first_st, 0.0) + float(np.mean(halves))
            return res

        gaps1 = standing_gaps(row_ids(r1), r1, True)
        C1 = 0.0
        for i in row_ids(r1):
            C1 += out.c[i]
        if gaps1:
            Wf = sum(float(w[i]) for i in range(lo, hi + 1) if g.nodes[i]["type"] == "ch")

            def fch(i):
                return next((a["node"] for a in g.nodes[i]["into"] if "node" in a and not a.get("part")
                             and g.nodes[a["node"]]["round"] == 0 and g.nodes[a["node"]]["type"] == "ch"), -1)
            skips, prev = [], -1
            for i in row_ids(r1):
                if not _counts(g, i):
                    continue
                a, b = fch(i), (fch(prev) if prev >= 0 else -1)
                if a >= 0 and b >= 0 and abs(a - b) > 1:
                    skips.append((i, abs(a - b) - 1))
                prev = i
            K = sum(k for _i, k in skips)
            if Wf > C1 and K > 0:
                for i, k in skips:
                    extra[i] = extra.get(i, 0.0) + (Wf - C1) * k / K
                C1 = Wf
        if not C1 > 0:
            return None
        cs = C1 / len(span)
        for k, i in enumerate(span):
            out.c[i] = cs
            setq(i, cs * (k + 0.5), 0.0)
        out.span = span
        if own < 0:
            out.round_kind[0] = "foundation"
        course.clear()
        course.update(span)
        f, ybase = 1.0, 0.0

        def space_row(ids, s, f, y0, hb):
            # N8b: a row worked only into chain spaces of the row below (an edging's scallops): each
            # run of stitches in one space centred over it, a fan of 3 or more at least 1.5 x as long
            # as its space as a circular arc over it (radius max(L/pi, half the space)); the other
            # nodes linear in their course coordinate between them; the next row starts above the arcs
            top = y0 + hb
            runs = []
            for i in ids:
                if not _counts(g, i):
                    continue
                a = next((x for x in g.nodes[i]["into"] if "space" in x), None)
                if a is None:
                    continue
                rl = runs[-1] if runs else None
                if rl and rl[0] == a["space"] and rl[1][-1] == i - 1:
                    rl[1].append(i)
                elif (rl and rl[0] == a["space"] and g.spaces[a["space"]].get("mid")
                      and not any(rl[1][-1] < x < i and _counts(g, x) for x in ids)):
                    # stitches into one mid ring with only chains or slip stitches between them (a
                    # clover's three leaves) are one fan over it, a joining slip stitch on the arc too
                    last_ = rl[1][-1]
                    for x in ids:
                        if last_ < x < i and (out.c[x] > 0 or g.nodes[x]["type"] == "slst"):
                            rl[1].append(x)
                    rl[1].append(i)
                else:
                    runs.append((a["space"], [i]))
            done = set()
            # the centre of each mid ring's run (a clover's ring), to keep its neighbours' clear of it
            ring_at = []
            for sp, rids in runs:
                if not g.spaces[sp].get("mid"):
                    continue
                ch = [c for c in g.spaces[sp]["chains"] if c in course]
                if ch:
                    ring_at.append(float(np.mean([out.qx[c] for c in ch])))
            for sp, rids in runs:
                ch = [c for c in (g.spaces[sp]["chains"] if sp < len(g.spaces) else []) if c in course]
                if not ch:
                    continue
                xa = min(out.qx[c] - 0.5 * out.c[c] for c in ch)
                xb = max(out.qx[c] + 0.5 * out.c[c] for c in ch)
                xm, ym = 0.5 * (xa + xb), float(np.mean([out.qy[c] for c in ch]))
                i0 = rids[0]
                L = 0.0
                for i in rids:
                    L += out.c[i]
                arc = len([i for i in rids if _counts(g, i)]) >= 3 and L >= 1.5 * (xb - xa)
                # round a mid ring the stitches close further round it, all but its stem's sixth; no
                # further out than halfway to the next ring's
                mid = bool(g.spaces[sp].get("mid"))
                R = max(L / ((5 / 3) * math.pi if mid else math.pi), 0.5 * (xb - xa))
                if mid:
                    for x in ring_at:
                        if abs(x - xm) > 1e-9:
                            R = min(R, 0.45 * abs(x - xm))
                k = min(1.0, ((5 / 3) * math.pi * R) / L) if mid else 1.0
                for i in rids:
                    u = s[i] - (s[i0] - 0.5 * out.c[i0])
                    if arc:
                        th = 0.5 * math.pi + f * k * (0.5 * (L / R) - u / R)
                        setq(i, xm + R * math.cos(th), ym + R * math.sin(th))
                    else:
                        setq(i, xm + f * (u - 0.5 * L), y0 + float(h[i]))
                    done.add(i)
                if arc:
                    top = max(top, ym + R)
            at = [i for i in ids if i in done]
            if not at:
                return top
            for i in ids:
                if i in done:
                    out.region[i] = 1
                    continue
                p, q = -1, -1
                for j in at:
                    if j < i:
                        p = j
                    elif q < 0:
                        q = j
                # a slip stitch between two runs: midway from the one run's end to the other's start
                if g.nodes[i]["type"] == "slst" and not out.c[i] > 0 and p >= 0 and q >= 0:
                    setq(i, 0.5 * (out.qx[p] + out.qx[q]), 0.5 * (out.qy[p] + out.qy[q]))
                    out.region[i] = 1
                    continue
                # ... before the first run or after the last: a step on from its end, the way the run goes
                if g.nodes[i]["type"] == "slst" and not out.c[i] > 0 and (p >= 0) != (q >= 0):
                    k_ = at.index(p if p >= 0 else q)
                    oi = k_ - 1 if p >= 0 else k_ + 1
                    if 0 <= oi < len(at):
                        e_, o_ = at[k_], at[oi]
                        setq(i, 2 * out.qx[e_] - out.qx[o_], 2 * out.qy[e_] - out.qy[o_])
                        out.region[i] = 1
                        continue
                if not out.c[i] > 0:
                    continue
                out.region[i] = 1
                if p >= 0 and q >= 0:
                    t = (s[i] - s[p]) / (s[q] - s[p])
                    setq(i, out.qx[p] + t * (out.qx[q] - out.qx[p]), y0 + hb)
                else:
                    j = p if p >= 0 else q
                    setq(i, out.qx[j] + f * (s[i] - s[j]), y0 + hb)
            return top

        # (round 11, `round_fans`) fans the next row goes round (their first stitch), and each such
        # fan stitch's base point (the loop's centre, shifted with the fan)
        rounded: set[int] = set()
        fan_base: dict[int, tuple[float, float]] = {}

        def edge_fans(ids, s, f, y0, only_free=False):
            """N8d (TypeScript edgeFans): in the last row of a piece with nothing after it, a fan of
            EDGE_FAN or more stitches in one stitch stands round it as a rounded scallop. N8e (round
            10): the same for a fan in a chain loop (about the loop's chains), and in any row a fan
            nothing is worked into but row ends -- there only the fan's own stitches move, shifted to
            meet the stitch next to it."""
            def loop_ch(sp):
                """a loop's chains on the course below; (round 12, `round_fans`) or, when none are, a
                loop made further down and skipped since: its chains where they were laid"""
                chs = g.spaces[sp]["chains"]
                on = [c for c in chs if c in course and out.has[c]]
                if on or not opts.get("round_fans"):
                    return on
                r_ = g.nodes[ids[0]]["round"]
                return list(chs) if chs and all(out.has[c] and g.nodes[c]["round"] < r_ for c in chs) else []
            runs = []
            prev_st = -1
            for i in ids:
                if not _counts(g, i) or not out.c[i] > 0:
                    continue
                an = g.nodes[i]["into"]
                a = an[0]["node"] if (len(an) == 1 and "node" in an[0] and not an[0].get("part") and an[0]["node"] in course) else -1
                if (a < 0 and len(an) == 1 and "space" in an[0] and g.spaces[an[0]["space"]]["kind"] == "chsp"
                        and loop_ch(an[0]["space"])):
                    a = n + an[0]["space"]
                if a >= 0 and runs and runs[-1][0] == a and runs[-1][1][-1] == prev_st:
                    runs[-1][1].append(i)
                else:
                    runs.append((a, [i]))
                prev_st = i

            def free(rn):
                a0, rids = rn
                if rids[0] in shell:
                    return True
                in_run = set(rids)
                # (round 11, `round_fans`) or worked round only by the next row, a stitch in each (a
                # crosswise two-row fan), when the fan is in a chain loop: that row goes round it too
                r_next = g.nodes[rids[0]]["round"] + 1
                # (N46) ... at an end of its row: a scallop beside the band, not a corner group or the filling of an
                # arch in the middle of a row, which the next row runs over
                st = [i for i in ids if _counts(g, i) and out.c[i] > 0]
                in_loop = a0 >= n and (rids[0] == st[0] or rids[-1] == st[-1])
                for j in range(rids[-1] + 1, n):
                    for a_ in g.nodes[j]["into"]:
                        if "node" not in a_ or a_["node"] not in in_run or a_.get("part") == "side":
                            continue
                        if (opts.get("round_fans") and in_loop and g.nodes[j]["round"] == r_next and r_next < nR
                                and g.rounds[r_next]["kind"] == "row" and _counts(g, j) and len(g.nodes[j]["into"]) == 1):
                            rounded.add(rids[0])
                            continue
                        return False
                return True
            fans = [rn for rn in runs if rn[0] >= 0 and len(rn[1]) >= EDGE_FAN and (not only_free or free(rn))]
            if not fans:
                return -math.inf
            top = -math.inf
            done = set()

            def base_of(a):
                if a >= n:
                    ch = loop_ch(a - n)
                    return float(np.mean([out.qx[c] for c in ch])), float(np.mean([out.qy[c] for c in ch]))
                return out.qx[a], out.qy[a]
            for a, rids in fans:
                bx, by = base_of(a)
                L, hm = 0.0, 0.0
                for i in rids:
                    L += float(out.c[i])
                    hm += float(h[i])
                hm /= len(rids)
                rho = max(hm, L / math.pi)
                phi = L / rho
                u = 0.0
                for i in rids:
                    th = 0.5 * math.pi + f * (0.5 * phi - (u + 0.5 * float(out.c[i])) / rho)
                    u += float(out.c[i])
                    setq(i, bx + rho * math.cos(th), by + rho * math.sin(th))
                    top = max(top, by + rho * math.sin(th))
                    done.add(i)
            if only_free:
                st_ = [i for i in ids if _counts(g, i) and out.c[i] > 0]
                for a, rids in fans:
                    k0, k1 = st_.index(rids[0]), st_.index(rids[-1])
                    nb = st_[k1 + 1] if k1 + 1 < len(st_) else (st_[k0 - 1] if k0 > 0 else -1)
                    if nb < 0:
                        continue
                    e = rids[-1] if nb > rids[0] else rids[0]
                    bxr = base_of(a)[0]
                    dx = (1.0 if out.qx[nb] - bxr > 0 else -1.0 if out.qx[nb] - bxr < 0 else 0.0) or 1.0
                    tx = out.qx[nb] - dx * 0.5 * (out.c[nb] + out.c[e]) - out.qx[e]
                    ty = out.qy[nb] - out.qy[e]
                    for i in rids:
                        setq(i, out.qx[i] + tx, out.qy[i] + ty)
                    if rids[0] in rounded:
                        byr = base_of(a)[1]
                        for i in rids:
                            fan_base[i] = (bxr + tx, byr + ty)
                for a, rids in fans:
                    for k in range(len(rids) - 1):
                        p, q = rids[k], rids[k + 1]
                        for i in range(p + 1, q):
                            if out.has[i]:
                                t = (i - p) / (q - p)
                                setq(i, out.qx[p] + t * (out.qx[q] - out.qx[p]), out.qy[p] + t * (out.qy[q] - out.qy[p]))
                                done.add(i)
                for i in done:
                    out.region[i] = 1
                return top
            at = [i for i in ids if i in done]
            for i in ids:
                if i in done or not out.c[i] > 0:
                    continue
                p, q = -1, -1
                for j in at:
                    if j < i:
                        p = j
                    elif q < 0:
                        q = j
                y = y0 + (float(h[i]) if _counts(g, i) else hbar(g.nodes[i]["round"]))
                if p >= 0 and q >= 0:
                    t = (s[i] - s[p]) / (s[q] - s[p])
                    setq(i, out.qx[p] + t * (out.qx[q] - out.qx[p]), y)
                else:
                    j = p if p >= 0 else q
                    setq(i, out.qx[j] + f * (s[i] - s[j]), y)
            return top

        def round_fan_row(ids):
            """Round 11 (`round_fans`, TypeScript roundFanRow): a row worked round a fan, a stitch in
            each fan stitch: each stands its height out from its stitch, away from the fan's base; the
            chains between them on that arc, midway; a node just before the first or after the last
            midway between its neighbours."""
            done = []
            for i in ids:
                an = g.nodes[i]["into"]
                if not _counts(g, i) or len(an) != 1 or "node" not in an[0] or an[0].get("part"):
                    continue
                a = an[0]["node"]
                b = fan_base.get(a)
                if b is None or not out.has[a]:
                    continue
                vx, vy = out.qx[a] - b[0], out.qy[a] - b[1]
                L = math.hypot(vx, vy)
                if not L > 0:
                    continue
                setq(i, out.qx[a] + float(h[i]) * vx / L, out.qy[a] + float(h[i]) * vy / L)
                out.region[i] = 1
                done.append(i)
            if not done:
                return
            bs = [fan_base[g.nodes[i]["into"][0]["node"]] for i in done]
            bx, by = float(np.mean([p_[0] for p_ in bs])), float(np.mean([p_[1] for p_ in bs]))
            lo, hi = done[0], done[-1]
            dset = set(done)
            for i in ids:
                if i in dset or i < lo - 1 or i > hi + 1 or _counts(g, i):
                    continue
                p, q = -1, -1
                for j in range(i - 1, -1, -1):
                    if out.has[j] and (j in dset or g.nodes[j]["round"] == g.nodes[i]["round"]):
                        p = j
                        break
                for j in range(i + 1, n):
                    if out.has[j] and j in dset:
                        q = j
                        break
                if p < 0 or q < 0:
                    if p < 0 and q < 0:
                        continue
                    # past the arc's end (the ch 1 after its last stitch): on round the arc by half the
                    # step between its last two stitches (lying on that stitch would give a spring no
                    # length, whose infinite stiffness poisons the blocked solve)
                    k_ = p if p >= 0 else q
                    dk = done.index(k_) if k_ in dset else -1
                    k2 = -1
                    if dk >= 0:
                        e_ = dk - 1 if p >= 0 else dk + 1
                        k2 = done[e_] if 0 <= e_ < len(done) else -1
                    vx, vy = out.qx[k_] - bx, out.qy[k_] - by
                    ux, uy = (out.qx[k2] - bx, out.qy[k2] - by) if k2 >= 0 else (0.0, 0.0)
                    lv, lu = math.hypot(vx, vy), math.hypot(ux, uy)
                    mx_, my_ = (ux / lu + vx / lv, uy / lu + vy / lv) if lv > 0 and lu > 0 else (0.0, 0.0)
                    lm = math.hypot(mx_, my_)
                    if k2 < 0 or not (lv > 0 and lu > 0 and lm > 0):
                        setq(i, out.qx[k_], out.qy[k_])
                        continue
                    # the half turn from u to v (the bisector m against u), applied to v
                    rc = (mx_ * ux + my_ * uy) / (lm * lu)
                    rs = (ux * my_ - uy * mx_) / (lm * lu)
                    setq(i, bx + rc * vx - rs * vy, by + rs * vx + rc * vy)
                    continue
                mx, my = 0.5 * (out.qx[p] + out.qx[q]), 0.5 * (out.qy[p] + out.qy[q])
                R = 0.5 * (math.hypot(out.qx[p] - bx, out.qy[p] - by) + math.hypot(out.qx[q] - bx, out.qy[q] - by))
                Lm = math.hypot(mx - bx, my - by)
                if p in dset and Lm > 0:
                    setq(i, bx + (mx - bx) * R / Lm, by + (my - by) * R / Lm)
                else:
                    setq(i, mx, my)
                out.region[i] = 1

        def end_shell(ids):
            """(N44) the shell a crosswise edging's row starts or ends with, in the band's end stitch (`ch 3, 7 dc in
            next st, dc in next 2 sts`), of which the next row works no more than the stitch nearest the band: it
            stands out beside the band, which goes on straight up. Its stitches, or none"""
            st = [i for i in ids if _counts(g, i) and out.c[i] > 0]
            if not st:
                return set()

            def sole(i):
                a = g.nodes[i]["into"]
                return a[0]["node"] if len(a) == 1 and "node" in a[0] and not a[0].get("part") else -1
            for seq in (st, st[::-1]):
                base, run = sole(seq[0]), []
                if base < 0:
                    continue
                for i in seq:
                    if sole(i) != base:
                        break
                    run.append(i)
                if len(run) < EDGE_FAN or len(run) == len(st):
                    continue
                near, far = run[-1], set(run[:-1])
                legs = [a for nd in g.nodes for a in nd["into"] if "node" in a]
                if (not any(a.get("part") != "side" and a["node"] in far for a in legs)
                        and any(not a.get("part") and a["node"] == near for a in legs)):
                    return set(run)
            return set()

        shell: set[int] = set()
        held: list[int] = []
        stepped = False
        # (round 11, `wedges`) short-row wedges turn the strip (TypeScript findWedges / turnWedges)
        wedges = find_wedges(g, r1, last, row_ids) if opts.get("wedges") else []
        y_start: dict[int, float] = {}
        heading_rows: list[int] = []
        for r in range(r1, last + 1):
            ids = row_ids(r)
            y_start[r] = ybase
            # (notation 3.15) a row worked only into row ends runs down one side of the rows before it
            side_st = [i for i in ids if _counts(g, i)]
            if r > r1 and side_st and all(g.nodes[i]["into"] and all("node" in a and a.get("part") == "side" and out.has[a["node"]]
                                                                     for a in g.nodes[i]["into"]) for i in side_st):
                an = [g.nodes[i]["into"][0]["node"] for i in side_st]
                hs = [i for i in range(n) if out.has[i]]
                cx = float(np.mean([out.qx[i] for i in hs]))
                sg = 1.0 if float(np.mean([out.qx[a] for a in an])) >= cx else -1.0
                edge = (max(out.qx[a] + 0.5 * out.c[a] for a in an) if sg > 0 else min(out.qx[a] - 0.5 * out.c[a] for a in an))
                y_top = max(out.qy[a] for a in an)
                y_bot = min(out.qy[a] - float(h[a]) for a in an)
                down = out.qy[an[0]] >= out.qy[an[-1]]
                for k, i in enumerate(side_st):
                    t = (k + 0.5) / len(side_st)
                    setq(i, edge + sg * float(h[i]), y_top + t * (y_bot - y_top) if down else y_bot + t * (y_top - y_bot))
                    out.region[i] = 1
                for i in ids:
                    if out.has[i]:
                        continue
                    j = side_st[0]
                    for k in side_st:
                        if abs(k - i) < abs(j - i):
                            j = k
                    setq(i, edge + sg * 0.5 * float(h[j]), out.qy[j] + (1 if (i < j) == down else -1) * 0.5 * out.c[i])
                out.round_kind[r] = "row"
                course = set(ids)
                heading_rows.append(r)
                continue
            gaps = standing_gaps(ids, r) if r > r1 else gaps1
            s = {}
            cum = 0.0
            for i in ids:
                cum += extra.get(i, 0.0)
                s[i] = cum + 0.5 * out.c[i]
                cum += out.c[i]
            # (stitch, anchor key, anchor x): its legs into the row below; a row worked only into
            # chain spaces of the row below (a hook-end loop, M4) stands each space on its chains' mean
            pairs = []
            shell = end_shell(ids) if opts.get("spread") and r < last else set()
            for i in ids:
                if not _counts(g, i) or i in shell:
                    continue
                seen = set()
                for a in g.nodes[i]["into"]:
                    if "node" in a and not a.get("part") and a["node"] in course and a["node"] not in seen:
                        seen.add(a["node"])
                        pairs.append((i, float(a["node"]), float(out.qx[a["node"]])))
            via_space = not pairs
            if not pairs:
                for i in ids:
                    if not _counts(g, i):
                        continue
                    a = next((x for x in g.nodes[i]["into"] if "space" in x), None)
                    ch = [c for c in g.spaces[a["space"]]["chains"] if c in course] if a is not None and a["space"] < len(g.spaces) else []
                    if ch:
                        pairs.append((i, float(np.mean(ch)), float(np.mean([out.qx[c] for c in ch]))))
            if not pairs:
                return None
            tot, prev_a, prev_i = 0, None, -1
            for i, key, _x in pairs:
                if i == prev_i:
                    continue
                prev_i = i
                if prev_a is not None and prev_a != key:
                    tot += 1 if key > prev_a else -1
                prev_a = key
            f = f * (-1.0 if tot < 0 else 1.0)
            # (round 10) each stitch below once, under the middle of what is worked into it
            by_key: dict = {}
            for i, key, x in pairs:
                by_key.setdefault(key, (x, []))[1].append(s[i])
            if opts.get("narrow") and not via_space and len(by_key) > 1:
                # (N43) a row narrower than what it is worked into is spread over it: its stitches stay as tall as
                # they are and its course is drawn tight. Laid at its own width its outer stitches leaned out to
                # several times their height, with nothing to say they were stretched
                below = list(by_key.values())
                own_w = abs(float(np.mean(below[-1][1])) - float(np.mean(below[0][1])))
                under_w = abs(below[-1][0] - below[0][0])
                if own_w > 0 and under_w > own_w * (1 + tol):
                    grow = under_w / own_w
                    for i in ids:
                        s[i] *= grow
                    by_key = {q: (x, [v * grow for v in ss]) for q, (x, ss) in by_key.items()}
            x0 = float(np.mean([x - f * float(np.mean(ss)) for x, ss in by_key.values()]))
            hb = hbar(r)
            if via_space:
                ybase = space_row(ids, s, f, ybase, hb)
            else:
                for i in ids:
                    if not out.c[i] > 0:
                        continue
                    setq(i, x0 + f * s[i], ybase + (float(h[i]) if _counts(g, i) else hb))
                    out.region[i] = 1
                # (notation 3.15) once a short row has held stitches back, each stitch stands on its own
                # stitch below; nodes on nothing at the height of the nearest that does
                if stepped and not wedges:
                    y_of = {}
                    for i in ids:
                        if not out.c[i] > 0 or not _counts(g, i):
                            continue
                        ys = [out.qy[a["node"]] for a in g.nodes[i]["into"] if "node" in a and not a.get("part") and a["node"] in course]
                        if ys:
                            y_of[i] = max(ys) + float(h[i])
                            setq(i, out.qx[i], y_of[i])
                    st_ = [i for i in ids if i in y_of]
                    for i in ids:
                        if not out.c[i] > 0 or i in y_of or not st_:
                            continue
                        j = st_[0]
                        for k in st_:
                            if abs(k - i) < abs(j - i):
                                j = k
                        setq(i, out.qx[i], y_of[j] - float(h[j]) + hb)
                # N8d (2026-12-09): an edge row's fans in one stitch are rounded scallops
                fan_top = edge_fans(ids, s, f, ybase) if r == last and last + 1 >= nR else edge_fans(ids, s, f, ybase, True)
                ybase += hb
                top = fan_top
                for p, q, nodes in gaps:
                    if not out.has[p] or not out.has[q]:
                        continue
                    seq = [p, *nodes, q]
                    cumL = [0.0]
                    for k in range(1, len(seq)):
                        cumL.append(cumL[-1] + 0.5 * (float(w[seq[k - 1]]) + float(w[seq[k]])))
                    L = cumL[-1]
                    at = loop_frame(out.qx[p], out.qy[p], out.qx[q], out.qy[q], L)
                    for k, v in enumerate(nodes):
                        x, y = at(cumL[k + 1] / L)
                        setq(v, x, y)
                        out.region[v] = 1
                        top = max(top, y)
                ybase = max(ybase, top)
            if fan_base:
                round_fan_row(ids)
            mid_rings(ids, f)
            out.round_kind[r] = "row"
            was = course
            course = {i for i in ids if out.c[i] > 0 or (i in standing and out.has[i])}
            # (notation 3.15) a short row holds the stitches of the row below it did not reach
            worked_now = {a["node"] for i in ids for a in g.nodes[i]["into"] if "node" in a}
            if g.rounds[r].get("short"):
                for c_ in was:
                    if c_ not in worked_now and c_ not in held:
                        held.append(c_)
            held = [c_ for c_ in held if c_ not in worked_now]
            if held:
                stepped = True
            course |= set(held)
        for i in span:
            out.region[i] = 1
        if wedges:
            _turn_wedges(g, out, wedges, y_start, ybase, heading_rows, h, row_ids)
        _mitre_rows(g, out, r1, last, row_ids, opts, h)
        xL, xR = math.inf, -math.inf
        for i in range(n):
            if out.has[i]:
                xL = min(xL, out.qx[i] - 0.5 * out.c[i])
                xR = max(xR, out.qx[i] + 0.5 * out.c[i])
        lists = border_lists(g)
        lst = lists.get(last + 1)
        if not lst or last + 1 >= nR or g.rounds[last + 1]["kind"] != "round":
            return out
        corners_e = [e for e in lst if e.get("corner")]
        if len(corners_e) != 4:
            return out
        V = []
        for e in corners_e:
            i = e["node"]
            y = 0.0 if e["kind"] == "base" else ybase
            V.append((xL if abs(out.qx[i] - xL) <= abs(out.qx[i] - xR) else xR, y))
        if len(set(V)) != 4 or not xR > xL or not ybase > 0:
            return out
        O0 = make_poly(V)
        out.body = O0
        shares = {}
        for e in corners_e:
            i = e["node"]
            y = 0.0 if e["kind"] == "base" else ybase
            a = locate(O0, (out.qx[i] - 0.5 * out.c[i], y))
            b = locate(O0, (out.qx[i] + 0.5 * out.c[i], y))
            lo2, hi2 = a, a + _wrapc(b - a, O0.P)
            shares[i] = (min(lo2, hi2), max(lo2, hi2))
        prev = O0
        r0 = last + 1
        K = 4
        corner_keys = {r0: [entry_key(e) for e in corners_e]}
        r = r0 + 1
        while r < nR and r in lists:
            corner_keys[r] = [entry_key(e) for e in lists[r] if e.get("corner")]
            r += 1
        r = r0
        while r < nR and r in corner_keys:
            res = outline_round(g, out, r, "border", corner_keys[r], prev, shares, K, h, hbar(r), tol, acc)
            if res is None:
                break
            prev, shares = res
            r += 1
        out.K = K
        return out

    # ---------------- a border round corner-to-corner tiles (N23) ----------------
    # (outline.ts) the tiles keep their own plan (c2c_positions); the rounds worked round them are laid out
    # round the grid's rectangle, its corners the places nearest its vertices that take two or more stitches
    if opts.get("c2c") is not None:
        return out if _c2c_border(g, out, opts["c2c"], h, hbar, tol) else None

    # ---------------- half polygons in rows from a ring (N16) ----------------
    if _half_layout(g, out, h):
        return out

    # ---------------- polygons from the centre (N10) ----------------
    runs = polygon_runs(g, out.c, h)
    if runs is None:
        return None
    first, last_r, nc, corners = runs
    base = first - 1
    ids = _round_ids(g, base)
    s = {}
    C = 0.0
    for i in ids:
        s[i] = C + 0.5 * out.c[i]
        C += out.c[i]
    if not C > 0:
        return None
    keys0 = corners[first]

    def centre(key):
        if key.startswith("s"):
            ch = g.spaces[int(key[1:])]["chains"]
            return 0.5 * (s[ch[0]] - 0.5 * out.c[ch[0]] + s[ch[-1]] + 0.5 * out.c[ch[-1]])
        return s[int(key[1:])]
    # the corner centres in the base round's own (working) order: a turned first polygon round lists
    # its corners the other way round (its vertices then run backwards, outline_round's d = -1)
    cs_raw = [centre(k) for k in keys0]
    cs0 = [cs_raw[0]] + sorted(cs_raw[1:], key=lambda x: _mod(x - cs_raw[0], C))
    Rc = C / (2 * nc * math.sin(math.pi / nc))
    V = []
    for j in range(nc):
        # a square or an octagon stands on a side, as it is drawn and photographed (not on a corner)
        th = 2 * math.pi * j / nc + (math.pi / nc if nc % 4 == 0 else 0.0)
        V.append((Rc * math.cos(th), Rc * math.sin(th)))
    O = make_poly(V)
    out.base = O
    side = O.P / nc

    def map_base(x):
        xm = _mod(x - cs0[0], C)
        for q in range(nc):
            a = _mod(cs0[q] - cs0[0], C)
            b = _mod(cs0[q + 1] - cs0[0], C) if q + 1 < nc else C
            if xm >= a and (xm < b or q == nc - 1):
                return _mod(O.cum[q] + (xm - a) / max(b - a, 1e-12) * side, O.P)
        return 0.0
    shares = {}
    for i in ids:
        if not out.c[i] > 0:
            continue
        Si = map_base(s[i])
        a = map_base(s[i] - 0.5 * out.c[i])
        b = map_base(s[i] + 0.5 * out.c[i])
        lo2, hi2 = Si + _wrapc(a - Si, O.P), Si + _wrapc(b - Si, O.P)
        shares[i] = (min(lo2, hi2), max(lo2, hi2))
        p = point_at(O, Si)
        setq(i, p[0], p[1])
        out.S[i] = _norm(O, Si)
        out.region[i] = 1
    out.round_kind[base] = "polybase"
    for r in range(base):
        for i in _round_ids(g, r):
            out.region[i] = 1
    prev = O
    for r in range(first, last_r + 1):
        res = outline_round(g, out, r, "polygon", corners[r], prev, shares, nc, h, hbar(r), tol, acc)
        if res is None:
            break
        prev, shares = res
    if not out.courses:
        return None
    out.K = nc
    return out


def _c2c_border(g: Graph, out: Outline, plan, h, hbar, tol: float) -> bool:
    """The border rounds of a corner-to-corner piece round its grid of tiles (TypeScript `c2cBorder`);
    False when there are none or the first does not fit."""
    c, r0, nR = plan.c, max(t.row for t in plan.tiles) + 1, len(g.rounds)
    if r0 >= nR:
        return False
    W, H = c * (max(q[0] for q in plan.cell) + 1), c * (max(q[1] for q in plan.cell) + 1)
    body = make_poly([(0.0, 0.0), (W, 0.0), (W, H), (0.0, H)])
    at: dict = {}

    def put(i, x, y):
        at[i] = (x, y)
    c2c_positions(g, plan, put)
    prev, shares, acc = body, {}, {}
    for r in range(r0, nR):
        # the places of the round before, in working order, and how many stitches of this one each takes
        into: dict = {}
        for i in _round_ids(g, r):
            for a in g.nodes[i]["into"]:
                key = anchor_key(a)
                into[key] = (a, into[key][1] + 1 if key in into else 1)

        def place(a):
            if r > r0:
                x = _entry_share(g, anchor_key(a), shares, prev.P)
                return None if x is None else point_at(prev, _norm(prev, 0.5 * (x[0] + x[1])))
            chains = g.spaces[a["space"]]["chains"] if "space" in a else [a["node"]]
            t = plan.tile_of.get(chains[0], -1) if chains else -1
            if t < 0:
                return None
            if "space" in a or a.get("part") == "side":
                return ((plan.cell[t][0] + 0.5) * c, (plan.cell[t][1] + 0.5) * c)
            return at.get(a["node"])
        keys: list = []
        for v in range(4):
            best = None
            for least, reach in ((2, 1.5 * c), (1, math.inf)):
                bd = reach
                for key, (a, k) in into.items():
                    p = place(a) if k >= least and key not in keys else None
                    d = math.sqrt((p[0] - prev.V[v][0]) ** 2 + (p[1] - prev.V[v][1]) ** 2) if p is not None else math.inf
                    if d < bd:
                        bd, best = d, (key, a)
                if best is not None:
                    break
            if best is None:
                return r > r0
            keys.append(best[0])
            if r == r0:
                # a corner tile worked into its row end or its ch-3 sp is gone round on both its free
                # sides; a corner stitch is a point
                a = best[1]
                tile = "space" in a or a.get("part") == "side"
                for i in (g.spaces[a["space"]]["chains"] if "space" in a else [a["node"]]):
                    half = c if tile else 0.5 * out.c[i]
                    shares[i] = (prev.cum[v] - half, prev.cum[v] + half)
        seq = list(into)
        keys.sort(key=seq.index)
        res = outline_round(g, out, r, "border", keys, prev, shares, 4, h, hbar(r), tol, acc)
        if res is None:
            return r > r0
        prev, shares = res
        if r == r0:
            out.body, out.K, out.tiles = body, 4, at
    return True


def outline_round(g: Graph, out: Outline, r: int, kind: str, keys: list, prev: Poly, shares: dict, K: int,
                   h, hb: float, tol: float, acc: dict):
    if len(keys) != K or not hb > 0:
        return None
    ids = _round_ids(g, r)
    m = len(ids)
    if not m:
        return None
    sh = []
    for k in keys:
        x = _entry_share(g, k, shares, prev.P)
        if x is None:
            return None
        sh.append(x)
    vtx = []
    for lo, hi in sh:
        mid = 0.5 * (lo + hi)
        best, bd = 0, math.inf
        for j in range(K):
            d = abs(_wrapc(mid - prev.cum[j], prev.P))
            if d < bd - 1e-12:
                bd, best = d, j
        vtx.append(best)
    d = -1 if K >= 2 and vtx[1] == (vtx[0] + K - 1) % K else 1
    for q in range(K):
        if vtx[(q + 1) % K] != (vtx[q] + d) % K:
            return None
    groups = []
    for k in keys:
        ps = [q for q, i in enumerate(ids) if any(anchor_key(a) == k for a in g.nodes[i]["into"])]
        if not ps:
            return None
        groups.append(_cyclic_arc(ps, m))
    start = groups[0][0]
    G = [((a - start) % m, (b - start) % m) for a, b in groups]
    for q in range(K):
        if G[q][1] < G[q][0]:
            return None
        if q + 1 < K and G[q + 1][0] <= G[q][1]:
            return None
    order = [ids[(start + k) % m] for k in range(m)]
    cum_at = [0.0]
    for i in order:
        cum_at.append(cum_at[-1] + out.c[i])
    C = cum_at[m]
    if not C > 0:
        return None
    poly, e = offset_poly(prev, hb)
    P = poly.P
    secA, secB = [], []
    for q in range(K):
        v = vtx[q]
        cv = poly.cum[v]
        a = cv + _wrapc(_project(prev, poly, e, sh[q][0], False) - cv, P)
        b = cv + _wrapc(_project(prev, poly, e, sh[q][1], True) - cv, P)
        # an inward (reflex) vertex has no fan: its section is the projected share (it gathers)
        ev = max(e[v], 0.0)
        secA.append(min(cv - ev, a, b))
        secB.append(max(cv + ev, a, b))
    k_in = {i: k for k, i in enumerate(order)}
    core = []
    for q in range(K):
        g0, g1 = cum_at[G[q][0]], cum_at[G[q][1] + 1]
        lo, hi = order[G[q][0]], order[G[q][1]]
        inside = [sp for sp in g.spaces if sp["kind"] == "chsp" and sp["round"] == r and sp["chains"]
                  and sp["chains"][0] in k_in and k_in[sp["chains"][0]] > k_in[lo] and k_in[sp["chains"][-1]] < k_in[hi]]
        need = secB[q] - secA[q]
        if inside and g1 - g0 > need:
            sp = inside[(len(inside) - 1) // 2]
            k0, k1 = k_in[sp["chains"][0]], k_in[sp["chains"][-1]]
            cen = 0.5 * (cum_at[k0] + cum_at[k1 + 1])
            c0 = min(max(cen - 0.5 * need, g0), g1 - need)
            core.append((c0, c0 + need))
        else:
            core.append((g0, g1))
    segs = []
    total = 0.0
    base0 = core[0][0]
    for q in range(K):
        cl = secB[q] - secA[q]
        segs.append({"s0": core[q][0], "s1": core[q][1], "len": cl, "region": 3, "index": vtx[q]})
        nq = (q + 1) % K
        sl = _mod(secA[nq] - secB[q], P) if d > 0 else _mod(secA[q] - secB[nq], P)
        s1 = core[nq][0] if q + 1 < K else base0 + C
        if s1 < core[q][1] - 1e-9:
            return None
        segs.append({"s0": core[q][1], "s1": s1, "len": sl, "region": 2, "index": vtx[q] if d > 0 else vtx[nq]})
        total += cl + sl
    if abs(total - P) > 1e-6 * P:
        return None
    T0 = secA[0] if d > 0 else secB[0]
    seg_start = []
    T = T0
    for sg in segs:
        seg_start.append(T)
        T += d * sg["len"]

    def seg_idx(x0):
        x = x0 + C if x0 < base0 - 1e-12 else x0
        for q, sg in enumerate(segs):
            if x < sg["s1"] - 1e-12:
                return q
        return len(segs) - 1

    def map_s(x0, q=None):
        if q is None:
            q = seg_idx(x0)
        x = x0 + C if x0 < base0 - 1e-12 else x0
        sg = segs[q]
        f = (x - sg["s0"]) / (sg["s1"] - sg["s0"]) if sg["s1"] > sg["s0"] else 0.5
        return seg_start[q] + d * f * sg["len"]

    seg_lam = []
    for sg in segs:
        own = sg["s1"] - sg["s0"]
        key = f"{sg['region']}:{sg['index']}"
        st = acc.get(key) or {"A": 0.0, "B": 0.0, "R": 0.0}
        st["A"] += own - sg["len"]
        st["B"] += tol * own
        Rn = math.copysign(1.0, st["A"]) * max(0.0, abs(st["A"]) - st["B"]) if st["A"] != 0 else 0.0
        eff = sg["len"] + Rn - st["R"]
        st["R"] = Rn
        acc[key] = st
        seg_lam.append(min(2.0, max(0.5, eff / own)) if own > 0 else 1.0)
    new_shares = {}
    for k, i in enumerate(order):
        if not out.c[i] > 0:
            continue
        sc = 0.5 * (cum_at[k] + cum_at[k + 1])
        qs = seg_idx(sc)
        Si = map_s(sc, qs)
        a, b = map_s(cum_at[k]), map_s(cum_at[k + 1] - 1e-9 * C)
        new_shares[i] = (min(a, b), max(a, b))
        p, nn = point_at(poly, Si), _normal_at(poly, Si)
        dh = float(h[i]) - hb if _counts(g, i) else 0.0
        out.qx[i], out.qy[i], out.has[i] = p[0] + dh * nn[0], p[1] + dh * nn[1], 1
        out.S[i] = _norm(poly, Si)
        out.region[i] = segs[qs]["region"]
        out.region_index[i] = segs[qs]["index"]
        out.lam[i] = seg_lam[qs]
    out.round_kind[r] = kind
    k0 = 0
    while k0 < m and 0.5 * (cum_at[k0] + cum_at[k0 + 1]) < base0 - 1e-12:
        k0 += 1
    order2 = order[k0:] + order[:k0]
    out.courses[r] = OutlineCourse(
        round=r, kind=kind, poly=poly, dir=d, h=hb, order=order2,
        segments=[{"region": sg["region"], "index": sg["index"], "own": sg["s1"] - sg["s0"], "len": sg["len"]} for sg in segs],
        corners=[{"key": key, "vertex": vtx[q], "nodes": order[G[q][0]:G[q][1] + 1]} for q, key in enumerate(keys)])
    return poly, new_shares


# ------------------------------------------------------------------------------------------
# polygon detection (N10): a port of app/src/core/flatness/corners.ts (`cornerGroups`,
# `detectPolygon`, `detectStadium`) — the one corner detector the chart and the corner rule use —
# plus the sim's carry rule and run (TypeScript `polygonRuns`)
# ------------------------------------------------------------------------------------------
def _sole_anchor(n: dict):
    if not n["into"]:
        return None
    k = anchor_key(n["into"][0])
    for a in n["into"]:
        if anchor_key(a) != k:
            return None
    return n["into"][0]


def _node_counts(n: dict) -> bool:
    from .borders import node_counts
    return node_counts(n)


def group_spans(g: Graph, ids: list, seam: bool = False) -> list:
    """corners.ts `groupSpans` (rule v0.4.4, audit 2026-12-08 §4.1 c): the stretches of working order a
    corner group covers — [(first, last)], or for a group split at the round's start / join seam (two
    runs of the round's counting stitches, only other stitches between them, none before its first or
    after its last) two: (second part, round's last node) and (round's first node, end of first part)."""
    lo, hi = ids[0], ids[-1]
    if not seam or len(ids) < 2:
        return [(lo, hi)]
    k = g.nodes[lo]["round"]
    R = g.rounds[k] if 0 <= k < len(g.rounds) else None
    if R is None or R["first"] < 0:
        return [(lo, hi)]
    in_g = set(ids)

    def other(a, b):
        return any(i not in in_g and _node_counts(g.nodes[i]) and g.nodes[i]["type"] not in ("slst", "ch")
                   for i in range(a, b + 1))
    if other(R["first"], lo - 1) or other(hi + 1, R["last"]):
        return [(lo, hi)]
    s = sorted(ids)
    cut = -1
    for i in range(len(s) - 1):
        if other(s[i] + 1, s[i + 1] - 1):
            if cut >= 0:
                return [(lo, hi)]
            cut = i
    return [(lo, hi)] if cut < 0 else [(s[cut + 1], R["last"]), (R["first"], s[cut])]


def spans_hold(sp: list, first: int, last: int) -> bool:
    """corners.ts `spansHold`: a chain space [first, last chain] inside the spans (strictly inside a single span)."""
    if len(sp) == 1:
        return first > sp[0][0] and last < sp[0][1]
    (s2, end), (start, s1) = sp
    # strict at the group's members, inclusive at the seam (audit 2 §7)
    return (first > s2 and last <= end) or (first >= start and last < s1)


def span_ids(sp: list) -> list:
    """corners.ts `spanIds`: node ids of the spans in working order."""
    return [i for a, b in sp for i in range(a, b + 1)]


def _span_mid(sp: list, ids: list, at: dict, total: int) -> float:
    if len(sp) == 1:
        return (at.get(ids[0], 0) + at.get(ids[-1], 0)) / 2
    return ((at.get(sp[0][0], 0) + at.get(sp[1][1], 0) + total) / 2) % total


def _groups_of(g: Graph, k: int, seam: bool = False):
    R = g.rounds[k] if 0 <= k < len(g.rounds) else None
    if R is None or R["first"] < 0:
        return []
    by: dict = {}
    order: list = []
    for i in range(R["first"], R["last"] + 1):
        n = g.nodes[i]
        if not _node_counts(n) or n["type"] in ("slst", "ch"):
            continue
        a = _sole_anchor(n)
        if a is None:
            continue
        if "space" in a:
            if g.spaces[a["space"]]["kind"] == "ring":
                continue
        elif g.nodes[a["node"]]["round"] == k:
            continue
        key = anchor_key(a)
        if key not in by:
            by[key] = []
            order.append(key)
        by[key].append(i)
    spaces = [s for s in g.spaces if s["round"] == k and s["kind"] == "chsp" and s["chains"]]
    out = []
    for key in order:
        ids = by[key]
        sp = group_spans(g, ids, seam)
        inside = len(ids) >= 2 and any(spans_hold(sp, s["chains"][0], s["chains"][-1]) for s in spaces)
        out.append((key, ids, inside))
    return out


def corner_groups(g: Graph, k: int, seam: bool = False) -> list:
    gs = _groups_of(g, k, seam)
    A = [x for x in gs if x[2]]
    if A:
        return [x[1] for x in A]
    mx = max((len(x[1]) for x in gs), default=0)
    if mx < 3:
        return []
    return [x[1] for x in gs if len(x[1]) == mx]


def _even_with_sides(g: Graph, k: int, groups: list, seam: bool = False) -> bool:
    n = len(groups)
    R = g.rounds[k]
    counting = [i for i in range(R["first"], R["last"] + 1)
                if _node_counts(g.nodes[i]) and g.nodes[i]["type"] not in ("slst", "ch")]
    total = len(counting)
    if not total:
        return False
    in_group = {i for ids in groups for i in ids}
    if total - len(in_group) < n:
        return False
    at = {i: q for q, i in enumerate(counting)}
    mid = sorted(_span_mid(group_spans(g, ids, seam), ids, at, total) for ids in groups)
    want = total / n
    for j in range(n):
        gap = mid[j + 1] - mid[j] if j + 1 < n else mid[0] + total - mid[n - 1]
        if abs(gap - want) > max(1.5, 0.3 * want):
            return False
    return True


def detect_stadium(g: Graph) -> bool:
    if len(g.rounds) < 2:
        return False
    R0, R1 = g.rounds[0], g.rounds[1]
    if R0["first"] < 0 or R1["first"] < 0:
        return False
    if any(r["kind"] == "row" for r in g.rounds):
        return False
    if any(g.nodes[i]["type"] != "ch" for i in range(R0["first"], R0["last"] + 1)):
        return False
    if any(s["kind"] == "ring" for s in g.spaces):
        return False
    for i in range(R1["first"], R1["last"] + 1):
        for a in g.nodes[i]["into"]:
            if "node" in a and a.get("part") == "base" and g.nodes[a["node"]]["round"] == 0:
                return True
    return False


def _declared_shape(g: Graph):
    """`graph.shape` (notation.md 3.11), the pattern's declared outline, or None."""
    return (g.pattern.get("graph") or {}).get("shape")


def detect_polygon(g: Graph, corners: str = "third", seam: bool = False):
    """(n, from, groups) of a polygon worked from the centre, or None (corners.ts `detectPolygon`).
    With a declared shape (`graph.shape`): guided mode (`guided_polygon`), else the unguided rules.
    `corners`: the declared-shape threshold (CORNER_SHARES)."""
    info = polygon_info(g, corners, seam)
    return None if info is None else (info["n"], info["from"], info["groups"])


def polygon_info(g: Graph, corners: str = "third", seam: bool = False):
    """corners.ts `detectPolygon` with the whole PolygonInfo: {n, from, groups, declared, plain}, or None."""
    decl = _declared_shape(g)
    if decl is not None:
        if decl["n"] < 3 or decl.get("rect") or detect_stadium(g):
            return None
        res = guided_polygon(g, decl["n"], frm=decl.get("from"), corners=corners, seam=seam)
        if res["info"] is not None:
            n, frm, groups = res["info"]
            return {"n": n, "from": frm, "groups": groups, "declared": True, "plain": res["plain"]}
    u = detect_polygon_unguided(g, seam)
    return None if u is None else {"n": u[0], "from": u[1], "groups": u[2], "declared": False, "plain": []}


def detect_stadium_rectangle(g: Graph, corners: str = "third", seam: bool = False):
    """corners.ts `detectStadiumRectangle`: a rectangle worked in the round both sides of a foundation
    chain, as polygon_info's dict with stadium True (declared: guided with four uneven corners), or None."""
    decl = _declared_shape(g)
    if decl is not None:
        if decl["n"] == 0 or not (decl.get("rect") or (decl["n"] == 4 and detect_stadium(g))):
            return None
        res = guided_polygon(g, 4, frm=decl.get("from"), even=False, corners=corners, seam=seam)
        if res["info"] is not None:
            n, frm, groups = res["info"]
            return {"n": n, "from": frm, "groups": groups, "declared": True, "plain": res["plain"],
                    "stadium": detect_stadium(g)}
    return _detect_stadium_rectangle_unguided(g, seam)


def _detect_stadium_rectangle_unguided(g: Graph, seam: bool = False):
    if not detect_stadium(g):
        return None
    rounds = g.rounds

    def four(k):
        R = rounds[k] if 0 <= k < len(rounds) else None
        if k < 1 or R is None or R["first"] < 0 or R["kind"] != "round":
            return None
        cg = corner_groups(g, k, seam)
        if len(cg) != 4:
            return None
        total = sum(1 for i in range(R["first"], R["last"] + 1)
                    if _node_counts(g.nodes[i]) and g.nodes[i]["type"] not in ("slst", "ch"))
        return cg if total - len({i for ids in cg for i in ids}) >= 4 else None
    per = [four(k) for k in range(len(rounds))]
    last = len(rounds) - 1
    if not per[last]:
        return None
    ks = [k for k, c in enumerate(per) if c]
    if len(ks) < 2 or len(ks) < 0.6 * (last - ks[0] + 1):
        return None
    return {"n": 4, "from": ks[0], "groups": {k: per[k] for k in ks}, "declared": False, "plain": [], "stadium": True}


def star_polygon(g: Graph, info: dict, seam: bool = False) -> bool:
    """corners.ts `starPolygon` (v0.4.2, F5): an undeclared detected polygon one of whose rounds from its
    first cornered one on is pointed (n corner groups joined only by chains dipping to one slip stitch
    into an earlier round) is a star: the flatness check judges it by the circle rule."""
    if info.get("declared") or info.get("stadium"):
        return False
    return any(_pointed_round(g, k, info["n"], seam) for k in range(info["from"], len(g.rounds)))


def _pointed_round(g: Graph, k: int, n: int, seam: bool = False) -> bool:
    R = g.rounds[k] if 0 <= k < len(g.rounds) else None
    if R is None or R["first"] < 0 or R["kind"] != "round":
        return False
    cg = corner_groups(g, k, seam)
    if len(cg) != n:
        return False
    ids = list(range(R["first"], R["last"] + 1))
    pos = {i: q for q, i in enumerate(ids)}

    def span(gr):
        sp = group_spans(g, gr, seam)
        return (pos[gr[0]], pos[gr[-1]]) if len(sp) == 1 else (pos[sp[0][0]], pos[sp[1][1]] + len(ids))
    spans = sorted(span(gr) for gr in cg)
    for j in range(len(spans)):
        frm = spans[j][1] + 1
        to = spans[j + 1][0] if j + 1 < len(spans) else spans[0][0] + len(ids)
        chains = valleys = 0
        for q in range(frm, to):
            m = g.nodes[ids[q % len(ids)]]
            if m["type"] == "ch":
                chains += 1
                continue
            a = m["into"][0] if m["into"] else None
            if a is None:
                earlier = False
            elif "space" in a:
                earlier = g.spaces[a["space"]]["round"] < k
            else:
                earlier = g.nodes[a["node"]]["round"] < k
            if m["type"] == "slst" and earlier and len(m["into"]) == 1:
                valleys += 1
                continue
            if m["type"] == "slst" and not earlier:
                continue
            return False
        if valleys != 1 or chains < 2:
            return False
    return True


# a chain space this long inside a corner group, or under it, makes the group a loop (a rosette's
# petal), not a corner (corners.ts `LOOP_CHAINS`)
LOOP_CHAINS = 7


def _loop_groups(g: Graph, k: int, cg: list, seam: bool = False) -> bool:
    """Some corner group of round k has a chain space of >= LOOP_CHAINS chains inside it or is worked
    into one (corners.ts `loopGroups`): a rosette of loops, not a polygon."""
    long = [s for s in g.spaces if s["kind"] == "chsp" and len(s["chains"]) >= LOOP_CHAINS]
    if not long:
        return False
    long_ids = {s["id"] for s in long}
    long_chain = {c for s in long for c in s["chains"]}
    for ids in cg:
        sp = group_spans(g, ids, seam)
        if any(s["round"] == k and spans_hold(sp, s["chains"][0], s["chains"][-1]) for s in long):
            return True
        for i in ids:
            a = _sole_anchor(g.nodes[i])
            if a is not None and (a["space"] in long_ids if "space" in a else a["node"] in long_chain):
                return True
    return False


def detect_polygon_unguided(g: Graph, seam: bool = False):
    """The detector without a declaration (corners.ts `detectPolygonUnguided`): rosettes of loops
    (`_loop_groups`) stay circles."""
    rounds = g.rounds
    if len(rounds) < 3 or any(r["kind"] == "row" for r in rounds):
        return None
    if detect_stadium(g):
        return None
    per = []
    for k, R in enumerate(rounds):
        if k == 0 or R["first"] < 0 or R["kind"] != "round":
            per.append(None)
            continue
        cg = corner_groups(g, k, seam)
        per.append(cg if 3 <= len(cg) <= 8 and not _loop_groups(g, k, cg, seam) and _even_with_sides(g, k, cg, seam) else None)
    last = len(rounds) - 1
    n = len(per[last]) if per[last] else 0
    if not n:
        return None
    ks = [k for k, c in enumerate(per) if c and len(c) == n]
    if len(ks) < 2:
        return None
    frm = ks[0]
    span = last - frm + 1
    if len(ks) < 0.6 * span:
        return None
    for k in range(frm, last):
        if k not in ks and k + 1 not in ks:
            return None

    def all_corners(k):
        return k >= 1 and rounds[k]["kind"] == "round" and len(corner_groups(g, k, seam)) == n
    while frm - 1 >= 1 and all_corners(frm - 1):
        frm -= 1
        ks.insert(0, frm)
    groups = {k: (per[k] if per[k] else corner_groups(g, k, seam)) for k in ks}
    return n, frm, groups


# ---- guided mode (corners.ts `guidedPlaces`, `guidedRound`, `guidedPolygon`) -----------------------
def _counting_ids(g: Graph, k: int) -> list:
    R = g.rounds[k] if 0 <= k < len(g.rounds) else None
    if R is None or R["first"] < 0:
        return []
    return [i for i in range(R["first"], R["last"] + 1) if _node_counts(g.nodes[i]) and g.nodes[i]["type"] != "slst"]


def guided_places(g: Graph, k: int, corner, seam: bool = False):
    """Places of round k: (key, ids, mass, pos, cont) in working order, and the counting total."""
    ids = _counting_ids(g, k)
    at = {i: q for q, i in enumerate(ids)}
    by: dict = {}
    order: list = []
    for i in ids:
        a = _sole_anchor(g.nodes[i])
        if a is None:
            continue
        if "space" in a:
            if g.spaces[a["space"]]["kind"] == "ring":
                continue
        elif g.nodes[a["node"]]["round"] == k:
            continue
        key = anchor_key(a)
        if key not in by:
            by[key] = []
            order.append(key)
        by[key].append(i)
    chsp = {c for s in g.spaces if s["round"] == k and s["kind"] == "chsp" for c in s["chains"]}
    places = []
    for key in order:
        lst = by[key]
        sp = group_spans(g, lst, seam)
        inside = sum(1 for i in span_ids(sp) if i in chsp and spans_hold(sp, i, i))
        mass = len(lst) - 1 + inside
        places.append({"key": key, "ids": lst, "mass": mass, "pos": _span_mid(sp, lst, at, len(ids)),
                       "cont": mass >= 1 and corner is not None and key in corner})
    return places, len(ids)


def _gap_error(pos, total, n) -> float:
    if len(pos) != n:
        return math.inf
    p = sorted(pos)
    want = total / n
    worst = 0.0
    for j in range(n):
        gap = p[j + 1] - p[j] if j + 1 < n else p[0] + total - p[n - 1]
        worst = max(worst, abs(gap - want))
    return worst


def _even_ok(pos, total, n) -> bool:
    return _gap_error(pos, total, n) <= max(1.5, 0.3 * (total / n))


def _guided_by_mass(places, total, n, strict, even):
    cand = [p for p in places if p["mass"] >= 1]
    if len(cand) < n or not total:
        return None

    def score(p):
        return p["mass"] + (1000 if p["cont"] else 0)
    ranked = sorted(cand, key=lambda p: (-score(p), p["pos"]))
    nxt = score(ranked[n]) if len(ranked) > n else -math.inf
    if not score(ranked[n - 1]) > nxt:
        return None
    chosen = ranked[:n]
    if strict and any(p["cont"] for p in chosen):
        return None
    if even and not _even_ok([p["pos"] for p in chosen], total, n):
        return None
    return sorted(chosen, key=lambda p: p["ids"][0])


def guided_arcs(g: Graph, k: int, n: int, places, total, even=True, seam: bool = False):
    """Arc corners (corners.ts `guidedArcs`): the round's free chain arcs (not inside a place); the n
    longest when strictly longer than every other free arc and every place's mass, evenly spaced."""
    R = g.rounds[k] if 0 <= k < len(g.rounds) else None
    if R is None or R["first"] < 0 or not total:
        return None
    spans = [group_spans(g, p["ids"], seam) for p in places if len(p["ids"]) >= 2]
    ids = _counting_ids(g, k)
    arcs = []
    for sp in g.spaces:
        if sp["round"] != k or sp["kind"] != "chsp" or not sp["chains"]:
            continue
        lo, hi = sp["chains"][0], sp["chains"][-1]
        if any(spans_hold(sp, lo, hi) for sp in spans):
            continue
        before = sum(1 for i in ids if i < lo)
        arcs.append({"key": f"s{sp['id']}", "ids": list(sp["chains"]), "mass": len(sp["chains"]),
                     "pos": before - 0.5, "cont": False, "arc": sp["id"]})
    if len(arcs) < n:
        return None
    ranked = sorted(arcs, key=lambda p: (-p["mass"], p["pos"]))
    m_n = ranked[n - 1]["mass"]
    nxt = ranked[n]["mass"] if len(ranked) > n else -math.inf
    place_max = max([0] + [p["mass"] for p in places])
    if not (m_n > nxt and m_n > place_max):
        return None
    chosen = ranked[:n]
    if even and not _even_ok([p["pos"] for p in chosen], total, n):
        return None
    return sorted(chosen, key=lambda p: p["ids"][0])


def guided_round(g: Graph, k: int, n: int, corner, strict=False, even=True, seam: bool = False):
    places, total = guided_places(g, k, corner, seam)
    got = _guided_by_mass(places, total, n, strict, even)
    # no corners by increase mass: the round may turn its corners with bare chain arcs
    return got if got else guided_arcs(g, k, n, places, total, even, seam)


def _corner_keys_of(g: Graph, k: int, groups, seam: bool = False) -> set:
    out = set()
    for p in groups:
        if p.get("arc") is not None:
            out.add(f"s{p['arc']}")
            out.update(f"n{i}" for i in p["ids"])
            continue
        sp = group_spans(g, p["ids"], seam)
        for i in span_ids(sp):
            out.add(f"n{i}")
        for s in g.spaces:
            if s["round"] == k and s["kind"] == "chsp" and s["chains"] and spans_hold(sp, s["chains"][0], s["chains"][-1]):
                out.add(f"s{s['id']}")
    return out


def _carry_keys(g: Graph, k: int, prev: set) -> set:
    out = set()
    R = g.rounds[k]
    if R["first"] < 0:
        return out
    for i in range(R["first"], R["last"] + 1):
        nd = g.nodes[i]
        if not _node_counts(nd) or nd["type"] == "slst":
            continue
        if any(anchor_key(a) in prev for a in nd["into"]):
            out.add(f"n{i}")
    return out


#: The share of the polygon rounds that must have their n corners for a declaration to fit, as the
#: denominator d of found * d >= span (corners.ts `CORNER_SHARES`, spec/flatness.md "Acceptance",
#: issue M12): "third" for hand-written patterns and motif generators 1-2, "half" for motif
#: generator 3 (random version 6) and later. Carried by the caller (the generator version).
CORNER_SHARES = {"third": 3, "half": 2}


def guided_accepts(found: int, span: int, corners: str = "third") -> bool:
    return found >= 1 and CORNER_SHARES[corners] * found >= span


def guided_polygon(g: Graph, n: int, frm=None, even=True, corners: str = "third", seam: bool = False) -> dict:
    """{info: (n, from, groups) | None, found, missing, plain}: corners.ts `guidedPolygon` (problem text
    omitted). `plain`: rounds whose corners do not stand out by increase mass (no heavier than the
    side places) — plain rounds of an alternate-round scheme (PolygonInfo.plain)."""
    rounds = g.rounds
    none = {"info": None, "found": [], "missing": [], "plain": []}
    if len(rounds) < 2 or any(r["kind"] == "row" for r in rounds):
        return none

    def is_round(k):
        return k >= 1 and rounds[k]["kind"] == "round" and rounds[k]["first"] >= 0
    start = frm if frm is not None and frm >= 1 else -1
    if start < 0:
        for k in range(1, len(rounds)):
            if is_round(k) and guided_round(g, k, n, None, strict=True, even=even, seam=seam):
                start = k
                break
    if start < 0:
        start = next((k for k in range(len(rounds)) if is_round(k)), -1)
    if start < 0:
        return none
    groups: dict = {}
    found, missing, plain = [], [], []
    corner = None
    for k in range(start, len(rounds)):
        if not is_round(k):
            corner = None
            continue
        gs = guided_round(g, k, n, corner, even=even, seam=seam)
        if gs:
            groups[k] = [p["ids"] for p in gs]
            found.append(k)
            in_g = {p["key"] for p in gs}
            side_max = max([0] + [p["mass"] for p in guided_places(g, k, None, seam)[0] if p["key"] not in in_g])
            if min(p["mass"] for p in gs) <= side_max:
                plain.append(k)
            corner = _corner_keys_of(g, k, gs, seam)
        else:
            missing.append(k)
            corner = _carry_keys(g, k, corner) if corner is not None else None
    if not guided_accepts(len(found), len(found) + len(missing), corners):
        return {"info": None, "found": found, "missing": missing, "plain": []}
    return {"info": (n, start, groups), "found": found, "missing": missing, "plain": plain}


def even_heights(g: Graph, r: int, h) -> bool:
    lo, hi = math.inf, 0.0
    for i in _round_ids(g, r):
        if _counts(g, i):
            lo = min(lo, float(h[i]))
            hi = max(hi, float(h[i]))
    return not hi > 1.5 * lo


def polygon_runs(g: Graph, c=None, h=None):
    """The polygon rounds (first, last, n, corner keys per round) of a piece the shared corner
    detector calls a polygon, or None (TypeScript `polygonRuns`)."""
    info = detect_polygon(g)
    if info is None:
        return None
    n, frm, dgroups = info
    decl = _declared_shape(g)
    declared = decl is not None and guided_polygon(g, decl["n"], frm=decl.get("from"))["info"] is not None
    nR = len(g.rounds)
    cache: dict = {}

    def groups_of(k):
        if k in cache:
            return cache[k]
        # a declared shape (guided detection): only its own corners; a round without them is carried
        gs = dgroups.get(k) or ([] if declared else corner_groups(g, k))
        if len(gs) != n:
            gs = None
            prev = groups_of(k - 1) if k > 0 and k - 1 >= frm else None
            R = g.rounds[k]
            if prev and R["first"] >= 0:
                out = []
                for ids in prev:
                    lo, hi = ids[0], ids[-1]
                    inside = [sp for sp in g.spaces if sp["round"] == k - 1 and sp["kind"] == "chsp" and sp["chains"]
                              and sp["chains"][0] > lo and sp["chains"][-1] < hi]
                    key = f"s{inside[(len(inside) - 1) // 2]['id']}" if inside else f"n{ids[len(ids) // 2]}"
                    mine = [i for i in range(R["first"], R["last"] + 1)
                            if _counts(g, i) and any(anchor_key(a) == key for a in g.nodes[i]["into"])]
                    if not mine:
                        out = []
                        break
                    out.append(mine)
                if len(out) == n:
                    gs = out
        if gs:
            cache[k] = gs
        return gs

    def keys_of(k):
        gs = groups_of(k)
        if not gs:
            return None
        # a corner group's first node with a leg (a group can start with a chain or a join stitch)
        firsts = [next((i for i in ids if g.nodes[i]["into"]), None) for ids in gs]
        if any(i is None for i in firsts):
            return None
        return [anchor_key(g.nodes[i]["into"][0]) for i in firsts]
    first = frm
    while first < nR and (first < 1 or (h is not None and not even_heights(g, first, h)) or not keys_of(first)):
        first += 1
    corners = {}
    last = first - 1
    # N36: a round of stitches of unlike heights does not end a polygon, only a star's
    star = star_polygon(g, {"n": n, "from": frm, "declared": declared})
    for k in range(first, nR):
        if star and h is not None and not even_heights(g, k, h):
            break
        ks = keys_of(k)
        if not ks:
            break
        corners[k] = ks
        last = k
    # one cornered round on a squaring round (graded heights) that the pattern declares the polygon's
    # first round (`shape-from:`): the squaring round made the corners, the round on it is the
    # polygon's edge (not lace; undeclared, a graded round of petals is no squaring round)
    on_squaring = (h is not None and declared and last == first and first - 1 == frm and first - 1 >= 1
                   and not even_heights(g, first - 1, h))
    if last - first + 1 < POLY_MIN_RUN and not on_squaring:
        return None
    return first, last, n, corners


def apply_outline(o: Outline, rounds, counting, chsp, Lc, gen: list, n: int) -> None:
    """SPEC_NOTES N8-N10: rest lengths from the outline layout (TypeScript `applyOutline`).
    `gen` entries (a, b, L, k, kind) are rewritten in place."""
    from .network import BEND_COURSE, BEND_WALE, COURSE, SHEAR, WALE  # noqa: F401

    def has(p):
        return p < n and o.has[p] == 1

    def dist(a, b):
        return math.sqrt((o.qx[a] - o.qx[b]) ** 2 + (o.qy[a] - o.qy[b]) ** 2)
    span = set(o.span)

    def ocourse(i):
        return o.round_kind[rounds[i]] in ("border", "polygon", "polybase")
    for idx, (a, b, L, k, t) in enumerate(gen):
        if t in (WALE, SHEAR, BEND_WALE):
            # a border stitch worked into a corner-to-corner tile: into the tile's free edge, up to a cell
            # away from the node that stands for its row end (N23)
            tile = o.tiles.get(b) if has(a) else None
            if tile is not None and counting[a]:
                gen[idx] = (a, b, math.sqrt((o.qx[a] - tile[0]) ** 2 + (o.qy[a] - tile[1]) ** 2), k, t)
                continue
            if counting[a] and has(a) and has(b) and not o.col_scale[b] > 0:
                L = dist(a, b)
            elif t == WALE and b >= n and counting[a] and has(a) and o.round_kind[rounds[a]] in ("polybase", "halfbase"):
                L = math.sqrt(o.qx[a] ** 2 + o.qy[a] ** 2)
            gen[idx] = (a, b, L, k, t)
            continue
        lo, hi = min(a, b), max(a, b)
        if t == COURSE and (o.col_scale[lo] > 0 or o.col_scale[hi] > 0):
            L = Lc(lo, hi) * (o.col_scale[lo] if o.col_scale[lo] > 0 else o.col_scale[hi])
            gen[idx] = (a, b, L, k, t)
            continue
        if not has(lo) or not has(hi):
            continue
        if lo in span and hi in span and (hi - lo == 1 or lo + 1 in span):
            L = 0.5 * (o.c[lo] + o.c[hi])
            if hi - lo == 2:
                L += o.c[lo + 1]
        elif rounds[lo] == rounds[hi] and o.round_kind[rounds[lo]] == "row":
            if any(chsp[q] for q in range(lo, hi + 1)):
                L = dist(lo, hi)
        elif rounds[lo] != rounds[hi]:
            if counting[lo] and counting[hi]:
                L = dist(lo, hi)
        elif ocourse(lo):
            if any(chsp[q] for q in range(lo, hi + 1)):
                continue
            crs = o.courses.get(rounds[lo])
            poly = crs.poly if crs is not None else (o.base if o.round_kind[rounds[lo]] == "polybase" else None)
            if poly is None:
                continue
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
            L = dist(lo, hi) * arc / path
        else:
            continue
        gen[idx] = (a, b, L, k, t)
    # N30: the cover of a row's mid ring goes round the ring: its bends are chords of the circle its tops
    # are on, its course springs the widths they have there (the straight row's 2 w coiled it up)
    at = {v: q for q, (cover, _R, _f) in enumerate(o.rings) for v in cover}
    if at:
        for idx, (a, b, L, k, t) in enumerate(gen):
            if t not in (COURSE, BEND_COURSE):
                continue
            lo, hi = min(a, b), max(a, b)
            q = at.get(lo)
            if q is not None and at.get(hi) == q:
                _cover, R, f = o.rings[q]
                arc = 0.0
                for v in range(lo, hi):
                    arc += Lc(v, v + 1) * f
                L = arc if t == COURSE else 2 * R * math.sin(min(arc / (2 * R), math.pi / 2))
            elif t == BEND_COURSE and has(lo) and has(hi) and (q is not None or hi in at or lo + 1 in at):
                L = dist(lo, hi)
            else:
                continue
            gen[idx] = (a, b, L, k, t)


# ------------------------------------------------------------------------------------------
# half polygons worked in rows from a ring (N16): TypeScript `halfLayout`, line by line
# ------------------------------------------------------------------------------------------
def _half_layout(g: Graph, out: Outline, h) -> bool:
    nR = len(g.rounds)
    if nR < 2 or g.pattern["graph"].get("shape") or not all(r["kind"] == "row" for r in g.rounds):
        return False

    def ring(a):
        return "space" in a and g.spaces[a["space"]]["kind"] == "ring" and not g.spaces[a["space"]]["chains"]
    ids0 = _round_ids(g, 0)
    st0 = [i for i in ids0 if _counts(g, i)]
    if not st0 or not all(g.nodes[i]["into"] and all(ring(a) for a in g.nodes[i]["into"]) for i in st0):
        return False
    sp0 = [sp for sp in g.spaces if sp["kind"] == "chsp" and sp["round"] == 0 and sp["chains"]]
    m = len(sp0) + 1
    if m < 2:
        return False

    def own(r):
        ids = _round_ids(g, r)
        x = {}
        C = 0.0
        for i in ids:
            x[i] = C + 0.5 * out.c[i]
            C += out.c[i]
        return ids, x, C

    def space_centre(sp, x):
        a, b = sp["chains"][0], sp["chains"][-1]
        return 0.5 * (x[a] - 0.5 * out.c[a] + x[b] + 0.5 * out.c[b])

    def place_on(V, cs, C, x, d, hi, hb, counting):
        knots = [0.0] + list(cs) + [C]
        k = 0
        while k < len(knots) - 2 and x > knots[k + 1]:
            k += 1
        f = min(max((x - knots[k]) / (knots[k + 1] - knots[k]), 0.0), 1.0) if knots[k + 1] > knots[k] else 0.5
        a, b = (V[k], V[k + 1]) if d > 0 else (V[m - k], V[m - k - 1])
        px, py = a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])
        ex, ey = b[0] - a[0], b[1] - a[1]
        L = math.sqrt(ex * ex + ey * ey) or 1.0
        nx, ny = ey / L, -ex / L
        if nx * px + ny * py < 0:
            nx, ny = -nx, -ny
        dh = hi - hb if counting else 0.0
        return px + dh * nx, py + dh * ny

    def corner_len(key):
        if key.startswith("s"):
            return float(sum(out.c[ch] for ch in g.spaces[int(key[1:])]["chains"]))
        return float(out.c[int(key[1:])])
    ids_r0, x0, C0 = own(0)
    if not C0 > 0:
        return False
    sp0.sort(key=lambda sp: sp["chains"][0])
    cs0 = [space_centre(sp, x0) for sp in sp0]
    inner = [cs0[q] - cs0[q - 1] for q in range(1, len(cs0))]
    s0 = float(np.mean(inner)) if inner else C0 / m
    R0 = s0 / (2 * math.sin(math.pi / (2 * m)))
    V = [(R0 * math.cos(math.pi * j / m), R0 * math.sin(math.pi * j / m)) for j in range(m + 1)]
    for i in ids_r0:
        if not out.c[i] > 0:
            continue
        q = place_on(V, cs0, C0, x0[i], 1, h[i], 0.0, False)
        out.qx[i], out.qy[i], out.has[i], out.region[i] = q[0], q[1], 1, 1
    out.round_kind[0] = "halfbase"
    order = [f"s{sp['id']}" for sp in sp0]
    for r in range(1, nR):
        ids, x, C = own(r)
        if not C > 0:
            break
        groups: list = []
        for i in ids:
            if not _counts(g, i):
                continue
            k = next((anchor_key(a) for a in g.nodes[i]["into"] if anchor_key(a) in order), None)
            if k is None:
                continue
            gp = next((gg for gg in groups if gg[0] == k), None)
            if gp is not None:
                gp[1].append(i)
            else:
                groups.append((k, [i]))
        if len(groups) != m - 1:
            break
        d = 1 if order.index(groups[0][0]) == 0 else -1
        if any(order.index(gp[0]) != (q if d > 0 else m - 2 - q) for q, gp in enumerate(groups)):
            break
        cs, nxt = [], []
        for key, nodes in groups:
            lo, hi_n = nodes[0], nodes[-1]
            inside = [sp for sp in g.spaces if sp["kind"] == "chsp" and sp["round"] == r and sp["chains"]
                      and sp["chains"][0] > lo and sp["chains"][-1] < hi_n]
            if inside:
                sp = inside[(len(inside) - 1) // 2]
                cs.append(space_centre(sp, x))
                nxt.append(f"s{sp['id']}")
            else:
                mid = nodes[len(nodes) // 2]
                cs.append(x[mid])
                nxt.append(f"n{mid}")
        st = [h[i] for i in ids if _counts(g, i)]
        hb = float(np.mean(st)) if st else 0.0
        if not hb > 0:
            break
        nrm = []
        for j in range(m):
            a, b = V[j], V[j + 1]
            ex, ey = b[0] - a[0], b[1] - a[1]
            L = math.sqrt(ex * ex + ey * ey) or 1.0
            nx, ny = ey / L, -ex / L
            if nx * (a[0] + b[0]) + ny * (a[1] + b[1]) < 0:
                nx, ny = -nx, -ny
            nrm.append((nx, ny))
        W = []
        for j in range(m + 1):
            if j == 0 or j == m:
                e = 0 if j == 0 else m - 1
                a, b, nn = V[e], V[e + 1], nrm[e]
                pa = (a[0] + hb * nn[0], a[1] + hb * nn[1])
                pb = (b[0] + hb * nn[0], b[1] + hb * nn[1])
                dy = pb[1] - pa[1]
                t = -pa[1] / dy if abs(dy) > 1e-12 else 0.0
                W.append((pa[0] + t * (pb[0] - pa[0]), 0.0))
            else:
                a, b = nrm[j - 1], nrm[j]
                dd = 1 + a[0] * b[0] + a[1] * b[1]
                W.append((V[j][0] + hb * (a[0] + b[0]) / dd, V[j][1] + hb * (a[1] + b[1]) / dd))
        cum = [0.0]
        for j in range(m):
            cum.append(cum[j] + math.hypot(W[j + 1][0] - W[j][0], W[j + 1][1] - W[j][1]))
        Ltot = cum[m]
        k_own, k_arc = [0.0], [0.0 if d > 0 else Ltot]
        for q, (key, nodes) in enumerate(groups):
            arc_idx = order.index(key)
            j = arc_idx + 1
            a, b = nrm[j - 1], nrm[j]
            cr = abs(a[0] * b[1] - a[1] * b[0])
            dt = a[0] * b[0] + a[1] * b[1]
            e = hb * cr / (1 + dt) if 1 + dt > 1e-12 else 0.0
            need = corner_len(order[arc_idx]) + 2 * e
            g0 = x[nodes[0]] - 0.5 * out.c[nodes[0]]
            g1 = x[nodes[-1]] + 0.5 * out.c[nodes[-1]]
            c0, c1 = g0, g1
            if g1 - g0 > need:
                c0 = min(max(cs[q] - 0.5 * need, g0), g1 - need)
                c1 = c0 + need
            k_own += [c0, c1]
            k_arc += [cum[j] - d * 0.5 * need, cum[j] + d * 0.5 * need]
        k_own.append(C)
        k_arc.append(Ltot if d > 0 else 0.0)

        def arc_of(xx):
            k = 0
            while k < len(k_own) - 2 and xx > k_own[k + 1]:
                k += 1
            f = min(max((xx - k_own[k]) / (k_own[k + 1] - k_own[k]), 0.0), 1.0) if k_own[k + 1] > k_own[k] else 0.5
            return k_arc[k] + f * (k_arc[k + 1] - k_arc[k])
        for i in ids:
            if not out.c[i] > 0:
                continue
            S = min(max(arc_of(x[i]), 0.0), Ltot)
            j = 0
            while j < m - 1 and S > cum[j + 1]:
                j += 1
            f = (S - cum[j]) / (cum[j + 1] - cum[j]) if cum[j + 1] > cum[j] else 0.0
            px = W[j][0] + f * (W[j + 1][0] - W[j][0])
            py = W[j][1] + f * (W[j + 1][1] - W[j][1])
            dh = h[i] - hb if _counts(g, i) else 0.0
            out.qx[i], out.qy[i], out.has[i], out.region[i] = px + dh * nrm[j][0], py + dh * nrm[j][1], 1, 1
        out.round_kind[r] = "half"
        V = W
        order = nxt if d > 0 else nxt[::-1]
    return out.round_kind[1] == "half"


def _mitre_rows(g: Graph, out, r1: int, last: int, row_ids, opts: dict | None = None, h=None) -> None:
    """Round 9 (TypeScript `mitreRows`): a strip whose later rows each make the same K >= 1 stacked corner
    groups `(a sts, ch 1, a sts)` is laid as the rectangle it makes -- turning 90 degrees clockwise at
    each corner, the foundation the inner edge, each corner group on the mitre."""
    if last <= r1:
        return
    n = len(g.nodes)

    def place(i):
        into = g.nodes[i]["into"] if 0 <= i < n else []
        if not into:
            return ""
        a = into[0]
        return f"s{a['space']}" if "space" in a else f"n{a['node']}"

    def groups_of(r):
        out_ = []
        for sp in g.spaces:
            if sp["kind"] != "chsp" or sp["round"] != r or not 1 <= len(sp["chains"]) <= 3:
                continue
            a, b = sp["chains"][0] - 1, sp["chains"][-1] + 1
            if a < 0 or b >= n or not _counts(g, a) or not _counts(g, b) or g.nodes[a]["round"] != r or g.nodes[b]["round"] != r:
                continue
            if place(a) == "" or place(a) != place(b) or not all(out.has[c] for c in sp["chains"]):
                continue
            out_.append(sp)
        return out_

    # the corner groups of the highest row that has any, traced down the column they stack in
    top = next((r for r in range(last, r1, -1) if groups_of(r)), -1)
    if top < 0:
        return
    cols = []
    corner_ch: set[int] = set()
    apex_nodes: list[int] = []
    for sp0 in sorted(groups_of(top), key=lambda sp: out.qx[sp["chains"][0]]):
        col: dict[int, float] = {}
        sp = sp0
        while sp is not None:
            col[sp["round"]] = float(np.mean([out.qx[c] for c in sp["chains"]]))
            corner_ch.add(sp["chains"][0])
            into = g.nodes[sp["chains"][0] - 1]["into"]
            if not into:
                return
            a0 = into[0]
            if "space" in a0:
                below = g.spaces[a0["space"]]
                if not any(x is below for x in groups_of(below["round"])):
                    return
                sp = below
            else:
                if not out.has[a0["node"]]:
                    return
                col[g.nodes[a0["node"]]["round"]] = float(out.qx[a0["node"]])
                apex_nodes.append(a0["node"])
                sp = None
        cols.append(col)
    K = len(cols)
    # (round 10) a mitre's corners stack (two rows or more besides the apex), at most four of them
    if K < 1 or K > 4 or any(min(col) != r1 or len(col) < 3 for col in cols):
        return
    # ... and the strip grows at them: at least one stitch a corner a row (an insertion's columns of V
    # stitches keep their count and are no corners)
    def stitches_of(r):
        return len([i for i in row_ids(r) if _counts(g, i)])
    if stitches_of(top) - stitches_of(r1) < K * (top - r1):
        return
    X = {r: [col[r] for col in cols] for r in range(r1, last + 1) if all(r in col for col in cols)}
    ap = X[r1]
    if any(not ap[j] > ap[j - 1] for j in range(1, K)):
        return
    ys = [float(out.qy[i]) for i in range(n) if out.has[i] and g.nodes[i]["round"] <= r1]
    if not ys:
        return
    y0 = min(ys)
    t = [(1.0, 0.0)]
    for j in range(K):
        tx, ty = t[j]
        t.append((ty, -tx))

    def nrm(j):
        return (-t[j][1], t[j][0])
    C = [(ap[0], y0)]
    for j in range(1, K):
        d = ap[j] - ap[j - 1]
        C.append((C[j - 1][0] + t[j][0] * d, C[j - 1][1] + t[j][1] * d))

    def xs_of(r):
        for q in range(min(r, last), r1 - 1, -1):
            if q in X:
                return X[q]
        return ap
    if (opts or {}).get("even_sides"):
        # (round 12) Row 1 carries the corner increase (generator 2): each apex stitch is one of three
        # or more worked into one foundation node, so the apex is the foundation's corner
        def fan(i):
            an = g.nodes[i]["into"]
            if not an or "node" not in an[0]:
                return 0
            a = an[0]["node"]
            return len([j for j in row_ids(r1) if _counts(g, j)
                        and any("node" in b and b["node"] == a and not b.get("part") for b in g.nodes[j]["into"])])
        from_foundation = len(apex_nodes) == K and all(fan(i) >= 3 for i in apex_nodes)
        _even_mitre(g, out, r1, last, row_ids, h, K, t, nrm, ap, X, xs_of, y0, corner_ch, from_foundation)
        return
    for i in range(n):
        if not out.has[i] or g.nodes[i]["round"] > last:
            continue
        xs = xs_of(max(r1, g.nodes[i]["round"]))
        x, d = float(out.qx[i]), float(out.qy[i]) - y0
        k = 0
        while k < K and xs[k] < x:
            k += 1
        j = max(0, k - 1)
        tj = t[0] if k == 0 else t[k]
        n0, n1 = nrm(j), nrm(j + 1)
        u = x - xs[j]
        out.qx[i] = C[j][0] + d * (n0[0] + n1[0]) + u * tj[0]
        out.qy[i] = C[j][1] + d * (n0[1] + n1[1]) + u * tj[1]


def _sgn1(x: float) -> float:
    """Math.sign(x) || 1"""
    return 1.0 if x > 0 else -1.0 if x < 0 else 1.0


def _even_mitre(g: Graph, out, r1: int, last: int, row_ids, h, K: int, t, nrm, ap, X, xs_of, y0: float, corners: set,
                from_foundation: bool = False) -> None:
    """Round 11 (`even_sides`, TypeScript evenMitre): the mitred strip laid side by side from mitre to
    mitre. The corner apex is Row 1's centre line; each row's run between two corner columns spans the
    inner side's length plus 2*d_c (d_c its middle's height above that line), its tops h/2 clear of
    each mitre and leaving the corner chain's width; with three corners the end runs reach the fourth
    corner's mitre likewise. The foundation lies below the apex line, eased into the inner mitres."""
    n = len(g.nodes)
    h_row: dict[int, float] = {}
    top: dict[int, float] = {}
    for r in range(0, last + 1):
        st = [i for i in row_ids(r) if _counts(g, i) and out.has[i]]
        if not st:
            continue
        h_row[r] = float(np.mean([float(h[i]) for i in st])) if h is not None else 0.0
        top[r] = float(np.mean([float(out.qy[i]) for i in st]))
    ya = y0 if from_foundation else top.get(r1, y0) - 0.5 * h_row.get(r1, 0.0)
    C = [(ap[0], ya)]
    for j in range(1, K):
        C.append((C[j - 1][0] + t[j][0] * (ap[j] - ap[j - 1]), C[j - 1][1] + t[j][1] * (ap[j] - ap[j - 1])))
    lo: dict[int, float] = {}
    hi: dict[int, float] = {}
    for i in range(n):
        if not out.has[i] or g.nodes[i]["round"] > last:
            continue
        r, c = g.nodes[i]["round"], 0.5 * float(out.c[i])
        lo[r] = min(lo.get(r, math.inf), float(out.qx[i]) - c)
        hi[r] = max(hi.get(r, -math.inf), float(out.qx[i]) + c)
    lo0, hi0 = lo.get(0, ap[0]), hi.get(0, ap[K - 1])
    cw: dict[int, float] = {}
    for sp in g.spaces:
        if (sp["kind"] == "chsp" and sp["round"] in X and sp["round"] > r1 and all(out.has[c] for c in sp["chains"])
                and sp["chains"][0] in corners):
            cw[sp["round"]] = float(sum(float(out.c[c]) for c in sp["chains"]))
    ends = K == 3
    pairs = _strip_ends(g, out, last) if ends else []
    out.rise = np.full(n, np.nan)
    out.mitre = []
    for i in range(n):
        if not out.has[i] or g.nodes[i]["round"] > last:
            continue
        r = g.nodes[i]["round"]
        xs = xs_of(max(r1, r))
        x, d = float(out.qx[i]), float(out.qy[i]) - ya
        out.rise[i] = d
        da = d
        k = 0
        while k < K and xs[k] < x:
            k += 1
        j = max(0, k - 1)
        tj = t[k]
        n0, n1 = nrm(j), nrm(j + 1)
        u = x - xs[j]
        # (with the apex on the foundation, the foundation chain lies on that line: laid as below it)
        if d < 0 or (from_foundation and d <= 1e-9):
            if 1 <= k < K and xs[k] - xs[j] > 1e-9:
                u *= max(0.5, (ap[k] - ap[j] + 2 * d) / (xs[k] - xs[j]))
            elif ends and k == 0 and xs[0] - lo.get(r, x) > 1e-9:
                u *= max(0.5, (ap[0] - lo0 + 2 * d) / (ap[0] - lo0))
            elif ends and k == K and hi.get(r, x) - xs[K - 1] > 1e-9:
                u *= max(0.5, (hi0 - ap[K - 1] + 2 * d) / (hi0 - ap[K - 1]))
        else:
            hm = h_row.get(r, 0.0)
            dc = max(0.0, (top[r] - ya if r in top else d) - 0.5 * hm)
            if 1 <= k < K and xs[k] - xs[j] > 1e-9:
                Lc, wc = ap[k] - ap[j] + 2 * dc, cw.get(r, 0.0)
                u = 0.0 if abs(u) < 1e-9 else (Lc + hm if abs(x - xs[k]) < 1e-9 else 0.5 * (hm + wc) + u * (Lc - wc) / (xs[k] - xs[j]))
            elif ends and k == 0 and xs[0] - lo.get(r, x) > 1e-9:
                wc = 0.5 * cw.get(r, 0.0)
                u = 0.0 if abs(u) < 1e-9 else -0.5 * (hm + wc) + u * (ap[0] - lo0 + 2 * dc - wc) / (xs[0] - lo[r])
            elif ends and k == K and hi.get(r, x) - xs[K - 1] > 1e-9:
                wc = 0.5 * cw.get(r, 0.0)
                u = 0.0 if abs(u) < 1e-9 else 0.5 * (hm + wc) + u * (hi0 - ap[K - 1] + 2 * dc - wc) / (hi[r] - xs[K - 1])
            if abs(u) >= 1e-9:
                da = dc + 0.5 * hm
            if r == last and (abs(u) < 1e-9 or (k < K and abs(x - xs[k]) < 1e-9)):
                out.mitre.append(i)
        # (N40) ... and every node straight out from its place along the side: measured from its corner's mitre at the
        # height of the row's tops, not at its own height, which leaned rings, fans and arches over by 45 degrees (a
        # node on the mitre itself, the corner's chain, stays on it)
        a0, a1 = (d, da) if k == 0 else (da, d)
        out.qx[i] = C[j][0] + a0 * n0[0] + a1 * n1[0] + u * tj[0]
        out.qy[i] = C[j][1] + a0 * n0[1] + a1 * n1[1] + u * tj[1]
    # N54: the two ends come to one corner when the first run is as long as the side across from it, and so is the last: the
    # rectangle closes, to within the width of the two stitches that would meet there. Every row's ends then face each
    # other across that corner's mitre, half a row's height clear of it
    if pairs:
        near = float(out.c[pairs[0][0]] + out.c[pairs[0][1]])
        if max(abs(ap[0] - lo0 - (ap[2] - ap[1])), abs(hi0 - ap[2] - (ap[1] - ap[0]))) <= near:
            out.sewn = [(a, b, 0.5 * float(out.c[a] + out.c[b])) for a, b in pairs]


def _strip_ends(g: Graph, out, last: int) -> list[tuple[int, int]]:
    """The two ends of a strip worked along its foundation, row by row (N54, TypeScript stripEnds): the foundation's two end
    chains that hold a stitch, then the first and the last stitch of each row, of those worked into the row below. None when a
    row has no two ends, or when anything is worked after the last row or into a row's end."""
    if last != len(g.rounds) - 1:
        return []
    end: dict[int, list[int]] = {}
    foot = _held_chains(g, out)

    def add(r: int, i: int) -> None:
        e = end.setdefault(r, [i, i])
        if out.qx[i] < out.qx[e[0]]:
            e[0] = i
        if out.qx[i] > out.qx[e[1]]:
            e[1] = i
    for c in foot:
        add(-1, c)
    for i, nd in enumerate(g.nodes):
        if any("node" in a and a.get("part") == "side" for a in nd["into"]):
            return []
        if _counts(g, i) and out.has[i] and all(
                (g.nodes[a["node"]]["round"] < nd["round"] or a["node"] in foot) if "node" in a
                else g.spaces[a["space"]]["round"] < nd["round"] for a in nd["into"]):
            add(nd["round"], i)
    rows = [(end[r][0], end[r][1]) for r in sorted(end)]
    whole = all(not _counts(g, i) or not out.has[i] or nd["round"] in end for i, nd in enumerate(g.nodes))
    return rows if foot and whole and all(a != b for a, b in rows) else []


def _held_chains(g: Graph, out) -> list[int]:
    """The foundation's chains that hold a stitch (N54), in the order the stitches are made."""
    span = set(out.span)
    return list(dict.fromkeys(a["node"] for nd in g.nodes for a in nd["into"]
                              if "node" in a and not a.get("part") and a["node"] in span and out.has[a["node"]]))


def find_wedges(g: Graph, r1: int, last: int, row_ids) -> list[dict]:
    """Round 11 (`wedges`, TypeScript findWedges): the short-row wedges of a row piece (notation 3.15):
    a counting stitch of row q that no row works until row p >= q + 2, the rows between all short and
    as wide (band stitches not in a chain loop): rows q + 1 .. p - 1 are a wedge {a, p, held}.
    Overlapping (nested) short rows are none."""
    n = len(g.nodes)
    first = [-1] * n
    for j in range(n):
        r = g.nodes[j]["round"]
        for a in g.nodes[j]["into"]:
            if "node" not in a or a.get("part"):
                continue
            if first[a["node"]] < 0 or r < first[a["node"]]:
                first[a["node"]] = r

    def band(r):
        return len([i for i in row_ids(r) if _counts(g, i) and not any("space" in a for a in g.nodes[i]["into"])])
    out_: list[dict] = []
    q = r1
    while q + 2 <= last:
        by: dict[int, list[int]] = {}
        for c in row_ids(q):
            if not _counts(g, c):
                continue
            p = first[c]
            if p < q + 2 or p > last:
                continue
            ok = all(g.rounds[r]["kind"] == "row" and g.rounds[r].get("short") for r in range(q + 1, p))
            if ok and any(band(r) != band(q + 1) for r in range(q + 2, p)):
                ok = False
            if ok:
                by.setdefault(p, []).append(c)
        for p, held in by.items():
            out_.append({"a": q + 1, "p": p, "held": held})
        q += 1
    return [w for w in out_ if not any(v is not w and v["a"] < w["p"] and w["a"] < v["p"] for v in out_)]


FRAME_TURN = math.pi / 12  # N32: a strip is a frame when its wedges turn it once round within this (15 degrees)
FRAME_EASE = 0.3  # ... and is laid closed when no wedge has to open or shut by more than this share of its angle


def _close_frame(plan: list, g: Graph, out, er: list, h, row_ids) -> list[int]:
    """N32 (2026-12-22, TypeScript closeFrame): a strip whose wedges turn it once round is a frame, its two
    ends sewn together at the last corner. It is laid closed: each wedge's angle is eased by the smallest
    share (least squares, Newton on the three conditions) that brings the last row's tops onto the foundation
    chain, half a chain's width off it. A strip that turns less or more than once round (FRAME_TURN), or would
    need more than FRAME_EASE of a wedge, stays open. Changes the angles in `plan`; returns the stitches of the last
    row that meet the foundation (none: open)."""
    idx = [k for k, q in enumerate(plan) if q is not None]
    qs = [plan[k] for k in idx]
    K = len(qs)
    if K < 3 or any(q[4] != qs[0][4] for q in qs):
        return []
    last = max([er[i] for i in range(len(er)) if out.has[i] and er[i] == g.nodes[i]["round"]], default=-1)
    if last < qs[-1][0]["p"]:
        return []
    band = [i for i in row_ids(last) if _counts(g, i) and out.has[i] and any("node" in a and not a.get("part") for a in g.nodes[i]["into"])]
    if not band:
        return []
    xm, ym = float(np.mean([out.qx[i] for i in band])), float(np.mean([out.qy[i] for i in band]))
    total = qs[0][4] * 2 * math.pi
    if abs(sum(q[5] for q in qs) - 2 * math.pi) > FRAME_TURN:
        return []
    base = [i for i in row_ids(0) if out.has[i] and g.nodes[i]["type"] == "ch"]
    seam = 0.5 * float(np.mean([out.c[i] for i in base])) if base else 0.5 * float(h[band[0]])
    e = np.zeros(K)
    t = np.array([q[4] * q[5] for q in qs])
    for it in range(12):
        th = t * (1 + e)

        def put(x, y, k0):
            for k in range(k0, -1, -1):
                _, Y0, dY, xp, _, _ = qs[k]
                c, sn = math.cos(th[k]), math.sin(th[k])
                vx, vy = x - xp, y - Y0 - dY
                x, y = xp + c * vx - sn * vy, Y0 + sn * vx + c * vy
            return x, y
        E = put(xm, ym, K - 1)
        r = np.array([xm - E[0], -seam - E[1], total - float(np.sum(th))])
        if it > 0 and abs(r[0]) + abs(r[1]) < 1e-10 and abs(r[2]) < 1e-12:
            break
        # a wedge's share moves the end about its pivot, where the wedges before it have put that
        J = np.zeros((3, K))
        for k, q in enumerate(qs):
            px, py = put(q[3], q[1], k - 1)
            J[:, k] = [-(E[1] - py) * t[k], (E[0] - px) * t[k], t[k]]
        A = J @ J.T
        if not abs(np.linalg.det(A)) > 1e-9:
            return []
        e = e + J.T @ np.linalg.solve(A, r)
    if not np.all(np.abs(e) <= FRAME_EASE):
        return []
    for k, j in enumerate(idx):
        plan[j] = (*plan[j][:5], plan[j][5] * (1 + float(e[k])))
    return band


def _turn_wedges(g: Graph, out, wedges: list, y_start: dict, y_end: float, heading_rows: list, h, row_ids) -> None:
    """Round 11 (TypeScript turnWedges): a strip with short-row wedges is turned at each about its pivot
    (the boundary of the held and worked stitches of the row under the wedge) by theta = H/rho, each
    wedge row by its share, every later row by theta, last wedge first; a heading row (into row ends)
    first laid stitch by stitch beside the row end it is worked into, turning with that row."""
    n = len(g.nodes)

    def ys(r):
        return y_start.get(r, y_end)
    er = [g.nodes[i]["round"] for i in range(n)]
    for hr in heading_rows:
        ids = row_ids(hr)
        st = [i for i in ids if _counts(g, i) and out.has[i] and g.nodes[i]["into"] and "node" in g.nodes[i]["into"][0]]
        if not st:
            continue
        sts = set(st)
        off = {}
        for i in ids:
            if not out.has[i] or i in sts:
                continue
            j = st[0]
            for k in st:
                if abs(k - i) < abs(j - i):
                    j = k
            off[i] = (j, out.qx[i] - out.qx[j], out.qy[i] - out.qy[j])

        def anc(i):
            return g.nodes[i]["into"][0]["node"]
        down = out.qy[anc(st[0])] >= out.qy[anc(st[-1])]
        groups: dict[int, list[int]] = {}
        for i in st:
            groups.setdefault(anc(i), []).append(i)
        for a, grp in groups.items():
            ha = float(h[a]) if h[a] > 0 else float(np.mean([float(h[i]) for i in grp]))
            for k, i in enumerate(grp):
                sg = _sgn1(out.qx[i] - out.qx[a])
                f = (k + 0.5) / len(grp)
                out.qx[i] = out.qx[a] + sg * (0.5 * out.c[a] + float(h[i]))
                out.qy[i] = out.qy[a] - ha + ((1 - f) if down else f) * ha
                er[i] = g.nodes[a]["round"]
        for i, (j, dx, dy) in off.items():
            out.qx[i] = out.qx[j] + dx
            out.qy[i] = out.qy[j] + dy
            er[i] = er[j]
    plan = []
    for w in wedges:
        q = w["a"] - 1
        Y0 = ys(w["a"])
        dY = ys(w["p"]) - Y0
        A: list[int] = []
        for i in row_ids(w["a"]):
            if _counts(g, i):
                for a in g.nodes[i]["into"]:
                    if "node" in a and not a.get("part") and g.nodes[a["node"]]["round"] == q and out.has[a["node"]] and a["node"] not in A:
                        A.append(a["node"])
        H = [c for c in w["held"] if out.has[c]]
        if not A or not H or not dY > 0:
            plan.append(None)
            continue
        sgn = _sgn1(float(np.mean([out.qx[i] for i in A])) - float(np.mean([out.qx[i] for i in H])))
        if sgn > 0:
            xh = max(out.qx[i] + 0.5 * out.c[i] for i in H)
            xa = min(out.qx[i] - 0.5 * out.c[i] for i in A)
        else:
            xh = min(out.qx[i] - 0.5 * out.c[i] for i in H)
            xa = max(out.qx[i] + 0.5 * out.c[i] for i in A)
        xp = 0.5 * (xh + xa)
        rho, Hb = 0.0, 0.0
        for r in range(w["a"], w["p"]):
            bnd = [i for i in row_ids(r) if _counts(g, i) and out.has[i] and any("node" in a and not a.get("part") for a in g.nodes[i]["into"])]
            if not bnd:
                continue
            Hb += float(np.mean([float(h[i]) for i in bnd]))
            for i in bnd:
                rho = max(rho, sgn * (out.qx[i] - xp) + 0.5 * out.c[i])
        if not rho > 0 or not Hb > 0:
            plan.append(None)
            continue
        plan.append((w, Y0, dY, xp, sgn, Hb / rho))
    band = _close_frame(plan, g, out, er, h, row_ids)
    for P in reversed(plan):
        if P is None:
            continue
        w, Y0, dY, xp, sgn, theta = P
        for i in range(n):
            if not out.has[i] or er[i] < w["a"]:
                continue
            vx = out.qx[i] - xp
            if er[i] >= w["p"]:
                ang = sgn * theta
                vy = out.qy[i] - Y0 - dY
            else:
                yr = ys(er[i] + 1)
                ang = sgn * theta * (yr - Y0) / dY
                vy = out.qy[i] - yr
            c, sn = math.cos(ang), math.sin(ang)
            out.qx[i] = xp + c * vx - sn * vy
            out.qy[i] = Y0 + sn * vx + c * vy
    # N54: the closed frame's last row meets the foundation, each stitch the nearest chain that holds one, when the two are
    # equally long (to within a stitch at each end) and nothing is worked into the last row
    if not band or any(rd["kind"] == "round" for rd in g.rounds):
        return
    into = [(nd["round"], a["node"]) for nd in g.nodes for a in nd["into"] if "node" in a and not a.get("part")]
    base = _held_chains(g, out)
    if not base or any(a in set(band) and r > g.nodes[a]["round"] for r, a in into):
        return
    if abs(sum(float(out.c[i]) for i in band) - sum(float(out.c[i]) for i in base)) > float(out.c[band[0]] + out.c[band[-1]]):
        return
    for a in band:
        b = min(base, key=lambda q: math.hypot(out.qx[a] - out.qx[q], out.qy[a] - out.qy[q]))
        out.sewn.append((a, b, 0.5 * float(out.c[b])))

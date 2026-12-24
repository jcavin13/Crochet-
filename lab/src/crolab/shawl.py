"""Shawls made in turned rows from the middle of the long edge (spec/physics.md §7.9): the triangle with a spine, the half
circle, the crescent. Port of `app/src/core/sim/shawl.ts`, whose comments say why; the names are the same.

`find_shawl` reads the shape off the stitches, `shawl_layout` draws it flat as it is pinned out, and `shawl_pins` says where a
blocker puts the wire and the pins.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

SHAWL_MIN_ROWS = 7
EDGE_ROWS = 0.9
CHAIN_ROOM = (1, 0.95, 0.95, 0.85, 0.75)
LEAN, LEAN_EDGE = 0.2, 0.6
#: §7.9: the sizes a shawl is tried at, how closely it is solved, in how many steps its size is found, and how many past steps are looked back on
SHAWL_S_MIN, SHAWL_S_MAX, SHAWL_GTOL, SHAWL_STEPS, SHAWL_PAIRS = 0.9, 1.2, 3e-4, 4, 8


def _body(n: int) -> int:
    """The rows before the border, which has points of its own."""
    return n - min(4, n >> 2)


def _room(m: int) -> float:
    return CHAIN_ROOM[min(m, len(CHAIN_ROOM) - 1)]


def _drop(m: int) -> float:
    return 0.0 if m < 3 else 0.2 if m < 6 else 0.33


@dataclass
class Rows:
    n: int
    st: list
    dir: list
    W: np.ndarray
    y: np.ndarray
    H: np.ndarray


@dataclass
class Shawl:
    kind: str
    A: float
    R0: float
    qx: np.ndarray
    qy: np.ndarray
    has: np.ndarray
    d: np.ndarray
    pull: np.ndarray
    ends: list
    rho: np.ndarray
    v: np.ndarray
    at: object = field(default=None, repr=False)
    above: object = field(default=None, repr=False)


@dataclass
class ShawlPins:
    nodes: list
    targets: np.ndarray
    points: int
    pointed: bool
    each: float


def _read_rows(g, w, h, counting, anchors) -> Rows | None:
    nR, n = len(g.rounds), len(g.nodes)
    if getattr(g, "pieces", None) or nR < SHAWL_MIN_ROWS:
        return None
    for k, r in enumerate(g.rounds):
        if r["first"] < 0 or r["kind"] != "row" or r.get("short") or r.get("reversed") or (k > 0 and not r.get("turned")):
            return None
    c, run = np.zeros(n), np.zeros(n, int)
    for i in range(n):
        if counting[i]:
            c[i] = w[i]
    for s in g.spaces:
        if s["kind"] == "chsp":
            for k in s["chains"]:
                run[k] = len(s["chains"])
                if not counting[k]:
                    c[k] = w[k] * _room(len(s["chains"]))
    out = Rows(nR, [], [], np.zeros(nR), np.zeros(n), np.zeros(nR))
    for r, R in enumerate(g.rounds):
        st, cum, H = [], 0.0, 0.0
        for i in range(R["first"], R["last"] + 1):
            out.y[i] = cum + 0.5 * c[i]
            cum += c[i]
            if not counting[i]:
                continue
            st.append(i)
            a = anchors[i][0] if anchors[i] else None
            H += h[i] + (_drop(run[a]) * run[a] * w[a] if a is not None and a < n and not counting[a] else 0.0)
        if len(st) < 2:
            return None
        d = -1 if r % 2 else 1
        for i in range(R["first"], R["last"] + 1):
            out.y[i] = d * (out.y[i] - 0.5 * cum)
        out.st.append(st)
        out.dir.append(d)
        out.W[r], out.H[r] = cum, H / len(st)
    return out


def find_shawl(g, w, h, counting, anchors) -> tuple[str, float, float, Rows] | None:
    """The shape the rows make (kind, A, R0, rows), or None when they make none of these."""
    rows, n = _read_rows(g, w, h, counting, anchors), len(g.nodes)
    if rows is None:
        return None

    def foot(i: int, r: int) -> float:
        s = 0.0
        for a in anchors[i]:
            if a >= n or g.nodes[a]["round"] != r - 1:
                return math.nan
            s += rows.y[a]
        return s / len(anchors[i]) if anchors[i] else math.nan

    first = set()
    for i in rows.st[0]:
        a = g.nodes[i]["into"][0] if g.nodes[i]["into"] else None
        first.add(None if a is None else ("s", a["space"]) if "space" in a else ("n", a["node"]))
    if len(first) != 1 or None in first:
        return None
    good = 0
    for r in range(1, rows.n):
        st, half = rows.st[r], 0.5 * rows.W[r - 1]
        a, b, near = foot(st[0], r), foot(st[-1], r), max(0.12 * half, 2.2 * w[st[0]])
        if abs(a) >= half - near and abs(b) >= half - near and a * b < 0:
            good += 1
    if good < EDGE_ROWS * (rows.n - 1):
        return None
    sum_a = sum_h = wings = lo = to = 0.0
    wider, D = 1.0, rows.H[0]
    deep, body = D, _body(rows.n)
    for r in range(1, rows.n):
        H, half = rows.H[r], 0.5 * rows.W[r - 1]
        s1 = sy = syy = d1 = dy = 0.0
        if r < body and half > 2.5 * H:
            for i in rows.st[r]:
                y0 = foot(i, r)
                ay = abs(y0)
                if not ay <= 0.8 * half or ay < 0.6 * H:
                    continue
                d = ((-1 if y0 < 0 else 1) * (rows.y[i] - y0)) / H
                s1 += 1
                sy += ay
                syy += ay * ay
                d1 += d
                dy += d * ay
        det = s1 * syy - sy * sy
        if s1 >= 6 and det > 1e-9 * s1 * syy:
            sum_a += (H * (d1 * syy - dy * sy)) / det
            sum_h += H
            more = (H * (s1 * dy - sy * d1)) / det
            wider *= 1 + more
            wings += 0.5 * rows.W[r] - half * (1 + more)
            lo = lo or D
            to = D + H
        D += H
        if r < body:
            deep = D
    if not sum_h > 0:
        return None
    A, last = sum_a / sum_h, rows.W[body - 1]
    R0 = (to - wider * lo) / (wider - 1) if wider > 1 else math.inf
    if A > 0.5:
        return ("triangle", 1.0 if abs(A - 1) < 0.3 else A, 0.0, rows) if A < 2.2 else None
    if A < -0.5:
        return None
    if wings / sum_h < 0.6:
        return ("half circle", 0.0, 0.0, rows) if R0 < 0.35 * deep and abs(last / (math.pi * deep) - 1) < 0.5 else None
    bent = max(R0, 0.3 * deep)
    return ("crescent", 0.0, bent, rows) if R0 < 5 * deep and last > 1.6 * deep and last / (bent + deep) < 1.9 * math.pi else None


def _parabola(xs, ys):
    """The least squares of y = a + b x + c x x."""
    k = 1 / xs[-1]
    s, t = [0.0] * 5, [0.0] * 3
    for x, y in zip(xs, ys):
        x, p = x * k, 1.0
        for q in range(5):
            s[q] += p
            if q < 3:
                t[q] += p * y
            p *= x
    M = [[s[0], s[1], s[2], t[0]], [s[1], s[2], s[3], t[1]], [s[2], s[3], s[4], t[2]]]
    for q in range(3):
        for r in range(3):
            if r != q:
                f = M[r][q] / M[q][q]
                for e in range(q, 4):
                    M[r][e] -= f * M[q][e]
    a, b, c = (M[q][3] / M[q][q] for q in range(3))
    return lambda x: a + (b + c * x * k) * x * k


def shawl_layout(g, w, h, counting, anchors) -> Shawl | None:
    """The shawl drawn flat, its long edge along the top and the rows going down; the start at the origin."""
    found = find_shawl(g, w, h, counting, anchors)
    if found is None:
        return None
    kind, A, R0, rows = found
    n = len(g.nodes)
    ends = [(st[0], st[-1]) if rows.dir[r] > 0 else (st[-1], st[0]) for r, st in enumerate(rows.st)]
    out = Shawl(kind, A, R0, np.full(n, np.nan), np.full(n, np.nan), np.zeros(n, bool), np.zeros(rows.n), np.zeros(rows.n), ends,
                np.full(n, np.nan), np.full(n, np.nan))
    n0 = _body(rows.n)
    if kind == "crescent":
        _draw(out, g, w, h, counting, anchors, rows, lambda r, d: (0.5 * rows.W[min(r, n0 - 1)]) / (R0 + d))
        half = _parabola(list(out.d[:n0]), [0.5 * x for x in rows.W[:n0]])
        first, d0, mid = max(h[ends[0][0]], h[ends[0][1]]), out.d[0], 0.5 * out.d[n0 - 1]
        quick = (1.6 * (half(mid) - half(d0))) / (mid - d0)
        _draw(out, g, w, h, counting, anchors, rows, lambda r, d: max(0.5 * first, min(half(d), first + quick * (d - d0))) / (R0 + d))
    else:
        _draw(out, g, w, h, counting, anchors, rows, lambda r, d: 0.5 * math.pi)
    return out


def _draw(out: Shawl, g, w, h, counting, anchors, rows: Rows, turn) -> None:
    kind, A, R0, n = out.kind, out.A, out.R0, len(g.nodes)
    tri = kind == "triangle"
    out.has[:] = False
    cos1 = 1 / math.sqrt(1 + A * A)
    sin1, full = A * cos1, A + 1 / A if tri else 0.0

    def put(i, x, y):
        out.qx[i], out.qy[i], out.has[i] = x, y, True

    def place(r, v, rho, d):
        if tri:
            s, t = -1 if v < 0.5 else 1, rho * (abs(2 * v - 1) * full - A)
            return s * (sin1 * rho + cos1 * t), -cos1 * rho + sin1 * t
        th = (2 * v - 1) * turn(r, d)
        return (R0 + rho) * math.sin(th), R0 - (R0 + rho) * math.cos(th)

    def outward(r, v, d):
        if tri:
            return (0.0, -1.0) if abs(v - 0.5) < 1e-6 else ((-1 if v < 0.5 else 1) * sin1, -cos1)
        th = (2 * v - 1) * turn(r, d)
        return math.sin(th), -math.cos(th)

    def seat(r, left, d, D):
        m = len(left)
        L = 2 * d * full if tri else 2 * turn(r, d) * (R0 + d)
        gap = [max(rows.y[left[k]] - rows.y[left[k - 1]], 1e-6) for k in range(1, m)]
        total, foot = sum(gap), []
        for k, i in enumerate(left):
            q, c = 0.0, 0
            if r:
                for a in anchors[i]:
                    if a < n and out.has[a]:
                        v = out.v[a]
                        s = -1 if ((k - 0.5 * (m - 1)) if abs(v - 0.5) < 1e-3 else v - 0.5) < 0 else 1
                        q += s * (out.rho[a] * (abs(2 * v - 1) * full - A) + A * d) if tri else (2 * v - 1) * turn(r - 1, D) * (R0 + d)
                        c += 1
            foot.append(0.5 * L + q / c if c else math.nan)
        x, p, e = [0.0] * m, [0.0] * m, [0.0] * m
        t = L / total
        lean, wide = (LEAN_EDGE if r >= _body(rows.n) else LEAN) / (rows.H[r] * rows.H[r]), (total * t) / (m - 1)
        x[m - 1] = L
        for k in range(1, m - 1):
            a, b = 1 / (gap[k - 1] * t * wide), 1 / (gap[k] * t * wide)
            f = 0.0 if math.isnan(foot[k]) else lean
            den = a + b + f - a * p[k - 1]
            p[k] = b / den
            e[k] = (a * gap[k - 1] * t - b * gap[k] * t + (f * foot[k] if f else 0.0) + a * e[k - 1]) / den
        for k in range(m - 2, 0, -1):
            x[k] = e[k] + p[k] * x[k + 1]
        for k, i in enumerate(left):
            out.v[i] = x[k] / L
        return L

    def hang(r, p, q, d):
        px, py = out.qx[p], out.qy[p]
        dx, dy = out.qx[q] - px, out.qy[q] - py
        chord, L, prev, at = math.sqrt(dx * dx + dy * dy), 0.0, p, {}
        for i in range(p + 1, q + 1):
            if g.nodes[i]["type"] == "picot":
                continue
            L += 0.5 * (w[prev] + w[i])
            at[i] = L
            prev = i
        v = 0.5 * (out.v[p] + out.v[q])
        nx, ny = outward(r, 0.5 if tri and abs(v - 0.5) < 0.02 else v, d)
        low = 0.45 * math.sqrt(L * L - chord * chord) if L > chord else 0.0
        for i in range(p + 1, q):
            if g.nodes[i]["type"] == "picot":
                out.v[i] = out.v[i - 1]
                ox, oy = outward(r, out.v[i], d)
                put(i, out.qx[i - 1] + h[i] * ox, out.qy[i - 1] + h[i] * oy)
                out.rho[i] = out.rho[i - 1] + h[i]
                continue
            t = at[i] / L
            b = low * math.sin(math.pi * t)
            put(i, px + t * dx + b * nx, py + t * dy + b * ny)
            out.rho[i] = out.rho[p] + t * (out.rho[q] - out.rho[p]) + b
            out.v[i] = out.v[p] + t * (out.v[q] - out.v[p])

    def above(r, i):
        v, d, q = out.v[i], out.d[r], g.nodes[i]["round"]
        if tri:
            s = -1 if v < 0.5 else 1
            return 0.5 if abs(v - 0.5) < 1e-3 else 0.5 + (0.5 * s * (out.rho[i] * (abs(2 * v - 1) * full - A) + A * d)) / (d * full)
        return 0.5 + (0.5 * (2 * v - 1) * turn(q, out.d[q])) / turn(r, d)

    out.at = lambda r, v, rho: place(r, v, rho, out.d[r])
    out.above = above
    D = 0.0
    for r in range(rows.n):
        st, R = rows.st[r], g.rounds[r]
        left = st if rows.dir[r] > 0 else st[::-1]
        rho, d, L = [0.0] * len(left), D + rows.H[r], 0.0
        for _ in range(2):
            L = seat(r, left, d, D)
            out.pull[r] = L / rows.W[r]
            for k, i in enumerate(left):
                v = out.v[i]
                nx, ny = outward(r, v, d)
                px, py = place(r, v, d, d)
                ax = ay = base = 0.0
                m = 0
                for a in anchors[i]:
                    if a < n and out.has[a]:
                        ax += out.qx[a]
                        ay += out.qy[a]
                        base += 0.5 * (D + out.rho[a]) if counting[a] else out.rho[a]
                    m += 1
                m = m or 1
                ax, ay, base = ax / m, ay / m, base / m
                across = (px - ax) * -ny + (py - ay) * nx
                rho[k] = base + math.sqrt(max(h[i] * h[i] - across * across, 0.1225 * h[i] * h[i]))
            s = W = 0.0
            for k, i in enumerate(left):
                if abs(out.v[i] - 0.5) <= 0.45:
                    s += w[i] * rho[k]
                    W += w[i]
            d = s / W if W > 0 else D + rows.H[r]
        reach, at = 3 * rows.H[r], [out.v[i] * L for i in left]
        lo = hi = 0
        s = W = 0.0
        level = [0.0] * len(left)
        for k in range(len(left)):
            while hi < len(left) and at[hi] <= at[k] + reach:
                s += w[left[hi]] * rho[hi]
                W += w[left[hi]]
                hi += 1
            while at[lo] < at[k] - reach:
                s -= w[left[lo]] * rho[lo]
                W -= w[left[lo]]
                lo += 1
            level[k] = s / W
        for k, i in enumerate(left):
            out.rho[i] = d if k in (0, len(left) - 1) else max(D + (0.2 if r else 0.8) * (d - D), d + rho[k] - level[k])
            put(i, *place(r, out.v[i], out.rho[i], d))
        out.d[r] = d
        p = -1
        for i in range(R["first"], R["last"] + 1):
            if not counting[i]:
                continue
            if p >= 0 and i > p + 1:
                hang(r, p, i, d)
            p = i
        top = st[0]
        foot = anchors[top][0] if anchors[top] and anchors[top][0] < n and out.has[anchors[top][0]] else -1
        fx, fy = (0.0, 0.0) if foot < 0 else (out.qx[foot], out.qy[foot])
        for i in range(R["first"], top):
            out.v[i] = out.v[top]
            t = (i - R["first"] + 1) / (top - R["first"] + 1)
            put(i, fx + t * (out.qx[top] - fx), fy + t * (out.qy[top] - fy))
            out.rho[i] = D + t * (d - D)
        for i in range(p + 1, R["last"] + 1):
            out.v[i] = out.v[p]
            nx, ny = outward(r, out.v[p], d)
            put(i, out.qx[p] + h[i] * nx, out.qy[p] + h[i] * ny)
            out.rho[i] = out.rho[p] + h[i]
        D = d


def row_fit(s: Shawl, last: int | None = None) -> list[float]:
    """The mean of `pull` over every four rows of the body that follow each other, from the fifth row on
    (no further than row `last`, when only so much is made)."""
    n = _body(len(s.d)) if last is None else min(_body(len(s.d)), last + 1)
    return [float(np.mean(s.pull[r:r + 4])) for r in range(4, n - 3)]


def shawl_pins(s: Shawl, g, w, h, counting, last: int, spacing: float) -> ShawlPins:
    """A pin in each wing tip, one in every point of the lower edge and one at the end of the spine; the row ends on a wire."""
    R, (a, b) = g.rounds[last], s.ends[last]
    ids = [i for i in range(R["first"], R["last"] + 1) if g.nodes[i]["type"] != "slst" and g.nodes[i].get("role") != "tch" and i not in (a, b)]
    ids.sort(key=lambda i: (s.v[i], i))
    st = [i for i in ids if counting[i]]
    hm = sum(h[i] for i in st) / max(1, len(st))
    length, (px, py) = 0.0, s.at(last, 0, s.d[last])
    for k in range(1, 201):
        x, y = s.at(last, k / 200, s.d[last])
        length += math.sqrt((x - px) * (x - px) + (y - py) * (y - py))
        px, py = x, y

    def every(t):
        return length / max(1, len(t))

    def regular(t, most=1.7):
        gap = max([0.0] + [s.v[t[k]] - s.v[t[k - 1]] for k in range(1, len(t))])
        return len(t) >= 4 and every(t) >= 0.6 * spacing and gap * length < max(most * every(t), spacing)

    def place_of(i):
        x = g.nodes[i]["into"][0] if g.nodes[i]["into"] else None
        return math.nan if x is None else -1 - x["space"] if "space" in x else x["node"]

    fans, k = [], 0
    while k < len(st):
        e = k + 1
        while e < len(st) and place_of(st[e]) == place_of(st[k]):
            e += 1
        if e - k >= 5:
            fans.append(st[(k + e - 1) >> 1])
        k = e

    def high():
        out, dip, near, top = [], (2.5 * w[st[0]]) / length, (9 * w[st[0]]) / length, []
        for k, i in enumerate(ids):
            lo = hi = s.rho[i]
            q = k - 1
            while q >= 0 and s.v[i] - s.v[ids[q]] <= near:
                lo, hi = min(lo, s.rho[ids[q]]), max(hi, s.rho[ids[q]])
                q -= 1
            q = k + 1
            while q < len(ids) and s.v[ids[q]] - s.v[i] <= near:
                lo, hi = min(lo, s.rho[ids[q]]), max(hi, s.rho[ids[q]])
                q += 1
            if hi - lo >= 0.5 * hm and s.rho[i] >= 0.5 * (lo + hi):
                top.append(i)
        k = 0
        while k < len(top):
            e, hi = k, -math.inf
            while e < len(top) and (e == k or s.v[top[e]] - s.v[top[e - 1]] <= dip):
                hi = max(hi, s.rho[top[e]])
                e += 1
            at = [i for i in top[k:e] if s.rho[i] >= hi - 0.05 * hm]
            out.append(at[(len(at) - 1) >> 1])
            k = e
        return out

    sure = next((t for t in ([i for i in ids if g.nodes[i]["type"] == "picot"], fans) if regular(t, 2.6)), None)
    tips = high() if sure is None else sure
    pointed, points = sure is not None or regular(tips), list(tips)
    if not pointed:
        m = max(2, math.floor((0.5 * length) / spacing + 0.5))
        step, take = 1 / (2 * m), []
        for q in range(1, 2 * m):
            best = -1
            for i in st:
                off = abs(s.v[i] - q * step)
                if off <= 0.35 * step and (best < 0 or s.rho[i] - 2 * off * length * 0.1 > s.rho[best] - 2 * abs(s.v[best] - q * step) * length * 0.1 + 1e-9):
                    best = i
            if best >= 0 and best not in take:
                take.append(best)
        points = take
    spine = -1
    if s.kind == "triangle":
        for i in ids:
            if spine < 0 or abs(s.v[i] - 0.5) < abs(s.v[spine] - 0.5) - 1e-9:
                spine = i
        ordered = sorted(points, key=lambda i: s.v[i])
        mid = ([ordered[len(ordered) >> 1]] if len(ordered) % 2 else []) if pointed else \
            [i for i in points if abs(s.v[i] - 0.5) * length < 0.6 * spacing]
        if len(mid) == 1:
            spine = mid[0]
        points = [i for i in points if i not in mid] + [spine]
    points.sort(key=lambda i: s.v[i])

    def over(i):
        f, k = -1, i
        while True:
            while k > 0 and not g.nodes[k]["into"] and g.nodes[k - 1]["round"] == g.nodes[k]["round"]:
                k -= 1
            at = g.nodes[k]["into"][0] if g.nodes[k]["into"] else None
            if at is None or "space" not in at or g.spaces[at["space"]]["kind"] != "chsp" or not g.nodes[k]["round"] > last - 4:
                break
            c = g.spaces[at["space"]]["chains"]
            f, k = c[len(c) >> 1], c[0]
        return s.v[i] if f < 0 else s.above(last, f)

    usual = [i for i in points if i != spine]
    out = sum(s.rho[i] for i in usual) / max(1, len(usual))
    nodes = [a, *points, b]
    m, side = len(nodes), len(usual) >> 1

    def both(k):
        return 0.5 * (over(usual[k]) + 1 - over(usual[len(usual) - 1 - k]))
    count = len(usual) if spine < 0 else side
    ys = [both(k) for k in range(count)]
    sk, sv, skk, skv = sum(range(count)), sum(ys), sum(k * k for k in range(count)), sum(k * y for k, y in enumerate(ys))
    step = (count * skv - sk * sv) / (count * skk - sk * sk) if count > 1 else 0.0
    x0 = (sv - step * sk) / max(1, count)
    if spine >= 0 and side:
        frm = side - (0 if spine in tips else 0.5)
        step = min(sum((frm - k) * (0.5 - ys[k]) for k in range(side)) / sum((frm - k) * (frm - k) for k in range(side)), 0.5 / (frm + 0.25))
        x0 = 0.5 - frm * step
    T = []
    for k, i in enumerate(nodes):
        u = k - 1
        even = x0 + u * step if spine < 0 or u < side else 1 - x0 - (m - 3 - u) * step
        v = 0.5 if i == spine else 0 if i == a else 1 if i == b else even if pointed else 0.5 * (s.v[i] + 1 - s.v[nodes[m - 1 - k]])
        T.append(s.at(last, v, s.d[last] if i in (a, b) else max(s.rho[i], out) if i == spine else out))
    for r in range(last):
        for i in s.ends[r]:
            nodes.append(i)
            T.append((s.qx[i], s.qy[i]))
    return ShawlPins(nodes, np.array(T, float), m, pointed, length / (m - 1))


def shawl_tension(net, Y: np.ndarray, sel: np.ndarray, k_course: float) -> float:
    """How far the courses and wales are stretched on the whole, slack loops and all, as the force of a chain stretched so."""
    from .network import COURSE, WALE
    q = sel & ((net.kind == WALE) | (net.kind == COURSE)) & (net.i < net.n_nodes) & (net.j < net.n_nodes)
    d = np.linalg.norm(Y[net.i[q], :2] - Y[net.j[q], :2], axis=1).sum()
    return k_course * float(net.params.stiffness("ch")) * (d / net.L[q].sum() - 1)

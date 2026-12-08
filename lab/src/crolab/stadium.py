"""E2o (round 12, spec/physics.md section 7.1; TypeScript `app/src/core/sim/stadium.ts`): an oval
worked round both sides of a foundation chain (flatness ovalParts: notation 3.9 "working along the
other side of the chain", not a rectangle in the round) has a stadium for its reference, not E2's disc.

The foundation chain lies straight; its two end chains (three or more stitches of round 1, the turns)
are the centres of the half-circle ends. The straight sides are as long as round 1's stitches along
them (the mean of the two sides), the chain between the end chains drawn out to that length (never
shorter than the chain itself). Round k's nodes with a course contribution (N1 c > 0) lie on the
stadium at distance d_k (the summed mean stitch heights of rounds 1..k) from that segment, perimeter
2L + 2 pi d_k, spread by their course coordinate u; the start and direction are fitted (circular mean)
to the stitches below, each stitch's anchor projected onto its stadium (round 1's two sides told apart
by the anchor's `part: base`).

`crolab.network.build_network` takes the wale, shear and wale-bend rest lengths, the foundation
chain's course rest lengths and the course bends' chord from it; `crolab.embedding` places the nodes
at it."""
from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from .graph import Graph


@dataclass
class Stadium:
    qx: np.ndarray
    qy: np.ndarray
    has: np.ndarray
    S: np.ndarray       # arc length on its round's stadium (nan: none)
    per: np.ndarray     # per round: its stadium's perimeter (0: none)


def _mean(xs) -> float:
    s = 0.0
    for x in xs:
        s += x
    return s / len(xs)


def is_oval(g: Graph) -> bool:
    """TypeScript `ovalParts(g) !== null`: worked round both sides of a foundation chain, and not a
    rectangle in the round."""
    from .outline import detect_stadium, detect_stadium_rectangle
    return detect_stadium(g) and detect_stadium_rectangle(g) is None


def stadium_reference(g: Graph, cg, width, height, counts) -> Stadium | None:
    n, nR = g.n, len(g.rounds)
    out = Stadium(np.full(n, np.nan), np.full(n, np.nan), np.zeros(n, np.uint8), np.full(n, np.nan), np.zeros(nR))

    def put(i, x, y):
        out.qx[i], out.qy[i], out.has[i] = x, y, 1
    if nR < 2:
        return None
    R0, R1 = g.rounds[0], g.rounds[1]
    if R0["first"] < 0 or R1["first"] < 0:
        return None
    x0: dict[int, float] = {}
    cum = 0.0
    for i in range(R0["first"], R0["last"] + 1):
        x0[i] = cum + 0.5 * float(width[i])
        cum += float(width[i])
    per: dict[int, int] = {}
    for i in range(R1["first"], R1["last"] + 1):
        if not counts(i):
            continue
        an = g.nodes[i]["into"]
        if an and "node" in an[0] and an[0]["node"] in x0:
            per[an[0]["node"]] = per.get(an[0]["node"], 0) + 1
    anchored = sorted(per)
    if not anchored:
        return None
    ends = [c for c in anchored if per[c] >= 3]
    ca, cb = (ends[0], ends[-1]) if len(ends) >= 2 else (anchored[0], anchored[-1])
    xm = 0.5 * (x0[ca] + x0[cb])
    a0 = 0.5 * (x0[cb] - x0[ca])
    side = [0.0, 0.0]
    for i in range(R1["first"], R1["last"] + 1):
        an = g.nodes[i]["into"]
        if not counts(i) or not an or "node" not in an[0] or an[0]["node"] not in x0 or per.get(an[0]["node"], 0) >= 3:
            continue
        x = x0[an[0]["node"]]
        if x <= x0[ca] or x >= x0[cb]:
            continue
        side[1 if an[0].get("part") == "base" else 0] += float(cg.c[i])
    a = max(a0, 0.25 * (side[0] + side[1]))
    Ls = 2 * a
    for i, x in x0.items():
        u = x - xm
        put(i, u * a / max(a0, 1e-12) if abs(u) <= a0 else math.copysign(1.0, u) * (a + abs(u) - a0), 0.0)

    def at(s, d):
        if s < Ls:
            return -a + s, -d
        s -= Ls
        if s < math.pi * d:
            t = s / d - 0.5 * math.pi
            return a + d * math.cos(t), d * math.sin(t)
        s -= math.pi * d
        if s < Ls:
            return a - s, d
        s -= Ls
        t = s / d + 0.5 * math.pi
        return -a + d * math.cos(t), d * math.sin(t)

    def proj(x, y, d):
        if x > a:
            return Ls + d * (math.atan2(y, x - a) + 0.5 * math.pi)
        if x < -a:
            t = math.atan2(y, x + a)
            if t < 0:
                t += 2 * math.pi
            return 2 * Ls + math.pi * d + d * (t - 0.5 * math.pi)
        return x + a if y < 0 else Ls + math.pi * d + (a - x)

    def st_h(r):
        R = g.rounds[r]
        hs = [float(height[i]) for i in range(R["first"], R["last"] + 1) if R["first"] >= 0 and counts(i)]
        return _mean(hs) if hs else 0.0

    d = 0.0
    for r in range(1, nR):
        R = g.rounds[r]
        if R["first"] < 0 or R["kind"] != "round":
            break
        d += st_h(r)
        if not d > 0:
            continue
        Pk = 2 * Ls + 2 * math.pi * d
        ids = [i for i in range(R["first"], R["last"] + 1) if cg.group[i] == ("round", r) and cg.c[i] > 0]
        if not ids:
            continue
        tg = []
        for i in ids:
            an = g.nodes[i]["into"]
            if not an:
                continue
            an = an[0]
            if r == 1:
                if "node" not in an or an["node"] not in x0 or an["node"] in (ca, cb) or per.get(an["node"], 0) >= 3:
                    continue
                x = float(out.qx[an["node"]])
                if abs(x) >= a:
                    continue
                bot, top = x + a, Ls + math.pi * d + (a - x)
                tg.append((float(cg.u[i]), top, bot) if an.get("part") == "base" else (float(cg.u[i]), bot, top))
                continue
            p = None
            if "node" in an and not an.get("part") and out.has[an["node"]] and g.nodes[an["node"]]["round"] == r - 1:
                p = (float(out.qx[an["node"]]), float(out.qy[an["node"]]))
            elif "space" in an:
                ch = [c for c in g.spaces[an["space"]]["chains"] if out.has[c]]
                if ch:
                    p = (_mean([float(out.qx[c]) for c in ch]), _mean([float(out.qy[c]) for c in ch]))
            if p is None:
                continue
            t = proj(p[0], p[1], d)
            tg.append((float(cg.u[i]), t, t))
        off, dr_, err = 0.0, 1, math.inf
        if tg:
            for sd in (1, 2):
                for dr in (1, -1):
                    if r > 1 and sd == 2:
                        continue
                    cx = cy = 0.0
                    for t in tg:
                        ang = 2 * math.pi * (t[sd] - dr * t[0] * Pk) / Pk
                        cx += math.cos(ang)
                        cy += math.sin(ang)
                    o = math.atan2(cy, cx) * Pk / (2 * math.pi)
                    e2 = 0.0
                    for t in tg:
                        e = math.fmod(t[sd] - (o + dr * t[0] * Pk), Pk)
                        if e < 0:
                            e += Pk
                        if e > 0.5 * Pk:
                            e -= Pk
                        e2 += e * e
                    if e2 < err - 1e-9:
                        off, dr_, err = o, dr, e2
        out.per[r] = Pk
        for i in ids:
            s = math.fmod(off + dr_ * float(cg.u[i]) * Pk, Pk)
            if s < 0:
                s += Pk
            put(i, *at(s, d))
            out.S[i] = s
    return out

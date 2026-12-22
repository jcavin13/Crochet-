"""Spines: chains with stitches worked back along them (SPEC_NOTES.md N5, P7).

A snowflake arm is written `ch 16, sl st in 4th ch from hook, sl st in next 3 ch, picot, picot, ...`:
a run of chains (the *stem*) with stitches worked back into its individual chains. Physically that
is a doubled cord, not a slack chain loop. This module finds such runs in a stitch graph and lays
each one out flat in its own frame (s outward along the stem from the stitch it starts at, t
sideways); the network takes the rest lengths of every spring between two nodes of one spine from
that layout, and growth places the spine radially outward in that shape.

Definitions (exact; the TypeScript port `app/src/core/sim/spine.ts` must match):

* A *free chain* is a node of type `ch` that is not a turning chain (`role`), not a counts-as top
  and not one of the chains of any space.
* A *return stitch* of chain c is a node i > c of the same round with a `{node: c}` leg.
* A *spine* is a maximal run of consecutive free chains of one round (ids c_1..c_n) where at
  least one chain has a return stitch. Its *stem* is c_1..c_q, q the last chain with a return
  stitch; c_{q+1}..c_n (the chains skipped at the hook end) form the *tip loop*. Its return
  stitches are all nodes with a leg into a stem chain. Its *picots* are the picot nodes with ids
  between the first return stitch and the last one, plus the picots straight after the last one.
* The *base* is node c_1 - 1 (the stitch the spine is worked from), at s = t = 0.

Layout (mm, rest lengths from the network's course widths w and heights h):

* stem chain c_k: s = Lc(c_1 - 1, c_1) + ... + Lc(c_{k-1}, c_k), t = 0 (Lc(a, b) = (w_a + w_b)/2);
* tip loop: the vertices c_q, c_{q+1}, ..., c_n, r_1 (r_1 = c_n + 1, which must be a return
  stitch into c_q; otherwise the tip chains continue straight along the stem) lie on a circle of
  circumference P = sum Lc over the path c_q..c_n, r_1 plus h_{r_1} (radius R = P / 2 pi), at arc
  positions given by those lengths; the circle is turned so that c_q is at (s_q, 0), the chord
  c_q -> r_1 points along +t and the circle lies on the outer side (s > s_q): with
  half = h_{r_1} / 2R, centre (s_q + R cos(half), R sin(half)), the vertex at arc length x from c_q
  is centre - R (cos(half + x/R), sin(half + x/R));
* return stitch i: s = mean s of its stem-chain anchors, t = h_i (its wale height); r_1 of a tip
  loop sits at (s_q, 2 R sin(h_{r_1} / 2R)), the chord;
* picot p (n_p chains, default 3): base = the last non-picot spine node before it; the k-th picot
  (0-based) of a run of consecutive picots points at angle +a (k even) or -a (k odd) from +s,
  reach n_p * w_ch / 2, where a = 60 deg for picots straight after r_1 when the spine has a tip
  loop (trefoil side picots) and 50 deg otherwise (branch pairs) — the angles `blockedShape()` uses.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

BRANCH_ANGLE = 50.0 * math.pi / 180.0
TIP_PICOT_ANGLE = 60.0 * math.pi / 180.0


@dataclass
class Spine:
    base: int
    stem: list[int]
    tip: list[int]
    ret: list[int]
    picots: list[int]
    #: node -> (s, t) reference position in the spine frame (base at the origin)
    pos: dict[int, tuple[float, float]] = field(default_factory=dict)
    #: a leaf's point (N17 tip rule): (r, sin phi, cos phi) -- the return stitch r on the last stem
    #: chain and the stitches on that chain's other side lean in round the point by phi
    lean: tuple | None = None

    @property
    def nodes(self) -> list[int]:
        return sorted(self.pos)


def _free_chain(g, i: int) -> bool:
    nd = g.nodes[i]
    return nd["type"] == "ch" and nd.get("role") != "tch" and not nd.get("countsAs") and i not in g.chain_space


def find_spines(g, w, h, w_ch: float) -> list[Spine]:
    """Spines of graph g (see module docstring). w, h: per-node course width and height (the
    network's); w_ch: the chain width of the parameter set (picot reach)."""
    n = g.n
    recv: dict[int, list[int]] = {}
    for nd in g.nodes:
        i = nd["id"]
        for a in nd["into"]:
            c = a.get("node")
            if c is None or c >= i or not _free_chain(g, c) or g.nodes[c]["round"] != nd["round"]:
                continue
            lst = recv.setdefault(c, [])
            if i not in lst:
                lst.append(i)

    def Lc(a: int, b: int) -> float:
        return 0.5 * (w[a] + w[b])

    out: list[Spine] = []
    i = 0
    while i < n:
        if not _free_chain(g, i):
            i += 1
            continue
        j = i
        while j + 1 < n and _free_chain(g, j + 1) and g.nodes[j + 1]["round"] == g.nodes[i]["round"]:
            j += 1
        run = list(range(i, j + 1))
        got = [c for c in run if c in recv]
        if got and i >= 1:
            q = got[-1]
            stem = list(range(i, q + 1))
            tip = list(range(q + 1, j + 1))
            ret = sorted({r for c in stem for r in recv.get(c, [])})
            sp = Spine(base=i - 1, stem=stem, tip=tip, ret=ret, picots=[])
            _layout(g, sp, w, h, w_ch, Lc)
            _lean_tip(g, sp, w, h, Lc)
            out.append(sp)
        i = j + 1
    return out


def _lean_tip(g, sp: Spine, w, h, Lc) -> None:
    """The point of a leaf (N17 tip rule): a spine whose chains a later round works into on their other
    side, whose tip loop closes on the first return stitch r (worked into the last stem chain q), with
    no picots and nothing worked into its tip chains. The two sides meet round the point with only the
    tip chains (total width W) between their tops, so r -- and the stitches on q's other side -- lean
    in: their tops stand h out from q at phi from the midrib's normal, cos phi = min(1, W / 2h), and
    the tip chains lie on the segment from q to r's top, spaced by their rest lengths."""
    if not sp.tip or sp.picots:
        return
    q = sp.stem[-1]
    r = sp.tip[-1] + 1
    if r not in sp.ret or not float(h[r]) > 0 or not any(a.get("node") == q for a in g.nodes[r]["into"]):
        return
    own = set(sp.stem) | set(sp.tip)
    tip_set = set(sp.tip)
    leaf = False
    for nd in g.nodes:
        for a in nd["into"]:
            c = a.get("node")
            if c is None:
                continue
            if c in tip_set and nd["id"] != r:
                return   # something worked into the point: no lean
            if a.get("part") == "base" and c in own and nd["round"] > g.nodes[c]["round"]:
                leaf = True
    if not leaf:
        return
    W = 0.0
    for c in sp.tip:
        W += float(w[c])
    cos = min(1.0, W / (2.0 * float(h[r])))
    sin = math.sqrt(1.0 - cos * cos)
    sq = sp.pos[q][0]
    top = (sq + float(h[r]) * sin, float(h[r]) * cos)
    path = [q] + sp.tip + [r]
    tot = 0.0
    for k in range(len(path) - 1):
        tot += Lc(path[k], path[k + 1])
    x = 0.0
    for k in range(1, len(path) - 1):
        x += Lc(path[k - 1], path[k])
        f = x / tot
        sp.pos[path[k]] = (sq + f * (top[0] - sq), f * top[1])
    sp.pos[r] = top
    sp.lean = (r, sin, cos)


def _layout(g, sp: Spine, w, h, w_ch: float, Lc) -> None:
    pos = sp.pos
    s = 0.0
    prev = sp.base
    for c in sp.stem:
        s += Lc(prev, c)
        pos[c] = (s, 0.0)
        prev = c
    sq = pos[sp.stem[-1]][0]
    retset = set(sp.ret)
    q = sp.stem[-1]
    r1 = sp.tip[-1] + 1 if sp.tip else None
    closes = (r1 is not None and r1 in retset and any(a.get("node") == q for a in g.nodes[r1]["into"]))
    if sp.tip and closes:
        path = [q] + sp.tip + [r1]
        seg = [Lc(path[k], path[k + 1]) for k in range(len(path) - 1)]
        P = sum(seg) + float(h[r1])
        R = P / (2 * math.pi)
        # circle centre C; vertex at arc position x has angle phi = phi0 + x / R, phi0 chosen so the
        # closing chord (arc from P - h_r1 to P, i.e. from r_1 back to c_q) is centred on angle pi
        # (pointing to -s): c_q at angle pi - h/(2R), r_1 at angle pi + h/(2R) (going clockwise
        # in (s, t) means t increases from c_q to r_1)
        half = float(h[r1]) / (2 * R)
        cs = sq + R * math.cos(half)      # centre s; c_q sits at s_q
        ct = R * math.sin(half)           # centre t: c_q at t = 0, r_1 at t = 2 R sin(half)
        x = 0.0
        for k, node in enumerate(path):
            ang = half + x / R            # angle measured from the -s direction, turning to -t first
            if k == 0:
                pos[node] = (sq, 0.0)
            else:
                pos[node] = (cs - R * math.cos(ang), ct - R * math.sin(ang))
            if k < len(seg):
                x += seg[k]
        # r_1 ends at angle half + (P - h)/R = 2 pi - half: exactly (s_q, 2 R sin(half))
        pos[r1] = (sq, 2 * ct)
    else:
        s2 = sq
        prev = q
        for c in sp.tip:
            s2 += Lc(prev, c)
            pos[c] = (s2, 0.0)
            prev = c
    for r in sp.ret:
        if r in pos:
            continue
        ss = [pos[a["node"]][0] for a in g.nodes[r]["into"] if a.get("node") in pos and a["node"] in sp.stem]
        pos[r] = (sum(ss) / len(ss), float(h[r]))
    # a counting turning chain among the return stitches (`dc in 4th ch from hook (skipped ch count
    # as dc)`) stands on the same chain as the first stitch: it is the column beside it, one course
    # step further out towards the hook end, not on the same spot
    for r in sp.ret:
        if not g.nodes[r].get("countsAs") or r not in pos:
            continue
        for o in sp.ret:
            if o != r and o in pos and abs(pos[o][0] - pos[r][0]) <= 1e-9 and not g.nodes[o].get("countsAs"):
                pos[r] = (pos[r][0] + Lc(r, o), pos[r][1])
                break
    # picots between the first and last return stitch, and straight after the last one
    lo, hi = sp.ret[0], sp.ret[-1]
    k = hi + 1
    while k < g.n and g.nodes[k]["type"] == "picot":
        k += 1
    picots = [p for p in range(lo + 1, k) if g.nodes[p]["type"] == "picot" and p not in pos]
    sp.picots = picots
    run = 0
    base = None
    for p in range(lo, k):
        nd = g.nodes[p]
        if nd["type"] != "picot":
            if p in pos:
                base = p
            run = 0
            continue
        if base is None or p not in picots:
            continue
        a = TIP_PICOT_ANGLE if (closes and base == r1) else BRANCH_ANGLE
        sign = 1.0 if run % 2 == 0 else -1.0
        reach = float(nd.get("chains", 3)) * w_ch / 2
        bs, bt = pos[base]
        pos[p] = (bs + reach * math.cos(a), bt + sign * reach * math.sin(a))
        run += 1


def spine_trees(spines: list[Spine]) -> tuple[list[int], dict[int, dict[int, tuple[float, float]]]]:
    """N21 (TypeScript `spineTrees`): a spine whose base lies on an earlier spine, and whose root's
    return row goes on after it, is a branch of that tree; every spine of a tree is laid out in its
    root's frame: a branch leaves its base at +-BRANCH_ANGLE (alternating, the j-th of its root
    +1 for even j) off the spine the work comes back to. Returns (root_of, pos[root] -> node -> (s, t))."""
    root_of = [0] * len(spines)
    ang = [0.0] * len(spines)
    pos: dict[int, dict[int, tuple[float, float]]] = {}
    count: dict[int, int] = {}
    for k, sp in enumerate(spines):
        a = -1
        for q in range(k - 1, -1, -1):
            if sp.base in spines[q].pos:
                a = q
                break
        last = sp.nodes[-1]
        if a >= 0 and not any(x > last for x in spines[root_of[a]].ret):
            a = -1
        if a < 0:
            root_of[k] = k
            ang[k] = 0.0
            pos[k] = dict(sp.pos)
            continue
        r = root_of[a]
        tree = pos[r]
        o = tree[sp.base]
        j = count.get(r, 0)
        count[r] = j + 1
        par = r
        for q in range(k - 1, -1, -1):
            if root_of[q] == r and any(x > last for x in spines[q].ret):
                par = q
                break
        phi = ang[par] + (1 if j % 2 == 0 else -1) * BRANCH_ANGLE
        c, sn = math.cos(phi), math.sin(phi)
        root_of[k] = r
        ang[k] = phi
        for x in sp.nodes:
            if x in tree:
                continue
            s_, t_ = sp.pos[x]
            tree[x] = (o[0] + s_ * c - t_ * sn, o[1] + s_ * sn + t_ * c)
    return root_of, pos


# ------------------------------------------------------------------------------------------
# N6: pointed loops (`ch >= 4, picot(s), ch >= 4` off one stitch, nothing worked into them)
# ------------------------------------------------------------------------------------------
#: shortest chain run on either side of the picot (the chart's LOOP_MIN)
POINTED_LOOP_MIN = 4


@dataclass
class PointedLoop:
    """SPEC_NOTES N6 (TypeScript `PointedLoop`): the two chain runs are whole chain spaces of the
    same round split by picot(s), nothing is worked into either space or their chains, `base` is the
    node before the first run and `close` the node after the second. `pos`: node -> (s, t), base at
    the origin, close at (0, d), d = (w_base + w_close) / 2; the path base -> a -> picots -> b ->
    close (course rest lengths, total S) folded into an isosceles triangle with legs S/2."""
    base: int
    close: int
    a: list[int]
    picots: list[int]
    b: list[int]
    pos: dict[int, tuple[float, float]] = field(default_factory=dict)

    @property
    def nodes(self) -> list[int]:
        return self.a + self.picots + self.b


def pointed_loop(base, a, picots, b, close, w) -> PointedLoop:
    pl = PointedLoop(base=base, close=close, a=list(a), picots=list(picots), b=list(b))
    path = [base] + pl.nodes + [close]
    cum = [0.0]
    for k in range(1, len(path)):
        cum.append(cum[k - 1] + 0.5 * (float(w[path[k - 1]]) + float(w[path[k]])))
    S = cum[-1]
    d = 0.5 * (float(w[base]) + float(w[close]))
    half = S / 2
    H = math.sqrt(max(0.0, half * half - 0.25 * d * d))
    for v, l in zip(path, cum):
        if l <= half:
            f = l / half if half > 0 else 0.0
            pl.pos[v] = (f * H, f * 0.5 * d)
        else:
            f = (S - l) / half
            pl.pos[v] = (f * H, d - f * 0.5 * d)
    return pl


def find_pointed_loops(g, w) -> list[PointedLoop]:
    n = g.n
    space_of = {c: s["id"] for s in g.spaces if s["kind"] == "chsp" for c in s["chains"]}
    used: set = set()
    for nd in g.nodes:
        for a in nd["into"]:
            if "node" in a:
                used.add(a["node"])
            else:
                used.add(-1 - a["space"])

    def free(s: int) -> bool:
        sp = g.spaces[s]
        return (-1 - s) not in used and all(c not in used and g.nodes[c].get("role") != "tch" for c in sp["chains"])

    out: list[PointedLoop] = []
    for s1 in g.spaces:
        if s1["kind"] != "chsp" or len(s1["chains"]) < POINTED_LOOP_MIN or not free(s1["id"]):
            continue
        a = s1["chains"]
        base = a[0] - 1
        p = a[-1] + 1
        picots = []
        while p < n and g.nodes[p]["type"] == "picot" and g.nodes[p]["round"] == s1["round"]:
            picots.append(p)
            p += 1
        if not picots or p >= n or base < 0:
            continue
        s2 = space_of.get(p)
        if s2 is None or g.spaces[s2]["chains"][0] != p or g.spaces[s2]["round"] != s1["round"]:
            continue
        b = g.spaces[s2]["chains"]
        if len(b) < POINTED_LOOP_MIN or not free(s2):
            continue
        close = b[-1] + 1
        if (close >= n or g.nodes[close]["round"] != s1["round"] or g.nodes[base]["round"] != s1["round"]
                or g.nodes[base]["type"] == "ch" or g.nodes[close]["type"] == "ch"):
            continue
        out.append(pointed_loop(base, a, picots, b, close, w))
    return out


def arm_bases(g, loops: list[PointedLoop]) -> set[int]:
    """Bases of arms from the graph alone (TypeScript `armBases`): the node before a spine's first
    chain and the base of every pointed loop. Used by the seam rule N7."""
    n = g.n
    out = {pl.base for pl in loops}
    back = set()
    for nd in g.nodes:
        for a in nd["into"]:
            c = a.get("node")
            if c is not None and c < nd["id"] and _free_chain(g, c) and g.nodes[c]["round"] == nd["round"]:
                back.add(c)
    i = 0
    while i < n:
        if not _free_chain(g, i):
            i += 1
            continue
        j = i
        while j + 1 < n and _free_chain(g, j + 1) and g.nodes[j + 1]["round"] == g.nodes[i]["round"]:
            j += 1
        if any(c in back for c in range(i, j + 1)) and i >= 1:
            out.add(i - 1)
        i = j + 1
    return out


@dataclass
class Leaf:
    """A leaf (SPEC_NOTES N17): spine index, the spine's layout plus its base (origin) and its leaf
    stitches (node -> (s, t)), and the leaf stitches in increasing id."""
    spine: int
    pos: dict[int, tuple[float, float]]
    stitches: list[int] = field(default_factory=list)


def find_leaves(g, spines: list[Spine], w, h) -> tuple[list[Leaf], dict[int, set[int]]]:
    """Leaves and leaf stitches (SPEC_NOTES N17; TypeScript `findLeaves`, identical).

    A *leaf* is a spine a later round works into on the other side of its stem or tip chains
    ({node, part: "base"}). A *leaf stitch* is a node of a later round whose legs (at least one, none
    into a space) all go into one leaf: the other side of a stem or tip chain, a return stitch, or the
    leaf's base (a plain leg). It stands its height h out from its anchors along their outward
    normals in the spine frame (other side of a stem chain (0, -1); a tip chain away from the last
    stem chain; a return stitch (0, sgn t); the base, at the origin, (0, -1)), at the mean over its
    legs; a run of consecutive nodes of one round on the same anchors is fanned: the j-th of m turned
    by (j - (m - 1)/2) * min(w/h, pi/m). Returns (leaves, leaf legs): per node of a later round, the
    anchors it works into a leaf by (those, and a plain leg into a stitch of the leaf's round worked
    into its base)."""
    owner: dict[int, int] = {}
    for k, sp in enumerate(spines):
        for c in sp.stem:
            owner[c] = k
        for c in sp.tip:
            owner[c] = k
    legs_out: dict[int, set[int]] = {}
    if not owner:
        return [], legs_out
    is_leaf: set[int] = set()
    for nd in g.nodes:
        for a in nd["into"]:
            if "node" not in a or a.get("part") != "base":
                continue
            k = owner.get(a["node"])
            if k is not None and nd["round"] > g.nodes[a["node"]]["round"]:
                is_leaf.add(k)
    if not is_leaf:
        return [], legs_out
    ks = sorted(is_leaf)
    chain: dict[int, int] = {}
    ret: dict[int, int] = {}
    base: dict[int, int] = {}
    for k in ks:
        for c in spines[k].stem:
            chain[c] = k
        for c in spines[k].tip:
            chain[c] = k
        for r in spines[k].ret:
            ret[r] = k
        base[spines[k].base] = k
    near: dict[int, int] = {}
    for nd in g.nodes:
        i = nd["id"]
        if i in chain or i in ret or i in base:
            continue
        for a in nd["into"]:
            k = base.get(a["node"]) if "node" in a and not a.get("part") else None
            if k is not None and nd["round"] == g.nodes[spines[k].stem[0]]["round"]:
                near[i] = k
                break

    def round0(k: int) -> int:
        return g.nodes[spines[k].stem[0]]["round"]

    at: dict[int, tuple[int, list]] = {}
    for nd in g.nodes:
        i = nd["id"]
        k = -1
        ok = len(nd["into"]) > 0
        legs = []
        for a in nd["into"]:
            if "node" not in a:
                ok = False
                continue
            c = a["node"]
            nx = ny = 0.0
            if a.get("part") == "base" and c in chain:
                kk = chain[c]
                sp = spines[kk]
                if sp.lean and c == sp.stem[-1]:
                    nx, ny = sp.lean[1], -sp.lean[2]   # leaning in round the point
                elif c in sp.stem:
                    nx, ny = 0.0, -1.0
                else:
                    s, t = sp.pos[c]
                    sq = sp.pos[sp.stem[-1]][0]
                    d = math.sqrt((s - sq) * (s - sq) + t * t)
                    nx, ny = ((s - sq) / d, t / d) if d > 1e-9 else (1.0, 0.0)
            elif c in ret:
                kk = ret[c]
                ln = spines[kk].lean
                if ln and ln[0] == c:
                    nx, ny = ln[1], ln[2]
                else:
                    ny = -1.0 if spines[kk].pos[c][1] < 0 else 1.0
            elif not a.get("part") and c in base:
                kk = base[c]
                ny = -1.0   # the stitch the leaf stands on: beside it, on the second side
            elif not a.get("part") and c in near:
                if nd["round"] > round0(near[c]):
                    legs_out.setdefault(i, set()).add(c)
                ok = False
                continue
            else:
                ok = False
                continue
            if nd["round"] <= round0(kk):
                ok = False
                continue
            legs_out.setdefault(i, set()).add(c)
            if k >= 0 and kk != k:
                ok = False
            k = kk
            s, t = spines[kk].pos.get(c, (0.0, 0.0))
            legs.append((c, s, t, nx, ny))
        if ok and k >= 0:
            at[i] = (k, legs)
    by_k: dict[int, Leaf] = {}
    leaves: list[Leaf] = []
    for k in ks:
        lf = Leaf(spine=k, pos=dict(spines[k].pos))
        lf.pos[spines[k].base] = (0.0, 0.0)
        by_k[k] = lf
        leaves.append(lf)
    n = g.n
    i = 0
    while i < n:
        li = at.get(i)
        if li is None:
            i += 1
            continue
        sig = [x[0] for x in li[1]]
        run = [i]
        while i + len(run) < n:
            j = i + len(run)
            lj = at.get(j)
            if lj is None or lj[0] != li[0] or g.nodes[j]["round"] != g.nodes[i]["round"] or [x[0] for x in lj[1]] != sig:
                break
            run.append(j)
        lf = by_k[li[0]]
        m = len(run)
        for jx, x in enumerate(run):
            hx = float(h[x])
            d = min(float(w[x]) / hx if hx > 0 else math.pi / m, math.pi / m) if m > 1 else 0.0
            ang = (jx - (m - 1) / 2) * d
            ca, sa = math.cos(ang), math.sin(ang)
            ls = lt = 0.0
            for (_, s, t, nx, ny) in li[1]:
                ls += s + hx * (ca * nx - sa * ny)
                lt += t + hx * (sa * nx + ca * ny)
            lf.pos[x] = (ls / len(li[1]), lt / len(li[1]))
            lf.stitches.append(x)
        i += m
    return leaves, legs_out


# ---------------------------------------------------------------------------------------------
# corner-to-corner tiles (SPEC_NOTES N23, physics.md 7.1 E5c; app/src/core/sim/c2c.ts)
# ---------------------------------------------------------------------------------------------
@dataclass
class C2CTile:
    row: int
    tch: list            # the tile's turning chains (the last counts as a dc), in order
    sts: list            # its dc
    base: list           # chains at its base (a tile that starts a row on its own chains)
    space: int           # its own ch-3 space, -1 if none
    into: int            # the space of the tile it is worked onto, -1 for a tile on its own chains


@dataclass
class C2CNet:
    tiles: list
    cell: list           # per tile: (i, j)
    a: list              # per tile: post direction
    b: list              # per tile: across, towards its turning chain
    c: float             # cell side, mm
    tile_of: dict        # node -> tile (turning chains, dc, base chains)


def _is_tch(g, i: int) -> bool:
    return 0 <= i < g.n and g.nodes[i]["type"] == "ch" and g.nodes[i].get("role") == "tch"


def c2c_tiles(g):
    """The tiles of a C2C piece, or None when the graph is not one (the chart's rule)."""
    from .graph import _graph_dict
    if len(g.rounds) < 2 or _graph_dict(g).get("pieces"):
        return None
    # the body is the rows; rounds worked round it afterwards are its border, as the chart reads it
    end = next((k for k, r in enumerate(g.rounds) if r["kind"] != "row"), len(g.rounds))
    if end < 2 or any(r["kind"] != "round" for r in g.rounds[end:]):
        return None
    space_of_chain = {}
    for sp in g.spaces:
        for c in sp["chains"]:
            space_of_chain[c] = sp["id"]
    tiles = []
    into = 0
    for R in g.rounds[:end]:
        if R["first"] < 0:
            continue
        i = R["first"]
        base: list = []
        row_tiles = 0
        while i <= R["last"]:
            nd = g.nodes[i]
            if nd["type"] == "ch" and not nd.get("role"):
                base.append(i)
                i += 1
                continue
            if _is_tch(g, i):
                tch = []
                while i <= R["last"] and _is_tch(g, i):
                    tch.append(i)
                    i += 1
                sts = []
                while i <= R["last"] and g.nodes[i]["type"] not in ("ch", "slst"):
                    sts.append(i)
                    i += 1
                if not sts or not g.nodes[tch[-1]].get("countsAs"):
                    return None
                a = g.nodes[sts[0]]["into"][0] if g.nodes[sts[0]]["into"] else None
                below = -1
                if a is not None and "space" in a:
                    sp = g.spaces[a["space"]] if a["space"] < len(g.spaces) else None
                    if (sp is None or not sp["chains"]
                            or not all(_is_tch(g, c) and g.nodes[c]["round"] == R["index"] - 1 for c in sp["chains"])):
                        return None
                    below = a["space"]
                    into += 1
                elif not base:
                    return None
                row_tiles += 1
                tiles.append(C2CTile(R["index"], tch, sts, base, space_of_chain.get(tch[-1], -1), below))
                base = []
                continue
            if nd["type"] != "slst":
                return None
            i += 1
        if not row_tiles:
            return None
    if len(tiles) < 3 or into < len(tiles) / 2:
        return None
    fresh: dict = {}
    for t in tiles:
        if t.into < 0:
            fresh[t.row] = fresh.get(t.row, 0) + 1
    if any(v > 1 for v in fresh.values()):
        return None
    return tiles


def c2c_plan(g, dc_width: float, dc_height: float):
    """Tiles on their grid (c2c.ts c2cPlan), or None when they do not fit one."""
    tiles = c2c_tiles(g)
    if tiles is None:
        return None
    rows: list = []
    last = None
    for k, t in enumerate(tiles):
        if t.row != last:
            rows.append([])
            last = t.row
        rows[-1].append(k)
    cell = [(-1, -1)] * len(tiles)
    A = [(0, 1)] * len(tiles)
    B = [(1, 0)] * len(tiles)
    taken: set = set()
    by_space: dict = {}
    for q, ks in enumerate(rows):
        a = (0, 1) if q % 2 == 0 else (1, 0)
        b = (a[1], a[0])
        if q == 0:
            if len(ks) != 1 or tiles[ks[0]].into >= 0:
                return None
            cell[ks[0]] = (0, 0)
        else:
            for k in ks:
                if tiles[k].into < 0:
                    continue
                u = by_space.get(tiles[k].into)
                if u is None:
                    return None
                c = (cell[u][0] + a[0], cell[u][1] + a[1])
                if c in taken:
                    return None
                cell[k] = c
                taken.add(c)
            for x, k in enumerate(ks):
                if tiles[k].into >= 0:
                    continue
                nb = ks[x + 1] if x + 1 < len(ks) and tiles[ks[x + 1]].into >= 0 else (ks[x - 1] if x > 0 else None)
                if nb is None or tiles[nb].into < 0:
                    return None
                i, j = cell[nb]
                cand = [c for c in ((i - 1, j + 1), (i + 1, j - 1)) if c[0] >= 0 and c[1] >= 0 and c not in taken]
                if not cand:
                    return None
                # (2026-12-22) both free (a rectangle two tiles wide): the one beside the last tile of the
                # row below, where the hook is when it makes the chains
                u = cell[rows[q - 1][-1]]
                cell[k] = next((c for c in cand if abs(c[0] - u[0]) + abs(c[1] - u[1]) == 1), cand[0])
        for k in ks:
            taken.add(cell[k])
            A[k] = a
            B[k] = b
            if tiles[k].space >= 0:
                by_space[tiles[k].space] = k
    tile_of = {}
    for k, t in enumerate(tiles):
        for v in t.tch + t.sts + t.base:
            tile_of[v] = k
    return C2CNet(tiles, cell, A, B, (3 * dc_width + dc_height) / 2, tile_of)


def c2c_positions(g, plan: C2CNet, put) -> None:
    """Reference positions of the tiles' nodes (E5c, c2c.ts c2cPositions)."""
    c = plan.c
    for k, t in enumerate(plan.tiles):
        i, j = plan.cell[k]
        a, b = plan.a[k], plan.b[k]

        def at(u, v):
            return (i * c + a[0] * u + b[0] * v, j * c + a[1] * u + b[1] * v)
        posts = [t.tch[-1]] + t.sts
        m = len(posts)

        def vq(q):
            return c * (1 - (q + 0.5) / m)
        top = 0.9 * c
        for s, ch in enumerate(t.tch):
            put(ch, *at((top * (s + 1)) / len(t.tch), vq(0)))
        for q, v in enumerate(posts):
            if q > 0:
                put(v, *at(top, vq(q)))
        for s, ch in enumerate(t.base):
            q = -1
            for x, p in enumerate(posts):
                if any("node" in an and an["node"] == ch for an in g.nodes[p]["into"]):
                    q = x
            put(ch, *at(0.0, vq(q if q >= 0 else min(m - 1, s + 1))))


def on_arm(sp: Spine, a: int) -> bool:
    """A node of an arm (N25/N26): a node of the spine's layout, one of its picots, or a node at its
    tip past the last stem chain and before the first node laid out after it (TypeScript `onArm`)."""
    if a in sp.pos or a in sp.picots:
        return True
    if not sp.stem or a <= sp.stem[-1]:
        return False
    last = sp.stem[-1]
    nxt = min((v for v in sp.pos if v > last), default=None)
    return nxt is not None and a < nxt

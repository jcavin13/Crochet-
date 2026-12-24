"""The spring network of `spec/physics.md` §1–3, built from a stitch graph and a parameter set.

Particle indexing: particle i (0 <= i < n_nodes) is node i (the *top* of the stitch);
particles n_nodes.. are the virtual particles of the magic rings (ring spaces without chains),
in increasing space id.

Spring kinds (integer codes in `Network.kind`):
  0 course, 1 wale, 2 shear, 3 bend_course, 4 bend_wale.

Clarifications of physics.md that this module implements (see lab/SPEC_NOTES.md):
* Turning-chain top with countsAs X: height h_X and stiffness s_X for its wale / shear / wale-bend
  springs; its own chain width w_ch (and s_ch) for course springs and course bends.
* Magic-ring rest length L = max(h_j, m * wbar / (2 pi)) where wbar uses the width of the stitch
  each node *counts as* (w_X for a counts-as turning-chain top), i.e. exactly the C_1 of flatness.md.
* "node anchor particle" (shear) = an anchor particle that is a real node particle (this includes
  the chain a chain-space anchor resolves to); virtual ring particles get no shear springs.
* Duplicate pairs keep the spring with the largest k; on a tie the first generated wins, in the
  generation order course (i ascending), wale, shear, bend_course, bend_wale (each by node i
  ascending, then leg order, then a-1 before a+1).
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

from .graph import Graph, is_project, turn_parity
from .params import StitchParams, load_sim_config, select_set
from .spine import arm_bases, c2c_plan, c2c_tiles, find_leaves, find_pointed_loops, find_spines, on_arm, spine_trees

COURSE, WALE, SHEAR, BEND_COURSE, BEND_WALE = range(5)
KIND_NAMES = ("course", "wale", "shear", "bend_course", "bend_wale")
# the shortest rest length of a spring, as a fraction of a chain's width (audit 2026-12-08; network.ts)
MIN_REST = 0.1


@dataclass
class Network:
    n_nodes: int
    n_particles: int
    i: np.ndarray          # int [m]
    j: np.ndarray          # int [m]
    L: np.ndarray          # float [m] rest length (mm)
    k: np.ndarray          # float [m] stiffness (EA-type: energy 1/2 k/L (d-L)^2)
    kind: np.ndarray       # int [m]
    particle_round: np.ndarray            # int [n_particles]
    virtual_space: dict[int, int]         # particle index -> magic ring space id
    space_particle: dict[int, int]        # magic ring space id -> particle index
    anchor_particles: list[list[int]]     # per node: distinct anchor particles in leg order
    width: np.ndarray      # course width per node
    height: np.ndarray     # (effective) height per node
    graph: Graph = field(repr=False)
    params: StitchParams = field(repr=False)
    slack: np.ndarray = None  # bool [m]: tension-only springs (chain-space chains, SPEC_NOTES N4)
    spines: list = field(default_factory=list)  # crolab.spine.Spine per spine (SPEC_NOTES N5)
    pointed_loops: list = field(default_factory=list)  # crolab.spine.PointedLoop (SPEC_NOTES N6)
    outline: object = None  # crolab.outline.Outline: rows / borders / polygons (SPEC_NOTES N8-N10)
    project: object = None  # crolab.project.ProjectNet: multi-piece patterns (SPEC_NOTES N11-N15)
    course: object = None   # CourseGroups of the reference geometry (N1); used by crolab.embedding
    c2c: object = None      # crolab.spine.C2CNet: corner-to-corner tiles on their grid (N23)
    stadium: object = None  # crolab.stadium.Stadium: (round 12) an oval round a foundation chain (E2o)
    borne: np.ndarray = None  # bool [n]: a loop's chain a counting stitch is worked into itself (N33)
    shawl: object = None    # crolab.shawl.Shawl: a shawl in turned rows from the middle of the long edge (physics.md 7.9)

    @property
    def m(self) -> int:
        return len(self.L)

    def pairs(self) -> dict[tuple[int, int], tuple[float, float, int]]:
        return {(int(a), int(b)): (float(L), float(k), int(t))
                for a, b, L, k, t in zip(self.i, self.j, self.L, self.k, self.kind)}

    def springs_of_kind(self, kind: int) -> np.ndarray:
        return np.nonzero(self.kind == kind)[0]


def seam_slip_stitches(g: Graph, bases: set[int]) -> dict[int, int]:
    """SPEC_NOTES N7 (TypeScript `seamSlipStitches`): space id -> its seam slip stitch, for chain
    spaces that carry an arm (a member is in `bases`) and whose first member is a slip stitch with
    only slip stitches before it in its round."""
    out: dict[int, int] = {}
    for s in g.spaces:
        if s["kind"] != "chsp":
            continue
        mem = g.nodes_in_space(s["id"])
        if len(mem) < 2 or not any(v in bases for v in mem):
            continue
        f = mem[0]
        nd = g.nodes[f]
        if nd["type"] != "slst":
            continue
        rd = g.rounds[nd["round"]]
        if all(g.nodes[i]["type"] == "slst" for i in range(rd["first"], f)):
            out[s["id"]] = f
    return out


def start_slip_stitches(g: Graph) -> dict[int, int]:
    """N34 (TypeScript `startSlipStitches`): space id -> the slip stitch that carries the yarn into that
    loop to start a round there (`sl st in next ch-5 sp, ch 1, sc in same sp`). As a seam slip stitch
    (N7) it takes no share of the chains when the round's first stitch, right after it (but for chains that
    do not count), is worked into the same loop. A starting chain that counts as a stitch stands on that
    slip stitch, which keeps its share."""
    out: dict[int, int] = {}
    for s in g.spaces:
        mem = g.nodes_in_space(s["id"]) if s["kind"] == "chsp" else []
        if len(mem) < 2 or not _leads_round(g, mem[0]):
            continue
        f, i = mem[0], mem[1]
        q = f + 1
        while q < i and g.nodes[q].get("role") == "tch" and not g.nodes[q].get("countsAs"):
            q += 1
        if q == i and g.nodes[i]["round"] == g.nodes[f]["round"] and g.counts_as_stitch(i):
            out[s["id"]] = f
    return out


def _leads_round(g: Graph, p: int) -> bool:
    """Node p is a slip stitch with only slip stitches before it in its round, and not only slip stitches in it."""
    rd = g.rounds[g.nodes[p]["round"]]
    if rd["kind"] != "round" or any(g.nodes[q]["type"] != "slst" for q in range(rd["first"], p + 1)):
        return False
    return any(g.nodes[q]["type"] != "slst" for q in range(p + 1, rd["last"] + 1))


def tch_space(g: Graph, chains: list) -> bool:
    """A chain space that is a turning chain (a C2C tile: `ch 3 (counts as dc, sp)`, notation.md 3.14)."""
    return bool(chains) and all(g.nodes[c].get("role") == "tch" for c in chains)


def closed_loops(g: Graph) -> dict[int, dict]:
    """Chain loops closed on their own course (notation 3.13 N1; flatness/midring.ts closedLoops): a
    chain space whose next node is a slip stitch of its round into a node of that round made before
    its first chain. Per space: {space, foot, cover} -- cover the closing slip stitch and the nodes after
    it up to the last of the round worked into the loop."""
    out: dict[int, dict] = {}
    for s in g.spaces:
        if s["kind"] != "chsp" or not s["chains"]:
            continue
        z = s["chains"][-1] + 1
        if z >= len(g.nodes):
            continue
        nz = g.nodes[z]
        if nz["type"] != "slst" or nz["round"] != s["round"] or len(nz["into"]) != 1:
            continue
        a = nz["into"][0]
        if "node" not in a or a.get("part") or a["node"] >= s["chains"][0] or g.nodes[a["node"]]["round"] != s["round"]:
            continue
        rd = g.rounds[s["round"]]
        last = z
        for i in range(z + 1, min(rd["last"], len(g.nodes) - 1) + 1):
            if any("space" in x and x["space"] == s["id"] for x in g.nodes[i]["into"]):
                last = i
        out[s["id"]] = {"space": s["id"], "foot": a["node"], "cover": list(range(z, last + 1))}
    return out


def resolve_anchor_particles(g: Graph, space_particle: dict[int, int], seam: dict[int, int] | None = None) -> list[list[int]]:
    """Per node: distinct anchor particles (physics.md 'Anchor -> particle'), in leg order. N7: the
    seam slip stitch of an arm space (`seam`) takes no share and attaches where the first other
    member of the space does."""
    seam = seam or {}
    # position j (1-based) of each node among the distinct nodes anchored in each space
    order_in_space: dict[int, dict[int, int]] = {}
    for s in g.spaces:
        sl = seam.get(s["id"])
        mem = [v for v in g.nodes_in_space(s["id"]) if v != sl]
        order_in_space[s["id"]] = {nid: idx + 1 for idx, nid in enumerate(mem)}
    # N23: only in a C2C piece (the chart's rule) is a turning-chain space a tile, entered from its top
    tiles = any(sp["kind"] != "ring" and tch_space(g, sp["chains"]) for sp in g.spaces) and c2c_tiles(g) is not None
    # a loop closed back on its own course and covered there (notation 3.13 N1) is covered from the
    # slip stitch that closes it, at its last chain: its members spread from there back to its first
    covered = {sid for sid, lp in closed_loops(g).items() if len(lp["cover"]) > 1}
    flips = turn_parity(g.rounds)
    out: list[list[int]] = []
    for nd in g.nodes:
        ps: list[int] = []
        for a in nd["into"]:
            if "node" in a:
                p = a["node"]
            else:
                s = a["space"]
                sp = g.spaces[s]
                chains = sp["chains"]
                m = len(order_in_space[s])
                jj = order_in_space[s].get(nd["id"], 1)  # N7: the seam slip stitch goes with the first other member
                if sp["kind"] == "ring" and not chains:
                    p = space_particle[s]
                elif sp["kind"] == "ring":
                    n = len(chains)
                    q = (jj - 1) * n // m + 1
                    p = chains[q - 1]
                else:
                    n = len(chains)
                    q = int(math.floor(jj * (n + 1) / (m + 1) + 0.5))
                    q = min(max(q, 1), n)
                    # N23: a C2C tile's space is its turning chain, entered from its top (the counting
                    # chain, where the row arrives): its members spread from there down to its base
                    # a turned round arrives at the loop's far end (physics.md §3)
                    back = (tiles and tch_space(g, chains)) or s in covered or flips(sp["round"], nd["round"])
                    p = chains[n - q] if back else chains[q - 1]
            if p not in ps:
                ps.append(p)
            # N19: a leg into the gap between two stitches (notation.md 3.13 `between`) hangs on both
            # of them, like the two legs of a decrease: it stands midway between their tops
            b = a.get("between") if "node" in a else None
            if b is not None and b != a["node"] and b not in ps:
                ps.append(b)
        out.append(ps)
    return out


# ------------------------------------------------------------------------------------------
# reference ("prescribed metric") geometry of the fabric — SPEC_NOTES.md §N1
# ------------------------------------------------------------------------------------------
@dataclass
class CourseGroups:
    """Every node lies on one *course*: the chains of a chain ring form their own closed course;
    every other node lies on the course of its round (closed iff the round is worked in the
    round). Each node j has a nominal course contribution c_j (flatness.md: w_X for
    stitch-counting nodes, chain_nominal*w_ch for chains of a chain space of its round, w_ch for
    ring chains, 0 otherwise) and a course coordinate u_j in [0, 1) (centre of its contribution);
    every course g a nominal length C_g, and closed courses a geodesic radius rho_g (radius of
    the circle the course would be if the fabric were developed flat around it)."""

    group: list[tuple[str, int]]
    u: np.ndarray
    C: dict[tuple[str, int], float]
    closed: dict[tuple[str, int], bool]
    rho_g: dict[tuple[str, int], float]
    Cnode: np.ndarray = None   # per node: length of the reference circle it lies on
    c: np.ndarray = None       # per node: nominal course contribution c_j


def course_groups(g: Graph, w: np.ndarray, w_eff: np.ndarray, h: np.ndarray, cfg: dict,
                  params: StitchParams | None = None, standing: set[int] | None = None) -> CourseGroups:
    cn = cfg.get("flatness", {}).get("chain_nominal", 0.85)
    # lace rounds: chain spaces take up the length the round needs, within their compliance band
    # [chain_slack_min, 1] (flatness.md); chains of a round with a loop rise sit further out.
    fl_round: dict[int, dict] = {}
    if params is not None and any(sp["kind"] == "chsp" for sp in g.spaces):
        from .flatness import analyse
        from .borders import border_lists
        border = border_lists(g)
        for row in analyse(g.pattern, params, cfg)["rounds"]:
            # rows and border rounds have no centre: no circle-rule chain fraction (TypeScript same)
            if g.rounds[row["round"]]["kind"] == "row" or row["round"] in border:
                continue
            fl_round[row["round"]] = row
    smin = cfg.get("flatness", {}).get("chain_slack_min", 0.3)
    chain_frac: dict[int, float] = {}
    for r, row in fl_round.items():
        if row["class"] == "n/a" or row["C_max"] <= row["C_min"]:
            continue
        sum_st = row["C_min"] - smin * (row["C_max"] - row["C_min"]) / (1 - smin)
        sum_ch = (row["C_max"] - row["C_min"]) / (1 - smin)
        f = (2 * math.pi * row["rho"] - sum_st) / sum_ch
        chain_frac[r] = min(1.0, max(smin, f))
    ring_chain: dict[int, int] = {}
    for s in g.spaces:
        if s["kind"] == "ring":
            for ch in s["chains"]:
                ring_chain[ch] = s["id"]
    groups: list[tuple[str, int]] = []
    c = np.zeros(g.n)
    for i, nd in enumerate(g.nodes):
        if i in ring_chain:
            groups.append(("ring", ring_chain[i]))
            c[i] = w[i]
            continue
        r = nd["round"]
        groups.append(("round", r))
        if standing and i in standing:
            continue   # N17: a leaf's own nodes stand out from its base, off the circle
        if g.counts_as_stitch(i):
            c[i] = w_eff[i]
        elif i in g.chain_space and g.spaces[g.chain_space[i]]["kind"] == "chsp" \
                and g.spaces[g.chain_space[i]]["round"] == r:
            c[i] = chain_frac.get(r, cn) * w[i]
    cum: dict[tuple[str, int], float] = {}
    u = np.zeros(g.n)
    for i in range(g.n):
        k = groups[i]
        s0 = cum.get(k, 0.0)
        u[i] = s0 + 0.5 * c[i]
        cum[k] = s0 + c[i]
    C = dict(cum)
    for i in range(g.n):
        u[i] = u[i] / C[groups[i]] if C[groups[i]] > 0 else 0.0
    closed = {k: (k[0] == "ring" or g.rounds[k[1]]["kind"] == "round") for k in C}
    rho_g = geodesic_radii(g, groups, C, h, closed)
    # length of the circle each node lies on: its course length; chains of chain spaces of a
    # round whose loops stand outward (flatness.md arc rise) lie on a circle 2 pi rise longer
    Cn = np.array([C[groups[i]] for i in range(g.n)])
    for i in range(g.n):
        r = g.nodes[i]["round"]
        if c[i] > 0 and not g.counts_as_stitch(i) and groups[i][0] == "round" and r in fl_round:
            row = fl_round[r]
            Cn[i] += 2 * math.pi * (row["r"] - row["rho"])
    return CourseGroups(groups, u, C, closed, rho_g, Cn, c)


def geodesic_radii(g: Graph, groups, C, h, closed) -> dict:
    """rho_g = C_r / (dC/drho) for closed round courses, with dC/drho = (C_{r+1} - C_{r-1}) /
    (hbar_{r+1} + hbar_r) (central difference over the rounds worked in the round; one-sided at
    the ends: (C_{r+1} - C_r)/hbar_{r+1}, (C_r - C_{r-1})/hbar_r). A round worked into a magic
    ring, and a chain ring, use C/(2 pi). |dC/drho| < 1e-9: infinite (straight). A closed course
    of total length 0 (a round of only slip stitches) gets no entry; callers treat a missing
    radius as straight, like the TypeScript sim."""
    hb: dict[int, float] = {}
    for r in range(len(g.rounds)):
        st = g.stitch_nodes(r)
        hb[r] = float(np.mean(h[st])) if st else 0.0
    rr = [r for r in range(len(g.rounds)) if closed.get(("round", r)) and C.get(("round", r), 0) > 0]
    out: dict = {}
    for k in C:
        if k[0] == "ring":
            out[k] = C[k] / (2 * math.pi)
    for idx, r in enumerate(rr):
        Cr = C[("round", r)]
        into_ring = any(a.get("space") is not None and g.is_magic_ring(a["space"])
                        for i in g.stitch_nodes(r) for a in g.nodes[i]["into"])
        if into_ring or len(rr) == 1:
            out[("round", r)] = Cr / (2 * math.pi)
            continue
        lo = rr[idx - 1] if idx > 0 else r
        hi = rr[idx + 1] if idx + 1 < len(rr) else r
        dC = C[("round", hi)] - C[("round", lo)]
        dr = (hb[hi] if hi != r else 0.0) + (hb[r] if lo != r else 0.0)
        if lo != r and hi != r:
            dr = hb[hi] + hb[r]
        slope = dC / dr if dr > 0 else 0.0
        out[("round", r)] = abs(Cr / slope) if abs(slope) > 1e-9 else math.inf
    return out


def _wrap(x: float) -> float:
    return x - math.floor(x + 0.5)


class Reference:
    """Intrinsic reference geometry for the springs between a node i and particles of the course
    of its anchor (SPEC_NOTES.md §N1)."""

    def __init__(self, g: Graph, anchors: list[list[int]], cg: CourseGroups, n: int):
        self.cg = cg
        G = cg.group
        pairs: dict[tuple, list[tuple[int, int]]] = {}
        lace = {G[c] for s in g.spaces if s["kind"] == "chsp" for c in s["chains"]}
        for i in range(n):
            for a in anchors[i]:
                if a < n and G[a] != G[i] and g.counts_as_stitch(i):
                    pairs.setdefault((G[i], G[a]), []).append((i, a))
        self.lace = lace
        self.counting = [g.counts_as_stitch(i) for i in range(n)]
        self.sigma: dict[tuple, float] = {}
        self.shift: dict[tuple, float] = {}
        for (gi, ga), lst in pairs.items():
            tot = 0
            prev = None
            for i, a in sorted(lst):
                if anchors[i][0] != a:
                    continue
                if prev is not None and prev != a:
                    tot += 1 if a > prev else -1
                prev = a
            self.sigma[(gi, ga)] = -1.0 if tot < 0 else 1.0
            self.shift[(gi, ga)] = 0.0
            Ds = [self._raw(i, a, gi, ga) for i, a in lst]
            self.shift[(gi, ga)] = float(np.mean(Ds))

    def has(self, i: int, p: int) -> bool:
        return self.counting[i] and (self.cg.group[i], self.cg.group[p]) in self.sigma

    def _raw(self, i: int, p: int, gi, ga) -> float:
        cg = self.cg
        v = cg.u[i] if self.sigma[(gi, ga)] > 0 else 1.0 - cg.u[i]
        if cg.closed[ga]:
            return _wrap(v - cg.u[p])
        return v * cg.C[gi] - cg.u[p] * cg.C[ga]

    def offset(self, i: int, p: int) -> float:
        """Aligned course offset x of i relative to p: a fraction of a turn when p's course is
        closed, mm when it is open."""
        gi, ga = self.cg.group[i], self.cg.group[p]
        x = self._raw(i, p, gi, ga) - self.shift[(gi, ga)]
        return _wrap(x) if self.cg.closed[ga] else x

    def closed_pair(self, i: int, p: int) -> bool:
        cg = self.cg
        return cg.closed[cg.group[i]] and cg.closed[cg.group[p]]

    def cell(self, i: int, p: int, h: float) -> float:
        """Rest distance between node i and particle p of the course below, height h apart, in
        the flat annular cell spanned by the two courses (lengths C_t, C_b, turn offset x):
          C_t == C_b:  d^2 = h^2 + (x C)^2
          otherwise:   rho_b = h C_b/|C_t - C_b|, rho_t = h C_t/|C_t - C_b|, alpha = |C_t - C_b|/h,
                       d^2 = h^2 + 4 rho_t rho_b sin^2(alpha x / 2).
        Open courses: d^2 = h^2 + x^2 (x in mm)."""
        cg = self.cg
        x = self.offset(i, p)
        if not self.closed_pair(i, p):
            return math.hypot(h, x)
        Ct, Cb = float(cg.Cnode[i]), float(cg.Cnode[p])
        dC = abs(Ct - Cb)
        if dC < 1e-9 * max(Ct, Cb):
            return math.hypot(h, x * Ct)
        rb, rt, alpha = h * Cb / dC, h * Ct / dC, dC / h
        return math.sqrt(h * h + 4 * rt * rb * math.sin(0.5 * alpha * x) ** 2)

    def wale_bend(self, i: int, a: int, b: int, hi: float, ha: float) -> float:
        """Rest distance i -> b through a (meridians are geodesics: straight in the developed
        fabric): d^2 = (h_i + h_a)^2 + lat^2, lat = (x_ia + x_ab) sqrt(C_i C_b) for closed
        courses, x_ia + x_ab (mm) for open ones."""
        cg = self.cg
        x = self.offset(i, a) + self.offset(a, b)
        if self.closed_pair(i, a) and self.closed_pair(a, b):
            lat = x * math.sqrt(cg.Cnode[i] * cg.Cnode[b])
        else:
            lat = x
        return math.hypot(hi + ha, lat)


def _seam(g: Graph, ref: Reference, a: int, b: int) -> bool:
    """Course step a -> b (a < b) from one round's course into the next round's course, both
    stitch-counting nodes, b's course worked into a's (the jog of a spiral)."""
    return (g.counts_as_stitch(a) and g.counts_as_stitch(b) and ref.cg.group[a] != ref.cg.group[b]
            and ref.has(b, a))


def circle_chord(arc: float, R: float) -> float:
    """Chord of an arc of length `arc` on a circle of radius R (R infinite or <= 0: straight)."""
    if not (0 < R < math.inf):
        return arc
    x = min(arc / (2 * R), math.pi / 2)
    return 2 * R * math.sin(x)


#: "spec" = physics.md v0.1 verbatim; "metric" (default) = rest lengths of wale, shear, course
#: and bend springs from the fabric's intrinsic reference geometry (SPEC_NOTES.md §N1).
VARIANTS = ("spec", "metric")
DEFAULT_VARIANT = "metric"


#: N18: the fewest counting stitches in one chain space that make a fan standing on its loop
FAN_ON_LOOP = 3
#: N20: the fewest stitches in a fan that opens as a sector (a scallop); a granny's `3 dc in next ch-1 sp`
#: is a block of its mesh
FAN_SECTOR_MIN = 5


KNOT_LENGTH = 9.0


def knot_length(nd: dict) -> float:
    """A knot stitch's drawn-out loop (mm), KNOT_LENGTH when unstated (notation 3.15)."""
    v = nd.get("length")
    return float(v) if v and v > 0 else KNOT_LENGTH


def roll_height(params, nd: dict) -> float:
    """A roll stitch of N wraps: an hdc's height at <= 2 (or unstated), a treble's at 8, linear between."""
    hdc, tr = params.height("hdc"), params.height("tr")
    return max(hdc, hdc + ((nd.get("wraps") or 2) - 2) / 6 * (tr - hdc))


def padding_bulk(params, wraps) -> float:
    """The thickness of a padding ring's bundle: a third of a sc's width per yarn, sqrt(N) across (10 unstated)."""
    return params.width("sc") / 3 * math.sqrt(max(1, wraps or 10))


def build_network(pattern: dict, params: StitchParams | None = None, config: dict | None = None,
                  variant: str = DEFAULT_VARIANT, piece: bool = False) -> Network:
    assert variant in VARIANTS, variant
    params = params or select_set(pattern)
    cfg = config or load_sim_config()
    if pattern["graph"].get("pieces"):
        # a project: the pieces' own networks + join, seam and border springs (SPEC_NOTES N11-N15)
        from .project import build_project_network
        return build_project_network(pattern, params, cfg, lambda p, q, c: build_network(p, q, c, piece=True))
    g = Graph(pattern)
    n = g.n
    types = [nd["type"] for nd in g.nodes]
    eff = [g.effective_type(i) for i in range(n)]
    # course width: a counts-as turning-chain top occupies the course like the stitch it counts
    # as (metric variant; SPEC_NOTES N2) — physics.md v0.1 ("spec") uses the chain width
    w = np.array([params.width(e if variant == "metric" else t) for t, e in zip(types, eff)])
    w_eff = np.array([params.width(t) for t in eff])          # width of the stitch it counts as
    h = np.array([params.height(t) for t in eff])
    # notation 3.15: a drop-loop join adds no height or loop; a knot stitch is a loop drawn out
    # `length` mm (KNOT_LENGTH); a roll stitch grows with its wraps (flatness/stitch315.ts)
    knot = np.zeros(len(g.nodes), dtype=bool)
    for i, nd in enumerate(g.nodes):
        if nd.get("tag") == "drop":
            h[i] = w[i] = w_eff[i] = 0.0
        elif nd.get("tag") == "knot":
            w[i] = w_eff[i] = knot_length(nd)
            knot[i] = True
        elif nd.get("tag") == "roll":
            h[i] = roll_height(params, nd)
    s_course = np.array([params.stiffness(t) for t in types])
    s_wale = np.array([params.stiffness(t) for t in eff])

    space_particle: dict[int, int] = {}
    virtual_space: dict[int, int] = {}
    prounds = [nd["round"] for nd in g.nodes]
    for s in g.magic_rings():
        p = n + len(space_particle)
        space_particle[s] = p
        virtual_space[p] = s
        prounds.append(g.spaces[s]["round"])
    n_particles = n + len(space_particle)
    metric0 = variant == "metric"
    pointed = find_pointed_loops(g, w) if metric0 else []
    anchors = resolve_anchor_particles(g, space_particle, {**start_slip_stitches(g), **seam_slip_stitches(g, arm_bases(g, pointed))} if metric0 else None)

    metric = variant == "metric"
    # N24: a spike ("sc in next st 2 rnds below") draws its loop up past the rounds it skips: it is as
    # tall as its own height plus the stitches it passes down through
    hw = spike_heights(g, anchors, h, n) if metric else h

    # N23: corner-to-corner tiles -- each tile a block of posts standing on the turning chain of the
    # tile it is worked onto (or on its own chains), held square on it by shears, its own turning
    # chain a post (two-sided), not a slack loop
    c2c = c2c_plan(g, params.width("dc"), params.height("dc")) if metric else None
    tile_post: dict[int, int] = {}
    tile_col: dict[int, int] = {}
    tile_base: list = []
    tile_xb: list = []
    tile_xt: dict[int, float] = {}
    if c2c is not None:
        by_space = {t.space: k for k, t in enumerate(c2c.tiles) if t.space >= 0}
        for k, t in enumerate(c2c.tiles):
            base = c2c.tiles[by_space[t.into]].tch if t.into >= 0 else t.base
            tile_base.append(base)
            Cb = 0.0
            for c in base:
                Cb += float(w[c])
            cum = 0.0
            xb = []
            for c in base:
                xb.append(cum + 0.5 * float(w[c]) - 0.5 * Cb)
                cum += float(w[c])
            tile_xb.append(xb)
            posts = [t.tch[-1]] + t.sts
            Ct = 0.0
            for p in posts:
                Ct += float(w_eff[p])
            cum = 0.0
            # the posts in working order run from the base's far end (its last chain) back to its first
            for p in posts:
                tile_post[p] = k
                tile_xt[p] = -(cum + 0.5 * float(w_eff[p]) - 0.5 * Ct)
                cum += float(w_eff[p])
            t0 = t.tch[0]
            if t0 > 0 and (g.nodes[t0 - 1]["type"] == "slst" or (t0 - 1) in t.base):
                tile_col[t0 - 1] = k
            for v in t.tch:
                tile_col[v] = k
    # magic-ring rest lengths
    ring_len: dict[int, float] = {}
    for s, p in space_particle.items():
        members = g.nodes_in_space(s)
        m = len(members)
        if m:
            wb = float(np.mean(w_eff[members]))
            ring_len[p] = m * wb / (2 * math.pi)
    # a padding ring (3.15): the stitches stand on the wound bundle, half its thickness out
    pad_of = {p: 0.5 * padding_bulk(params, g.spaces[s].get("wraps")) for s, p in space_particle.items() if g.spaces[s].get("padding")}

    def Lc(a: int, b: int) -> float:
        return 0.5 * (w[a] + w[b])

    metric = variant == "metric"
    # chains of a turning chain other than a counts-as top: a column climbing to the next round,
    # not part of the fabric's course (SPEC_NOTES N3)
    tch_chain = [nd.get("role") == "tch" and not nd.get("countsAs") for nd in g.nodes]
    # chains of chain spaces: slack yarn loops (tension-only course springs, no shear to them)
    chsp_chain = np.zeros(n, bool)
    for sp in g.spaces:
        if sp["kind"] == "chsp":
            chsp_chain[sp["chains"]] = True
    # N5 spines and N17 leaves (a spine a later round works into on the other side of its chains)
    spines = find_spines(g, w, h, params.width("ch")) if metric else []
    leaves, leaf_legs = find_leaves(g, spines, w, h) if metric else ([], {})

    def leaf_leg(i: int, p: int) -> bool:
        # N17: a leg into the other side of a leaf chain, into a leaf's return stitch or into its base
        return p in leaf_legs.get(i, ())
    standing = {v for lf in leaves for v in spines[lf.spine].pos}
    # N21: so do the branched arms of a round worked round a centre (a spine and its branches -- a
    # tree of more than one spine -- stand out from the arm's base; `(sc, <arm>, sc) in same sp`:
    # the closing sc is the opening sc's neighbour)
    tree_root, _ = spine_trees(spines)
    for si, sp in enumerate(spines):
        r = tree_root[si]
        if g.rounds[g.nodes[sp.stem[0]]["round"]]["kind"] == "round" and any(x == r and j != r for j, x in enumerate(tree_root)):
            standing.update(sp.pos)
    # N18: a fan on a chain loop -- at least FAN_ON_LOOP counting stitches worked into one chain space
    # (into the space or a chain of it) -- stands on its chain
    loop_of = np.full(n, -1, dtype=np.int64)
    for k, sp in enumerate(g.spaces):
        if sp["kind"] == "chsp":
            loop_of[sp["chains"]] = k
    on_loop: dict[int, int] = {}
    for i in range(n):
        if g.counts_as_stitch(i):
            for k in {int(loop_of[p]) for p in anchors[i] if p < n and loop_of[p] >= 0}:
                on_loop[k] = on_loop.get(k, 0) + 1
    # N20: the fan as a strip -- an annular sector (at most a half circle), the loop's chains on the
    # inner arc and the stitch tops on the outer arc, both spread by their widths in working order
    fan_top: dict[tuple[int, int], float] = {}   # (stitch, space) -> fraction of the outer arc
    fan_bot = np.full(n, np.nan)                  # chain -> fraction of the inner arc
    fan_arc: dict[int, tuple[float, float]] = {}  # space -> (Ct, Cb)
    pack_f = np.ones(n)                           # fan stitch -> its fan's packing (outer arc / widths)
    alpha_cap: dict[int, float] = {}              # N22: space -> the opening a side-by-side fan has room for

    def alpha_of(k: int, Ct: float, Cb: float, hh: float) -> float:
        return min((Ct - Cb) / hh, alpha_cap.get(k, math.pi))
    if metric:
        cand: list[tuple[int, list[int]]] = []
        for k, sp in enumerate(g.spaces):
            if sp["kind"] != "chsp" or not sp["chains"] or g.rounds[sp["round"]]["kind"] == "row":  # rows: N8 outline
                continue
            # worked into the space (`in next sp`), not into its chains one by one (`dc in each ch`)
            M = [i for i in range(n) if g.counts_as_stitch(i)
                 and any("space" in a and a["space"] == k for a in g.nodes[i]["into"])]
            if len(M) < FAN_SECTOR_MIN or len(M) <= len(sp["chains"]):  # filled stitch for chain: along its chain (N18)
                continue
            # a shell with chains at its middle (`(3 dc, ch 3, 3 dc) in next sp`) opens round a corner:
            # only a solid fan (no chain between its stitches) is a strip
            if any(g.nodes[x]["type"] == "ch" for q in range(len(M) - 1) for x in range(M[q] + 1, M[q + 1])):
                continue
            cand.append((k, M))
        # N22: side-by-side fans share the room. A fan that adjoins another fan of its round (no chain
        # between them; slip stitches skipped) cannot open as if alone on its loop: neighbouring fans
        # meet at the stitch their loops hang from, and their end stitches can lean into the gap it
        # leaves but not past each other. Its opening is at most its share of the round
        # (beta = 2 pi Ct / W_r) plus 2 asin(w_j / 2h), w_j the width of that stitch.
        fan_of_cand = np.full(n, -1, dtype=np.int64)
        for k, M in cand:
            fan_of_cand[M] = k
        round_w: dict[int, float] = {}
        for i in range(n):
            if g.counts_as_stitch(i):
                r = g.nodes[i]["round"]
                round_w[r] = round_w.get(r, 0.0) + float(w_eff[i])
        for k, M in cand:
            # (audit 2 section 6) the neighbours within the fan's own round only
            rm = g.nodes[M[0]]["round"]
            a = M[0] - 1
            while a >= 0 and g.nodes[a]["round"] == rm and not g.counts_as_stitch(a) and g.nodes[a]["type"] != "ch":
                a -= 1
            if a >= 0 and g.nodes[a]["round"] != rm:
                a = -1
            b = M[-1] + 1
            while b < n and g.nodes[b]["round"] == rm and not g.counts_as_stitch(b) and g.nodes[b]["type"] != "ch":
                b += 1
            if b < n and g.nodes[b]["round"] != rm:
                b = n
            side = (a >= 0 and fan_of_cand[a] >= 0 and fan_of_cand[a] != k) or (b < n and fan_of_cand[b] >= 0 and fan_of_cand[b] != k)
            if not side:
                continue
            Ct = 0.0
            for i in M:
                Ct += float(w_eff[i])
            c0 = g.spaces[k]["chains"][0]
            wj = float(w[c0 - 1]) if c0 > 0 else float(w[M[0]])
            alpha_cap[k] = min(math.pi, (2 * math.pi * Ct) / round_w[g.nodes[M[0]]["round"]]
                               + 2 * math.asin(min(1.0, wj / (2 * float(h[M[0]])))))
        for k, M in cand:
            sp = g.spaces[k]
            Ct = 0.0
            for i in M:
                Ct += float(w_eff[i])
            Cb = 0.0
            for c in sp["chains"]:
                Cb += float(w[c])
            cum = 0.0
            for i in M:
                fan_top[(i, k)] = (cum + 0.5 * float(w_eff[i])) / Ct
                cum += float(w_eff[i])
            cum = 0.0
            for c in sp["chains"]:
                fan_bot[c] = (cum + 0.5 * float(w[c])) / Cb
                cum += float(w[c])
            fan_arc[k] = (Ct, Cb)
            alpha = alpha_of(k, Ct, Cb, float(h[M[0]]))
            f = min(1.0, ((Cb / alpha + float(h[M[0]])) * alpha) / Ct) if alpha > 0 else 1.0
            if f < 1:
                for i in M:
                    pack_f[i] = min(pack_f[i], f)

    def fan_cell(i: int, c: int) -> float:
        k = int(loop_of[c])
        Ct, Cb = fan_arc[k]
        x = fan_top[(i, k)] - fan_bot[c]
        hh, dC = float(h[i]), Ct - Cb
        if dC <= 1e-9 * Ct:
            return math.sqrt(hh * hh + (x * Ct) * (x * Ct))
        alpha = alpha_of(k, Ct, Cb, hh)
        rb = Cb / alpha
        rt = rb + hh
        return math.sqrt(hh * hh + 4 * rt * rb * math.sin(0.5 * alpha * x) ** 2)

    def packed_leg(i: int, p: int) -> bool:
        # a stitch worked into a packed fan stitch stands on it and shears against its packed neighbours
        return metric and p < n and pack_f[p] < 1 and g.counts_as_stitch(i)
    cg = course_groups(g, w, w_eff, h, cfg, params, standing)
    ref = Reference(g, anchors, cg, n) if metric else None
    in_rows = metric and not piece and not any(r["kind"] == "round" for r in g.rounds)
    # the planar layout of rows, borders and polygon rounds (N8-N10), used below
    laid = None
    if metric:
        from .outline import build_outline
        fl = cfg.get("flatness", {})
        # (round 11) the app's current network (not version 1): mitred strips mitre to mitre, crosswise
        # wedges turned, a row worked round a side fan rounded
        laid = build_outline(g, w_eff, w, h, fl.get("chain_nominal", 0.85), fl.get("tol", 0.1),
                             {"even_sides": True, "wedges": True, "round_fans": True, "spread": True, "narrow": in_rows, "c2c": c2c})
    # (7.9) a shawl in turned rows has its own flat drawing; its stitches stand on the ones below at their own height, not at the
    # slant that rows laid side by side as rectangles would give them (a half square of so many rows, N16, is a shawl too)
    shawl = None
    if in_rows and c2c is None and (laid is None or laid.round_kind[0] == "halfbase"):
        from .shawl import shawl_layout
        shawl = shawl_layout(g, w_eff, h, [g.counts_as_stitch(i) for i in range(n)], anchors)
        if shawl is not None:
            ref.sigma.clear()
    G = cg.group

    # N31 (TypeScript the same): the yarn's step up into the next round, where it does not leave from a
    # stitch (_seam): from the stitch a joining slip stitch is worked into (or from the round's last chain
    # or picot) to the foot of node i, then up its height; the slip stitches that carry the yarn to the
    # round's first stitch step the same way. Along: the distance between the two, but no more than to the
    # next stitch (stitches passed over are drawn together, as inside a round). A foot on a chain loop
    # hangs free, not square to the stitch: the yarn is only as long as the way there over the fabric and
    # up (N34: tension-only, `loose`).
    loose: set[tuple[int, int]] = set()
    stand_on: list[list[int]] = []

    def way_over(f: int, a: int, i: int) -> float | None:
        # the shortest way from node f to node a over the fabric made before node i: along the yarn
        # inside a round (its last node beside its first), and up or down the stitches
        if not stand_on:
            stand_on.extend([] for _ in range(n))
            for q in range(n):
                for c in anchors[q]:
                    if c < n:
                        stand_on[c].append(q)
        D, done = {f: 0.0}, set()
        while True:
            q, d = -1, math.inf
            for v, x in D.items():
                if v not in done and x < d:
                    q, d = v, x
            if q < 0:
                return None
            if q == a:
                return d
            done.add(q)
            near = [(v, Lc(q, v)) for v in (q - 1, q + 1) if 0 <= v < i and g.nodes[v]["round"] == g.nodes[q]["round"]]
            rd = g.rounds[g.nodes[q]["round"]]
            if rd["kind"] == "round" and q in (rd["first"], rd["last"]):
                near.append((rd["first"] + rd["last"] - q, Lc(rd["first"], rd["last"])))
            near += [(v, float(hw[q])) for v in anchors[q] if v < n] + [(v, float(hw[v])) for v in stand_on[q]]
            for v, L in near:
                if v < i and d + L < D.get(v, math.inf):
                    D[v] = d + L

    def step_up(p: int, i: int) -> float:
        kp, ki = int(g.nodes[p]["round"]), int(g.nodes[i]["round"])
        rp, ri = g.rounds[kp], g.rounds[ki]
        if not metric or rp["kind"] != "round" or ri["kind"] != "round" or rp.get("piece") != ri.get("piece"):
            return 0.0
        if kp == ki and not (kp > 0 and _leads_round(g, p)):
            return 0.0
        if not anchors[i] or anchors[i][0] >= n or i in standing or p in standing:
            return 0.0
        a, f = anchors[i][0], p
        if g.nodes[p]["type"] == "slst" and anchors[p] and anchors[p][0] < n:
            f = anchors[p][0]
        first = step_len(p + 1) if i - p == 2 else 0.0
        if chsp_chain[a]:
            along = way_over(f, a, i)
            if along is None:
                return 0.0
            loose.add((p, i))
            return first + along + float(hw[i])
        if G[f] != G[a] or not cg.closed[G[a]]:
            return 0.0   # worked behind, or into another course: not known here
        way = 2 * cg.C[G[a]] / (2 * math.pi) * abs(math.sin(math.pi * (cg.u[a] - cg.u[f])))
        return math.hypot(hw[i], min(way, first + Lc(f, a)))

    def step_len(i: int) -> float:
        # the course step from node i - 1 to i, its step up (N31) included
        return Lc(i - 1, i) if metric and _seam(g, ref, i - 1, i) else max(Lc(i - 1, i), step_up(i - 1, i))

    # N43 and N45 act in a pattern worked in rows only: no round in it, and not a piece of a project, whose joins and
    # border are not seen here

    # N45 (TypeScript the same): two stitches of unlike height side by side: the yarn goes along the tops by their
    # mean width and climbs from the one to the other, so the course spring between them is as long as the way from top
    # to top. How high a top stands over its foot: the stitch's height, but a shell worked into one stitch leans,
    # its tops on a circle round the foot (radius the height, or as wide as the shell needs over a half turn)
    reach = [float(x) for x in h]
    is_st = [g.counts_as_stitch(i) for i in range(n)]

    # ... and only at an edge: what is worked into a stitch lies level over it and its neighbours (the layouts stand a row
    # on the mean height of the one below), so there the yarn goes along level; a joining slip stitch holds nothing
    under = np.zeros(n, bool)
    for i in range(n):
        if g.nodes[i]["type"] != "slst":
            for a in anchors[i]:
                if a < n and prounds[a] != prounds[i]:
                    under[a] = True

    def foot_of(i: int) -> int:
        return anchors[i][0] if is_st[i] and len(anchors[i]) == 1 and anchors[i][0] < n else -1
    for i in range(n):
        a = foot_of(i)
        if a < 0 or chsp_chain[a] or (i > 0 and foot_of(i - 1) == a and prounds[i - 1] == prounds[i]):
            continue
        end, wide = i, float(w[i])
        while end + 1 < n and foot_of(end + 1) == a and prounds[end + 1] == prounds[i]:
            end += 1
            wide += float(w[end])
        if end == i:
            continue
        s = 0.0
        for q in range(i, end + 1):
            R = max(float(h[q]), wide / math.pi)
            if R > 0:
                reach[q] = R * math.cos((s + 0.5 * float(w[q]) - 0.5 * wide) / R)
            s += float(w[q])

    def climb(p: int, q: int) -> float:
        # the climb from the top of stitch p to the top of stitch q, two stitches of one round or row
        # (0: alike, or not two stitches)
        if not in_rows or not is_st[p] or not is_st[q] or prounds[p] != prounds[q] or under[p] or under[q] or p in standing or q in standing:
            return 0.0
        a, b = foot_of(p), foot_of(q)
        # the feet stand at unlike heights where the two stitches below them do (a short stitch over a tall one levels the edge)
        foot = float(h[a]) - float(h[b]) if a >= 0 and b >= 0 and is_st[a] and is_st[b] and prounds[a] == prounds[b] else 0.0
        return min(abs(float(h[p]) - float(h[q])), abs(reach[p] - reach[q] + foot))

    gen: list[tuple[int, int, float, float, int]] = []
    kc, kw, ks, kb = cfg["k_course"], cfg["k_wale"], cfg["k_shear"], cfg["k_bend"]
    for i in range(1, n):
        L = Lc(i - 1, i)
        if metric and G[i - 1] == G[i] and cg.closed[G[i]] and G[i] not in ref.lace:
            # (C = 0 course, e.g. only sl sts: straight)
            L = max(circle_chord(L, cg.rho_g.get(G[i], math.inf)), step_up(i - 1, i))
        elif metric and _seam(g, ref, i - 1, i):
            L = ref.cell(i, i - 1, h[i])
        elif metric:
            L = max(L, step_up(i - 1, i))
        up = climb(i - 1, i)
        if up > 0:
            L = math.hypot(L, up)
        gen.append((i - 1, i, L, kc * min(s_course[i - 1], s_course[i]), COURSE))
    for i in range(n):
        for p in anchors[i]:
            if i in tile_post:
                L = h[i]   # N23: a tile's post stands on its base
            elif p in virtual_space:
                L = max(h[i] + pad_of.get(p, 0.0), ring_len.get(p, 0.0))
            elif leaf_leg(i, p):
                L = h[i]   # N17: it stands on the chain / the stitch
            elif (metric and p < n and loop_of[p] >= 0 and g.counts_as_stitch(i)
                  and on_loop.get(int(loop_of[p]), 0) >= FAN_ON_LOOP):
                L = h[i]   # N18: a stitch of a fan on a chain loop stands on its chain
            elif packed_leg(i, p):
                L = h[i]   # N20: it stands on a packed fan stitch
            else:
                L = ref.cell(i, p, hw[i]) if (metric and ref.has(i, p)) else hw[i]
            gen.append((i, p, L, kw * s_wale[i], WALE))
    # N33: a loop's chain that a stitch is worked into itself (`tr in each ch of next ch-5 sp`) is held by
    # it: it is a base like any stitch's top, and the stitches on it stand side by side
    borne = np.zeros(n, bool)
    if metric:
        for i in range(n):
            if g.counts_as_stitch(i):
                for x in g.nodes[i]["into"]:
                    if "node" in x and chsp_chain[x["node"]]:
                        borne[x["node"]] = True
    for i in range(n):
        if metric and not g.counts_as_stitch(i):
            continue  # slip stitches lie flat in the fabric: no column, no shear (N3)
        for a in anchors[i]:
            tk = tile_post.get(i, -1)
            e = tile_base[tk].index(a) if tk >= 0 and a in tile_base[tk] else -1
            if e >= 0:
                # N23: a tile's post shears onto the base chains either side of its own, the tile a
                # trapezoid (posts spread by their widths at the top, by the chains' at the base)
                for f in (e - 1, e + 1):
                    if 0 <= f < len(tile_base[tk]):
                        gen.append((i, tile_base[tk][f], math.hypot(h[i], tile_xt[i] - tile_xb[tk][f]), ks * s_wale[i], SHEAR))
                continue
            if (metric and a < n and chsp_chain[a] and loop_of[a] >= 0
                    and on_loop.get(int(loop_of[a]), 0) >= FAN_ON_LOOP and (i, int(loop_of[a])) in fan_top):
                # N20: a fan stitch shears against the chains either side of its own (not N4's slack loop)
                for nb in (a - 1, a + 1):
                    if 0 <= nb < n and nb != i and loop_of[nb] == loop_of[a]:
                        gen.append((i, nb, fan_cell(i, nb), ks * s_wale[i], SHEAR))
                continue
            if a >= n or (metric and chsp_chain[a] and not borne[a]):
                continue  # a stitch worked into a slack loop does not shear against it (N4, N33)
            if metric and g.nodes[a]["type"] == "picot":
                continue  # nor against a picot's neighbours: it sits on the picot's tip (2026-12-09)
            for nb in (a - 1, a + 1):
                if 0 <= nb < n and prounds[nb] == prounds[a] and nb != i and not (metric and (tch_chain[nb] or (chsp_chain[nb] and not borne[nb]))):
                    if packed_leg(i, a):
                        L = math.hypot(h[i], Lc(a, nb) * (max(pack_f[a], pack_f[nb]) if pack_f[nb] < 1 else 1.0))
                    elif metric and ref.has(i, a) and G[nb] == G[a] and not leaf_leg(i, a):
                        L = ref.cell(i, nb, hw[i])
                    else:
                        L = math.hypot(hw[i], Lc(a, nb))
                    gen.append((i, nb, L, ks * s_wale[i], SHEAR))
    for i in range(2, n):
        if metric and (tch_chain[i - 2] or tch_chain[i - 1] or tch_chain[i]):
            continue
        arc = step_len(i - 1) + step_len(i)
        k1 = G[i - 1]
        cont = metric and G[i - 2] == k1 == G[i] and cg.closed[k1] and k1 not in ref.lace
        L = circle_chord(arc, cg.rho_g.get(k1, math.inf)) if cont else arc
        if metric and not cont and _seam(g, ref, i - 2, i):
            L = ref.cell(i, i - 2, h[i])
        else:
            up = step_up(i - 2, i)
            if up:
                L = max(up, Lc(i - 2, i - 1) + Lc(i - 1, i))
        rise = climb(i - 2, i) if is_st[i - 1] and prounds[i - 1] == prounds[i] else 0.0   # N45
        if rise > 0:
            L = math.hypot(L, rise)
        gen.append((i - 2, i, L, kb, BEND_COURSE))
    for i in range(n):
        if not anchors[i]:
            continue
        a = anchors[i][0]
        if a >= n or not anchors[a]:
            continue
        b = anchors[a][0]
        if b >= n or b == i:
            continue
        L = hw[i] + hw[a]
        if metric and ref.has(i, a) and ref.has(a, b):
            L = ref.wale_bend(i, a, b, hw[i], hw[a])
        gen.append((i, b, L, kb, BEND_WALE))

    # N8-N10: rows, border rounds and polygon rounds take their reference cells from the planar
    # layout (crolab.outline): wale, shear and wale-bend rest lengths are layout distances; course
    # springs keep the stitch widths, bent by the chord/arc ratio of the reference curve; the
    # foundation span takes the first row's length
    outline = None if shawl is not None else laid
    if outline is not None:
        from .outline import apply_outline
        counting = [g.counts_as_stitch(i) for i in range(n)]
        apply_outline(outline, [nd["round"] for nd in g.nodes], counting, chsp_chain, Lc, gen, n)

    # E2o (round 12; TypeScript the same, not for its version 1): an oval round a foundation chain
    # takes its wale, shear and wale-bend rest lengths from its stadium (crolab.stadium), its
    # foundation chain the straight sides' length, and its course bends their chord there (scaled
    # from the stadium path to the stitches' own length), not from E2's disc
    stadium = None
    if metric and outline is None and c2c is None:
        from .stadium import is_oval, stadium_reference
        if is_oval(g):
            stadium = stadium_reference(g, cg, w, h, g.counts_as_stitch)
    if stadium is not None:
        def s_has(p):
            return p < n and stadium.has[p] == 1

        def s_dist(a, b):
            return math.hypot(float(stadium.qx[a] - stadium.qx[b]), float(stadium.qy[a] - stadium.qy[b]))
        for idx, (a, b, L, k, t) in enumerate(gen):
            if not s_has(a) or not s_has(b):
                continue
            if t in (WALE, SHEAR, BEND_WALE):
                if g.nodes[a]["round"] != g.nodes[b]["round"]:
                    gen[idx] = (a, b, s_dist(a, b), k, t)
                continue
            lo, hi = min(a, b), max(a, b)
            r = g.nodes[lo]["round"]
            Pk = float(stadium.per[r])
            if t in (COURSE, BEND_COURSE) and r == 0 and g.nodes[hi]["round"] == 0:
                gen[idx] = (a, b, max(L, s_dist(lo, hi)), k, t)
                continue
            if t != BEND_COURSE or hi - lo != 2 or g.nodes[hi]["round"] != r or not Pk > 0 or not s_has(lo + 1):
                continue
            path = float(stadium.S[hi] - stadium.S[lo])
            path -= Pk * math.floor(path / Pk + 0.5)
            path = abs(path)
            if path < 1e-9:
                continue
            gen[idx] = (a, b, s_dist(lo, hi) * (Lc(lo, lo + 1) + Lc(lo + 1, hi)) / path, k, t)

    # N5: spines (chains with stitches worked back along them) are doubled cords: every spring
    # between two nodes of one spine takes its rest length from the spine's flat reference layout,
    # and the course bends along the stem and along the return row get course stiffness
    if spines:
        # N21: a spine and its branches are one tree, laid out in the root's frame (spine_trees); the
        # return row of a spine runs on past the branches worked from it
        root_of, tpos = spine_trees(spines)
        owner: dict[int, int] = {}
        stem: set[int] = set()
        ret: set[int] = set()
        for si, sp in enumerate(spines):
            for v in sp.pos:
                owner[v] = root_of[si]
            stem.update(sp.stem)
            ret.update(sp.ret)
        for idx, (a, b, L, k, t) in enumerate(gen):
            sa, sb = owner.get(a), owner.get(b)
            if sa is None or sa != sb:
                continue
            pa, pb = tpos[sa][a], tpos[sa][b]
            L = math.hypot(pa[0] - pb[0], pa[1] - pb[1])
            if t == BEND_COURSE:
                lo = min(a, b)
                trip = (lo, lo + 1, lo + 2)
                if all(v in stem for v in trip) or all(v in ret for v in trip):
                    k = kc * min(s_course[v] for v in trip)
            gen[idx] = (a, b, L, k, t)
        for si, sp in enumerate(spines):
            r = root_of[si]
            if not any(k != si and x == r and spines[k].base > sp.base for k, x in enumerate(root_of)):
                continue
            for q in range(len(sp.ret) - 1):
                a, b = sp.ret[q], sp.ret[q + 1]
                if b - a <= 1 or owner.get(a) != r or owner.get(b) != r:
                    continue
                pa, pb = tpos[r][a], tpos[r][b]
                gen.append((a, b, math.hypot(pa[0] - pb[0], pa[1] - pb[1]), kc * min(s_course[a], s_course[b]), COURSE))

    # N17: a leaf is a strip of fabric on both sides of its midrib: every spring between two nodes
    # of one leaf (its spine, base and leaf stitches) takes its rest length from the leaf layout, and
    # course bends along a run of leaf stitches get course stiffness, as along the return row (N5)
    if leaves:
        lown: dict[int, int] = {}
        stitch_of: dict[int, int] = {}
        for li, lf in enumerate(leaves):
            for v in lf.pos:
                lown[v] = li
            for v in lf.stitches:
                stitch_of[v] = li
        for idx, (a, b, L, k, t) in enumerate(gen):
            la, lb = lown.get(a), lown.get(b)
            if la is None or la != lb:
                continue
            pa, pb = leaves[la].pos[a], leaves[la].pos[b]
            L = math.hypot(pa[0] - pb[0], pa[1] - pb[1])
            if t == BEND_COURSE:
                lo = min(a, b)
                if all(stitch_of.get(v) == la for v in (lo, lo + 1, lo + 2)):
                    k = kc * min(s_course[v] for v in (lo, lo + 1, lo + 2))
            gen[idx] = (a, b, L, k, t)

    # N6: pointed loops are starched open loops: every spring between two nodes of one loop (feet
    # included) takes its rest length from the loop's layout and is two-sided; course bends along
    # the loop get course stiffness
    loop_owner: dict[int, int] = {}
    for li, pl in enumerate(pointed):
        for v in pl.pos:
            loop_owner[v] = li
    if pointed:
        for idx, (a, b, L, k, t) in enumerate(gen):
            la, lb = loop_owner.get(a), loop_owner.get(b)
            if la is None or la != lb:
                continue
            pa, pb = pointed[la].pos[a], pointed[la].pos[b]
            L = math.hypot(pa[0] - pb[0], pa[1] - pb[1])
            if t == BEND_COURSE:
                lo = min(a, b)
                k = kc * min(s_course[v] for v in (lo, lo + 1, lo + 2))
            gen[idx] = (a, b, L, k, t)

    # N20: a fan's tops lie on the outer arc of its sector; a fan that would open past a half circle
    # packs its stitches onto the arc it has (Cb + pi h): course springs and bends along the fan
    # (consecutive stitches of one fan) take that arc's spacing and chords
    if fan_arc:
        fan_of = np.full(n, -1, dtype=np.int64)
        for (i, k) in fan_top:
            fan_of[i] = k if fan_of[i] == -1 else -2
        for idx, (a, b, L, k, t) in enumerate(gen):
            if t not in (COURSE, BEND_COURSE):
                continue
            lo, hi = min(a, b), max(a, b)
            if hi >= n:
                continue
            fk = int(fan_of[lo])
            if fk < 0 or any(int(fan_of[v]) != fk for v in range(lo + 1, hi + 1)):
                continue
            Ct, Cb = fan_arc[fk]
            hh = float(h[lo])
            alpha = alpha_of(fk, Ct, Cb, hh)
            if not alpha > 0:
                continue
            rt = Cb / alpha + hh
            f = min(1.0, (rt * alpha) / Ct)
            arc = 0.0
            for v in range(lo, hi):
                arc += Lc(v, v + 1) * f
            L = arc if t == COURSE else 2 * rt * math.sin(min(arc / (2 * rt), math.pi / 2))
            gen[idx] = (a, b, L, k, t)

    # N23: a tile's turning chain is a post: course bends along it get course stiffness (as N5's stem)
    if c2c is not None:
        for idx, (a, b, L, k, t) in enumerate(gen):
            if t != BEND_COURSE:
                continue
            lo = min(a, b)
            if lo + 2 < n and lo in tile_col and tile_col.get(lo + 1) == tile_col[lo] and tile_col.get(lo + 2) == tile_col[lo]:
                gen[idx] = (a, b, L, kc * min(s_course[lo], s_course[lo + 1], s_course[lo + 2]), t)

    # N28 (round 9): a loop filled along its chain (FAN_ON_LOOP or more stitches, no more than its chains,
    # so no fan opens, N18) whose stitches are wider than its chains: they are pushed together on it, as
    # the flatness rule reads such a round. Course springs and bends between consecutive stitches of the
    # loop take the room along the chain (packing room / Ct, below).
    if metric:
        fill_of = np.full(n, -1, dtype=np.int64)
        fill_f: dict[int, float] = {}
        # the perimeter of each loop round at rest: its stitches and its loops' chains
        perim: dict[int, float] = {}

        def perim_of(r: int) -> float:
            if r not in perim:
                C = 0.0
                for i in range(n):
                    if g.nodes[i]["round"] == r and g.counts_as_stitch(i):
                        C += float(w[i])
                for s2 in g.spaces:
                    if s2["kind"] == "chsp" and s2["round"] == r:
                        for c in s2["chains"]:
                            C += float(w[c])
                perim[r] = C
            return perim[r]

        for k, sp in enumerate(g.spaces):
            if sp["kind"] != "chsp" or not sp["chains"] or g.rounds[sp["round"]]["kind"] == "row":
                continue
            M = [i for i in range(n) if g.counts_as_stitch(i)
                 and any("space" in a and a["space"] == k for a in g.nodes[i]["into"])]
            if len(M) < FAN_ON_LOOP or len(M) > len(sp["chains"]) or any(fill_of[i] != -1 or i in standing for i in M):
                continue
            # (a round the outline lays out -- a polygon side, a border -- keeps its layout's lengths, N8-N10)
            if outline is not None and outline.round_kind[g.nodes[M[0]]["round"]]:
                continue
            # the feet lie on the chain; the tops stand a stitch height out from the loop, on a circle
            # that much wider (the loop round's perimeter C at rest, radius C / 2pi): the course along
            # the tops has room Cb (1 + 2 pi h / C). Only a fill wider than that packs.
            Ct = 0.0
            hm = 0.0
            for i in M:
                Ct += float(w_eff[i])
                hm += float(h[i]) / len(M)
            Cb = 0.0
            for c in sp["chains"]:
                Cb += float(w[c])
            C = perim_of(sp["round"])
            room = Cb * (1 + ((2 * math.pi * hm) / C if C > 0 else 0))
            if not Ct > room:
                continue
            for i in M:
                fill_of[i] = k
            fill_f[k] = room / Ct
        if fill_f:
            for idx, (a, b, L, k, t) in enumerate(gen):
                if t not in (COURSE, BEND_COURSE):
                    continue
                lo, hi = min(a, b), max(a, b)
                if hi >= n or fill_of[lo] < 0:
                    continue
                if all(fill_of[v] == fill_of[lo] for v in range(lo + 1, hi + 1)):
                    gen[idx] = (a, b, L * fill_f[int(fill_of[lo])], k, t)

    # N22 (b): a stitch worked alone into a packed fan stitch (its one leg, the only stitch worked there)
    # packs with it, as spec/flatness.md R3 lets a round worked one into each stitch of a packed round
    # pack: course springs and bends between such stitches take the packing of their anchors
    if metric:
        per_place: dict[int, int] = {}
        for i in range(n):
            if g.counts_as_stitch(i):
                for p in anchors[i]:
                    per_place[p] = per_place.get(p, 0) + 1
        pk = np.ones(n)
        for i in range(n):
            if not g.counts_as_stitch(i) or len(anchors[i]) != 1:
                continue
            p = anchors[i][0]
            if p < n and pack_f[p] < 1 and per_place.get(p) == 1:
                pk[i] = pack_f[p]
        for idx, (a, b, L, k, t) in enumerate(gen):
            if t not in (COURSE, BEND_COURSE):
                continue
            lo, hi = min(a, b), max(a, b)
            if hi >= n or pk[lo] == 1 or pk[hi] == 1:
                continue
            if all(pk[v] != 1 for v in range(lo + 1, hi)):
                gen[idx] = (a, b, L * max(float(pk[lo]), float(pk[hi])), k, t)

    # N26: a round that starts at the tip of an arm the round before ended away from has an unwritten
    # travel up the arm: the course springs across that step are slack, as long as the step plus
    # the arm's stem
    travel: dict[int, float] = {}
    for i in range(1, n):
        if g.nodes[i]["round"] == g.nodes[i - 1]["round"] or not g.counts_as_stitch(i) or not anchors[i]:
            continue
        a0 = anchors[i][0]
        sp = next((S for S in spines if on_arm(S, a0)), None)
        if sp is None or on_arm(sp, i - 1):
            continue
        stem = 0.0
        for v in sp.stem:
            stem += float(w[v])
        travel[i] = stem

    def travel_of(lo, hi):
        for t_ in range(lo + 1, hi + 1):
            if t_ in travel:
                return t_
        return -1
    if travel:
        for idx, (a, b, L, k, t) in enumerate(gen):
            if t not in (COURSE, BEND_COURSE):
                continue
            t_ = travel_of(min(a, b), max(a, b))
            if t_ >= 0:
                gen[idx] = (a, b, L + travel[t_], k, t)

    best: dict[tuple[int, int], int] = {}
    for idx, (a, b, L, k, t) in enumerate(gen):
        if a == b:
            continue
        key = (min(a, b), max(a, b))
        cur = best.get(key)
        if cur is None or k > gen[cur][3]:
            best[key] = idx
    keep = sorted(best.values())
    arr = [gen[x] for x in keep]

    # N27: a row worked without turning after another row (notation.md 3.14): the step from the
    # row below's end to its start is tension-only
    rejoin = set()
    if not is_project(g):
        for k, R in enumerate(g.rounds):
            if (k > 0 and R["first"] > 0 and R["kind"] == "row" and not R.get("turned")
                    and g.rounds[k - 1]["kind"] == "row"):
                rejoin.add(R["first"])
    # (2026-12-09) ... and as long as the row below: the new row starts at that row's other end
    rejoin_len = {}
    for t in rejoin:
        R = g.rounds[g.nodes[t]["round"] - 1]
        rejoin_len[t] = sum(Lc(i - 1, i) for i in range(R["first"] + 1, min(R["last"], n - 1) + 1))
    # N16 (2026-12-09): a back tier -- consecutive stitches of a round worked into two chain spaces of
    # the round below with a whole petal between them (FAN_ON_LOOP or more of its stitches, none worked
    # into by this round) -- carries its yarn behind that petal: tension-only, as long as the petal's top
    # (only in a layered piece: the round after it, or it, is worked behind -- a rose's tiers)
    from .embedding import round_layers
    behind = round_layers(g)[0] if metric and not is_project(g) else []
    if metric and not is_project(g) and any(behind):
        def space_of(i):
            a = g.nodes[i]["into"][0] if g.nodes[i]["into"] else None
            if a is None:
                return None
            if "space" in a:
                return a["space"] if g.spaces[a["space"]]["kind"] == "chsp" else None
            sp = next((x for x in g.spaces if x["kind"] == "chsp" and a["node"] in x["chains"]), None)
            return None if sp is None else sp["id"]
        counting = [g.counts_as_stitch(i) for i in range(n)]
        for r, R in enumerate(g.rounds):
            if r < 1 or R["kind"] != "round" or R["first"] < 0 or not (behind[r] or (r + 1 < len(behind) and behind[r + 1])):
                continue
            below = g.rounds[r - 1]
            used = {a["node"] for i in range(R["first"], min(R["last"], n - 1) + 1) for a in g.nodes[i]["into"] if "node" in a}
            prev = -1
            for i in range(R["first"], min(R["last"], n - 1) + 1):
                if not counting[i]:
                    continue
                if prev >= 0 and i == prev + 1:
                    sa, sb = space_of(prev), space_of(i)
                    if (sa is not None and sb is not None and sa != sb and g.spaces[sa]["round"] == r - 1
                            and g.spaces[sb]["round"] == r - 1):
                        lo, hi = g.spaces[sa]["chains"][-1], g.spaces[sb]["chains"][0]
                        if lo < hi and lo >= below["first"] and hi <= below["last"]:
                            ks = [k for k in range(lo + 1, hi) if counting[k]]
                            if len(ks) >= FAN_ON_LOOP and not any(k in used for k in ks):
                                rejoin.add(i)
                                rejoin_len[i] = sum(Lc(k - 1, k) for k in range(lo + 1, hi + 1))
                prev = i
    if metric and rejoin:
        arr = [(a[0], a[1], a[2] + sum(rejoin_len.get(q, 0.0) for q in range(min(a[0], a[1]) + 1, max(a[0], a[1]) + 1)), a[3], a[4])
               if a[4] in (COURSE, BEND_COURSE) and any(q in rejoin for q in range(min(a[0], a[1]) + 1, max(a[0], a[1]) + 1))
               else a for a in arr]

    def is_slack(a, b, t):
        if not metric or t not in (COURSE, BEND_COURSE):
            return False
        if rejoin and any(q in rejoin for q in range(min(a, b) + 1, max(a, b) + 1)):
            return True   # N27
        if travel and travel_of(min(a, b), max(a, b)) >= 0:
            return True   # N26
        if (min(a, b), max(a, b)) in loose:
            return True   # N34
        la = loop_owner.get(a)
        if la is not None and la == loop_owner.get(b):
            return False
        lo, hi = min(a, b), max(a, b)
        if lo in tile_col and all(tile_col.get(q) == tile_col[lo] for q in range(lo + 1, hi + 1)):
            return False   # N23: a tile's turning chain is a post
        return bool(chsp_chain[lo:hi + 1].any() or knot[lo:hi + 1].any())
    I = np.array([min(a[0], a[1]) for a in arr], dtype=np.int64)
    J = np.array([max(a[0], a[1]) for a in arr], dtype=np.int64)
    # audit 2026-12-08: no spring of zero rest length (a drop-loop join's wale springs): it keeps
    # MIN_REST of a chain's width, so that k/L stays finite (network.ts)
    L_all = np.array([a[2] for a in arr], dtype=float)
    L_all[~(L_all > 0)] = MIN_REST * params.width("ch")
    return Network(
        n_nodes=n, n_particles=n_particles, i=I, j=J,
        L=L_all, k=np.array([a[3] for a in arr], dtype=float),
        kind=np.array([a[4] for a in arr], dtype=np.int64),
        particle_round=np.array(prounds, dtype=np.int64), virtual_space=virtual_space,
        space_particle=space_particle, anchor_particles=anchors, width=w, height=h, graph=g,
        params=params, slack=np.array([is_slack(a[0], a[1], a[4]) for a in arr], dtype=bool),
        spines=spines, pointed_loops=pointed, outline=outline, course=cg, c2c=c2c, borne=borne, shawl=shawl,
        stadium=stadium,
    )


def spike_heights(g: Graph, anchors: list, h, n: int) -> np.ndarray:
    """N24: wale heights -- a spike stitch (a single leg on a stitch two or more rounds down, reached
    through a stitch of each round between: notation.md 3.13 "N rnds below") is drawn up to the
    working height, its height plus those of the stitches on that path; every other node its own
    (TypeScript `spikeHeights`)."""
    hw = np.array(h, dtype=float)

    def plain(a):
        return "node" in a and not a.get("part") and a.get("between") is None

    up: dict[int, list[int]] = {}
    for j in range(n):
        a = g.nodes[j]["into"]
        if len(a) != 1 or not plain(a[0]):
            continue
        p = a[0]["node"]
        if g.nodes[p]["round"] != g.nodes[j]["round"] - 1:
            continue
        up.setdefault(p, []).append(j)
    for i in range(n):
        nd = g.nodes[i]
        if not g.counts_as_stitch(i) or len(nd["into"]) != 1 or len(anchors[i]) != 1:
            continue
        a = nd["into"][0]
        if not plain(a):
            continue
        p = a["node"]
        d = nd["round"] - g.nodes[p]["round"]
        if d < 2 or g.rounds[nd["round"]]["kind"] != g.rounds[g.nodes[p]["round"]]["kind"]:
            continue
        level = [p]
        par: dict[int, int] = {}
        k = 1
        while k < d and level:
            nxt = []
            for q in level:
                for j in up.get(q, []):
                    if g.counts_as_stitch(j) and j not in par:
                        par[j] = q
                        nxt.append(j)
            level = nxt
            k += 1
        if not level:
            continue
        top = level[0]
        for j in level:
            if j < i and (top > i or j > top):
                top = j
        add = 0.0
        j = top
        while j != p:
            add += float(h[j])
            j = par[j]
        hw[i] = float(h[i]) + add
    return hw

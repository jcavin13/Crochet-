"""Reference embedding and pin selection (`spec/physics.md` §7; TypeScript `app/src/core/sim/embedding.ts`,
line by line).

The *reference embedding* is a deterministic planar drawing of a pattern built from the same
intrinsic ("prescribed metric") geometry the spring network takes its rest lengths from
(lab/SPEC_NOTES.md N1-N10). It is the start of the blocked and on-a-table solves, so they no longer
inherit the crumple of the free 3D relaxation.

  reference_embedding(net, upto_round=None) -> Embedding  (positions [n_particles, 2], NaN = not made)
  select_pins(net, emb, mode, cfg) -> Pins                  (which nodes a blocker pins, and where)
  embedding_issues(net, emb) -> list[str]                    (fold-free check: crossings, nesting)

Rule (E1-E6):

E1  Pieces with an outline layout (rows, borders, polygons, half motifs: N8-N10, N16): every node
    with a reference position Q is put at Q; everything else is filled (E5).
E2  Circular pieces (no outline): every closed course (a round worked in the round, a chain ring)
    is drawn as a circle. Courses are taken in the order of their first node. A node i of course g
    lies at angle  theta_i = phi_g + sigma_g * 2 pi u_i  (u_i the N1 course coordinate) and radius
    R_g + dev_i, with R_g = C_g / 2 pi for a chain ring and the flatness rule's rho_r (spec/flatness.md)
    for round r. Orientation: the first real, already placed anchor particle a of another course
    of every node i of g gives pairs (u_i, theta_a); sigma_g = -1 if the summed signs of the wrapped
    angle steps between consecutive pairs (node order) are negative, else +1;
    phi_g = atan2(sum sin(theta_a - sigma 2 pi u_i), sum cos(...)). No pair: sigma = 1, phi = 0.
E3  Radial deviation dev (the shape of the edge, in mm): a node with real anchor particles placed in
    other courses inherits the mean dev of those anchors. Then, per round, in this order:
E3a chain loops: the chains of a chain space of its own round whose two end nodes a, b (the nodes
    either side of the loop) are in the course hang between them as a taut bump: chain k (1..m) at
    radius  R(B, k) = R_a + (R_b - R_a) t_k + B sin(pi t_k),  t_k = (k - 1/2)/m  (t = 0 at a, 1 at b),
    R_x = R_g + rise_x + dev_x, with B the length fit of the loop: the bump height in [0, A/2] at
    which the polyline a, chains, b (at their angles theta) is as long as A = the sum of its course
    rest lengths (a missing spring: one chain width); 60 bisection steps; B = 0 when the straight
    polyline is already as long. The chains get rise = r_r - rho_r and dev = R(B, k) - R_g - rise.
    A loop with an end node in another course (a spiral's last loop) keeps the flatness rule's arc:
    dev interpolated linearly between the ends' plus  rise (pi/2 sin(pi t) - 1),  t = (k + 1/2)/m.
E3b fans: a run of >= 3 consecutive nodes of the course whose first legs go into the same chain
    space (counting stitches) stands as a scallop: dev_k += H sin(pi (k + 1/2)/m), H the length fit
    of the run's polyline to its course rest length (as E3a, from the run's radii so far).
    A picot takes the dev of the last non-picot node before it in its course plus its reach
    (chains * w_ch / 2); the chains of a turning chain (not a counts-as top) stand as a column:
    chain k of a run of m at radius  R_lo + (R_g + dev_next - R_lo) * k / (m + 1),  R_lo = rho of the
    round before (0 for the first), dev_next the dev of the node after the run. Everything else: 0.
E2L Layered pieces: round r >= 2 is *behind* when it has counting stitches worked into something and
    every one of them is worked only into rounds before r - 1 (`round_layers`); it starts a tier.
    A behind round's circle is at R0 = mean over its stitches of (radius of the mean of their placed
    anchors + their mean wale rest), not rho_r; every later round of its tier at rho_r - (rho_b - R0_b);
    its turning-chain columns rise from the mean anchor radius. Tiers overlap in the plane.
E4  Spines (N5) and pointed loops (N6) are laid out from their base like growth placement P7 / P8,
    with u = unit(x_base) (the centre is the origin), v = z x u. A spine is drawn with the round of
    its first stem chain (a petal opening a spiral round has its base in the round before).
E4b Leaves (notation 3.13 "other side of next N ch of Rnd k"): a spine some node of a later round
    works into on the other side of its stem / tip chains ({node, part: "base"}) is a leaf; its return
    stitches are its first side (+t), the other side of its chains its second side (-t). The round
    making leaves takes no room on its circle for them (`_leaf_course`: course coordinate over its
    other nodes). In a later round a node all of whose legs go into one leaf (`_leaf_anchors`) stands
    its height out from its anchors along their outward normals in the leaf frame (second side
    mirrored; a run into one place fanned by (j - (m-1)/2) min(w/h, pi/m)); the round's other non-chain
    nodes turn to their anchors' angle; its chain loops with such a foot hang straight, then as E3a
    bumps to the outside of the course, halved while they cross the round's course (`_leaf_round`).
    A later node worked into a node drawn on a leaf inherits dev = |x_a| + h_i - R0 for it; a node
    with no anchor in another course takes the leaf-derived dev of its earlier anchors in its own.
E5  Magic-ring particles go to the centre (circular pieces). Every particle still unplaced is filled
    by the harmonic ("Tutte" / force-density) solve with the placed ones fixed: x_p = sum_q w x_q /
    sum_q w over the springs p-q between included particles, w = k / L (an exact sparse solve).
E6  Projects: the assembled reference (pieces' layouts in the assembly frame, N15) and the border's
    layout where they exist.
E6b A piece of a project none of whose nodes has a reference position (a circle, a motif whose
    outline is not detected) is drawn by its own reference embedding (E1-E5 on the piece's network)
    and put in place rigidly by its join points: pairs (piece-local position of the joining node, or
    of the nearest earlier node of the piece with one; placed anchor in another piece). >= 2 pairs:
    the least-squares rigid fit (no reflection); 1 pair: translated onto it and turned so that the
    join point faces away from the other piece's centroid; none: the piece's `place` if any, else
    20 mm to the right of everything placed (centred on its mean height). Pieces in piece order.
    Every node still unplaced is filled by E5.
E6c A polygon piece whose outline stops below its last round has those rounds drawn outward from it
    before it is placed (`crolab.project.outer_layout`), and is oriented at its `place` by the corners
    of the last polygon round the outline follows (spec/physics.md §7.1).

Pins (`select_pins`, physics.md §7.2): circular pieces are pinned on `pin_round` (the last round; in
a layered piece the round reaching furthest on average); `auto` valleys of a layered piece only
outside the `front_reach` of the tiers in front.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

from .network import COURSE, FAN_ON_LOOP, WALE, Network
from .spine import c2c_positions, spine_trees

TAU = 2 * math.pi


def wrap_angle(a: float) -> float:
    """a wrapped to [-pi, pi)."""
    return a - TAU * math.floor(a / TAU + 0.5)


@dataclass
class Embedding:
    P: np.ndarray            # [n_particles, 2], NaN = not made / not included
    centre: tuple            # (x, y): the piece's centre (origin for circular pieces)
    kind: str                # "circle" | "outline" | "project"
    filled: list = field(default_factory=list)   # particles placed by the harmonic fill (E5)
    # circular pieces: round -> (drawn radius R0, the count rule's v0.4.1 flat radius fit.rho or nan,
    # over-full by the count rule: ruffle or flat only after blocking) — the §7.3 pin-out floor reads them
    radii: dict = field(default_factory=dict)


def travel_nodes(g) -> set:
    """A round's travel stitches: its leading slip stitches and turning chains, and every turning
    chain that is not a counts-as top (not fabric, SPEC_NOTES N3)."""
    out = set()
    for rd in g.rounds:
        i = rd["first"]
        while 0 <= i <= rd["last"] and (g.nodes[i]["type"] == "slst" or (g.nodes[i].get("role") == "tch" and not g.nodes[i].get("countsAs"))):
            out.add(i)
            i += 1
    for i, nd in enumerate(g.nodes):
        if nd.get("role") == "tch" and not nd.get("countsAs"):
            out.add(i)
    return out


def round_layers(g) -> tuple[list[bool], list[int]]:
    """Tiers of a layered circular piece (E2L; TypeScript `roundLayers`, core/sim/layers.ts): round r
    (r >= 2) is *behind* when it has counting stitches worked into something and every such stitch is
    worked only into earlier rounds than the one just finished (a node anchor, not a `part`, of a
    round < r - 1, or a chain space, not a ring, of a round < r - 1); stitches worked back along a
    chain of the round itself (a spine's return stitches) are left out of the test. layer[r] = the
    number of behind rounds <= r. Returns (behind, layer)."""
    behind, layer = [], []
    L = 0
    for r, rd in enumerate(g.rounds):
        any_, all_ = False, True
        if r >= 2:
            i = rd["first"]
            while 0 <= i <= rd["last"]:
                nd = g.nodes[i]
                i += 1
                if not g.counts_as_stitch(nd["id"]) or not nd["into"]:
                    continue
                # a return stitch on a chain of this round (a spine, N5) is not worked into anything earlier
                if all("node" in a and 0 <= a["node"] < len(g.nodes) and g.nodes[a["node"]]["round"] == r
                       and g.nodes[a["node"]]["type"] == "ch" for a in nd["into"]):
                    continue
                any_ = True
                for a in nd["into"]:
                    if "node" in a:
                        t = g.nodes[a["node"]] if 0 <= a["node"] < len(g.nodes) else None
                        ok = t is not None and not a.get("part") and 0 <= t["round"] < r - 1
                    else:
                        sp = g.spaces[a["space"]]
                        ok = sp["kind"] != "ring" and sp["round"] < r - 1
                    if not ok:
                        all_ = False
                        break
                if not all_:
                    break
        b = r >= 2 and any_ and all_
        if b:
            L += 1
        behind.append(b)
        layer.append(L)
    return behind, layer


def rings_under(net: Network) -> list[tuple[int, list[int], int]]:
    """Rings made mid-row that lie in a layer behind the row worked across them (N52; TypeScript `ringsUnder`,
    core/sim/layers.ts), as (space, its nodes, the round over it): nothing is ever worked into the ring, and the next round
    goes from a stitch on one side of it to a stitch on the other with no chain between, standing lower there (the mean
    of the two heights) than the ring reaches (its covered disc's diameter, N9). Single pieces only."""
    from .blocking import mid_ring_covers
    g = net.graph
    if getattr(net, "project", None) is not None or not any(s["kind"] == "ring" and s.get("mid") for s in g.spaces):
        return []
    covers = mid_ring_covers(g)
    used, spaces = set(), set()
    for nd in g.nodes:
        for a in nd["into"]:
            if "node" in a:
                if g.nodes[a["node"]]["round"] < nd["round"]:
                    used.add(a["node"])
            elif g.spaces[a["space"]]["round"] < nd["round"]:
                spaces.add(a["space"])

    def steps(r: int) -> list[tuple[int, int, float]]:
        out, was, at = [], -1, -1
        if r + 1 >= len(g.rounds) or g.rounds[r + 1]["first"] < 0:
            return out
        for i in range(g.rounds[r + 1]["first"], g.rounds[r + 1]["last"] + 1):
            into = g.nodes[i]["into"]
            p = -1
            if into:
                ch = [] if "node" in into[0] else g.spaces[into[0]["space"]]["chains"]
                p = into[0]["node"] if "node" in into[0] else ch[0] if ch else -1
            if not g.counts_as_stitch(i) or p < 0 or g.nodes[p]["round"] != r:
                was = -1
                continue
            if was >= 0:
                out.append((at, p, 0.5 * float(net.height[was] + net.height[i])))
            was, at = i, p
        return out
    out = []
    for s in g.spaces:
        if s["kind"] != "ring" or not s.get("mid") or not s["chains"] or s["id"] in spaces:
            continue
        cov = covers.get(s["id"], [])
        nodes = list(s["chains"]) + list(cov)
        ws = [float(net.width[i]) for i in cov if g.counts_as_stitch(i)]
        if not ws or any(i in used for i in nodes):
            continue
        reach = (len(s["chains"]) + 2) / math.pi * (sum(ws) / len(ws))
        if any(min(p, q) < nodes[0] and max(p, q) > nodes[-1] and h < reach for p, q, h in steps(s["round"])):
            out.append((s["id"], nodes, s["round"] + 1))
    return out


def _included(net: Network, upto_round: int | None) -> np.ndarray:
    pr = net.particle_round
    if upto_round is None:
        return np.ones(net.n_particles, bool)
    return pr <= upto_round


def _flatness_rows(net: Network) -> dict:
    from .flatness import analyse
    return {row["round"]: row for row in analyse(net.graph.pattern, net.params)["rounds"]}


def _round_outline(net) -> bool:
    """N37: a piece worked in the round to straight sides: a polygon from its centre (N10) or an oval
    (E2o), drawn about the origin (app `roundOutline`)."""
    if net.project is not None:
        return False
    if net.outline is None:
        return net.stadium is not None
    return net.outline.round_kind[len(net.graph.rounds) - 1] == "polygon"


def reference_embedding(net: Network, upto_round: int | None = None) -> Embedding:
    N, n = net.n_particles, net.n_nodes
    inc = _included(net, upto_round)
    P = np.full((N, 2), np.nan)
    placed = np.zeros(N, bool)
    kind = "circle"
    centre = (0.0, 0.0)
    radii: dict = {}
    if getattr(net, "project", None) is not None:
        kind = "project"
        pr = net.project
        for i in range(n):
            if inc[i] and pr.has_q[i]:
                P[i] = (pr.qx[i], pr.qy[i])
                placed[i] = True
        o = net.outline
        if o is not None:
            for i in range(n):
                if inc[i] and not placed[i] and o.has[i]:
                    P[i] = (o.qx[i], o.qy[i])
                    placed[i] = True
        _project_piece_layouts(net, inc, P, placed)
    elif net.outline is not None:
        kind = "outline"
        o = net.outline
        for i in range(n):
            if inc[i] and o.has[i]:
                P[i] = (o.qx[i], o.qy[i])
                placed[i] = True
        if getattr(net, "c2c", None) is not None:
            # a border laid out round corner-to-corner tiles: the tiles on their own grid
            def put_tile(i, x, y):
                if inc[i] and not placed[i]:
                    P[i] = (x, y)
                    placed[i] = True
            c2c_positions(net.graph, net.c2c, put_tile)
    elif getattr(net, "c2c", None) is not None:
        # E5c: corner-to-corner tiles on their grid (N23)
        kind = "outline"

        def put(i, x, y):
            if inc[i]:
                P[i] = (x, y)
                placed[i] = True
        c2c_positions(net.graph, net.c2c, put)
    elif getattr(net, "shawl", None) is not None:
        # §7.9: a shawl in turned rows, drawn as it is pinned out
        kind = "outline"
        sh = net.shawl
        for i in range(n):
            if inc[i] and sh.has[i]:
                P[i] = (sh.qx[i], sh.qy[i])
                placed[i] = True
    elif not any(rd["kind"] == "round" for rd in net.graph.rounds) or (net.graph.rounds and net.graph.rounds[0]["kind"] == "row"):
        # E5: rows with no outline (no foundation line: corner-to-corner, a row piece begun on its
        # own chains) -- not a circle: drawn by their own rest lengths
        kind = "outline"
        _geodesic_layout(net, inc, P, placed)
    elif getattr(net, "stadium", None) is not None:
        # E2o (round 12, crolab.stadium): an oval worked round both sides of a foundation chain is a stadium
        kind = "outline"
        st = net.stadium
        for i in range(n):
            if inc[i] and st.has[i]:
                P[i] = (st.qx[i], st.qy[i])
                placed[i] = True
    else:
        _circle_layout(net, inc, P, placed, radii)
        for p in net.virtual_space:
            if inc[p]:
                P[p] = (0.0, 0.0)
                placed[p] = True
    filled = _harmonic_fill(net, inc, P, placed)
    if kind != "circle":
        real = [i for i in range(n) if inc[i] and not np.isnan(P[i, 0])]
        if real:
            centre = (float(np.mean(P[real, 0])), float(np.mean(P[real, 1])))
        # N37: a polygon's centre is its own, not the mean of its stitches (the seam's chains pull that aside)
        if _round_outline(net):
            centre = (0.0, 0.0)
    return Embedding(P=P, centre=centre, kind=kind, filled=filled, radii=radii)


def _circle_layout(net: Network, inc: np.ndarray, P: np.ndarray, placed: np.ndarray, radii: dict) -> None:
    g, n, cg = net.graph, net.n_nodes, net.course
    rows = _flatness_rows(net)
    w_ch = float(net.params.width("ch"))
    order: list = []
    members: dict = {}
    for i in range(n):
        k = cg.group[i]
        if k not in members:
            members[k] = []
            order.append(k)
        members[k].append(i)
    spines_of: dict[int, list] = {}
    for sp in net.spines:
        # a spine opening a spiral round has its base in the round before: keyed by its first stem chain
        spines_of.setdefault(g.nodes[sp.stem[0]]["round"], []).append(sp)
    loops_of: dict[int, list] = {}
    for pl in net.pointed_loops:
        loops_of.setdefault(g.nodes[pl.base]["round"], []).append(pl)
    trees_root, trees_pos = spine_trees(net.spines)
    root_frame: dict[int, tuple] = {}
    dev = np.zeros(n)
    ring_chain = {c for s in g.spaces if s["kind"] == "ring" for c in s["chains"]}

    def rho(r: int) -> float:
        row = rows.get(r)
        return float(row["rho"]) if row is not None else 0.0
    # E2L tiers: a round worked behind stands on what it is worked into; its tier is moved in with it
    behind, layer = round_layers(g)
    shift: dict[int, float] = {}
    behind_base: dict[int, float] = {}

    def rho_l(r: int) -> float:
        return rho(r) - shift.get(layer[r], 0.0)
    # E4b leaves: spines a later round works into on the other side of their chains
    leaves = _find_leaves(net)
    leaf_frame: dict = {}
    on_leaf: set = set()   # drawn on a leaf (E4b): later rounds stand out from where they are
    leafy: set = set()     # radial deviation inherited from a leaf

    for key in order:
        nodes = [i for i in members[key] if inc[i]]
        if not nodes or not cg.closed.get(key):
            continue
        C = float(cg.C.get(key, 0.0))
        if key[0] == "ring":
            R0 = C / TAU
        else:
            R0 = rho_l(key[1])
            if behind[key[1]]:
                # E2L: the mean over its stitches of (radius of what it is worked into + its wale rest)
                sR, sB, kk = 0.0, 0.0, 0
                for i in nodes:
                    if not g.counts_as_stitch(i):
                        continue
                    A = [a for a in net.anchor_particles[i] if a < n and placed[a]]
                    if not A:
                        continue
                    ra = _mean([math.hypot(P[a, 0], P[a, 1]) for a in A])
                    sB += ra
                    sR += ra + _mean([_wale_rest(net, i, a) or 0.0 for a in A])
                    kk += 1
                if kk:
                    R0 = sR / kk
                    behind_base[key[1]] = sB / kk
                    shift[layer[key[1]]] = rho(key[1]) - R0
        if not (C > 0 and R0 > 0):
            continue
        if key[0] == "round":
            # the radius the round is drawn at, and the count rule's (v0.4.1) flat radius of it (§7.3 floor)
            row = rows.get(key[1])
            fit = row.get("fit") if row is not None else None
            radii[key[1]] = (R0, float(fit["rho"]) if fit else math.nan,
                             bool(row is not None and (row["class"] == "ruffle" or row.get("after_blocking"))))
        # E4b: a round's leaves stand on their bases, they take no room on its circle
        u_of = _leaf_course(net, leaves, nodes) if key[0] == "round" and leaves["spine"] else (lambda i: float(cg.u[i]))
        # E2 orientation from the anchors in other courses
        pairs = []
        for i in nodes:
            for a in net.anchor_particles[i]:
                if a < n and placed[a] and cg.group[a] != key:
                    if math.hypot(P[a, 0], P[a, 1]) > 1e-9:
                        pairs.append((u_of(i), math.atan2(P[a, 1], P[a, 0])))
                    break
        sigma, phi = 1.0, 0.0
        if pairs:
            tot = 0
            for k in range(1, len(pairs)):
                d = wrap_angle(pairs[k][1] - pairs[k - 1][1])
                if abs(d) > 1e-9:
                    tot += 1 if d > 0 else -1
            sigma = -1.0 if tot < 0 else 1.0
            ss = sum(math.sin(t - sigma * TAU * u) for u, t in pairs)
            cc = sum(math.cos(t - sigma * TAU * u) for u, t in pairs)
            phi = math.atan2(ss, cc)
        # E3 radial deviation
        nodeset = set(nodes)
        rc: dict[int, float] = {}
        for i in nodes:
            ds = []
            for a in net.anchor_particles[i]:
                if not (a < n and placed[a] and cg.group[a] != key):
                    continue
                # E4b: a node worked into a leaf stands its height out from where that is drawn
                ds.append(math.sqrt(P[a, 0] * P[a, 0] + P[a, 1] * P[a, 1]) + float(net.height[i]) - R0 if a in on_leaf else float(dev[a]))
                if a in on_leaf or a in leafy:
                    leafy.add(i)
            if not ds:
                # ... and the deviation a leaf gives carries outward: a node with no anchor in another
                # course takes that of its anchors drawn before it in its own (`dc in first st`)
                ds = [float(dev[a]) for a in net.anchor_particles[i] if a < i and a in nodeset and a in leafy]
                if ds:
                    leafy.add(i)
            dev[i] = _mean(ds) if ds else 0.0
        if key[0] == "round":
            r = key[1]
            row = rows.get(r)
            rise = max(0.0, float(row["r"]) - float(row["rho"])) if row is not None else 0.0

            def th(i: int) -> float:
                return phi + sigma * TAU * u_of(i)
            # E3a chain loops of this round: taut between their feet (length fit)
            loops_e3a = [sp for sp in g.spaces if sp["kind"] == "chsp" and sp["round"] == r and sp["chains"]]
            # ... and so are the bare chains of a frame: a run of chains (no chain space) between two
            # stitches stood out from a spine's tip (N21, E4)
            in_sp = {c for sp in loops_e3a for c in sp["chains"]}
            k = 0
            while k < len(nodes):
                c0 = nodes[k]
                if g.nodes[c0]["type"] != "ch" or c0 in in_sp or (c0 - 1) not in leafy:
                    k += 1
                    continue
                run = [c0]
                while (k + len(run) < len(nodes) and nodes[k + len(run)] == run[-1] + 1
                       and g.nodes[nodes[k + len(run)]]["type"] == "ch" and nodes[k + len(run)] not in in_sp):
                    run.append(nodes[k + len(run)])
                if len(run) >= 2 and (run[-1] + 1) in leafy:
                    loops_e3a.append({"chains": run})
                k += len(run)
            for sp in loops_e3a:
                ch = [c for c in sp["chains"] if c in nodeset]
                if not ch or cg.c[ch[0]] <= 0:
                    continue
                a, b = sp["chains"][0] - 1, sp["chains"][-1] + 1
                da = dev[a] if a in nodeset else 0.0
                db = dev[b] if b in nodeset else da
                m = len(sp["chains"])
                # N51: a round's last loop, left open (a spiral goes on from it into the next round), comes
                # back to the round's first stitch: it hangs from there as the round's other loops do
                back = nodes[0] if (a in nodeset and b not in nodeset and b < n and g.nodes[b]["round"] == r + 1
                                    and cg.closed.get(key) and nodes[0] < a and g.nodes[nodes[0]]["type"] != "ch") else -1
                if a not in nodeset or (b not in nodeset and back < 0):
                    # a foot in another course: the flatness rule's rise arc
                    for k, c in enumerate(sp["chains"]):
                        if c not in nodeset:
                            continue
                        t = (k + 0.5) / m
                        dev[c] = da + (db - da) * t + rise * ((math.pi / 2) * math.sin(math.pi * t) - 1)
                        rc[c] = rise
                    continue
                chain = [a] + list(sp["chains"]) + [b if back < 0 else back]
                Ra = R0 + rc.get(a, 0.0) + da
                Rb = R0 + rc.get(b, 0.0) + db if back < 0 else R0 + rc.get(back, 0.0) + dev[back]
                ts = [0.0 if k == 0 else 1.0 if k == m + 1 else (k - 0.5) / m for k in range(m + 2)]
                ths = [th(x) for x in chain]
                rest = _rest_of(net, chain, w_ch)
                if back >= 0:
                    ths[m + 1] += sigma * TAU
                    # (its last step as long as its first)
                    first = _course_rest(net, a, sp["chains"][0])
                    rest = _rest_of(net, chain[:-1], w_ch) + (first if first is not None else w_ch)

                def rad(B: float, k: int, Ra=Ra, Rb=Rb, ts=ts) -> float:
                    return Ra + (Rb - Ra) * ts[k] + B * math.sin(math.pi * ts[k])
                B = _fit_bump(rest,
                              lambda B, ths=ths, rad=rad, L=len(chain): _poly_len(L, lambda k: rad(B, k), lambda k: ths[k]))
                for k, c in enumerate(sp["chains"]):
                    if c not in nodeset:
                        continue
                    dev[c] = rad(B, k + 1) - R0 - rise
                    rc[c] = rise
            # E3b fans standing as scallops (length fit)
            k0 = 0
            while k0 < len(nodes):
                s0 = _fan_space(net, nodes[k0])
                k1 = k0 + 1
                if s0 >= 0:
                    while k1 < len(nodes) and _fan_space(net, nodes[k1]) == s0:
                        k1 += 1
                run = nodes[k0:k1]
                k0 = k1
                if s0 < 0 or len(run) < 3:
                    continue
                m = len(run)
                base = [R0 + rc.get(i, 0.0) + dev[i] for i in run]
                ths = [th(i) for i in run]
                H = _fit_bump(_rest_of(net, run, w_ch),
                              lambda H, base=base, ths=ths, m=m: _poly_len(m, lambda k: base[k] + H * math.sin(math.pi * (k + 0.5) / m), lambda k: ths[k]))
                for k, i in enumerate(run):
                    dev[i] += H * math.sin(math.pi * (k + 0.5) / m)
            last = None
            for i in nodes:
                if g.nodes[i]["type"] == "picot":
                    base_ = dev[last] if last is not None else 0.0
                    dev[i] = base_ + g.nodes[i].get("chains", 3) * w_ch / 2
                else:
                    last = i
        R = np.full(n, np.nan)
        for i in nodes:
            R[i] = R0 + rc.get(i, 0.0) + dev[i]
        if key[0] == "round":
            r = key[1]
            R_lo = behind_base[r] if r in behind_base else (rho_l(r - 1) if r >= 1 else 0.0)
            k = 0
            while k < len(nodes):
                i = nodes[k]
                nd = g.nodes[i]
                if nd.get("role") == "tch" and not nd.get("countsAs") and i not in ring_chain:
                    run = [i]
                    while k + len(run) < len(nodes):
                        j = nodes[k + len(run)]
                        nj = g.nodes[j]
                        if nj.get("role") == "tch" and not nj.get("countsAs") and j == run[-1] + 1:
                            run.append(j)
                        else:
                            break
                    nxt = run[-1] + 1
                    d_next = dev[nxt] if nxt in nodeset else 0.0
                    m = len(run)
                    for q, j in enumerate(run, start=1):
                        R[j] = R_lo + (R0 + d_next - R_lo) * q / (m + 1)
                        dev[j] = R[j] - R0
                    k += m
                else:
                    k += 1
        for i in nodes:
            th = phi + sigma * TAU * u_of(i)
            P[i] = (R[i] * math.cos(th), R[i] * math.sin(th))
            placed[i] = True
        # E4b stitches worked into a leaf: outside it in the leaf's frame; their chain loops between them
        if key[0] == "round" and leaves["spine"]:
            _leaf_round(net, leaves, leaf_frame, nodes, nodeset, key[1], R0, sigma, dev, P, placed, w_ch, on_leaf)
        # E4 spines and pointed loops of this round
        if key[0] == "round":
            for sp in spines_of.get(key[1], []):
                if not placed[sp.base]:
                    continue
                # N21: a branch is drawn in its tree's frame (its root's), at its angle off the arm
                si = next(q for q, x in enumerate(net.spines) if x is sp)
                root = trees_root[si]
                branch = root != si and root in root_frame
                if branch:
                    o, u, v = root_frame[root]
                else:
                    o = P[sp.base].copy()
                    u, v = _frame(o)
                    root_frame[si] = (o, u, v)
                lay = trees_pos[root] if branch else sp.pos
                for x in sp.nodes:
                    if inc[x] and not (branch and x == sp.base):
                        s_, t_ = lay[x]
                        P[x] = o + s_ * u + t_ * v
                        placed[x] = True
                # a spine's tip (its turning chain, picots) made between its last stem chain and its
                # return: carried on beyond the stem's end, and a later round worked into it (a frame)
                # stands out from where it is drawn (as from a leaf, E4b)
                tip_x = _spine_tip(sp, nodeset)
                if tip_x and sp.stem:
                    q = sp.stem[-1]
                    q0 = sp.stem[-2] if len(sp.stem) > 1 else sp.base
                    d = P[q] - P[q0]
                    d = d / (math.hypot(d[0], d[1]) or 1.0)
                    c, w_prev = 0.0, float(net.width[q])
                    for x in tip_x:
                        c += 0.5 * (w_prev + float(net.width[x]))
                        w_prev = float(net.width[x])
                        P[x] = P[q] + c * d
                        placed[x] = True
                    for x in list(sp.nodes) + tip_x:
                        if inc[x] and x != sp.base:
                            dev[x] = math.sqrt(P[x, 0] * P[x, 0] + P[x, 1] * P[x, 1]) - R0
                            on_leaf.add(x)
                k = leaves["index"].get(id(sp))
                if k is not None:
                    # a leaf: its frame, and its nodes' radial deviation (later rounds inherit it, E3)
                    leaf_frame[k] = (o, u, v)
                    for x in sp.nodes:
                        if inc[x]:
                            dev[x] = math.sqrt(P[x, 0] * P[x, 0] + P[x, 1] * P[x, 1]) - R0
                            on_leaf.add(x)
            for pl in loops_of.get(key[1], []):
                if not (placed[pl.base] and placed[pl.close]):
                    continue
                o = P[pl.base].copy()
                u, v = _frame(o)
                sg = -1.0 if float(np.dot(P[pl.close] - o, v)) < 0 else 1.0
                for x in pl.nodes:
                    if inc[x]:
                        s_, t_ = pl.pos[x]
                        P[x] = o + s_ * u + sg * t_ * v
                        placed[x] = True


# ------------------------------------------------------------------------------------------
# E4b leaves (physics.md §7.1): a spine (N5) whose chains a later round works into on their other
# side ({node, part: "base"}, notation.md §3.13) is a leaf: its stem is the midrib, its return
# stitches the first side (+t in the spine frame), the stitches on the other side of its chains the
# second side (-t), mirrored. TypeScript `findLeaves`, `leafCourse`, `leafAnchors`, `leafRound`.
# ------------------------------------------------------------------------------------------
def _find_leaves(net: Network) -> dict:
    g = net.graph
    owner: dict[int, int] = {}
    for k, sp in enumerate(net.spines):
        for c in sp.stem:
            owner[c] = k
        for c in sp.tip:
            owner[c] = k
    out = {"spine": {}, "index": {}, "chain": {}, "ret": {}, "base": {}}
    if not owner:
        return out
    for nd in g.nodes:
        for a in nd["into"]:
            if "node" not in a or a.get("part") != "base":
                continue
            k = owner.get(a["node"])
            if k is not None and nd["round"] > g.nodes[a["node"]]["round"]:
                out["spine"][k] = net.spines[k]
    for k, sp in out["spine"].items():
        out["index"][id(sp)] = k
        for c in sp.stem:
            out["chain"][c] = k
        for c in sp.tip:
            out["chain"][c] = k
        for r in sp.ret:
            out["ret"][r] = k
        out["base"][sp.base] = k
    # a stitch of the leaf's round worked into the stitch it stands on (a spiral round closing on it)
    for nd in g.nodes:
        i = nd["id"]
        if i in out["chain"] or i in out["ret"] or i in out["base"]:
            continue
        for a in nd["into"]:
            k = out["base"].get(a["node"]) if "node" in a and not a.get("part") else None
            if k is not None and out["spine"][k].base != i and nd["round"] == g.nodes[out["spine"][k].stem[0]]["round"]:
                out["base"][i] = k
                break
    return out


def _leaf_course(net: Network, lv: dict, nodes: list):
    """E4b course coordinate of a round that makes leaves: the leaves' own nodes take no length of the
    round's circle; the other nodes keep their course rest lengths (a missing spring, or a leaf
    between: the mean of the two widths); a leaf node takes the coordinate of the node before it."""
    cg = net.course
    own = {x for sp in lv["spine"].values() for x in sp.pos}
    if not any(i in own for i in nodes):
        return lambda i: float(cg.u[i])
    kept = [i for i in nodes if i not in own]
    if len(kept) < 2:
        return lambda i: float(cg.u[i])

    def step(a: int, b: int) -> float:
        L = _course_rest(net, a, b) if b == a + 1 else None
        return L if L is not None else 0.5 * (float(net.width[a]) + float(net.width[b]))
    cum = [0.0]
    for k in range(1, len(kept)):
        cum.append(cum[k - 1] + step(kept[k - 1], kept[k]))
    total = cum[-1] + step(kept[-1], kept[0])
    u0 = float(cg.u[kept[0]])
    u = {i: u0 + cum[k] / total for k, i in enumerate(kept)}
    last = u0
    for i in nodes:
        if i in u:
            last = u[i]
        else:
            u[i] = last
    return lambda i: u[i] if i in u else float(cg.u[i])


def _leaf_anchors(g, lv: dict, i: int, frames: dict, P: np.ndarray):
    """The leaf node i is worked into and, per leg, (anchor, s, t, nx, ny): its position and outward
    normal in the leaf frame (other side of a stem chain (0, -1); a tip chain away from the last stem
    chain; a return stitch away from the midrib; the stitch the leaf stands on: where it is drawn,
    (0, -1)). None unless every leg goes into one leaf in one of these ways."""
    nd = g.nodes[i]
    if not nd["into"]:
        return None
    k = -1
    at = []
    for a in nd["into"]:
        if "node" not in a:
            return None
        c = a["node"]
        base = False
        if a.get("part") == "base" and c in lv["chain"]:
            kk = lv["chain"][c]
            sp = lv["spine"][kk]
            s, t = sp.pos[c]
            if sp.lean and c == sp.stem[-1]:
                nx, ny = sp.lean[1], -sp.lean[2]   # leaning in round the point (N17)
            elif c in sp.stem:
                nx, ny = 0.0, -1.0
            else:
                sq = sp.pos[sp.stem[-1]][0]
                h = math.sqrt((s - sq) * (s - sq) + t * t)
                nx, ny = ((s - sq) / h, t / h) if h > 1e-9 else (1.0, 0.0)
        elif c in lv["ret"]:
            kk = lv["ret"][c]
            sp = lv["spine"][kk]
            t = sp.pos[c][1]
            if sp.lean and sp.lean[0] == c:
                nx, ny = sp.lean[1], sp.lean[2]
            else:
                nx, ny = 0.0, (-1.0 if t < 0 else 1.0)
        elif not a.get("part") and c in lv["base"]:
            kk = lv["base"][c]
            nx, ny = 0.0, -1.0   # the stitch the leaf stands on: beside it, on the second side
            base = True
        else:
            return None
        if k >= 0 and kk != k:
            return None
        if nd["round"] <= g.nodes[lv["spine"][kk].stem[0]]["round"]:
            return None
        k = kk
        s, t = lv["spine"][kk].pos.get(c, (0.0, 0.0))
        if base:
            if kk not in frames:
                return None
            o, u, v = frames[kk]
            dx, dy = P[c, 0] - o[0], P[c, 1] - o[1]
            s, t = dx * u[0] + dy * u[1], dx * v[0] + dy * v[1]
        at.append((c, float(s), float(t), nx, ny))
    return k, at


def _leaf_round(net: Network, lv: dict, frames: dict, nodes: list, nodeset: set, r: int, R0: float, sigma: float,
                dev: np.ndarray, P: np.ndarray, placed: np.ndarray, w_ch: float, on_leaf: set) -> None:
    """E4b for one round (physics.md §7.1; TypeScript `leafRound`)."""
    g = net.graph
    nrm: dict[int, tuple] = {}
    q = 0
    while q < len(nodes):
        i = nodes[q]
        la = _leaf_anchors(g, lv, i, frames, P)
        if la is None or la[0] not in frames:
            q += 1
            continue
        kl, at = la
        sig = [x[0] for x in at]
        run = [i]
        while q + len(run) < len(nodes):
            lj = _leaf_anchors(g, lv, nodes[q + len(run)], frames, P)
            if lj is None or lj[0] != kl or [x[0] for x in lj[1]] != sig:
                break
            run.append(nodes[q + len(run)])
        o, u, v = frames[kl]
        m = len(run)
        for jx, x in enumerate(run):
            h = float(net.height[x])
            d = min(float(net.width[x]) / h if h > 0 else math.pi / m, math.pi / m) if m > 1 else 0.0
            ang = (jx - (m - 1) / 2) * d
            ca, sa = math.cos(ang), math.sin(ang)
            ls = lt = ns = nt = 0.0
            for _, s, t, nx, ny in at:
                rx, ry = ca * nx - sa * ny, sa * nx + ca * ny
                ls += s + h * rx
                lt += t + h * ry
                ns += rx
                nt += ry
            ls /= len(at)
            lt /= len(at)
            P[x] = (o[0] + ls * u[0] + lt * v[0], o[1] + ls * u[1] + lt * v[1])
            placed[x] = True
            gx, gy = ns * u[0] + nt * v[0], ns * u[1] + nt * v[1]
            gn = math.sqrt(gx * gx + gy * gy)
            nrm[x] = (gx / gn, gy / gn) if gn > 1e-12 else (float(u[0]), float(u[1]))
        q += m
    if not nrm:
        return
    # the round's other stitches turn to the angle of what they are worked into
    turned = set()
    for i in nodes:
        if i in nrm or g.nodes[i]["type"] == "ch":
            continue
        ax = ay = 0.0
        kk = 0
        for a in net.anchor_particles[i]:
            if a < net.n_nodes and placed[a] and a not in nodeset:
                ax += P[a, 0]
                ay += P[a, 1]
                kk += 1
        if not kk or ax * ax + ay * ay <= 1e-18:
            continue
        rr, t = math.sqrt(P[i, 0] * P[i, 0] + P[i, 1] * P[i, 1]), math.atan2(ay, ax)
        P[i] = (rr * math.cos(t), rr * math.sin(t))
        turned.add(i)

    def radial(x: int) -> tuple:
        rr = math.sqrt(P[x, 0] * P[x, 0] + P[x, 1] * P[x, 1])
        return (P[x, 0] / rr, P[x, 1] / rr) if rr > 1e-9 else (0.0, 0.0)
    moved = list(nrm)
    # the round's chain loops with a foot placed or turned (feet: the course neighbours, cyclic), first straight
    pos = {x: k for k, x in enumerate(nodes)}
    loops = []
    for sp in g.spaces:
        if sp["kind"] != "chsp" or sp["round"] != r or not sp["chains"] or not all(c in nodeset for c in sp["chains"]):
            continue
        ka, kb = pos[sp["chains"][0]], pos[sp["chains"][-1]]
        if kb - ka != len(sp["chains"]) - 1:
            continue
        a, b = nodes[(ka - 1) % len(nodes)], nodes[(kb + 1) % len(nodes)]
        if a == b or not placed[a] or not placed[b] or not (a in nrm or b in nrm or a in turned or b in turned):
            continue
        ax, ay = P[a, 0], P[a, 1]
        dx, dy = P[b, 0] - ax, P[b, 1] - ay
        L = math.sqrt(dx * dx + dy * dy)
        if L > 1e-9:
            mx, my = sigma * dy / L, -sigma * dx / L   # the outside of the course
        else:
            na, nb = nrm.get(a) or radial(a), nrm.get(b) or radial(b)
            sx, sy = na[0] + nb[0], na[1] + nb[1]
            sn = math.sqrt(sx * sx + sy * sy)
            mx, my = (sx / sn, sy / sn) if sn > 1e-9 else radial(a)
        m = len(sp["chains"])
        ts = [0.0] + [(k + 0.5) / m for k in range(m)] + [1.0]
        loops.append((list(sp["chains"]), a, b, ts, float(mx), float(my)))

    def hang(lp, B: float) -> None:
        chains, a, b, ts, mx, my = lp
        ax, ay = P[a, 0], P[a, 1]
        dx, dy = P[b, 0] - ax, P[b, 1] - ay
        for k, c in enumerate(chains):
            t = ts[k + 1]
            f = B * math.sin(math.pi * t)
            P[c] = (ax + dx * t + f * mx, ay + dy * t + f * my)
            placed[c] = True
    for lp in loops:
        hang(lp, 0.0)
        moved.extend(lp[0])
    # then each as a taut bump (E3a's length fit), halved (at most 8 times, then straight) while it
    # crosses another course segment of the round
    arm = {x for sp in net.spines for x in sp.pos} | {x for pl in net.pointed_loops for x in pl.pos}
    course = [x for x in nodes if x not in arm and placed[x]]

    def crosses(lp) -> bool:
        mine = [lp[1]] + lp[0] + [lp[2]]
        own = set(mine)
        for k in range(len(course)):
            c, d = course[k], course[(k + 1) % len(course)]
            if c in own and d in own:
                continue
            for j in range(len(mine) - 1):
                e, f = mine[j], mine[j + 1]
                if c == e or c == f or d == e or d == f:
                    continue
                if _seg_cross(P[e], P[f], P[c], P[d]):
                    return True
        return False
    for lp in loops:
        chains, a, b, ts, mx, my = lp
        ax, ay = P[a, 0], P[a, 1]
        dx, dy = P[b, 0] - ax, P[b, 1] - ay

        def length(B: float, ts=ts, ax=ax, ay=ay, dx=dx, dy=dy, mx=mx, my=my) -> float:
            s, px, py = 0.0, ax, ay
            for k in range(1, len(ts)):
                t = ts[k]
                f = B * math.sin(math.pi * t)
                x, y = ax + dx * t + f * mx, ay + dy * t + f * my
                s += math.sqrt((x - px) * (x - px) + (y - py) * (y - py))
                px, py = x, y
            return s
        B = _fit_bump(_rest_of(net, [a] + chains + [b], w_ch), length)
        it = 0
        while it <= 8 and B > 0:
            hang(lp, B)
            if not crosses(lp):
                break
            B = B / 2 if it < 8 else 0.0
            if B == 0:
                hang(lp, 0.0)
            it += 1
    for x in moved:
        dev[x] = math.sqrt(P[x, 0] * P[x, 0] + P[x, 1] * P[x, 1]) - R0
        on_leaf.add(x)


def _mean(xs: list) -> float:
    """Mean summed left to right (as the TypeScript port)."""
    s = 0.0
    for x in xs:
        s += x
    return s / len(xs)


def _spring_rest(net: Network, kind: int) -> dict:
    cache = net.__dict__.setdefault("_emb_rest", {})
    if kind not in cache:
        d = {}
        for a, b, L, t in zip(net.i, net.j, net.L, net.kind):
            if int(t) == kind:
                d[(int(a), int(b))] = float(L)
        cache[kind] = d
    return cache[kind]


def _course_rest(net: Network, a: int, b: int):
    return _spring_rest(net, COURSE).get((min(a, b), max(a, b)))


def _wale_rest(net: Network, a: int, b: int):
    return _spring_rest(net, WALE).get((min(a, b), max(a, b)))


def _rest_of(net: Network, seq: list, w_ch: float) -> float:
    """Sum of the course rest lengths between consecutive nodes of seq (a missing spring: one chain width)."""
    A = 0.0
    for k in range(1, len(seq)):
        L = _course_rest(net, seq[k - 1], seq[k])
        A += w_ch if L is None else L
    return A


def _poly_len(m: int, R, th) -> float:
    """Length of the polyline through (R(k), theta(k)), k = 0..m-1."""
    L, px, py = 0.0, 0.0, 0.0
    for k in range(m):
        x, y = R(k) * math.cos(th(k)), R(k) * math.sin(th(k))
        if k:
            L += math.sqrt((x - px) * (x - px) + (y - py) * (y - py))
        px, py = x, y
    return L


def _fit_bump(A: float, length) -> float:
    """The bump height B in [0, A/2] at which length(B) = A (60 bisection steps; 0 when length(0) >= A)."""
    if not (length(0.0) < A):
        return 0.0
    lo, hi = 0.0, A / 2
    if length(hi) <= A:
        return hi
    for _ in range(60):
        mid = 0.5 * (lo + hi)
        if length(mid) < A:
            lo = mid
        else:
            hi = mid
    return 0.5 * (lo + hi)


def _fan_space(net: Network, i: int) -> int:
    """The chain space a counting stitch's first leg is worked into (-1: none, a ring, or not a stitch)."""
    g = net.graph
    nd = g.nodes[i]
    if not g.counts_as_stitch(i) or not nd["into"]:
        return -1
    a = nd["into"][0]
    return int(a["space"]) if "space" in a and g.spaces[a["space"]]["kind"] == "chsp" else -1


def _project_piece_layouts(net: Network, inc: np.ndarray, P: np.ndarray, placed: np.ndarray) -> None:
    """E6b: pieces of a project without an assembled reference, by their own reference embedding put
    in place by their join points (TypeScript `projectPieceLayouts`; module docstring)."""
    from .project import Rigid, apply_rigid, fit_rigid, place_rigid
    pr, n = net.project, net.n_nodes
    for pn in pr.nets:
        if pn is None:
            continue
        ids = pn.view["nodes"]
        if any(pr.has_q[gid] for gid in ids):
            continue
        E = reference_embedding(pn.net).P
        local = pn.view["local"]

        def loc(l: int):
            return None if np.isnan(E[l, 0]) else (float(E[l, 0]), float(E[l, 1]))
        piece = pr.pieces[pn.piece]
        A, B, other = [], [], []
        for i in range(piece["firstNode"], piece["lastNode"] + 1):
            j = i
            while j >= piece["firstNode"] and j not in local:
                j -= 1
            if j < piece["firstNode"]:
                continue
            q = loc(local[j])
            if q is None:
                continue
            for p in net.anchor_particles[i]:
                if p >= n or pr.piece_of[p] == pn.piece or not placed[p] or not inc[p]:
                    continue
                A.append(q)
                B.append((float(P[p, 0]), float(P[p, 1])))
                other.append(int(pr.piece_of[p]))
        pts = [loc(l) for l in range(len(ids))]
        pts = [q for q in pts if q is not None]
        if not pts:
            continue
        cx = sum(q[0] for q in pts) / len(pts)
        cy = sum(q[1] for q in pts) / len(pts)
        if len(A) >= 2:
            T = fit_rigid(A, B, False)
        elif len(A) == 1:
            on = [p for p in range(n) if placed[p] and inc[p] and pr.piece_of[p] == other[0]]
            ox = sum(P[p, 0] for p in on) / (len(on) or 1)
            oy = sum(P[p, 1] for p in on) / (len(on) or 1)
            a0 = math.atan2(A[0][1] - cy, A[0][0] - cx)
            a1 = math.atan2(oy - B[0][1], ox - B[0][0])
            c, sn = math.cos(a1 - a0), math.sin(a1 - a0)
            T = Rigid(c, sn, B[0][0] - (c * A[0][0] - sn * A[0][1]), B[0][1] - (sn * A[0][0] + c * A[0][1]), False, 0.0)
        elif piece.get("place"):
            T = place_rigid(None, (cx, cy), piece["place"])
        else:
            on = [p for p in range(n) if placed[p] and inc[p]]
            if on:
                xmax = max(P[p, 0] for p in on)
                ymid = sum(P[p, 1] for p in on) / len(on)
                xmin = min(q[0] for q in pts)
                T = Rigid(1.0, 0.0, float(xmax - xmin + 20), float(ymid - cy), False, 0.0)
            else:
                T = Rigid()
        for l, gid in enumerate(ids):
            q = loc(l)
            if q is None or not inc[gid] or placed[gid]:
                continue
            P[gid] = apply_rigid(T, q[0], q[1])
            placed[gid] = True


def _frame(o: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    h = math.hypot(o[0], o[1])
    u = np.array([o[0] / h, o[1] / h]) if h > 1e-9 else np.array([1.0, 0.0])
    return u, np.array([-u[1], u[0]])


#: E5 size limit: a larger rows piece without an outline is left unplaced (no reference blocking)
GEODESIC_MAX_NODES = 1500


def _geodesic_layout(net: Network, inc, P: np.ndarray, placed: np.ndarray) -> None:
    """E5 (physics.md 7.1): classical MDS of the geodesic distances (shortest paths along course,
    wale and shear springs by rest length) of a rows piece with no outline; = embedding.ts
    geodesicLayout (subspace iteration, 200 steps, fixed start; first node at 225 deg, last at y >= 0)."""
    import heapq
    n = net.n_nodes
    ids = [i for i in range(n) if inc[i]]
    m = len(ids)
    if m < 3 or m > GEODESIC_MAX_NODES:
        return
    at = {i: k for k, i in enumerate(ids)}
    adj: list[list[tuple[int, float]]] = [[] for _ in ids]
    for a, b, L, t in zip(net.i, net.j, net.L, net.kind):
        a, b, t, L = int(a), int(b), int(t), float(L)
        if t not in (0, 1, 2) or a >= n or b >= n or a not in at or b not in at or not L > 0:
            continue
        adj[at[a]].append((at[b], L))
        adj[at[b]].append((at[a], L))
    D2 = np.zeros((m, m))
    for src in range(m):
        dist = [math.inf] * m
        dist[src] = 0.0
        hp = [(0.0, src)]
        while hp:
            d, v = heapq.heappop(hp)
            if d > dist[v]:
                continue
            for u, L in adj[v]:
                nd = d + L
                if nd < dist[u]:
                    dist[u] = nd
                    heapq.heappush(hp, (nd, u))
        if any(not math.isfinite(x) for x in dist):
            return   # not connected: leave it unplaced
        D2[src] = np.array(dist) ** 2
    row = D2.mean(axis=1)
    B = -0.5 * (D2 - row[:, None] - row[None, :] + D2.mean())
    v1 = np.array([((i * 7919) % 101) / 101 - 0.5 for i in range(m)])
    v2 = np.array([((i * 104729) % 103) / 103 - 0.5 for i in range(m)])
    for _ in range(200):
        w1 = B @ v1
        w1 = w1 / math.sqrt(float(w1 @ w1))
        w2 = B @ v2
        w2 = w2 - float(w1 @ w2) * w1
        v1, v2 = w1, w2 / math.sqrt(float(w2 @ w2))
    l1, l2 = float(v1 @ (B @ v1)), float(v2 @ (B @ v2))
    if not (l1 > 0 and l2 > 0):
        return
    X, Y = math.sqrt(l1) * v1, math.sqrt(l2) * v2
    r0 = math.hypot(X[0], Y[0])
    cs, sn = 1.0, 0.0
    if r0 > 0:
        ux, uy, t = X[0] / r0, Y[0] / r0, -math.sqrt(0.5)
        cs, sn = ux * t + uy * t, ux * t - uy * t
    X, Y = cs * X - sn * Y, sn * X + cs * Y
    flip = -1.0 if Y[m - 1] < 0 else 1.0
    for k, i in enumerate(ids):
        P[i] = (X[k], flip * Y[k])
        placed[i] = True


def _harmonic_fill(net: Network, inc: np.ndarray, P: np.ndarray, placed: np.ndarray) -> list:
    """E5: unplaced included particles by the harmonic solve over springs (weights k / L) with the
    placed ones fixed, plus eps (x - c0) with eps = 1e-9 x the largest weight and c0 the centroid of
    the placed particles, so parts with no path to a placed one are drawn to c0."""
    N = net.n_particles
    free = [p for p in range(N) if inc[p] and not placed[p]]
    if not free:
        return []
    fixed_pts = P[placed & inc]
    c0 = fixed_pts.mean(axis=0) if len(fixed_pts) else np.zeros(2)
    idx = -np.ones(N, dtype=np.int64)
    for q, p in enumerate(free):
        idx[p] = q
    m = len(free)
    from scipy.sparse import coo_matrix
    from scipy.sparse.linalg import spsolve
    rows, cols, vals = [], [], []
    diag = np.zeros(m)
    rhs = np.zeros((m, 2))
    for a, b, L, k in zip(net.i, net.j, net.L, net.k):
        a, b = int(a), int(b)
        if not (inc[a] and inc[b]):
            continue
        # (a spring between two placed particles adds nothing; it may have no length: a turning chain
        # laid on its stitch, outline round_fan_row)
        if idx[a] < 0 and idx[b] < 0:
            continue
        w = float(k) / float(L)
        for x, y in ((a, b), (b, a)):
            qx = idx[x]
            if qx < 0:
                continue
            diag[qx] += w
            if idx[y] >= 0:
                rows.append(qx)
                cols.append(int(idx[y]))
                vals.append(-w)
            else:
                rhs[qx] += w * P[y]
    # a tiny pull towards the centroid of the placed particles keeps parts with no path to them
    # (and isolated particles) well defined: eps = 1e-9 x the largest weight
    eps = 1e-9 * (max(vals_w) if (vals_w := [abs(v) for v in vals] + list(diag)) else 1.0)
    eps = eps if eps > 0 else 1e-9
    diag += eps
    rhs += eps * c0
    rows += list(range(m))
    cols += list(range(m))
    vals += list(diag)
    A = coo_matrix((vals, (rows, cols)), shape=(m, m)).tocsc()
    X = spsolve(A, rhs)
    X = np.asarray(X).reshape(m, 2)
    for q, p in enumerate(free):
        P[p] = X[q]
        placed[p] = True
    return free


# ------------------------------------------------------------------------------------------
# fold-free check
# ------------------------------------------------------------------------------------------
def _seg_cross(p1, p2, p3, p4) -> bool:
    def orient(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    d1, d2 = orient(p3, p4, p1), orient(p3, p4, p2)
    d3, d4 = orient(p1, p2, p3), orient(p1, p2, p4)
    eps = 1e-9
    return ((d1 > eps and d2 < -eps) or (d1 < -eps and d2 > eps)) and ((d3 > eps and d4 < -eps) or (d3 < -eps and d4 > eps))


def embedding_issues(net: Network, emb: Embedding, upto_round: int | None = None) -> list[str]:
    """Fold-free check of an embedding: (a) no two course segments of the same course cross
    (segments between consecutive nodes of one course in working order, the closing segment
    included for closed courses); (b) circular pieces: rounds nest — every stitch-counting node lies
    at least as far from the centre as the mean of the real anchor particles it is worked into
    (1e-6 mm)."""
    g, n, P = net.graph, net.n_nodes, emb.P
    out = []
    R = len(g.rounds) if upto_round is None else min(len(g.rounds), upto_round + 1)
    cg = net.course
    groups: dict = {}
    arm = {v for sp in net.spines for v in sp.pos} | {v for pl in net.pointed_loops for v in pl.pos}
    for i in range(n):
        if np.isnan(P[i, 0]) or g.nodes[i]["round"] >= R or i in arm:
            continue
        key = cg.group[i] if cg is not None else ("round", g.nodes[i]["round"])
        groups.setdefault(key, []).append(i)
    for key, ids in groups.items():
        if len(ids) < 4:
            continue
        closed = bool(cg.closed.get(key)) if cg is not None else g.rounds[key[1]]["kind"] == "round"
        segs = list(zip(ids[:-1], ids[1:]))
        if closed:
            segs.append((ids[-1], ids[0]))
        A = np.array([P[a] for a, _ in segs])
        B = np.array([P[b] for _, b in segs])
        k = len(segs)
        bad = 0
        for s in range(k):
            for t in range(s + 2, k):
                if s == 0 and t == k - 1 and closed:
                    continue
                if _seg_cross(A[s], B[s], A[t], B[t]):
                    bad += 1
        if bad:
            label = g.rounds[key[1]]["label"] if key[0] == "round" else f"ring {key[1]}"
            out.append(f"{label}: {bad} crossing course segment pairs")
    if emb.kind == "circle":
        cx, cy = emb.centre
        rad = lambda i: math.hypot(P[i, 0] - cx, P[i, 1] - cy)  # noqa: E731
        bad_r: dict[int, int] = {}
        for i in range(n):
            if np.isnan(P[i, 0]) or not g.counts_as_stitch(i) or g.nodes[i]["round"] >= R:
                continue
            # anchors of earlier rounds only: a stitch worked into one of its own round (`sc in last
            # dc` closing a picot cluster) sits on that round's circle, not outside it
            A_ = [a for a in net.anchor_particles[i] if a < n and not np.isnan(P[a, 0])
                  and g.nodes[a]["round"] != g.nodes[i]["round"]]
            if A_ and rad(i) < float(np.mean([rad(a) for a in A_])) - 1e-6:
                r = g.nodes[i]["round"]
                bad_r[r] = bad_r.get(r, 0) + 1
        for r, k in sorted(bad_r.items()):
            out.append(f"{g.rounds[r]['label']}: {k} stitches inside what they are worked into")
    return out


# ------------------------------------------------------------------------------------------
# pin selection
# ------------------------------------------------------------------------------------------
PIN_MODES = ("auto", "points", "valleys", "every")


@dataclass
class Pins:
    nodes: list            # pinned node ids
    targets: np.ndarray    # [len(nodes), 2] targets in the reference embedding (scale 1)
    centre: tuple
    repeats: int           # number of points (0: evenly spaced pins on a smooth edge)
    symmetric: bool
    valleys: bool
    boundary: list         # the boundary nodes the pins were chosen from, by angle
    #: how targets are made from positions: (node list, sgn) groups made exactly symmetric
    #: (sgn = +1 / -1: the direction the repeats run), or (node list, 0) at their own positions
    groups: list = field(default_factory=list)
    #: (7.9) a shawl (crolab.shawl.ShawlPins): the pins stand at `targets` as they are
    shawl: object = None


def pin_targets(pins: Pins, Q: np.ndarray, centre: tuple) -> np.ndarray:
    """Targets of the pins from positions Q (the reference embedding, or a relaxed flat state): a
    symmetric group of m nodes goes to angles theta0 + q sgn 2 pi / m about `centre` at the mean
    radius of its nodes (theta0 the circular mean of angle_q - q sgn 2 pi / m); other nodes stay
    where they are in Q."""
    cx, cy = centre
    out = {}
    for ids, sgn in pins.groups:
        if sgn == 0:
            for i in ids:
                out[i] = (float(Q[i, 0]), float(Q[i, 1]))
            continue
        m = len(ids)
        step = sgn * TAU / m
        ss = sum(math.sin(math.atan2(Q[i, 1] - cy, Q[i, 0] - cx) - q * step) for q, i in enumerate(ids))
        cc = sum(math.cos(math.atan2(Q[i, 1] - cy, Q[i, 0] - cx) - q * step) for q, i in enumerate(ids))
        t0 = math.atan2(ss, cc)
        R = sum(math.hypot(Q[i, 0] - cx, Q[i, 1] - cy) for i in ids) / m
        for q, i in enumerate(ids):
            out.setdefault(i, (cx + R * math.cos(t0 + q * step), cy + R * math.sin(t0 + q * step)))
    return np.array([out[i] for i in pins.nodes], float).reshape(-1, 2)


#: directions tried round a boundary candidate, and how many in a row (1 degree each) must be free of fabric
SEEN_DIRECTIONS, SEEN_MIN = 360, 30


def seen_from_outside(net: Network, P: np.ndarray, nodes: list[int]) -> list[int]:
    """The nodes that can be seen from outside the piece: some angle of at least SEEN_MIN degrees at
    the node is crossed by no course or wale of the layout, however far out (TypeScript
    `seenFromOutside`). An edge stitch sees at least a notch's width (measured: 40 degrees and more, a
    straight side 180), a stitch with fabric all round it at most a row end's slit (almost always 0)."""
    n, K = net.n_nodes, SEEN_DIRECTIONS
    a, b, kind = np.asarray(net.i), np.asarray(net.j), np.asarray(net.kind)
    keep = ((kind == COURSE) | (kind == WALE)) & (a < n) & (b < n)
    a, b = a[keep], b[keep]
    ok = ~(np.isnan(P[a, 0]) | np.isnan(P[b, 0]))
    a, b = a[ok], b[ok]
    out = []
    for p in nodes:
        x, y = P[:n, 0] - P[p, 0], P[:n, 1] - P[p, 1]
        off = np.isnan(x) | (x * x + y * y < 1e-12)
        th = np.arctan2(np.where(off, 0.0, y), np.where(off, 1.0, x))
        # the directions lie 0.37 degrees off the whole ones, away from the angles symmetric layouts repeat
        bins = np.maximum(0, np.ceil((th + math.pi) / TAU * K - 0.37)).astype(int)
        u, v = np.minimum(bins[a], bins[b]), np.maximum(bins[a], bins[b])
        # a segment through the node itself hides neither side
        w = np.abs(th[a] - th[b])
        through = np.abs(w - math.pi) < 1e-6
        use = ~(off[a] | off[b] | (u == v) | through)
        u, v, near = u[use], v[use], w[use] < math.pi
        d = np.zeros(K + 1, int)
        np.add.at(d, u[near], 1)
        np.add.at(d, v[near], -1)
        d[0] += int((~near).sum())
        np.add.at(d, u[~near], -1)
        np.add.at(d, v[~near], 1)
        free = np.cumsum(d[:K]) == 0
        run = best = 0
        for f in np.concatenate([free, free]):
            run = run + 1 if f else 0
            best = max(best, run)
        if best >= SEEN_MIN:
            out.append(p)
    return out


def side_scallops(net: Network) -> list[tuple[list[int], list[int], list[int]]]:
    """(2026-12-22) The scallops along the side of a row piece worked crosswise: a row starts with at least
    FAN_ON_LOOP counting stitches, and as many as its chains or more, over the chain loop that ended the row
    below, and nothing is worked into them: (stitches, the loop's chains, the chains the row turns up beside
    them). None in a corner-to-corner piece, whose tile loops are the tiles' own sides (TypeScript sideScallops)."""
    g, n = net.graph, net.n_nodes
    out: list[tuple[list[int], list[int], list[int]]] = []
    if getattr(net, "c2c", None) is not None:
        return out
    used = {a["node"] for i in range(n) if g.counts_as_stitch(i) for a in g.nodes[i]["into"] if "node" in a and not a.get("part")}
    for r in range(1, len(g.rounds)):
        R, B = g.rounds[r], g.rounds[r - 1]
        if R["kind"] != "row" or B["kind"] != "row" or R["first"] < 0:
            continue
        m, turn, loop = [], [], []
        for i in range(R["first"], R["last"] + 1):
            if not g.counts_as_stitch(i):
                if not m:
                    turn.append(i)
                continue
            into = g.nodes[i]["into"]
            sp = g.spaces[into[0]["space"]] if into and "space" in into[0] else None
            if sp is None or sp["kind"] != "chsp" or B["last"] not in sp["chains"]:
                break
            loop = list(sp["chains"])
            m.append(i)
        if len(m) >= FAN_ON_LOOP and len(m) >= len(loop) and not any(i in used for i in m):
            out.append((m, loop, turn))
    return out


def scallop_tips(net: Network, P: np.ndarray) -> list[int]:
    """Where a side scallop is pinned: its stitch furthest from the loop's foot (the node the loop's first
    chain comes from), ties the first (TypeScript scallopTips)."""
    out: list[int] = []
    for m, loop, _ in side_scallops(net):
        f, tip, far = loop[0] - 1, -1, -1.0
        for i in m:
            d = math.sqrt((P[i, 0] - P[f, 0]) ** 2 + (P[i, 1] - P[f, 1]) ** 2)
            if d > far + 1e-9:
                far, tip = d, i
        if tip >= 0:
            out.append(tip)
    return out


def boundary_nodes(net: Network, emb: Embedding, max_bins: int = 1440) -> list[int]:
    """The edge: the outermost node in each of K equal angular sectors about the centre (ties: the
    lower id; the chains under a side scallop's stitches left out), ordered by angle, without those that have fabric all round them (`seen_from_outside`: on
    the far side of a long piece a sector can be narrower than a stitch, miss the edge and find an
    inner one). K = floor(2 pi r_max / (1.5 w_med)) clamped to [12, max_bins], r_max the
    largest distance of a node from the centre, w_med the median course width of the nodes: about
    one sector per stitch and a half of the outermost edge."""
    P, n = emb.P, net.n_nodes
    cx, cy = emb.centre
    ids = [i for i in range(n) if not np.isnan(P[i, 0])]
    if not ids:
        return []
    rmax = max(math.hypot(P[i, 0] - cx, P[i, 1] - cy) for i in ids)
    wmed = float(np.median(net.width[ids]))
    bins = int(min(max_bins, max(12, math.floor(TAU * rmax / (1.5 * wmed))))) if wmed > 0 else max_bins
    best: dict[int, tuple[float, int]] = {}
    under = {c for _, loop, turn in side_scallops(net) for c in (*loop, *turn)}
    for i in range(n):
        if np.isnan(P[i, 0]) or i in under:
            continue
        dx, dy = P[i, 0] - cx, P[i, 1] - cy
        r = math.hypot(dx, dy)
        if r <= 1e-9:
            continue
        th = math.atan2(dy, dx)
        # (ties by rounding, as either side of a corner of a piece about its own centre: the first)
        b = min(bins - 1, int(math.floor((th + math.pi) / TAU * bins + 1e-9)))
        cur = best.get(b)
        if cur is None or r > cur[0] + 1e-6:
            best[b] = (r, i)
    return seen_from_outside(net, P, [best[b][1] for b in sorted(best)])


def pin_round(net: Network, emb: Embedding) -> int:
    """The round a circular piece is pinned by: the last round made; in a layered piece (E2L) the
    round whose non-travel nodes reach furthest from the centre on average (ties: the later)."""
    P, g = emb.P, net.graph
    ids = [i for i in range(net.n_nodes) if not np.isnan(P[i, 0])]
    if not ids:
        return -1
    last = max(g.nodes[i]["round"] for i in ids)
    behind, _ = round_layers(g)
    if not any(behind[r] for r in range(last + 1)):
        return last
    trav = travel_nodes(g)
    cx, cy = emb.centre
    best, best_r = last, -math.inf
    for r in range(last + 1):
        s, k = 0.0, 0
        for i in g.round_nodes(r):
            if np.isnan(P[i, 0]) or i in trav:
                continue
            s += math.sqrt((P[i, 0] - cx) ** 2 + (P[i, 1] - cy) ** 2)
            k += 1
        if k and s / k >= best_r:
            best_r, best = s / k, r
    return best


def front_reach(net: Network, emb: Embedding) -> float:
    """E2L: the largest radius of a node of a round of a lower tier than the pinned round's (0 when
    the piece is not layered). Valleys inside it lie under a front tier: `auto` does not pin them."""
    P, g = emb.P, net.graph
    pr = pin_round(net, emb)
    if pr < 0:
        return 0.0
    _, layer = round_layers(g)
    cx, cy = emb.centre
    reach = 0.0
    for i in range(net.n_nodes):
        if np.isnan(P[i, 0]) or layer[g.nodes[i]["round"]] >= layer[pr]:
            continue
        reach = max(reach, math.sqrt((P[i, 0] - cx) ** 2 + (P[i, 1] - cy) ** 2))
    return reach


def outer_round_nodes(net: Network, emb: Embedding) -> list[int]:
    """Circular pieces: the nodes of the pinned round (`pin_round`: the last made, or in a layered
    piece the one reaching furthest) except its travel stitches (leading slip stitches, turning
    chains), ordered by angle about the centre (ties: id)."""
    P, n, g = emb.P, net.n_nodes, net.graph
    ids = [i for i in range(n) if not np.isnan(P[i, 0])]
    if not ids:
        return []
    last = pin_round(net, emb)
    cx, cy = emb.centre
    trav = travel_nodes(g)
    out = [i for i in ids if g.nodes[i]["round"] == last and i not in trav and math.hypot(P[i, 0] - cx, P[i, 1] - cy) > 1e-9]
    return sorted(out, key=lambda i: (math.atan2(P[i, 1] - cy, P[i, 0] - cx), i))


REPEAT_MAX = 64


def repeat_structure(net: Network, emb: Embedding) -> tuple[list[int], int]:
    """Structural repeats of the outermost round: (seq, n). seq = the round's nodes without its travel
    stitches and trailing slip stitches; each is written as a signature (type or counts-as type, its
    legs into spaces / nodes / the other side of a chain (S / N / B; in a piece with leaves a stitch
    in a chain space adds the legs of the space's two feet), picot chains, and whether its first
    anchor is the previous node's);
    n = the largest divisor of L = len(seq) for which the signatures shifted by L / n differ in at
    most 5 % of places (1 if none), then reduced to its largest divisor not above REPEAT_MAX."""
    g, P = net.graph, emb.P
    ids = [i for i in range(net.n_nodes) if not np.isnan(P[i, 0])]
    if not ids:
        return [], 1
    last = pin_round(net, emb)
    trav = travel_nodes(g)
    seq = [i for i in g.round_nodes(last) if i not in trav and not np.isnan(P[i, 0])]
    while seq and g.nodes[seq[-1]]["type"] == "slst":
        seq.pop()
    found = _repeats_of(net, seq)
    if found > 1:
        return seq, found
    # round 9: a round opening with its repeat's own slip stitch (`*sl st in next sp, ch 5, ...* x11`,
    # fastened off without a join) loses that stitch as travel: count it again with its opening slip stitches
    lead = []
    for i in g.round_nodes(last):
        if i not in trav or g.nodes[i]["type"] != "slst":
            break
        if not np.isnan(P[i, 0]):
            lead.append(i)
    if lead:
        seq2 = lead + seq
        n2 = _repeats_of(net, seq2)
        if n2 > 1:
            return seq2, n2
    return seq, 1


def _repeats_of(net: Network, seq: list[int]) -> int:
    g = net.graph
    sig = []
    prev = None

    def legs_of(j: int) -> str:
        into = g.nodes[j]["into"] if 0 <= j < len(g.nodes) else []
        return "".join("S" if "space" in a else "B" if a.get("part") == "base" else "N" for a in into)
    # a piece with leaves (E4b): a stitch in a chain space also records how the space's two feet are worked
    leafy = bool(_find_leaves(net)["spine"])
    for i in seq:
        nd = g.nodes[i]
        a0 = nd["into"][0] if nd["into"] else None
        f = None if a0 is None else (("s", a0["space"]) if "space" in a0 else ("n", a0["node"]))
        legs = legs_of(i)
        if leafy and a0 is not None and "space" in a0:
            ch = g.spaces[a0["space"]]["chains"]
            if ch:
                legs += f"({legs_of(ch[0] - 1)},{legs_of(ch[-1] + 1)})"
        sig.append(f"{nd.get('countsAs') or nd['type']}:{legs}:{nd.get('chains', '')}:{int(f is not None and f == prev)}")
        prev = f
    L = len(sig)
    n_best = 1
    for n in range(L, 1, -1):
        if L % n:
            continue
        p = L // n
        if sum(1 for k in range(L) if sig[k] != sig[(k + p) % L]) <= 0.05 * L:
            n_best = n
            break
    while n_best > REPEAT_MAX:
        n_best = next(d for d in range(REPEAT_MAX, 0, -1) if n_best % d == 0)
    return n_best


def _extrema(r: list[float], eps: float, want_max: bool) -> list[int]:
    """Cyclic local extrema of r: each plateau run (values within eps) bounded on both sides by
    strictly lower (maxima) / higher (minima) values gives its middle index."""
    m = len(r)
    if m < 3:
        return []
    sgn = 1.0 if want_max else -1.0
    v = [sgn * x for x in r]
    # start at a position where the value changes, so no run wraps
    start = 0
    for k in range(m):
        if abs(v[k] - v[k - 1]) > eps:
            start = k
            break
    else:
        return []
    runs = []
    k = 0
    while k < m:
        a = (start + k) % m
        L = 1
        while k + L < m and abs(v[(start + k + L) % m] - v[a]) <= eps:
            L += 1
        runs.append((a, L))
        k += L
    out = []
    R = len(runs)
    for q, (a, L) in enumerate(runs):
        prev = v[runs[q - 1][0]]
        nxt = v[runs[(q + 1) % R][0]]
        if v[a] > prev and v[a] > nxt:
            out.append((a + (L - 1) // 2) % m)
    return sorted(out)


def _plateau_pick(vals: list[float], eps: float, want_max: bool) -> int:
    """Index of the extreme value of vals; on a tie (within eps) the middle of the first run of tied
    indices."""
    best = max(vals) if want_max else min(vals)
    tied = [k for k, v in enumerate(vals) if abs(v - best) <= eps]
    run = [tied[0]]
    for k in tied[1:]:
        if k == run[-1] + 1:
            run.append(k)
        else:
            break
    return run[(len(run) - 1) // 2]


#: twin points only on an edge of at most this many repeats (TypeScript TWIN_MAX_REPEATS)
TWIN_MAX_REPEATS = 24


def loop_edge_pins(net: Network, seq: list[int], want: int) -> list[int]:
    """Pins of a smooth edge of solid fabric worked over chain loops (N33), about `want` of them, each on the
    like stitch of the edge's repeat: a stitch with a stitch under it and the same edge to either side, every
    whole number of repeats. Empty when none come within a third of `want` (TypeScript loopEdgePins)."""
    g, L, borne = net.graph, len(seq), net.borne
    A = net.anchor_particles
    if borne is None or not all(g.counts_as_stitch(i) and A[i] for i in seq):
        return []
    on = [any(a < net.n_nodes and borne[a] for a in A[i]) for i in seq]
    if not any(on) or all(on):
        return []
    sig = [(g.nodes[i].get("countsAs") or g.nodes[i]["type"], on[k], len(A[i])) for k, i in enumerate(seq)]
    n = L
    while n > 1 and (L % n or any(sig[k] != sig[(k + L // n) % L] for k in range(L))):
        n -= 1
    m = 0
    for d in range(8, min(n, 64) + 1):
        if n % d == 0 and 3 * max(d, want) <= 4 * min(d, want) and (not m or abs(d - want) <= abs(m - want)):
            m = d
    if not m:
        return []
    p = L // n
    for j in range(p):
        if not on[j] and all(sig[(j + k) % L] == sig[(j - k) % L] for k in range(1, p // 2 + 1)):
            return [seq[j + q * L // m] for q in range(m)]
    return []


def select_pins(net: Network, emb: Embedding, mode: str = "auto", config: dict | None = None) -> Pins:
    """Pins a blocker would put in (physics.md §7.2).

    Circular pieces whose outermost round has n >= 3 structural repeats (`repeat_structure`, p = L / n
    nodes each) and a relief (r_max - r_min) / r_max >= `smooth_relief` in the reference embedding:
    the *points* are the nodes at the offset j in the repeat with the largest mean distance from the
    centre over the n repeats (and at every other offset that is a local maximum within `pin_twin` of
    it, not a chain: twin points, as the two picots of a fan), the *valleys* at the offset with the smallest; both are symmetric
    groups (`pin_targets`). Valleys are pinned for mode "valleys", or in "auto" when
    (r_points - r_valleys) / r_points > `deep_relief`. Mode "every": every local radial maximum of
    the boundary (every loop and picot), each where it is.
    Pieces with outlines and projects: the boundary (`boundary_nodes`), its local maxima within the
    top `pin_point_band` of the relief (corners: a symmetric group when that moves none of them by
    more than 5 % of r_max), the valleys between them as above (where they are), and blocking wires:
    extra pins every `pin_spacing` mm along the boundary between them (where they are).
    A smooth edge (relief below `smooth_relief`, or no points found): max(8, min(64, round(2 pi r /
    spacing))) evenly spaced pins, the boundary node nearest each angle (a symmetric group when they
    are all distinct)."""
    from .params import load_sim_config
    cfg = (config or load_sim_config()).get("blocking", {})
    spacing = float(cfg.get("pin_spacing", 25.0))
    if getattr(net, "shawl", None) is not None:
        from .shawl import shawl_pins
        g, last = net.graph, len(net.graph.rounds) - 1
        while last > 0 and np.isnan(emb.P[g.rounds[last]["last"], 0]):
            last -= 1
        if last > 0:
            sp = shawl_pins(net.shawl, g, net.width, net.height, [g.counts_as_stitch(i) for i in range(net.n_nodes)], last, spacing)
            return Pins(nodes=sp.nodes, targets=sp.targets, centre=emb.centre, repeats=0, symmetric=True, valleys=False, boundary=sp.nodes,
                        groups=[(sp.nodes, 0)], shawl=sp)
    band = float(cfg.get("pin_point_band", 0.35))
    smooth = float(cfg.get("smooth_relief", 0.04))
    deep = float(cfg.get("deep_relief", 0.35))
    bins = int(cfg.get("boundary_bins", 1440))
    twin = float(cfg.get("pin_twin", 0.02))
    P = emb.P
    cx, cy = emb.centre
    B = boundary_nodes(net, emb, bins) if emb.kind != "circle" else outer_round_nodes(net, emb)
    empty = Pins([], np.zeros((0, 2)), emb.centre, 0, False, False, B, [])
    if len(B) < 3:
        return empty

    def rad(i: int) -> float:
        return math.hypot(P[i, 0] - cx, P[i, 1] - cy)

    rr = [rad(i) for i in B]
    th = [math.atan2(P[i, 1] - cy, P[i, 0] - cx) for i in B]
    rmax, rmin = max(rr), min(rr)
    eps = 1e-9 * rmax
    relief = (rmax - rmin) / rmax
    groups: list = []
    repeats, sym, use_valleys = 0, False, False
    done = False
    if mode == "every" and relief >= smooth:
        ks = _extrema(rr, eps, True)
        if len(ks) >= 2:
            groups.append(([B[k] for k in ks], 0))
            repeats = len(ks)
            done = True
    elif emb.kind == "circle" and relief >= smooth:
        seq, n = repeat_structure(net, emb)
        if n >= 3:
            p = len(seq) // n
            mean_r = [sum(rad(seq[j + q * p]) for q in range(n)) / n for j in range(p)]
            jp = _plateau_pick(mean_r, eps, True)
            jv = _plateau_pick(mean_r, eps, False)
            points = [seq[jp + q * p] for q in range(n)]
            valleys = [seq[jv + q * p] for q in range(n)]
            d = wrap_angle(math.atan2(P[points[1], 1] - cy, P[points[1], 0] - cx) - math.atan2(P[points[0], 1] - cy, P[points[0], 0] - cx))
            sgn = -1.0 if d < 0 else 1.0
            groups.append((points, sgn))
            # twin points (2026-12-09): the repeat's other points as far out (within pin_twin) are pinned too
            # (not on a ring made mid-round)
            from .blocking import mid_ring_covers
            ring_cover = {v for cov in mid_ring_covers(net.graph).values() for v in cov}
            def _dip(k):
                a, b = min(k, jp), max(k, jp)
                return max(min(mean_r[a:b + 1]), min(mean_r[q % p] for q in range(b, a + p + 1)))
            for k in _extrema(mean_r, eps, True):
                # (round 8b) a point of its own: the edge dips a third of the way to the valley between
                # ... and far enough from it to take a pin of its own (2 sc widths; not on an edge of more than TWIN_MAX_REPEATS repeats)
                gap = math.hypot(P[seq[k], 0] - P[seq[jp], 0], P[seq[k], 1] - P[seq[jp], 1])
                deep_dip = (mean_r[jp] - _dip(k) >= (mean_r[jp] - mean_r[jv]) / 3
                            and gap >= 2 * net.params.width("sc") and n <= TWIN_MAX_REPEATS)
                # as far out: within pin_twin, or within the point band of the repeat's relief
                far = mean_r[k] >= mean_r[jp] * (1 - twin) or mean_r[jp] - mean_r[k] <= band * (mean_r[jp] - mean_r[jv])
                if (k != jp and deep_dip and net.graph.nodes[seq[k]]["type"] != "ch" and seq[k] not in ring_cover and far):
                    groups.append(([seq[k + q * p] for q in range(n)], sgn))
            repeats, sym, done = n, True, True
            rp = sum(rad(i) for i in points) / n
            rv = sum(rad(i) for i in valleys) / n
            if jv != jp and (mode == "valleys" or (mode == "auto" and (rp - rv) / rp > deep and rv >= front_reach(net, emb))):
                use_valleys = True
                groups.append((valleys, sgn))
    elif emb.kind != "circle" and relief >= smooth:
        maxima = _extrema(rr, eps, True)
        cut = rmax - band * (rmax - rmin)
        ks = [k for k in maxima if rr[k] >= cut]
        if len(ks) >= 2:
            repeats = len(ks)
            corners = [B[k] for k in ks]
            g0 = (corners, 0)
            if len(ks) >= 3:
                trial = Pins(corners, np.zeros((0, 2)), emb.centre, 0, False, False, B, [(corners, 1.0)])
                st = pin_targets(trial, P, emb.centre)
                if all(math.hypot(st[q, 0] - P[i, 0], st[q, 1] - P[i, 1]) <= 0.05 * rmax for q, i in enumerate(corners)):
                    g0, sym = (corners, 1.0), True
            groups.append(g0)
            vs = []
            for q in range(len(ks)):
                a, b = ks[q], ks[(q + 1) % len(ks)]
                span = [(a + d) % len(B) for d in range(1, ((b - a) % len(B)) or len(B))]
                if span:
                    vs.append(span[_plateau_pick([rr[k] for k in span], eps, False)])
            rp = sum(rr[k] for k in ks) / len(ks)
            if vs and (mode == "valleys" or (mode == "auto" and (rp - sum(rr[k] for k in vs) / len(vs)) / rp > deep)):
                use_valleys = True
                groups.append(([B[k] for k in vs if B[k] not in corners], 0))
            done = True
    if not done and emb.kind == "circle":
        # a frame (N21): an outer round worked only into the tips of spines is pinned at those stitches
        arm: set = set()
        for sp in net.spines:
            arm.update(sp.pos)
            if sp.stem and sp.ret:
                arm.update(range(sp.stem[-1] + 1, sp.ret[0]))
        st = [i for i in B if net.graph.nodes[i]["type"] not in ("ch", "slst")]
        if arm and len(st) >= 3 and all(any(a in arm for a in net.anchor_particles[i]) for i in st):
            d = wrap_angle(math.atan2(P[st[1], 1] - cy, P[st[1], 0] - cx) - math.atan2(P[st[0], 1] - cy, P[st[0], 0] - cx))
            groups.append((st, -1.0 if d < 0 else 1.0))
            repeats, sym, done = len(st), True, True
    if not done:
        # smooth edge: evenly spaced pins
        rbar = sum(rr) / len(rr)
        npins = int(min(64, max(8, math.floor(TAU * rbar / spacing + 0.5))))
        in_order = loop_edge_pins(net, sorted(i for i in B if net.graph.nodes[i]["type"] != "slst"), npins) if emb.kind == "circle" else []
        if in_order:
            a, b = in_order[0], in_order[1]
            d = wrap_angle(math.atan2(P[b, 1] - cy, P[b, 0] - cx) - math.atan2(P[a, 1] - cy, P[a, 0] - cx))
            sym = True
            groups.append((in_order, -1.0 if d < 0 else 1.0))
        else:
            k0 = next(k for k in range(len(rr)) if rr[k] >= rmax - eps)   # first outermost (ties within eps)
            step = TAU / npins
            ks = []
            for q in range(npins):
                want = th[k0] + q * step
                best = min(range(len(B)), key=lambda k: (abs(wrap_angle(th[k] - want)), k))
                if best not in ks:
                    ks.append(best)
            sym = len(ks) == npins
            groups.append(([B[k] for k in ks], 1.0 if sym else 0))
    # (2026-12-09) the last row of a row piece with nothing after it (an edging): the tip of every
    # scallop or point, when the row's relief is at least half a stitch high (TypeScript selectPins)
    o = getattr(net, "outline", None)
    nR = len(net.graph.rounds)
    if emb.kind != "circle" and o is not None and nR and o.round_kind[nR - 1] == "row":
        Rr = net.graph.rounds[nR - 1]
        ids = [i for i in range(Rr["first"], min(Rr["last"], net.n_nodes - 1) + 1) if Rr["first"] >= 0 and o.has[i]
               and not np.isnan(P[i, 0]) and not (o.rise is not None and np.isnan(o.rise[i])) and net.graph.nodes[i]["type"] != "slst"]
        st = [i for i in ids if net.graph.counts_as_stitch(i)]
        if len(ids) >= 3 and st:
            # (N41) in a mitred frame the row runs round all four sides: its height is how far out from its side it stands
            y = [float(o.rise[i]) if o.rise is not None else float(P[i, 1]) for i in ids]
            ymax, ymin = max(y), min(y)
            hm = float(np.mean([net.height[i] for i in st]))
            if ymax - ymin >= 0.5 * hm:
                # one pin per run of the row standing in the upper half of its relief, at the run's
                # highest node (the middle one of a level top)
                mid, tol = ymin + 0.5 * (ymax - ymin), 0.02 * hm
                tips = []
                k = 0
                while k < len(ids):
                    if y[k] < mid:
                        k += 1
                        continue
                    e = k
                    while e + 1 < len(ids) and y[e + 1] >= mid:
                        e += 1
                    top = max(y[k:e + 1])
                    at = [q for q in range(k, e + 1) if y[q] >= top - tol]
                    if not any(ids[k] <= i <= ids[e] for i in o.mitre):
                        tips.append(ids[at[(len(at) - 1) // 2]])
                    k = e + 1
                # (N41) a frame is pinned at its scallops, its corners and the strip's two ends, which are sewn, and not
                # where its edge is furthest from the middle, which on a rectangle is each scallop's flank nearer the corner
                if o.rise is not None and len(tips) >= 2:
                    pts = [st[0], *o.mitre, *seen_from_outside(net, P, tips), st[-1]]
                    groups[:] = [(sorted(set(pts)), 0)]
                    repeats, sym, use_valleys = len(groups[0][0]), False, False
                elif len(tips) >= 2:
                    # (N47) ... nor on a ring's own chain, with the stitches worked into the ring all round it
                    seen = seen_from_outside(net, P, tips)
                    if len(seen) >= 2:
                        groups.append((seen, 0))
    # (2026-12-22) ... and of every scallop of an edging worked crosswise (`scallop_tips`)
    if emb.kind != "circle" and o is not None:
        tips = scallop_tips(net, P)
        if len(tips) >= 2:
            groups.append((tips, 0))
    nodes: list[int] = []
    for ids, _ in groups:
        for i in ids:
            if i not in nodes:
                nodes.append(i)
    if emb.kind != "circle" and _round_outline(net) and o is not None:
        # N37: a corner of two equally far stitches is held at its middle: by the one between them (a
        # picot), else by both. By the first alone, every corner is held on the same side and the piece twists
        far, Rr, twins = float(np.mean(rr)), net.graph.rounds[nR - 1], []

        def rad(i):
            return math.hypot(P[i, 0] - cx, P[i, 1] - cy)

        def twin(i, j):
            return Rr["first"] <= j <= Rr["last"] and j < net.n_nodes and abs(rad(j) - rad(i)) < 1e-6 and j not in nodes

        for ids, _ in groups:
            for k in range(len(ids)):
                i = ids[k]
                if not rad(i) > far:
                    continue
                near = [j for j in (i - 1, i + 1) if twin(i, j)]
                over = [j for j in (i - 1, i + 1) if twin(i, 2 * j - i)]
                if near:
                    twins += [j for j in near if j not in twins]
                elif len(over) == 1 and over[0] not in nodes:
                    ids[k] = over[0]
                    nodes[nodes.index(i)] = over[0]
        if twins:
            groups.append((twins, 0))
            nodes += twins
    if emb.kind != "circle" and nodes:
        # blocking wires: extra pins every `spacing` mm along the boundary between the chosen ones
        pos = {i: k for k, i in enumerate(B)}
        ks = sorted(pos[i] for i in nodes if i in pos)
        extra = []
        for q in range(len(ks)):
            a, b = ks[q], ks[(q + 1) % len(ks)]
            steps = ((b - a) % len(B)) or len(B)
            path = [(a + d) % len(B) for d in range(steps + 1)]
            seg = [0.0]
            for x, y in zip(path[:-1], path[1:]):
                seg.append(seg[-1] + math.hypot(P[B[y], 0] - P[B[x], 0], P[B[y], 1] - P[B[x], 1]))
            total, last, here = seg[-1], 0.0, []
            for d in range(1, len(path) - 1):
                if seg[d] - last >= spacing and total - seg[d] >= spacing / 2:
                    here.append(B[path[d]])
                    last = seg[d]
            if _round_outline(net):
                # N37: as many as that walk sets on average (a pin stands in a stitch, half a stitch past
                # its spacing), spread evenly between the two pins
                here = []
                m, d = math.floor((total - spacing / 2) / (spacing + (0.5 * total) / steps)), 1
                for j in range(1, m + 1):
                    want = (total * j) / (m + 1)
                    while d + 1 < len(path) - 1 and abs(seg[d + 1] - want) < abs(seg[d] - want) - 1e-6:
                        d += 1
                    here.append(B[path[d]])
            extra += here
        extra = [i for i in extra if i not in nodes]
        if extra:
            groups.append((extra, 0))
            nodes += extra
    pins = Pins(nodes=nodes, targets=np.zeros((0, 2)), centre=emb.centre, repeats=repeats, symmetric=sym,
                valleys=use_valleys, boundary=B, groups=groups)
    pins.targets = pin_targets(pins, P, emb.centre)
    return pins


def _spine_tip(sp, nodeset: set) -> list[int]:
    """Nodes of a spine's own round made between its last stem chain and its return that no spine
    position covers (a turning chain left out of the stem, picots at the tip)."""
    if not sp.stem or not sp.ret:
        return []
    return [x for x in range(sp.stem[-1] + 1, sp.ret[0]) if x in nodeset and x not in sp.pos]

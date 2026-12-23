"""Rows, borders and polygons (SPEC_NOTES N8-N10, P9, "Per-region shape"): only pieces with rows,
`part` anchors or a run of polygon rounds get an outline layout (every canonical fixture and
snowflake reference keeps its network); the extra reference `blanket_border` has a frustration-
free flat layout, comes out flat in every region, and agrees with its committed lab.json (which
the app's outline.test.ts also checks its own result against)."""
import json
import math

import numpy as np
import pytest

from crolab import FIXTURES_DIR
from crolab import graph as G
from crolab.borders import border_lists
from crolab.compare import lab_diff
from crolab.export_network import extra_sources, sources
from crolab.fixtures import lab_record, regions_record
from crolab.metrics import classify_result
from crolab.network import build_network
from crolab.outline import POLY_MIN_RUN, make_poly, offset_poly, point_at
from crolab.regions import region_shape
from crolab.sim import network_energy, simulate

EXTRA = FIXTURES_DIR / "extra"


def _bb():
    return G.load(EXTRA / "blanket_border.graph.json")


def test_no_reference_but_blanket_border_has_an_outline():
    for name, p in sources() + extra_sources():
        net = build_network(G.load(p))
        shape = net.graph.pattern["graph"].get("shape")
        if name == "blanket_border":
            assert net.outline is not None and net.outline.K == 4
        elif shape:
            # declared-shape references (notation.md 3.11): laid out as their polygon
            assert net.outline is not None and net.outline.K == shape["n"], name
        else:
            assert net.outline is None, name


def test_border_lists_match_the_compiler():
    """Corners of every border round (ported from app/src/core/graph/targets.ts)."""
    g = G.Graph(_bb())
    lists = border_lists(g)
    assert sorted(lists) == [6, 7, 8]
    corners = {r: [e["node"] for e in lst if e.get("corner")] for r, lst in lists.items()}
    # the corners the app compiler's borderLists gives (top corners of the last row, base chains)
    assert corners == {6: [76, 66, 10, 0], 7: [79, 91, 103, 115], 8: [130, 144, 158, 172]}


def test_border_lists_walk_a_crab_round_backwards():
    """A round of reverse sc (`reversed`, notation.md 3.14) walks its list backwards like a turned
    round (targets.ts `borderLists`): the corners and order the app gives for the crab-edged square."""
    g = G.Graph(G.load(EXTRA / "blanket2" / "crab_edged_square.graph.json"))
    lists = border_lists(g)
    corners = {r: [e["node"] for e in lst if e.get("corner")] for r, lst in lists.items()}
    assert corners == {11: [119, 110, 0, 9], 12: [157, 146, 133, 122]}
    assert [e["node"] for e in lists[12][:3]] == [168, 167, 166]


def test_rows_layout_is_a_rectangle_and_the_foundation_stretches():
    net = build_network(_bb())
    o = net.outline
    assert o.round_kind[:6] == ["foundation", "row", "row", "row", "row", "row"]
    dc = net.params.width("dc"), net.params.height("dc")
    assert len(o.span) == 11 and o.c[o.span[0]] == pytest.approx(dc[0])
    xs = [(o.qx[i] - o.c[i] / 2, o.qx[i] + o.c[i] / 2) for i in range(net.n_nodes) if o.has[i] and o.region[i] == 1 and o.c[i] > 0]
    assert max(b for _, b in xs) - min(a for a, _ in xs) == pytest.approx(11 * dc[0])
    assert o.body.V[0][1] == pytest.approx(5 * dc[1])


def test_reference_layout_is_flat_and_frustration_free_except_the_joins():
    net = build_network(_bb())
    o = net.outline
    X = np.full((net.n_particles, 3), np.nan)
    for i in range(net.n_nodes):
        if o.has[i]:
            X[i] = (o.qx[i], o.qy[i], 0.0)
    # every spring between two laid-out stitches is at rest; the only strained ones touch a joining
    # slip stitch (it bridges the stitch skipped before the join in the shell round)
    for a, b, L in zip(net.i, net.j, net.L):
        if a < net.n_nodes and b < net.n_nodes and o.has[a] and o.has[b]:
            if net.graph.nodes[a]["type"] == "slst" or net.graph.nodes[b]["type"] == "slst":
                continue
            assert math.dist(X[a], X[b]) == pytest.approx(L, rel=0.02, abs=1e-6), (a, b)
    assert network_energy(net, X) < 1.0


def test_mitred_offset_grows_a_square_by_8h():
    sq = make_poly([(0, 0), (10, 0), (10, 10), (0, 10)])
    big, e = offset_poly(sq, 2.0)
    assert big.P == pytest.approx(sq.P + 8 * 2.0)
    assert e == pytest.approx([2.0] * 4)
    assert point_at(big, 0.0) == pytest.approx((-2.0, -2.0))
    assert POLY_MIN_RUN == 2


@pytest.fixture(scope="module")
def bb_result():
    return simulate(_bb())


def test_blanket_border_lies_flat_in_every_region(bb_result):
    m = classify_result(bb_result)
    assert m["axis_kind"] == "pca" and m["class"] == "flat"
    rep = region_shape(bb_result.network, bb_result.positions)
    assert rep["kind"] == "rows" and rep["overall"] == "flat"
    assert [s["label"] for s in rep["sides"]] == ["Top edge", "Left side", "Bottom edge", "Right side"]
    assert all(abs(s["excess"]) < 0.02 for s in rep["sides"])


def test_blanket_border_lab_json_current(bb_result):
    rec, _ = lab_record("blanket_border", _bb(), "compiled", res=bb_result)
    rec["regions"] = regions_record(bb_result)
    ref = json.loads((EXTRA / "blanket_border.lab.json").read_text(encoding="utf-8"))
    assert not lab_diff(rec, ref)


def test_region_shape_is_none_without_an_outline():
    pat = G.load(G.fixture_graph_path("flat_sc_circle"))
    res = simulate(pat, gtol_round=1e-4, gtol_final=1e-5)
    assert region_shape(res.network, res.positions) is None
    assert classify_result(res)["axis_kind"] == "rounds" or classify_result(res)["class"] == "flat"


GUIDED = {
    # declared-shape references (notation.md 3.11): n, first polygon round, first node of each corner
    # group per round — the same table app/src/core/flatness/guided.test.ts asserts for corners.ts
    "granny_square_3": (4, 1, {1: [33, 42, 51, 60], 2: [75, 88, 101, 114]}),
    # generator 2: (dc, ch 2, dc) corners in every round (issue M12)
    "granny_octagon": (8, 1, {1: [48, 55, 62, 69, 76, 83, 90, 97], 2: [109, 118, 127, 136, 145, 154, 163, 172], 3: [185, 196, 207, 218, 229, 240, 251, 262]}),
    # arc corners (a bare chain arc is the corner): Rnd 2's ch-5 arcs, then Rnd 3's (dc, ch 1, dc)
    # by continuity from them; Fig. 93's medallion: four ch-8 arcs among tying 5-dc groups
    "guided/arc_corner_square": (4, 1, {1: [25, 33, 41, 49], 2: [62, 70, 78, 86]}),
    "guided/arc_corner_medallion": (4, 3, {3: [180, 202, 224, 246]}),
}


@pytest.mark.parametrize("name", sorted(GUIDED))
def test_guided_detection_matches_typescript(name):
    from crolab.outline import detect_polygon, detect_polygon_unguided
    g = G.Graph(G.load(EXTRA / f"{name}.graph.json"))
    n, frm, groups = detect_polygon(g)
    want = GUIDED[name]
    assert (n, frm) == want[:2]
    assert {k: [ids[0] for ids in v] for k, v in groups.items()} == want[2]
    # without the declaration the detector is the old, conservative one
    g.pattern["graph"] = {k: v for k, v in g.pattern["graph"].items() if k != "shape"}
    assert detect_polygon_unguided(g) is None


def test_guided_acceptance_matches_typescript():
    # corners.ts `guidedAccepts`: at least a third of the polygon rounds by default (hand-written
    # patterns, motif generators 1-2); half for motif generator 3 and later (issue M12, `corners`);
    # 1 of 4 (guided.test.ts's negative example) never fits
    from crolab.outline import CORNER_SHARES, guided_accepts
    assert guided_accepts(1, 2) and guided_accepts(1, 3) and guided_accepts(2, 6) and guided_accepts(3, 3)
    assert not guided_accepts(1, 4) and not guided_accepts(2, 7) and not guided_accepts(0, 0)
    assert CORNER_SHARES == {"third": 3, "half": 2}
    assert guided_accepts(1, 3, "third") and not guided_accepts(1, 3, "half")
    assert guided_accepts(2, 4, "half") and not guided_accepts(2, 5, "half") and not guided_accepts(0, 0, "half")


def test_guided_threshold_per_version_matches_typescript():
    # guided.test.ts "the declared-shape threshold is a parameter": 1 of 3 rounds is an octagon at a
    # third and not at half; the references with corners in every round read the same at either share
    from crolab.outline import detect_polygon, guided_polygon
    g = G.Graph(G.load(G.FIXTURES_DIR / "extra" / "flatness" / "octagon_corners_third.graph.json"))
    assert guided_polygon(g, 8, frm=1)["info"][0] == 8
    assert guided_polygon(g, 8, frm=1, corners="half")["info"] is None
    assert detect_polygon(g)[0] == 8 and detect_polygon(g, corners="half") is None
    for name in GUIDED:
        h = G.Graph(G.load(EXTRA / f"{name}.graph.json"))
        third, half = detect_polygon(h), detect_polygon(h, corners="half")
        assert third is not None and half == third, name


def test_guided_mitred_square_sees_the_two_sc_corners():
    from crolab.outline import detect_polygon
    g = G.Graph(G.load(EXTRA / "mitred_square.graph.json"))
    n, frm, groups = detect_polygon(g)
    assert (n, frm) == (4, 1) and sorted(groups) == [1, 2, 3, 4, 5, 6]
    assert [len(ids) for ids in groups[5]] == [2, 2, 2, 2]


def _loop_rosette(loop: int) -> G.Graph:
    """A ch-6 ring; Rnd 1 *tr in ring, ch 4* x6; Rnd 2 *(dc, ch `loop`, dc) in next ch-4 sp, 3 dc in
    next tr* x6; Rnd 3 *(dc, ch 2, dc) in next ch-`loop` sp, sk next st, dc in next 3 sts, sk next
    st* x6 (graph built by hand: the shape of Beeton's picot rosette, D'Oyley No. 6)."""
    nodes, spaces, rounds = [], [], []

    def node(typ, rnd, into=()):
        nodes.append({"id": len(nodes), "type": typ, "round": rnd, "into": list(into)})
        return len(nodes) - 1

    def space(kind, rnd, chains):
        spaces.append({"id": len(spaces), "kind": kind, "round": rnd, "chains": chains})
        return len(spaces) - 1

    def rnd(k, body):
        first = len(nodes)
        body()
        rounds.append({"index": k, "label": f"Rnd {k}", "kind": "round", "first": first, "last": len(nodes) - 1})

    ring = []
    rnd(0, lambda: ring.extend(node("ch", 0) for _ in range(6)))
    space("ring", 0, ring)
    sp1, tr1, sp2, st2 = [], [], [], []

    def r1():
        for _ in range(6):
            tr1.append(node("tr", 1, [{"space": 0}]))
            sp1.append(space("chsp", 1, [node("ch", 1) for _ in range(4)]))

    def r2():
        for j in range(6):
            st2.append(node("dc", 2, [{"space": sp1[j]}]))
            sp2.append(space("chsp", 2, [node("ch", 2) for _ in range(loop)]))
            st2.append(node("dc", 2, [{"space": sp1[j]}]))
            st2.extend(node("dc", 2, [{"node": tr1[(j + 1) % 6]}]) for _ in range(3))

    def r3():
        for j in range(6):
            node("dc", 3, [{"space": sp2[j]}])
            space("chsp", 3, [node("ch", 3) for _ in range(2)])
            node("dc", 3, [{"space": sp2[j]}])
            for q in (2, 3, 4):
                node("dc", 3, [{"node": st2[5 * j + q]}])

    rnd(1, r1)
    rnd(2, r2)
    rnd(3, r3)
    return G.Graph({"graph": {"nodes": nodes, "spaces": spaces, "rounds": rounds}})


def test_rosette_of_loops_is_not_a_polygon():
    # corners.ts `loopGroups` (spec/flatness.md "Polygons", detection): a corner group round, or
    # worked into, a chain loop of LOOP_CHAINS or more is a petal, not a corner
    from crolab.outline import LOOP_CHAINS, detect_polygon_unguided
    assert LOOP_CHAINS == 7
    n, frm, groups = detect_polygon_unguided(_loop_rosette(3))
    assert (n, frm, sorted(groups)) == (6, 2, [2, 3])
    assert detect_polygon_unguided(_loop_rosette(LOOP_CHAINS - 1)) is not None
    assert detect_polygon_unguided(_loop_rosette(LOOP_CHAINS)) is None
    assert detect_polygon_unguided(_loop_rosette(11)) is None


def test_a_rows_ring_cover_goes_round_its_ring():
    """N30: a ring made mid-row beside a stitch worked into a chain space leaves its row the width of
    the band, and its cover's springs are those of the circle it goes round (app: blocked12.test.ts)."""
    from crolab.params import load_sim_config
    from crolab.network import BEND_COURSE, COURSE
    from crolab.outline import RING_PACK_MIN
    assert RING_PACK_MIN == load_sim_config()["flatness"]["pack_min"]
    net = build_network(G.load(FIXTURES_DIR / "extra" / "blocking" / "edging_ring_arches.graph.json"))
    o, g = net.outline, net.graph
    at = {v: k for k, (cover, _R, _f) in enumerate(o.rings) for v in cover}
    assert len(o.rings) == 14

    def wide(r):
        xs = [o.qx[i] for i, nd in enumerate(g.nodes) if nd["round"] == r and nd["type"] == "sc" and i not in at]
        return max(xs) - min(xs)
    assert abs(wide(1) / wide(0) - 1) < 0.05
    seen = 0
    for a, b, L, kind in zip(net.i, net.j, net.L, net.kind):
        if kind in (COURSE, BEND_COURSE) and a in at and at.get(b) == at[a]:
            assert abs(L / math.hypot(o.qx[a] - o.qx[b], o.qy[a] - o.qy[b]) - 1) < 0.03
            seen += 1
    assert seen == 17 * len(o.rings)


def test_a_border_round_corner_to_corner_tiles_is_laid_round_their_grid():
    """N23 (d): the tiles are read under the border, the border rounds lie round the grid with a corner at
    each vertex, and a border stitch's wale reaches the tile's node (app: blocked12.test.ts)."""
    from crolab.embedding import reference_embedding
    from crolab.network import WALE
    g = G.load(FIXTURES_DIR / "extra" / "blocking" / "c2c_border_5x3.graph.json")
    net = build_network(g)
    g, o, plan = net.graph, net.outline, net.c2c
    assert len(plan.tiles) == 15 and sorted(max(c[k] for c in plan.cell) + 1 for k in (0, 1)) == [3, 5]
    r0 = max(t.row for t in plan.tiles) + 1
    for r in range(r0, len(g.rounds)):
        assert o.round_kind[r] == "border"
        assert len({int(o.region_index[i]) for i, nd in enumerate(g.nodes) if nd["round"] == r and o.region[i] == 3}) == 4
    P = reference_embedding(net).P
    seen = 0
    for i, j, L, kind in zip(net.i, net.j, net.L, net.kind):
        a, b = max(i, j), min(i, j)
        if kind == WALE and g.nodes[a]["round"] == r0 and g.nodes[a]["type"] == "sc" and g.nodes[b]["round"] < r0:
            assert abs(L - math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1])) < 1e-6
            seen += 1
    assert seen > 40


def test_a_c2c_rectangle_two_tiles_wide_goes_on_its_grid():
    """N23 (e): the tile begun on its own chains lies beside the last tile of the row below."""
    from crolab.spine import c2c_plan
    cell = c2c_plan(G.Graph(G.load(FIXTURES_DIR / "extra" / "blocking" / "c2c_rect_2x4.graph.json")), 1.0, 1.0).cell
    assert sorted(max(c[k] for c in cell) for k in (0, 1)) == [1, 3]


def test_a_crosswise_frame_is_laid_closed_and_pinned_at_its_scallops():
    """N32: the wedges ease so that the last row meets the foundation; every scallop along the side is pinned
    in a stitch, never in a chain under stitches (app: blocked12.test.ts)."""
    from crolab.embedding import reference_embedding, scallop_tips, select_pins, side_scallops
    net = build_network(G.load(FIXTURES_DIR / "extra" / "blocking" / "edging_crosswise_frame_closed.graph.json"))
    g = net.graph
    emb = reference_embedding(net)
    P = emb.P
    foot = [i for i, nd in enumerate(g.nodes) if nd["round"] == 0 and nd["type"] == "ch"]
    tops = [i for i, nd in enumerate(g.nodes) if nd["round"] == len(g.rounds) - 2 and nd["type"] == "dc" and all("node" in a for a in nd["into"])]
    w = net.width[foot[0]]
    assert len(tops) == 7
    for i in tops:
        assert 0 < P[foot[0]][1] - P[i][1] < w
    tips, pins = scallop_tips(net, P), select_pins(net, emb)
    under = {c for _, loop, turn in side_scallops(net) for c in (*loop, *turn)}
    assert len(tips) == 25 and set(tips) <= set(pins.nodes) and not under & set(pins.nodes)


def test_a_polygon_goes_through_rounds_of_unlike_heights_and_is_pinned_at_its_corners():
    """N36, N37 (app: polygonRounds.test.ts): an octagon with a shell round is laid out to its last round about its
    own centre, with a pin at every corner; an undeclared star of long and short stitches is not a polygon."""
    from crolab.embedding import reference_embedding, select_pins
    from crolab.outline import even_heights
    net = build_network(G.load(FIXTURES_DIR / "extra" / "blocking" / "motif_octagon_clusters.graph.json"))
    last = len(net.graph.rounds) - 1
    assert not even_heights(net.graph, last - 1, net.height)
    assert net.outline is not None and net.outline.round_kind[2:] == ["polygon"] * 3
    emb = reference_embedding(net)
    pins = select_pins(net, emb)
    assert emb.centre == (0.0, 0.0) and pins.repeats == 8 and len(pins.nodes) == 8
    r = [math.hypot(*emb.P[i]) for i in pins.nodes]
    assert max(r) - min(r) < 1e-6


def _ref_net(name):
    return build_network(G.load(FIXTURES_DIR / "extra" / "blocking" / f"{name}.graph.json"))


def test_a_frames_rings_stand_straight_and_its_corners_are_pinned():
    """N40, N41 (app: edgePins.test.ts)."""
    from crolab.embedding import reference_embedding, select_pins
    net = _ref_net("edging_frame_rings")
    o = net.outline
    assert len(o.rings) == 20
    for cover, *_ in o.rings:
        # the sides run along x and y: a ring standing straight has no slant (leaned by 45 degrees its x and y go together)
        assert abs(np.corrcoef(o.qx[list(cover)], o.qy[list(cover)])[0, 1]) < 0.02
    pins = set(select_pins(net, reference_embedding(net)).nodes)
    assert len([i for i in o.mitre if net.graph.nodes[i]["type"] == "ch"]) == 3
    assert set(o.mitre) <= pins and net.graph.rounds[-1]["last"] in pins


def test_a_row_of_puffs_and_chains_is_as_long_as_the_row_below():
    """N42 (app: edgePins.test.ts)."""
    net = _ref_net("edging_puff_mesh")
    o = net.outline
    rows = [r for r, k in enumerate(o.round_kind) if k == "row"]
    span = [np.ptp([o.qx[i] for i, nd in enumerate(net.graph.nodes) if nd["round"] == r and o.has[i]]) for r in rows]
    assert max(b / a for a, b in zip(span, span[1:])) < 1.05


def test_a_row_narrower_than_the_row_below_is_spread_over_it():
    """N43 (app: edgePins.test.ts)."""
    net = _ref_net("edging_roll_fans")
    o, nodes = net.outline, net.graph.nodes
    row = [i for i, nd in enumerate(nodes) if nd["round"] == len(net.graph.rounds) - 1 and nd["type"] != "ch" and o.has[i]]
    assert len(row) == 37
    assert max(abs(o.qx[i] - o.qx[nodes[i]["into"][0]["node"]]) for i in row) < float(net.width[row[1]])


def test_a_row_runs_straight_over_corner_groups_and_arch_fillings():
    """N46 (app: edgePins.test.ts)."""
    net = _ref_net("edging_frame_corner_fans")
    o, nodes = net.outline, net.graph.nodes
    d = [np.hypot(o.qx[i] - o.qx[j], o.qy[i] - o.qy[j]) for i, j, k in zip(net.i, net.j, net.kind)
         if k == 0 and i < net.n_nodes and j < net.n_nodes and nodes[i]["round"] == nodes[j]["round"] >= 1 and o.has[i] and o.has[j]]
    w = float(net.width[next(i for i, nd in enumerate(nodes) if nd["type"] == "dc")])
    assert len(d) > 400 and max(d) < 4 * w   # 9.6 before


def test_no_pin_on_a_covered_rings_own_chain():
    """N47 (app: edgePins.test.ts)."""
    from crolab.embedding import reference_embedding, select_pins
    net = _ref_net("edging_ring_trim")
    ring = {c for s in net.graph.spaces if s["kind"] == "ring" and s.get("mid") for c in s["chains"]}
    assert ring and not ring & set(select_pins(net, reference_embedding(net)).nodes)


def test_a_row_of_v_stitches_is_as_long_as_the_row_below():
    """N48 (app: edgePins.test.ts)."""
    net = _ref_net("edging_v_shell")
    o = net.outline
    rows = [next(r for r, rd in enumerate(net.graph.rounds) if rd.get("label") == lab) for lab in ("Row 1", "Row 2")]
    a, b = (np.ptp([o.qx[i] for i, nd in enumerate(net.graph.nodes) if nd["round"] == r and nd["type"] != "ch" and o.has[i]]) for r in rows)
    assert 0.95 < b / a < 1.05   # 0.75 before


def test_a_crosswise_band_goes_straight_up_beside_its_end_shells():
    """N44 (app: edgePins.test.ts)."""
    net = _ref_net("edging_crosswise_end_shell")
    o, nodes = net.outline, net.graph.nodes
    w = float(net.width[next(i for i, nd in enumerate(nodes) if nd["type"] == "dc")])
    last = len(net.graph.rounds) - 1
    mid = []
    for r in range(1, last, 2):
        x = [o.qx[i] for i, nd in enumerate(nodes) if nd["round"] == r and nd["type"] != "ch" and o.has[i]]
        mid.append((min(x) + max(x)) / 2)
    assert len(mid) > 3 and np.ptp(mid[1:]) < 0.1 * w


def test_rings_under_the_next_row():
    """N52 (app: edgePins.test.ts): a row worked past a free ring lies over it; a chain arch may go round it."""
    from crolab.embedding import rings_under
    found = {}
    for name in ("edging_ring_band", "edging_ring_arches", "edging_ring_trim", "edging_clover_rings", "edging_frame_rings"):
        net = _ref_net(name)
        found[name] = (len(rings_under(net)), sum(1 for s in net.graph.spaces if s["kind"] == "ring" and s.get("mid")))
    assert found == {"edging_ring_band": (6, 6), "edging_ring_arches": (14, 14), "edging_ring_trim": (0, 10),
                     "edging_clover_rings": (0, 5), "edging_frame_rings": (0, 20)}


def test_a_strip_that_closes_into_a_frame_is_drawn_sewn():
    """N54 (app: edgePins.test.ts): the ends meet at the last corner, in the blocked view only."""
    from crolab.blocking import block_flat
    pairs = {name: len(_ref_net(name).outline.sewn) for name in ("edging_frame_scallop", "edging_frame_filet_2", "edging_crosswise_frame_closed",
                                                                "edging_crosswise_frame", "edging_v_shell")}
    assert pairs == {"edging_frame_scallop": 4, "edging_frame_filet_2": 5, "edging_crosswise_frame_closed": 7,
                     "edging_crosswise_frame": 0, "edging_v_shell": 0}
    net = _ref_net("edging_frame_scallop")
    r = block_flat(net)
    Y = r["positions"]
    assert r["sewn_ends"] and all(np.hypot(*(Y[a] - Y[b])) < 1.2 * gap for a, b, gap in net.outline.sewn)

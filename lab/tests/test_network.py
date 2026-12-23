"""Spring network on spec/examples/tiny.graph.json, hand-computed (worsted-4_5.0mm set:
sc w 6.5 h 6.175 s 1; dc h 12.35 s 0.8; ch w 4.55 s 0.35; slst w 3.25 h 1.3)."""
import math

import pytest

from crolab import SPEC_DIR
from crolab import graph as G
from crolab.network import BEND_COURSE, BEND_WALE, COURSE, SHEAR, WALE, build_network

TINY = G.load(SPEC_DIR / "examples" / "tiny.graph.json")


@pytest.fixture(scope="module", params=["spec", "metric"])
def net(request):
    return build_network(TINY, variant=request.param)


def spring(net, a, b):
    return net.pairs()[(min(a, b), max(a, b))]


def test_particles(net):
    assert net.n_nodes == 26 and net.n_particles == 27       # one virtual magic-ring particle
    assert net.space_particle == {0: 26}
    assert net.anchor_particles[17] == [8] and net.anchor_particles[18] == [8]   # ch-1 sp -> its chain
    assert net.anchor_particles[0] == [26] and net.anchor_particles[7] == [0]


def test_ring_and_wales(net):
    # magic ring: max(h_sc, 4 * 6.5 / 2pi = 4.14) = 6.175
    for i in range(4):
        L, k, t = spring(net, i, 26)
        assert t == WALE and L == pytest.approx(6.175) and k == pytest.approx(1.0)
    L, k, t = spring(net, 7, 0)                # tch top counts as dc: h_dc, k_wale * s_dc
    assert t == WALE and L == pytest.approx(12.35) and k == pytest.approx(0.8)
    L, k, t = spring(net, 4, 0)                # join slip stitch
    assert t == WALE and L == pytest.approx(1.3)
    assert spring(net, 17, 8)[2] == WALE
    if net.slack.any():   # metric: reference cell, the two sc in one ch-1 sp lean apart (two are not a fan, N18)
        assert spring(net, 17, 8)[0] == pytest.approx(spring(net, 18, 8)[0]) and spring(net, 17, 8)[0] > 6.175
    else:
        assert spring(net, 17, 8)[0] == pytest.approx(6.175)


def test_course_and_bends_spec():
    net = build_network(TINY, variant="spec")
    assert spring(net, 0, 1) == pytest.approx((6.5, 1.0, COURSE))
    assert spring(net, 3, 4) == pytest.approx((4.875, 1.0, COURSE))
    assert spring(net, 4, 5) == pytest.approx((3.9, 0.35, COURSE))
    assert spring(net, 6, 7) == pytest.approx((4.55, 0.35, COURSE))      # tch top: chain width
    assert spring(net, 0, 2) == pytest.approx((13.0, 0.05, BEND_COURSE))
    assert spring(net, 9, 0) == pytest.approx((math.hypot(12.35, 6.5), 0.12, SHEAR))
    assert spring(net, 9, 2) == pytest.approx((math.hypot(12.35, 6.5), 0.12, SHEAR))
    assert spring(net, 4, 1) == pytest.approx((math.hypot(1.3, 6.5), 0.15, SHEAR))
    assert spring(net, 15, 0) == pytest.approx((13.65, 0.05, BEND_WALE))   # slst -> tch top -> sc
    assert spring(net, 25, 8) == pytest.approx((7.475, 0.05, BEND_WALE))
    assert not net.slack.any()


def test_metric_variant_rules():
    net = build_network(TINY, variant="metric")
    # counts-as top occupies the course like a dc (N2)
    assert spring(net, 6, 7)[0] == pytest.approx((4.55 + 6.5) / 2)
    # chain-space chains: tension-only course springs (N4)
    idx = {(int(a), int(b)): q for q, (a, b) in enumerate(zip(net.i, net.j))}
    assert net.slack[idx[(7, 8)]] and net.slack[idx[(8, 9)]]
    assert not net.slack[idx[(0, 1)]]
    # slip stitches: no shear (N3); stitches into a slack loop: no shear (N4)
    assert (1, 4) not in net.pairs() or net.pairs()[(1, 4)][2] != SHEAR
    assert all(t != SHEAR for (a, b), (_, _, t) in net.pairs().items() if 17 in (a, b) and {a, b} & {10, 14})
    # dc 9 stands on sc 1: wale 12.35-ish, shear to sc 0 and sc 2 present
    assert spring(net, 9, 0)[2] == SHEAR and spring(net, 9, 2)[2] == SHEAR


def test_no_duplicates_and_positive(net):
    keys = list(zip(net.i.tolist(), net.j.tolist()))
    assert len(keys) == len(set(keys))
    assert (net.L > 0).all() and (net.k > 0).all() and (net.i < net.j).all()


def _slst_round_pattern():
    """6 sc in a magic ring, Rnd 2 inc x6 (12), Rnd 3 a sl st in each st (a closed round course
    whose total course length is 0: slip stitches contribute nothing to the course)."""
    from crolab.builders import N, S, PatternBuilder
    b = PatternBuilder("slip-stitch edge")
    b.begin("Rnd 1")
    ring = b.magic_ring()
    for _ in range(6):
        b.st("sc", S(ring))
    b.end(declared=6)
    prev = b.targets(0)
    b.begin("Rnd 2")
    for t in prev:
        b.st("sc", N(t))
        b.st("sc", N(t))
    b.end(declared=12)
    prev = b.targets(1)
    b.begin("Rnd 3")
    for t in prev:
        b.st("slst", N(t))
    b.end()
    return b.build()


@pytest.mark.parametrize("variant", ["spec", "metric"])
def test_zero_length_closed_course_is_straight(variant):
    """A closed round whose course length is 0 has no geodesic radius; its course and course-bend
    springs are straight (the TypeScript sim does the same) instead of raising KeyError."""
    pat = _slst_round_pattern()
    G.validate(pat)
    net = build_network(pat, variant=variant)
    first = pat["graph"]["rounds"][2]["first"]
    p = net.pairs()
    L, _, t = p[(first, first + 1)]
    assert t == COURSE and L == pytest.approx(3.25)          # w_slst, not shortened to a chord
    L, _, t = p[(first, first + 2)]
    assert t == BEND_COURSE and L == pytest.approx(6.5)       # two slip-stitch widths, straight


def test_turn_parity():
    """physics.md §3: a loop is met from its last chain by a round worked the other way; `turned` lasts,
    `reversed` (crab stitch) is for its own round, and pieces are not compared (P1 audit E3)."""
    R = [{}, {"turned": True}, {}, {"reversed": True}, {}, {"turned": True}, {"piece": 1, "turned": True}]
    f = G.turn_parity(R)
    assert [f(0, r) for r in range(1, 6)] == [True, True, False, True, False]
    assert f(3, 4) and not f(1, 2) and not f(2, 1) and not f(5, 6)


def test_turned_rows_hang_uncrossed():
    """The legs of a turned row in one chain loop go from its last chain back to its first."""
    pat = G.load(SPEC_DIR / "fixtures" / "extra" / "n10" / "foundation_loops.graph.json")
    net = build_network(pat)
    g = pat["graph"]
    seen = 0
    for s in g["spaces"]:
        if s["kind"] != "chsp":
            continue
        for r, R in enumerate(g["rounds"]):
            v = [net.anchor_particles[n["id"]][0] for n in g["nodes"] if n["round"] == r and r > s["round"] and R["turned"]
                 and n["type"] not in ("ch", "slst") and any(a.get("space") == s["id"] for a in n["into"])]
            if len(set(v)) > 1:
                seen += 1
                assert v == sorted(v, reverse=True)
    assert seen > 1
    L = max(net.L[q] / max(net.height[net.i[q]], net.height[net.j[q]]) for q in range(net.m) if net.kind[q] == WALE)
    assert L < 6


def test_step_up_into_a_round():
    """N31: from the join to the foot of the next round's first node, then up its height."""
    pat = G.load(SPEC_DIR / "fixtures" / "chain_space_motif.graph.json")
    net = build_network(pat)
    nodes = pat["graph"]["nodes"]
    seen = 0
    for i in range(1, len(nodes)):
        if nodes[i]["round"] == nodes[i - 1]["round"] or nodes[i]["type"] != "slst" or nodes[i - 1]["type"] != "slst":
            continue
        L, _ = next((net.L[q], q) for q in range(net.m) if net.kind[q] == 0 and {net.i[q], net.j[q]} == {i - 1, i})
        assert L > 1.25 * 0.5 * (net.width[i - 1] + net.width[i])   # it was one mean width
        seen += 1
    assert seen == 2


def test_the_yarn_climbs_between_stitches_of_unlike_height():
    """N45 (app: climb.test.ts): between a sc and the roll beside it at most the way from top
    to top (two rolls in one stitch lean a little), and stitches of equal height keep their mean width."""
    from crolab import FIXTURES_DIR
    net = build_network(G.load(FIXTURES_DIR / "extra" / "blocking" / "edging_roll_fans.graph.json"))
    g = net.graph
    last = len(g.rounds) - 1
    climbs = level = 0
    for q in range(net.m):
        a, b = sorted((int(net.i[q]), int(net.j[q])))
        if net.kind[q] != 0 or b >= net.n_nodes or g.nodes[a]["round"] != last or g.nodes[b]["round"] != last or not (g.counts_as_stitch(a) and g.counts_as_stitch(b)):
            continue
        w, dh = 0.5 * (net.width[a] + net.width[b]), abs(net.height[a] - net.height[b])
        if dh > 0:
            assert w < net.L[q] <= math.hypot(w, dh) + 1e-9
            climbs += 1
        else:
            assert abs(net.L[q] - w) < 1e-9
            level += 1
    assert climbs == 24 and level == 12


def test_step_into_a_loop_hangs_free():
    """N34: into a chain loop the yarn only pulls, at the length of the way there over the fabric and up; the
    slip stitch that starts the round there takes no share of the loop."""
    pat = G.load(SPEC_DIR / "fixtures" / "chain_space_motif.graph.json")
    net = build_network(pat)
    nodes, spaces = pat["graph"]["nodes"], pat["graph"]["spaces"]
    loop = {c for s in spaces if s["kind"] == "chsp" for c in s["chains"]}
    seen = shared = 0
    for i in range(1, len(nodes)):
        if nodes[i]["round"] == nodes[i - 1]["round"] or nodes[i]["type"] != "slst" or net.anchor_particles[i][0] not in loop:
            continue
        q = next(q for q in range(net.m) if net.kind[q] == 0 and {int(net.i[q]), int(net.j[q])} == {i - 1, i})
        assert net.slack[q]
        assert net.L[q] >= net.height[i] + 0.5 * (net.width[net.anchor_particles[i - 1][0]] + net.width[net.anchor_particles[i][0]]) - 1e-9
        seen += 1
        j = i + 1
        while nodes[j].get("role") == "tch" and not nodes[j].get("countsAs"):
            j += 1
        if nodes[j]["into"] == nodes[i]["into"]:
            assert net.anchor_particles[i] == net.anchor_particles[j]
            shared += 1
    assert seen == 2 and shared >= 1


def test_stitches_worked_into_the_chains_of_a_loop_shear():
    """N33: a loop's chain that a stitch is worked into itself is a base like a stitch's top."""
    pat = G.load(SPEC_DIR / "fixtures" / "extra" / "flatness" / "ridged_square.graph.json")
    net = build_network(pat)
    assert net.borne.any()
    sh = [(int(net.i[q]), int(net.j[q])) for q in range(net.m) if net.kind[q] == SHEAR]
    loop = {c for s in pat["graph"]["spaces"] if s["kind"] == "chsp" for c in s["chains"]}
    onto = {x for p in sh for x in p if x in loop and net.borne[x]}
    assert onto                                           # stitches shear onto borne chains (none did)
    assert build_network(pat, variant="spec").borne.any() == 0


def test_the_climb_and_the_spread_act_in_rows_only():
    """N43, N45 (app: climb.test.ts): the same pattern built as a piece of a project, or with a round in it, keeps the mean widths."""
    import copy
    import numpy as np
    from crolab import FIXTURES_DIR
    pattern = G.load(FIXTURES_DIR / "extra" / "blocking" / "edging_roll_fans.graph.json")
    rows, piece = build_network(pattern), build_network(pattern, piece=True)
    assert not np.allclose(rows.L, piece.L) and not np.allclose(rows.outline.qx, piece.outline.qx, equal_nan=True)
    rounds = copy.deepcopy(pattern)
    rounds["graph"]["rounds"][-1]["kind"] = "round"
    net = build_network(rounds)
    last, w = len(net.graph.rounds) - 1, net.width
    for q in range(net.m):
        a, b = sorted((int(net.i[q]), int(net.j[q])))
        if net.kind[q] == 0 and b < net.n_nodes and net.graph.nodes[a]["round"] == last == net.graph.nodes[b]["round"] and net.height[a] != net.height[b]:
            assert net.L[q] <= 0.5 * (w[a] + w[b]) + 1e-9

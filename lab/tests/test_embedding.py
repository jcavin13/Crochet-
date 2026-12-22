"""Reference embedding, pin selection and the blocking verdict (spec/physics.md §7)."""
import json
import math

import numpy as np
import pytest

from crolab import graph as G
from crolab.blocking import block_flat
from crolab.blocking_refs import BLOCKING_DIR, diff, record, sources
from crolab.embedding import embedding_issues, reference_embedding, select_pins
from crolab.network import build_network

SRC = dict(sources())


@pytest.mark.parametrize("name", sorted(SRC))
def test_reference_record_is_current(name):
    """The committed record (which the app's blocking.test.ts reads) matches a fresh one: embedding
    within 1e-6, the same pins, fold-free check and verdict (relaxed numbers are not compared)."""
    path = BLOCKING_DIR / f"{name}.blocking.json"
    assert path.exists(), f"run python -m crolab.blocking_refs ({path})"
    assert diff(json.loads(path.read_text()), record(name, G.load(SRC[name]))) == []


def test_vintage_references():
    assert sorted(n for n in SRC if n.startswith("vintage_")) == [
        "vintage_cone_star_7", "vintage_kerzman_8", "vintage_loop_rose_5", "vintage_mat_leaves_8", "vintage_petal_rosette_6",
        "vintage_rosette_8", "vintage_star_16", "vintage_star_petals_8"]


@pytest.mark.parametrize("name", sorted(G.iter_fixture_names()))
def test_fixture_embedding_is_fold_free(name):
    net = build_network(G.load(G.fixture_graph_path(name)))
    assert embedding_issues(net, reference_embedding(net)) == []


@pytest.mark.parametrize("name,want", [
    ("flat_sc_circle", "blocks flat"), ("flat_dc_circle", "blocks flat"), ("simple_doily", "blocks flat"),
    ("chain_space_motif", "blocks flat"), ("hyperbolic_plane", "will not block flat"), ("sc_cone", "will not block flat"),
    ("sc_sphere", "will not block flat"),
])
def test_fixture_verdicts(name, want):
    assert block_flat(build_network(G.load(G.fixture_graph_path(name))))["verdict"] == want


@pytest.mark.parametrize("name", ["vintage_kerzman_8", "vintage_rosette_8", "vintage_star_16", "vintage_loop_rose_5",
                                  "vintage_star_petals_8", "vintage_cone_star_7", "vintage_mat_leaves_8"])
def test_vintage_doilies_block(name):
    """Real doilies that were made and blocked flat in 1870-1915."""
    res = block_flat(build_network(G.load(SRC[name])))
    assert res["verdict"] != "will not block flat", res["message"]


def test_symmetric_points_and_pins_held():
    net = build_network(G.load(SRC["vintage_rosette_8"]))
    emb = reference_embedding(net)
    pins = select_pins(net, emb)
    assert pins.repeats == 8 and pins.symmetric
    a = [math.atan2(y - emb.centre[1], x - emb.centre[0]) for x, y in pins.targets[:8]]
    for q in range(1, 8):
        d = (a[q] - a[0]) % (2 * math.pi)
        assert abs(d - round(d / (math.pi / 4)) * math.pi / 4) < 1e-9
    res = block_flat(net)
    Y = res["positions"]
    assert np.allclose(Y[res["pin_nodes"]], res["pin_targets"], atol=1e-9)


def test_partial_piece_pins_its_last_round():
    net = build_network(G.load(G.fixture_graph_path("simple_doily")))
    res = block_flat(net, upto_round=2)
    g = net.graph
    assert all(g.nodes[i]["round"] == 2 for i in res["pin_nodes"])


def test_layered_tiers_and_pins():
    """E2L (physics.md §7.1-7.2): a round worked behind starts a tier, stands on what it is worked
    into, and the outermost tier is pinned at its points (its valleys lie under the tier in front)."""
    from crolab.embedding import front_reach, pin_round, round_layers
    net = build_network(G.load(SRC["vintage_star_petals_8"]))
    behind, layer = round_layers(net.graph)
    assert [r for r, b in enumerate(behind) if b] == [2, 4, 6, 8]
    assert layer == [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]
    emb = reference_embedding(net)
    assert embedding_issues(net, emb) == []
    assert pin_round(net, emb) == 9
    pins = select_pins(net, emb)
    assert pins.repeats == 8 and not pins.valleys and front_reach(net, emb) > 0
    # each behind round stands on its anchors: inside the petals of the round before it
    g = net.graph
    rad = lambda r: float(np.mean([math.hypot(*emb.P[i]) for i in g.round_nodes(r) if g.counts_as_stitch(i)]))
    for r in (2, 4, 6, 8):
        assert rad(r) < rad(r - 1)
    # a piece without behind rounds is one tier
    assert set(round_layers(build_network(G.load(SRC["vintage_rosette_8"])).graph)[1]) == {0}


def test_leaves_second_side_mirrors_first():
    """E4b (physics.md §7.1): stitches up the other side of a leaf's chain stand on the far side of its
    midrib from the stitches down its return stitches; the edge is pinned by the seven points."""
    net = build_network(G.load(SRC["vintage_cone_star_7"]))
    g = net.graph
    emb = reference_embedding(net)
    assert embedding_issues(net, emb) == []
    P = emb.P

    def side(sp, i):
        o, q = P[sp.base], P[sp.stem[-1]]
        u = q - o
        return float((u[0] * (P[i, 1] - o[1]) - u[1] * (P[i, 0] - o[0])) / math.hypot(*u))
    checked = 0
    for sp in net.spines:
        stem, ret = set(sp.stem), set(sp.ret)
        for nd in g.nodes:
            if nd["round"] <= g.nodes[sp.stem[0]]["round"] or not nd["into"] or "node" not in nd["into"][0]:
                continue
            a = nd["into"][0]
            if a.get("part") == "base" and a["node"] in stem:
                assert side(sp, nd["id"]) < -1
                checked += 1
            elif a["node"] in ret:
                assert side(sp, nd["id"]) > 1
                checked += 1
    assert checked == 7 * 4
    pins = select_pins(net, emb)
    assert pins.repeats == 7


def test_leaf_round_standing_deep_is_behind():
    """A round of leaves worked into round r - 3 (its return stitches on its own chains left out of the
    test) starts a tier: the mat's second tier of leaves (Rnd 5)."""
    from crolab.embedding import round_layers
    behind, _ = round_layers(build_network(G.load(SRC["vintage_mat_leaves_8"])).graph)
    assert [r for r, b in enumerate(behind) if b] == [4]


def test_rows_without_outline_are_drawn_e5():
    """physics.md 7.1 E5: corner-to-corner (rows, no foundation line) is drawn by its rest lengths,
    every node placed; block_flat then pins and blocks it from real positions."""
    import math as _m
    from pathlib import Path as _P
    from crolab import graph as _G
    from crolab.blocking import block_flat as _bf
    from crolab.embedding import reference_embedding as _re
    from crolab.network import build_network as _bn
    net = _bn(_G.load(_P(__file__).resolve().parents[2] / "spec/fixtures/extra/blanket2/c2c_square_5.graph.json"))
    emb = _re(net)
    assert emb.kind == "outline"
    assert all(_m.isfinite(float(x)) for x in emb.P[: net.n_nodes, 0])
    r = _bf(net)
    assert len(r["pin_nodes"]) >= 3 and r["verdict"] == "blocks flat"


def test_an_oval_is_pinned_round_its_edge_only():
    """Audit P2 (2026-12-22), B5: a sector narrower than a stitch misses the edge of a long piece and
    finds an inner stitch; those are no boundary nodes (`seen_from_outside`)."""
    from crolab.embedding import boundary_nodes, seen_from_outside
    pat = G.load(BLOCKING_DIR / "oval_mat.graph.json")
    net = build_network(pat)
    emb = reference_embedding(net)
    nodes, last = net.graph.nodes, len(net.graph.rounds) - 1
    pins = select_pins(net, emb)
    assert len(pins.nodes) >= 12
    assert [i for i in pins.nodes if nodes[i]["round"] != last] == []
    edge = boundary_nodes(net, emb)
    inner = [i for i in range(net.n_nodes) if nodes[i]["round"] == 2]
    assert seen_from_outside(net, emb.P, inner + edge) == edge


def test_loop_edge_pins():
    """N35: a smooth edge over chain loops is pinned at like stitches of its repeat (TypeScript loopEdgePins)."""
    from types import SimpleNamespace

    from crolab.embedding import loop_edge_pins

    def edge(repeat: str, times: int):
        """Stitch 100 + k on base k; repeat: 'n' a base that is a stitch, 'c' a loop's chain."""
        row = repeat * times
        nodes = [{"type": "sc"} for _ in range(100 + len(row))]
        return SimpleNamespace(graph=SimpleNamespace(nodes=nodes, counts_as_stitch=lambda i: True), n_nodes=len(nodes),
                               borne=[c == "c" for c in row] + [False] * (len(nodes) - len(row)),
                               anchor_particles=[[]] * 100 + [[k] for k in range(len(row))]), [100 + k for k in range(len(row))]
    net, seq = edge("ncccc", 20)                     # 20 loops, 100 stitches
    assert loop_edge_pins(net, seq, 17) == seq[::5]
    assert loop_edge_pins(net, seq, 10) == seq[::10]
    assert loop_edge_pins(net, seq, 40) == []          # 20 are too few
    net, seq = edge("cccnc", 20)
    assert loop_edge_pins(net, seq, 17) == seq[3::5]
    net, seq = edge("nnccc", 20)                     # no stitch with the same edge to either side stands on a stitch
    assert loop_edge_pins(net, seq, 17) == []
    net, seq = edge("n", 100)
    assert loop_edge_pins(net, seq, 17) == []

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
        "vintage_kerzman_8", "vintage_loop_rose_5", "vintage_petal_rosette_6", "vintage_rosette_8", "vintage_star_16",
        "vintage_star_petals_8"]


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
                                  "vintage_star_petals_8"])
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

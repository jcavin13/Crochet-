"""Reverse sc (crab stitch) and corner-to-corner tiles (notation.md 3.14): the examples in
spec/fixtures/extra/blanket2/ load (schema incl. `rsc` and round `reversed`), build a spring network,
and estimate yarn with rsc at 1.3 x sc (a guess, not measured); the lab builder for a crab-edged
circle is the same graph the app compiles."""
import math

import numpy as np
import pytest

from crolab import SPEC_DIR
from crolab import builders as B
from crolab import graph as G
from crolab import yarn as Y
from crolab.graph import Graph
from crolab.network import build_network

DIR = SPEC_DIR / "fixtures" / "extra" / "blanket2"
NAMES = sorted(p.stem.replace(".graph", "") for p in DIR.glob("*.graph.json"))
WORSTED = Y.param_set("worsted-4_5.0mm")


def test_examples_present():
    assert NAMES == ["c2c_square_5", "crab_edged_square"]


@pytest.mark.parametrize("name", NAMES)
@pytest.mark.parametrize("variant", ["metric", "spec"])
def test_example_builds_a_network(name, variant):
    p = G.load(DIR / f"{name}.graph.json")
    net = build_network(p, variant=variant)
    assert len(net.i) > 0 and np.isfinite(net.L).all() and (net.L >= 0).all()


def test_crab_round_is_reversed_not_turned():
    p = G.load(DIR / "crab_edged_square.graph.json")
    R = p["graph"]["rounds"][-1]
    assert R["reversed"] is True and R["turned"] is False
    assert Graph(p).stitch_count(len(p["graph"]["rounds"]) - 1) == 56


def test_c2c_tiles():
    p = G.load(DIR / "c2c_square_5.graph.json")
    g = p["graph"]
    tiles = [sum(1 for s in g["spaces"] if s["round"] == r["index"]) for r in g["rounds"]]
    assert tiles == [1, 2, 3, 4, 5, 4, 3, 2, 1]
    for s in g["spaces"]:
        ch = [g["nodes"][c] for c in s["chains"]]
        assert all(n["role"] == "tch" for n in ch) and ch[-1]["countsAs"] == "dc"


def test_rsc_yarn_is_1_3_sc():
    y = Y.resolve_yarn(WORSTED)
    sc = Y.node_length_mm({"type": "sc", "into": [{"node": 0}]}, WORSTED, y)
    rsc = Y.node_length_mm({"type": "rsc", "into": [{"node": 0}]}, WORSTED, y)
    assert rsc / sc == pytest.approx(1.3, abs=1e-12)
    e = Y.estimate(G.load(DIR / "crab_edged_square.graph.json"), WORSTED)
    assert e["net_m"] > 0 and math.isfinite(e["total_m"])


def test_crab_builder_matches_compiled_shape():
    p = B.crab_edged_sc_circle((6, 12, 18))
    G.validate(p)
    g = p["graph"]
    last = g["rounds"][-1]
    assert last["reversed"] is True and last["turned"] is False and last["joined"] is True
    assert list(last) == ["index", "label", "kind", "joined", "turned", "reversed", "first", "last", "stitchCount", "declaredCount"]
    rsc = [n for n in g["nodes"] if n["type"] == "rsc"]
    prev = [n["id"] for n in g["nodes"] if n["round"] == last["index"] - 1 and n["type"] == "sc"]
    assert [n["into"][0]["node"] for n in rsc] == prev[::-1]
    assert g["nodes"][last["last"]] == {"id": last["last"], "type": "slst", "round": last["index"], "into": [{"node": rsc[0]["id"]}]}
    build_network(p)

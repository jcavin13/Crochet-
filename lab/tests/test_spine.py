"""Spines (SPEC_NOTES N5/P7): chains with stitches worked back along them are stiff doubled cords.
They only exist in hook-addressed chains, which no canonical fixture has — so the fixtures'
networks are untouched — and the snowflake reference (spec/fixtures/extra/snowflake_fern) pins the
rules against the TypeScript sim through its .network.json (test_export_network)."""
import math

import numpy as np
import pytest

from crolab import FIXTURES_DIR
from crolab import graph as G
from crolab.blocking import align_pins, block
from crolab.network import build_network
from crolab.sim import simulate

FERN = FIXTURES_DIR / "extra" / "snowflake_fern.graph.json"


@pytest.fixture(scope="module")
def fern():
    return G.load(FERN)


@pytest.fixture(scope="module")
def fern_sim(fern):
    return simulate(fern, gtol_round=1e-5, gtol_final=1e-6, snapshots=False)


@pytest.mark.parametrize("name", list(G.iter_fixture_names()))
def test_fixtures_have_no_spines(name):
    assert build_network(G.load(G.fixture_graph_path(name))).spines == []


def test_fern_spines(fern):
    net = build_network(fern)
    assert len(net.spines) == 6
    for sp in net.spines:
        assert len(sp.stem) == 13 and len(sp.tip) == 3 and len(sp.picots) == 6
        s = [sp.pos[c][0] for c in sp.stem]
        assert all(b > a for a, b in zip(s, s[1:]))               # the stem runs straight out
        assert max(sp.pos[v][0] for v in sp.tip) > s[-1]           # the tip loop beyond it
        # every spring inside a spine has its layout length (no frustration)
        pairs = net.pairs()
        for (a, b), (L, k, t) in pairs.items():
            if a in sp.pos and b in sp.pos:
                pa, pb = sp.pos[a], sp.pos[b]
                assert L == pytest.approx(math.hypot(pa[0] - pb[0], pa[1] - pb[1]), abs=1e-9)


def test_spine_stays_straight_in_the_relaxed_sim(fern, fern_sim):
    X = fern_sim.positions
    for sp in fern_sim.network.spines:
        a, b = sp.stem[0], sp.stem[-1]
        rest = sp.pos[b][0] - sp.pos[a][0]
        assert np.linalg.norm(X[b] - X[a]) >= 0.85 * rest


def test_block_with_pins(fern_sim):
    net = fern_sim.network
    X = fern_sim.positions
    c = X[: net.n_nodes].mean(0)
    pins = []
    R0 = float(np.mean([np.linalg.norm((X[sp.base] - c)[:2]) for sp in net.spines]))
    for k, sp in enumerate(net.spines):
        tip = sp.tip[len(sp.tip) // 2]
        R = R0 + 1.05 * sp.pos[tip][0]
        th = 2 * math.pi * k / 6
        pins.append((tip, R * math.sin(th), -R * math.cos(th)))
    b = block(fern_sim, pins=pins, gtol=1e-6)
    P = b["plane_coords"]
    al = align_pins(pins, {nd: P[nd] for nd, _, _ in pins})
    for nd, x, y in al:
        assert P[nd] == pytest.approx([x, y], abs=1e-9)
    radii = [math.hypot(x - np.mean([q[1] for q in al]), y - np.mean([q[2] for q in al])) for _, x, y in al]
    assert max(radii) - min(radii) < 1e-6 * max(radii) + 1e-6
    assert set(b["pin_stretch"]) == {"spines", "chains", "body"}
    assert b["pin_stretch"]["spines"] < 0.15


def test_align_pins_handles_rotation_and_mirror():
    pts = [(i, math.cos(2 * math.pi * i / 5) * 10, math.sin(2 * math.pi * i / 5) * 10 + (i == 0)) for i in range(5)]
    # current positions: mirrored and rotated by 30 deg, shifted
    co, si = math.cos(0.5), math.sin(0.5)
    cur = {i: np.array([co * x + si * y + 3, si * x - co * y - 1]) for i, x, y in pts}
    for nd, x, y in align_pins(pts, cur):
        assert [x, y] == pytest.approx(list(cur[nd]), abs=1e-9)


# ---- N17: leaves (spines worked on both sides) -------------------------------------------------
from crolab.spine import find_leaves  # noqa: E402

LEAVES = FIXTURES_DIR / "extra" / "earlier" / "pointed_leaves.graph.json"


def test_leaf_rest_lengths_pointed_leaves():
    net = build_network(G.load(LEAVES))
    g = net.graph
    leaves, legs = find_leaves(g, net.spines, net.width, net.height)
    assert len(leaves) == 6
    pairs = net.pairs()
    for lf in leaves:
        sp = net.spines[lf.spine]
        assert lf.pos[sp.base] == (0.0, 0.0)
        # the leaf takes no room on its round's circle (N1 course contribution 0)
        assert all(net.course.c[v] == 0 for v in sp.pos)
        # second side: stitches on the other side of the stem chains at (s, -h); the three sc in the
        # tip chain fanned round it at distance h, on distinct points
        tip = [x for x in lf.stitches if any(a.get("part") == "base" and a["node"] in sp.tip for a in g.nodes[x]["into"])]
        assert len(tip) == 3
        c = sp.tip[0]
        for x in tip:
            d = math.hypot(lf.pos[x][0] - sp.pos[c][0], lf.pos[x][1] - sp.pos[c][1])
            assert d == pytest.approx(net.height[x], abs=1e-12)
        assert len({lf.pos[x] for x in tip}) == 3
        for x in lf.stitches:
            (a,) = g.nodes[x]["into"]
            if a.get("part") == "base" and a["node"] in sp.stem:
                assert lf.pos[x] == pytest.approx((sp.pos[a["node"]][0], -net.height[x]), abs=1e-12)
            # every wale into a leaf is the stitch height
            L, _, kind = pairs[(min(x, a["node"]), max(x, a["node"]))]
            assert kind == 1 and L == pytest.approx(net.height[x], abs=1e-12)
    assert set(legs) >= {x for lf in leaves for x in lf.stitches}


@pytest.mark.parametrize("path", [FERN, FIXTURES_DIR / "extra" / "earlier" / "branched_snowflake.graph.json"]
                         + [G.fixture_graph_path(n) for n in G.iter_fixture_names()])
def test_no_leaves_without_a_second_side(path):
    """Spines no later round works into on their other side are not leaves: N17 leaves them alone."""
    net = build_network(G.load(path))
    assert find_leaves(net.graph, net.spines, net.width, net.height) == ([], {})

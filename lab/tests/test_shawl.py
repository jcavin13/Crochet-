"""Shawls in turned rows (physics.md §7.9): the lab's copy reads, draws, pins and judges them as the app does.

The numbers against TypeScript are in `spec/fixtures/extra/blocking/shawl_*.blocking.json` (test_embedding.py checks they are current,
the app's blocking.test.ts that it comes to the same)."""
import numpy as np
import pytest

from crolab import graph as G
from crolab.blocking import block_flat
from crolab.blocking_refs import BLOCKING_DIR
from crolab.network import build_network
from crolab.shawl import row_fit

KINDS = {"shawl_triangle": "triangle", "shawl_triangle_net": "triangle", "shawl_half_circle": "half circle", "shawl_crescent": "crescent",
         "shawl_too_full": "triangle"}


def load(name):
    return build_network(G.load(BLOCKING_DIR / f"{name}.graph.json"))


@pytest.mark.parametrize("name", sorted(KINDS))
def test_shape_edge_and_wings(name):
    net = load(name)
    s = net.shawl
    assert s is not None and s.kind == KINDS[name]
    ends = np.array(s.ends)
    left, right = np.stack([s.qx[ends[:, 0]], s.qy[ends[:, 0]]]), np.stack([s.qx[ends[:, 1]], s.qy[ends[:, 1]]])
    assert np.allclose(left[0], -right[0], atol=1e-6) and np.allclose(left[1], right[1], atol=1e-6)
    assert np.all(np.diff(right[0]) > 0)
    if s.kind != "crescent":
        assert np.allclose(left[1], 0, atol=1e-6)


def test_no_other_reference_is_a_shawl():
    names = [p.name[: -len(".graph.json")] for p in sorted(BLOCKING_DIR.glob("*.graph.json"))]
    assert {n for n in names if getattr(load(n), "shawl", None) is not None} == set(KINDS)


def test_too_full_rows_ruffle():
    net = load("shawl_too_full")
    assert min(row_fit(net.shawl)) < 0.8
    r = block_flat(net)
    assert (r["verdict"], r["reason"]) == ("will not block flat", "ruffle")
    assert "more stitches than room" in r["message"]

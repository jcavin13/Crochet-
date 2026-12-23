"""N50 (app: rowFullness.test.ts): a row with more stitches than it can lay down on the row below."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from crolab.blocking import block_flat, row_fullness
from crolab.embedding import reference_embedding
from test_outline import _ref_net

DIR = Path(__file__).resolve().parents[2] / "spec/fixtures/extra/blocking"


def test_a_last_row_of_twice_the_stitches_will_not_block_flat():
    net = _ref_net("rows_full_last")
    P = reference_embedding(net).P
    full = row_fullness(net, P, np.ones(net.n_particles, bool))
    assert [r for r, _ in full] == [6]
    r = block_flat(net)
    assert (r["verdict"], r["reason"]) == ("will not block flat", "ruffle")
    assert "too full for the row it is worked into" in r["message"]


def test_no_row_of_the_other_references_is_full():
    for f in sorted(DIR.glob("*.graph.json")):
        name = f.name[: -len(".graph.json")]
        if name == "rows_full_last" or not any(r.get("kind") == "row" for r in json.loads(f.read_text()).get("rounds", [])):
            continue
        net = _ref_net(name)
        P = reference_embedding(net).P
        assert max([0.0, *(v for _, v in row_fullness(net, P, ~np.isnan(P[:, 0])))]) < 0.1, name

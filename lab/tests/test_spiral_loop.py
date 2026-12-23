"""N51 (app: spiralLoop.test.ts): the last loop of a spiral round is drawn as the round's other loops are."""
from __future__ import annotations

import numpy as np

from crolab.embedding import reference_embedding
from test_outline import _ref_net


def test_the_last_loop_of_a_spiral_round_is_as_far_out_as_the_others():
    net = _ref_net("vintage_rosette_8")
    P = reference_embedding(net).P
    r = np.hypot(P[:, 0], P[:, 1])
    for rnd in (7, 10):
        far = [max(r[c] for c in sp["chains"]) for sp in net.graph.spaces
               if sp["kind"] == "chsp" and sp["round"] == rnd and len(sp["chains"]) > 3]
        assert len(far) == 8 and max(far) / min(far) < 1.04

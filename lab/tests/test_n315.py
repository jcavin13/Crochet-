"""Notation 3.15 in the lab network (mirror of app/src/core/sim/network.ts and outline.ts, round 8b)."""
import json
from pathlib import Path

from crolab.network import build_network, knot_length, roll_height

N8 = Path(__file__).resolve().parents[2] / "spec" / "fixtures" / "extra" / "n8"


def _net(name):
    return build_network(json.loads((N8 / f"{name}.graph.json").read_text()))


def test_knots_are_slack_loops_of_their_length():
    net = _net("knot_lattice")
    knots = [i for i, nd in enumerate(net.graph.nodes) if nd.get("tag") == "knot"]
    assert len(knots) == 18
    for q in range(len(net.i)):
        a, b = int(net.i[q]), int(net.j[q])
        if net.kind[q] == 0 and (a in knots or b in knots):
            assert net.slack[q] == 1


def test_roll_height_and_drop_join():
    net = _net("roll_wheel")
    for i, nd in enumerate(net.graph.nodes):
        if nd.get("tag") == "roll":
            assert abs(net.height[i] - roll_height(net.params, nd)) < 1e-12
    assert abs(roll_height(net.params, {"wraps": 8}) - net.params.height("tr")) < 1e-9
    assert knot_length({}) == 9.0
    d = _net("drop_petals")
    for i, nd in enumerate(d.graph.nodes):
        if nd.get("tag") == "drop":
            assert d.height[i] == 0.0


def test_short_rows_step_and_side_rows_stand_outside():
    net = _net("short_row_wedge")
    o, g = net.outline, net.graph
    R6 = g.rounds[5]
    ys = [o.qy[R6["first"] + 1 + k] for k in range(12)]
    assert abs((ys[5] - ys[0]) - 2 * net.height[R6["first"] + 1]) < 1e-6
    s = _net("side_edge")
    o, g = s.outline, s.graph
    R5 = g.rounds[4]
    body = [o.qx[i] for i in range(R5["first"]) if o.has[i]]
    side = [i for i in range(R5["first"], R5["last"] + 1) if g.nodes[i]["type"] == "sc"]
    assert len(side) == 8
    assert all(o.qx[i] > max(body) for i in side) or all(o.qx[i] < min(body) for i in side)

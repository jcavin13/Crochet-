"""Notation 3.15 in the lab network (mirror of app/src/core/sim/network.ts and outline.ts, round 8b)."""
import json
import math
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


def test_drop_petals_network_matches_the_app_spring_for_spring():
    # the fingerprint app/src/core/sim/blocked9.test.ts takes of the app network (round 9)
    net = build_network(json.loads((N8 / "drop_petals.graph.json").read_text()))
    m = len(net.i)
    s = float(net.L.sum())
    k = int(net.slack.sum())
    w = sum((int(net.i[q]) + 1) * (int(net.j[q]) + 1) * (int(net.kind[q]) + 1) * float(net.L[q]) * (2 if net.slack[q] else 1) for q in range(m))
    assert m == 388 and k == 69
    # (audit 2026-12-08) the six drop-join wale springs keep MIN_REST*w_ch instead of 0; same numbers as the app test
    assert abs(s - 3320.888945) < 1e-5
    assert abs(w / 39506218.11515531 - 1) < 1e-10


# ---- round 9 (mirror of app/src/core/sim/blocked9.test.ts) --------------------------------------
# tests/data/graduated_points.graph.json and star_16.graph.json are compiled by the app: the graduated
# points of the P6 preset (Beeton No. 280) and data/corpus/vintage-beeton-doyley-star-16.cro

DATA = Path(__file__).parent / "data"


def test_round_opening_with_its_repeats_slip_stitch_keeps_its_repeats():
    from crolab.embedding import reference_embedding, repeat_structure
    net = build_network(json.loads((DATA / "graduated_points.graph.json").read_text()))
    seq, n = repeat_structure(net, reference_embedding(net))
    assert n == 11 and len(seq) == 110


def test_loop_filled_along_its_chain_packs_onto_it():
    net = build_network(json.loads((DATA / "star_16.graph.json").read_text()))
    g = net.graph
    r9 = g.round_nodes(8)
    sc, ch = net.params.width("sc"), net.params.width("ch")
    # room along the tops: the chain widened by a stitch height on Rnd 8's circle (6 sc, 6 ch-15 at rest)
    room = 15 * ch * (1 + 2 * math.pi * net.params.height("sc") / (6 * sc + 90 * ch))
    assert room < 15 * sc
    k = 0
    for q in range(len(net.i)):
        a, b = int(net.i[q]), int(net.j[q])
        if net.kind[q] != 0 or a not in r9 or b not in r9:
            continue
        ia, ib = g.nodes[a]["into"], g.nodes[b]["into"]
        if ia and ib and "space" in ia[0] and "space" in ib[0] and ia[0]["space"] == ib[0]["space"]:
            assert abs(net.L[q] - room / 15) < 0.01 * sc
            k += 1
    assert k == 6 * 14


def test_mitred_frame_is_laid_as_its_rectangle():
    # tests/data/frame_crab.graph.json: the edging designer's frame-crab preset (a strip mitred round a
    # rectangle, ends sewn), compiled by the app
    net = build_network(json.loads((DATA / "frame_crab.graph.json").read_text()))
    o, g = net.outline, net.graph
    r0 = g.rounds[0]
    dirs = set()
    for i in range(r0["first"], r0["last"]):
        if not (o.has[i] and o.has[i + 1]):
            continue
        dx, dy = o.qx[i + 1] - o.qx[i], o.qy[i + 1] - o.qy[i]
        if abs(dx) + abs(dy) > 1e-9:
            dirs.add(("E" if dx > 0 else "W") if abs(dx) > abs(dy) else ("N" if dy > 0 else "S"))
    assert dirs == {"E", "N", "S", "W"}

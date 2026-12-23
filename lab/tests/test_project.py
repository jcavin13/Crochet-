"""Multi-piece patterns (spec/project.md; SPEC_NOTES N11-N16, P10-P11): the network rules on every
project reference, the shape report, and the lab records (`spec/fixtures/extra/projects/`)."""
import json
import math
from pathlib import Path

import numpy as np
import pytest

from crolab import FIXTURES_DIR
from crolab import graph as G
from crolab.export_network import project_sources
from crolab.fixtures import BODY_CURL_KNIFE_EDGE, PROJECTS_KNOWN, project_diff, project_record
from crolab.network import BEND_COURSE, COURSE, WALE, build_network
from crolab.sim import simulate

PROJECTS = dict(project_sources())



@pytest.fixture(scope="module")
def nets():
    return {name: (G.load(p), build_network(G.load(p))) for name, p in PROJECTS.items()}


def test_project_references_exist():
    for name in ("project_granny_2x2_jayg", "project_granny_2x2_sc_seam", "project_hex_3_jayg", "project_granny_2x2_border",
                 "project_hex_halves"):
        assert name in PROJECTS
        assert (FIXTURES_DIR / "extra" / "projects" / f"{name}.network.json").exists()
        assert (FIXTURES_DIR / "extra" / "projects" / f"{name}.lab.json").exists()


def test_piece_queries():
    g = G.load(PROJECTS["project_granny_2x2_jayg"])["graph"]
    assert [p["name"] for p in G.pieces(g)] == ["Motif 1", "Motif 2", "Motif 3", "Motif 4"]
    assert G.yarn_prev(g, 128) is None and G.yarn_prev(g, 129) == 128 and G.yarn_next(g, 127) is None
    assert G.piece_of_node(g, 300) == 2
    assert G.is_join(g, 207) and not G.is_join(g, 206) and not G.is_join(g, 198)
    single = {"nodes": [{"id": 0, "type": "ch", "round": 0, "into": []}, {"id": 1, "type": "ch", "round": 0, "into": []}],
              "spaces": [], "rounds": [{"index": 0, "first": 0, "last": 1}]}
    assert G.yarn_prev(single, 1) == 0 and len(G.pieces(single)) == 1


@pytest.mark.parametrize("name", sorted(PROJECTS))
def test_no_yarn_across_pieces(name, nets):
    """N11: no course or course-bend spring links two pieces."""
    pat, net = nets[name]
    po = net.project.piece_of
    for a, b, t in zip(net.i, net.j, net.kind):
        if t in (COURSE, BEND_COURSE) and a < net.n_nodes and b < net.n_nodes:
            assert po[a] == po[b], (name, int(a), int(b), int(t))


@pytest.mark.parametrize("name", sorted(PROJECTS))
def test_piece_springs_equal_the_standalone_piece(name, nets):
    """N12: the internal springs of every piece are those of the same piece alone (piece_graph)."""
    pat, net = nets[name]
    pairs = net.pairs()
    for pn in net.project.nets:
        if pn is None:
            continue
        alone = build_network({"meta": pat.get("meta", {}), "graph": G.piece_graph(pat["graph"], pn.piece)})
        tg = pn.to_global
        for a, b, L, k, t in zip(alone.i, alone.j, alone.L, alone.k, alone.kind):
            key = (min(int(tg[a]), int(tg[b])), max(int(tg[a]), int(tg[b])))
            assert key in pairs, (name, pn.piece, key)
            L2, k2, t2 = pairs[key]
            assert t2 == t and math.isclose(L2, L, rel_tol=1e-12) and math.isclose(k2, k, rel_tol=1e-12)


@pytest.mark.parametrize("name", sorted(PROJECTS))
def test_join_anchors_follow_the_chain_space_rule(name, nets):
    """N13: a join slip stitch's wale goes to chain q of the neighbour's space, counting that space's
    own occupants; two-sided, the slip stitch's height."""
    pat, net = nets[name]
    g = pat["graph"]
    occ: dict = {}
    for nd in g["nodes"]:
        for a in nd["into"]:
            if "space" in a:
                occ.setdefault(a["space"], [])
                if nd["id"] not in occ[a["space"]]:
                    occ[a["space"]].append(nd["id"])
    pairs = net.pairs()
    slack = {(int(a), int(b)): bool(s) for a, b, s in zip(net.i, net.j, net.slack)}
    for i in net.project.join_nodes:
        own = net.project.piece_of[i]
        for a in g["nodes"][i]["into"]:
            if "space" not in a or G.piece_of_anchor(g, a) == own:
                continue
            sp = g["spaces"][a["space"]]
            mem = occ[a["space"]]
            j, m, n = mem.index(i) + 1, len(mem), len(sp["chains"])
            q = min(max(int(math.floor(j * (n + 1) / (m + 1) + 0.5)), 1), n)
            p = sp["chains"][q - 1]
            key = (min(i, p), max(i, p))
            assert key in pairs and pairs[key][2] == WALE and not slack[key], (name, i, p)
            assert pairs[key][0] == pytest.approx(net.params.height("slst"))


def test_seam_springs():
    """N14: two wale springs per seam stitch (sc height), a tension-only base tie, slack seam yarn."""
    pat, net = G.load(PROJECTS["project_granny_2x2_sc_seam"]), None
    net = build_network(pat)
    pairs = net.pairs()
    for i in range(net.n_nodes):
        if not net.project.seam[i]:
            continue
        A = net.anchor_particles[i]
        assert len(A) == 2 and net.project.piece_of[A[0]] != net.project.piece_of[A[1]]
        for p in A:
            assert pairs[(min(i, p), max(i, p))][0] == pytest.approx(net.params.height("sc"))
        assert pairs[(min(A), max(A))][0] == pytest.approx(net.params.height("slst"))


def test_blocked_sc_seam_stands_as_a_ridge():
    """N53: in the blocked plane an sc seam's stitches stand over the join, midway between the two edge stitches they
    hold, which touch; the pieces and a slip-stitch seam are solved as before."""
    from crolab.blocking import block_flat, standing_seams
    net = build_network(G.load(PROJECTS["project_granny_2x2_sc_seam"]))
    r = block_flat(net)
    Y, st = r["positions"], r["stands"]
    assert len(st) == int(net.project.seam.sum()) > 0 and r["verdict"] == "blocks flat" and r["converged"]
    assert np.allclose(Y[st[:, 0]], 0.5 * (Y[st[:, 1]] + Y[st[:, 2]]), atol=1e-9)
    assert np.max(np.hypot(*(Y[st[:, 1]] - Y[st[:, 2]]).T)) < 2 * net.params.height("slst")
    for i in np.nonzero(net.project.seam)[0]:
        net.graph.nodes[i]["type"] = "slst"
    assert len(standing_seams(net, np.ones(net.n_particles, bool), np.zeros(net.n_particles, bool))) == 0


def test_border_layout_round_the_assembly():
    """N15: the border of the 2x2 has an outline with four corners round the assembly."""
    net = build_network(G.load(PROJECTS["project_granny_2x2_border"]))
    o = net.outline
    assert o is not None and o.K == 4 and sorted(o.courses) == [12, 13]
    assert net.project.border == 4


def test_free_fold_record_still_catches_faults():
    """A free fold may differ; a piece, a join, the overall verdict or the energy may not."""
    name = "project_picot_flowers"
    ref = json.loads((FIXTURES_DIR / "extra" / "projects" / f"{name}.lab.json").read_text(encoding="utf-8"))
    cur = lambda **kw: {**json.loads(json.dumps(ref)), **kw}
    assert not project_diff(name, cur(Rg=11.14, W=0.35, **{"class": "ruffle"}), ref)
    assert project_diff(name, cur(energy=ref["energy"] * 1.05), ref)
    assert project_diff(name, cur(overall="puckers"), ref)
    bent = cur()
    bent["pieces"][0]["class"] = "cup"
    assert project_diff(name, bent, ref)
    assert project_diff("project_picot_squares", cur(Rg=11.14), ref)


def test_deterministic(nets):
    pat, net = nets["project_hex_3_jayg"]
    again = build_network(G.load(PROJECTS["project_hex_3_jayg"]))
    assert np.array_equal(net.L, again.L) and np.array_equal(net.i, again.i)


@pytest.mark.parametrize("name", sorted(PROJECTS))
def test_project_lab_record(name):
    """The lab's project record is current, and flat everywhere (or known, with the reason)."""
    rec = project_record(name, G.load(PROJECTS[name]))
    ref = json.loads((FIXTURES_DIR / "extra" / "projects" / f"{name}.lab.json").read_text(encoding="utf-8"))
    edge = name in BODY_CURL_KNIFE_EDGE
    assert not project_diff(name, rec, ref)
    if name not in PROJECTS_KNOWN:
        assert all(p["class"] == "flat" for p in rec["pieces"]), rec["pieces"]
        assert all(j["verdict"] == "flat" for j in rec["joins"])
        if edge:
            assert all(s["class"] == "flat" for s in rec["regions"]["sides"]), rec["regions"]["sides"]
            assert all(c["class"] == "flat" for c in rec["regions"]["corners"]), rec["regions"]["corners"]
        else:
            assert rec["overall"] == "flat"


def test_join_at_loops_is_measured_by_the_flat_layout():
    """Audit P2 (2026-12-22), B2: two motifs joined at their corner loops touch at points a side apart.
    The reference distance is the one in the piece's own flat layout, not half the two stitches'
    widths: equal sides lie flat, a side of 7 dc joined to one of 3 dc still puckers."""
    from crolab.regions import _ref_path, join_report

    def joins(path):
        pat = G.load(path)
        res = simulate(pat)
        net = res.network
        return [(J, join_report(net, res.positions, J), net) for J in net.project.joins]
    J, r, net = joins(PROJECTS["project_picot_squares"])[1]
    assert len(J.edge_a) == len(J.edge_b) == 2
    assert _ref_path(net, J.edge_a) == pytest.approx(15.58, abs=0.02)
    assert _ref_path(net, J.edge_b) == pytest.approx(15.59, abs=0.02)
    assert r["verdict"] == "flat" and r["strain"] < 0.05
    [(J, r, net)] = joins(Path(__file__).parent / "data" / "join_loops_3_7.graph.json")
    assert _ref_path(net, J.edge_b) > 1.5 * _ref_path(net, J.edge_a)
    assert r["verdict"] == "puckers" and r["mismatch"] < -0.3

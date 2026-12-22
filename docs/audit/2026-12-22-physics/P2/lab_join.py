"""Q2 in the lab: the join reference (regions._ref_path) against the piece's own flat layout. cd lab && uv run python ../docs/audit/2026-12-22-physics/P2/lab_join.py"""
import json, math, pathlib
from crolab.network import build_network
from crolab.embedding import reference_embedding
from crolab.regions import _ref_path, join_report
from crolab.project import simulate_project
root = pathlib.Path(__file__).resolve().parents[4]
gd = json.loads((root / "spec/fixtures/extra/projects/project_picot_squares.graph.json").read_text())
net = build_network(gd); pr = net.project
sim = simulate_project(net, net.config if hasattr(net, "config") else {}) if False else None
for J in pr.joins:
    out = []
    for e in (J.edge_a, J.edge_b):
        pn = pr.nets[int(pr.piece_of[e[0]])]; P = reference_embedding(pn.net).P; loc = pn.view["local"]
        own = sum(math.dist(P[loc[e[k - 1]]][:2], P[loc[e[k]]][:2]) for k in range(1, len(e)))
        out.append((list(e), round(_ref_path(net, e), 2), round(own, 2)))
    print(J.a, J.b, "edge, _ref_path mm, own flat layout mm:", out)

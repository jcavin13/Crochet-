"""`python -m crolab.export_network`: write the reference spring network of every canonical fixture
(and `spec/examples/tiny.graph.json`) to `spec/fixtures/<name>.network.json`.

This is the anti-drift contract between the lab network builder (`crolab.network`, metric
variant) and the TypeScript one (`app/src/core/sim/network.ts`): the app's vitest suite rebuilds
every network and compares it with these files; `tests/test_export_network.py` checks that the
committed files are current.

Format (compact, one spring per array):
  {"name", "params", "n_nodes", "n_particles", "n_springs", "counts": {kind: n},
   "springs": [[i, j, L, k, kind, slack], ...]}      # full list (tiny + the smallest fixtures)
or, for the larger fixtures, a deterministic summary instead of "springs":
   "summary": {"sum_L", "sum_k", "sum_iL", "sum_jk", "pairs_hash", "checksum"}
Springs are sorted by (i, j) with i < j; L and k are rounded to 1e-6 (`round(x, 6)`), slack is
0/1. `checksum` is an FNV-1a-32 hash over the text "i,j,L,k,kind,slack;" of every spring with
L and k printed with exactly 6 decimals; `pairs_hash` the same over "i,j,kind,slack;" only.

Leaf references: every graph in spec/fixtures/extra/blocking whose network has a leaf (SPEC_NOTES N17)
gets its full spring list in spec/fixtures/extra/blocking/<name>.network.json (no placement record).

Options: --check (compare only, numerically with the tolerances of the TypeScript parity test;
exit 1 if a file is stale), --debug NAME (write lab growth dumps for NAME to stdout as JSON:
initial positions per round, per-round energies and the final metric; used when comparing the two
simulators' growth).
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

from . import FIXTURES_DIR, SPEC_DIR
from . import graph as G
from .compare import network_diff
from .network import KIND_NAMES, build_network

#: fixtures (besides tiny) whose full spring lists are stored; the rest get a summary
FULL_LIMIT_BYTES = 1_500_000
TINY = SPEC_DIR / "examples" / "tiny.graph.json"
#: extra references that are not canonical fixtures (spec/fixtures/extra/<name>.graph.json, compiled
#: by the app's `npm run fixtures`): a snowflake pins the spine rules N5/P7 (SPEC_NOTES.md), with
#: its full spring list and one growth placement (`placement`, see placement_record)
EXTRA_DIR = FIXTURES_DIR / "extra"


#: multi-piece projects (spec/project.md; compiled by the app's `npm run fixtures`), scanned
#: deliberately in their own folder: their references pin SPEC_NOTES N11-N16 / P10-P11, with the
#: full spring list and a project placement record (`project_placement_record`)
PROJECTS_DIR = EXTRA_DIR / "projects"


def extra_sources() -> list[tuple[str, Path]]:
    return [(p.name[: -len(".graph.json")], p) for p in sorted(EXTRA_DIR.glob("*.graph.json"))]


def project_sources() -> list[tuple[str, Path]]:
    return [(p.name[: -len(".graph.json")], p) for p in sorted(PROJECTS_DIR.glob("*.graph.json"))]


#: vintage pieces with leaves (spines a later round works into on their other side), copied into
#: spec/fixtures/extra/blocking for the blocking references: their full spring lists pin SPEC_NOTES
#: N17 (leaf layout, wale = stitch height, leaf nodes off the course circle), lab vs app
BLOCKING_DIR = EXTRA_DIR / "blocking"


def leaf_sources() -> list[tuple[str, Path]]:
    from .spine import find_leaves
    out = []
    for p in sorted(BLOCKING_DIR.glob("*.graph.json")):
        net = build_network(G.load(p))
        if find_leaves(net.graph, net.spines, net.width, net.height)[0]:
            out.append((p.name[: -len(".graph.json")], p))
    return out


def sources() -> list[tuple[str, Path]]:
    out = [("tiny", TINY)]
    for name in G.iter_fixture_names():
        p = G.fixture_graph_path(name)
        if p.exists():
            out.append((name, p))
    return out


def _r6(x: float) -> float:
    v = round(float(x), 6)
    return 0.0 if v == 0 else v


def fnv1a(text: str) -> int:
    h = 0x811C9DC5
    for b in text.encode("ascii"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def spring_rows(net) -> list[list]:
    rows = [[int(a), int(b), _r6(L), _r6(k), int(t), int(bool(s))]
            for a, b, L, k, t, s in zip(net.i, net.j, net.L, net.k, net.kind, net.slack)]
    rows.sort(key=lambda r: (r[0], r[1]))
    return rows


def summary(rows: list[list]) -> dict:
    full = "".join(f"{i},{j},{L:.6f},{k:.6f},{t},{s};" for i, j, L, k, t, s in rows)
    pairs = "".join(f"{i},{j},{t},{s};" for i, j, _, _, t, s in rows)
    return {
        "sum_L": _r6(sum(r[2] for r in rows)), "sum_k": _r6(sum(r[3] for r in rows)),
        "sum_iL": _r6(sum(r[0] * r[2] for r in rows)), "sum_jk": _r6(sum(r[1] * r[3] for r in rows)),
        "pairs_hash": fnv1a(pairs), "checksum": fnv1a(full),
    }


def record(name: str, pattern: dict, full: bool) -> dict:
    net = build_network(pattern)
    rows = spring_rows(net)
    counts = {KIND_NAMES[t]: int(np.sum(net.kind == t)) for t in range(len(KIND_NAMES))}
    rec = {"name": name, "params": net.params.id, "n_nodes": net.n_nodes, "n_particles": net.n_particles,
           "n_springs": len(rows), "counts": counts, "n_slack": int(net.slack.sum())}
    if full:
        rec["springs"] = rows
    else:
        rec["summary"] = summary(rows)
    return rec


def dumps(rec: dict) -> str:
    """Compact but diff-friendly: one top-level key per line, one spring per line."""
    lines = ["{"]
    keys = list(rec)
    for n, k in enumerate(keys):
        comma = "," if n + 1 < len(keys) else ""
        v = rec[k]
        if k == "springs":
            body = ",\n".join("  " + json.dumps(r, separators=(",", ":")) for r in v)
            lines.append(f' "springs": [\n{body}\n ]{comma}')
        else:
            lines.append(f" {json.dumps(k)}: {json.dumps(v, separators=(',', ':'))}{comma}")
    lines.append("}")
    return "\n".join(lines) + "\n"


def all_records() -> dict[str, dict]:
    """Full lists for tiny and the smallest fixtures while the total stays under FULL_LIMIT_BYTES;
    the order of decision is by node count (deterministic)."""
    srcs = sources()
    pats = {name: G.load(p) for name, p in srcs}
    order = sorted(srcs, key=lambda s: (0 if s[0] == "tiny" else 1, len(pats[s[0]]["graph"]["nodes"]), s[0]))
    out: dict[str, dict] = {}
    total = 0
    n_full = 0
    for name, _ in order:
        rec = record(name, pats[name], full=True)
        size = len(dumps(rec))
        # tiny + the three smallest fixtures always full; the rest only if the budget allows
        if name == "tiny" or n_full < 3 or total + size <= FULL_LIMIT_BYTES:
            if name != "tiny":
                n_full += 1
            total += size
        else:
            rec = record(name, pats[name], full=False)
            total += len(dumps(rec))
        out[name] = rec
    for name, p in extra_sources():
        pat = G.load(p)
        rec = record(name, pat, full=True)
        rec["placement"] = placement_record(pat)
        out[name] = rec
    for name, p in project_sources():
        pat = G.load(p)
        rec = record(name, pat, full=True)
        rec["project_placement"] = project_placement_record(pat)
        out[name] = rec
    for name, p in leaf_sources():
        out[name] = record(name, G.load(p), full=True)
    return out


def all_patterns() -> dict[str, dict]:
    """Every pattern that has a reference network file, by name."""
    out = {name: G.load(p) for name, p in sources()}
    out.update({name: G.load(p) for name, p in extra_sources()})
    out.update({name: G.load(p) for name, p in project_sources()})
    out.update({name: G.load(p) for name, p in leaf_sources()})
    return out


def _rows_to_array(rows) -> np.ndarray:
    return np.array([[np.nan] * 3 if r is None else r for r in rows], dtype=float)


def _moved(after_ref: dict, X: np.ndarray, tol: float = 1e-5) -> list[str]:
    return [k for k, v in after_ref.items() if max(abs(float(X[int(k)][c]) - v[c]) for c in range(3)) > tol]


def placement_replay_diff(pattern: dict, ref: dict) -> list[str]:
    """Is the committed placement record still what the placement code produces?

    The stored "before" state is a RELAXED state, and relaxation lands a few 1e-3 mm apart on
    different CPUs (the spring network is multistable; seen on GitHub's runners), so re-simulating
    it and comparing the placed nodes fails on some machines. Placement itself is a deterministic
    function of "before": replay it from the STORED "before" and compare with the stored "after".
    This is exactly what the TypeScript parity test does with the same file."""
    from .params import load_sim_config
    from .sim import _Placer
    out: list[str] = []
    cfg = load_sim_config()
    if "placement" in ref:
        rec = ref["placement"]
        net = build_network(pattern, None, cfg)
        pl = _Placer(net, cfg)
        pl.X = _rows_to_array(rec["before"])
        new = pl.place_round(int(rec["round"]))
        if {str(i) for i in new} != set(rec["after"]):
            out.append("placement: nodes differ")
        else:
            bad = _moved(rec["after"], pl.X)
            if bad:
                out.append(f"placement: {len(bad)} nodes moved (first {bad[0]})")
    if "project_placement" in ref:
        from .project import piece_transform, place_piece
        rec = ref["project_placement"]
        net = build_network(pattern, None, cfg)
        if "piece" in rec:
            part = rec["piece"]
            pn = net.project.nets[int(part["piece"])]
            X = _rows_to_array(part["before"])
            Y = _rows_to_array(part["local"])
            T = piece_transform(net, pn, Y, X)
            placed = place_piece(net, pn, Y, X, T)
            if {str(q) for q in placed} != set(part["after"]):
                out.append("project_placement.piece: nodes differ")
            else:
                bad = _moved(part["after"], X)
                if bad:
                    out.append(f"project_placement.piece: {len(bad)} nodes moved (first {bad[0]})")
        if "round" in rec:
            part = rec["round"]
            pl = _Placer(net, cfg)
            pl.X = _rows_to_array(part["before"])
            new = pl.place_round(int(part["round"]))
            if {str(q) for q in new} != set(part["after"]):
                out.append("project_placement.round: nodes differ")
            else:
                bad = _moved(part["after"], pl.X)
                if bad:
                    out.append(f"project_placement.round: {len(bad)} nodes moved (first {bad[0]})")
    return out


def reference_diff(name: str, pattern: dict, ref: dict) -> list[str]:
    """Differences between a committed reference file and what the current code produces:
    the spring network is rebuilt and compared (it does not depend on any relaxation); the
    placement records are replayed from their stored inputs (see placement_replay_diff)."""
    cur = record(name, pattern, full="springs" in ref)
    static = {k: v for k, v in ref.items() if k not in ("placement", "project_placement")}
    return network_diff(cur, static) + placement_replay_diff(pattern, ref)


def path_for(name: str) -> Path:
    if any(n == name for n, _ in leaf_sources()):
        return BLOCKING_DIR / f"{name}.network.json"
    if any(n == name for n, _ in project_sources()):
        return PROJECTS_DIR / f"{name}.network.json"
    if any(n == name for n, _ in extra_sources()):
        return EXTRA_DIR / f"{name}.network.json"
    return FIXTURES_DIR / f"{name}.network.json"


def placement_record(pattern: dict) -> dict:
    """Growth placement check for the TypeScript sim: the lab relaxes rounds 0..R-2 (gtol 1e-6),
    then places the last round (P0-P7, including the spines' P7). Stored: the positions before
    placing ("before", relaxed earlier rounds; NaN rows as null) and right after placing ("after",
    new nodes only, {id: [x, y, z]}). The app test loads "before", runs its own placeRound(R-1) and
    compares with "after" — so both sims place spines identically."""
    from .params import load_sim_config
    from .sim import _Placer, _relax_placed
    cfg = load_sim_config()
    net = build_network(pattern, None, cfg)
    pl = _Placer(net, cfg)
    R = len(net.graph.rounds)
    for r in range(R - 1):
        pl.place_round(r)
        mask = pl.placed_mask()
        X, _, _, _ = _relax_placed(net, pl.X, mask, 1e-6)
        pl.X[mask] = X[mask]
    before = pl.X.copy()
    new = pl.place_round(R - 1)
    rd = lambda v: round(float(v), 9)  # noqa: E731
    return {"round": R - 1,
            "before": [None if np.isnan(row[0]) else [rd(v) for v in row] for row in before],
            "after": {str(i): [rd(v) for v in pl.X[i]] for i in new}}


def project_placement_record(pattern: dict) -> dict:
    """Placement check of a project (SPEC_NOTES P10-P11) for the TypeScript sim. The lab grows the
    project (gtol 1e-6 per step) and records (a) for the last piece (role "piece"): the positions
    before it ("before", NaN rows as null), the piece grown alone in its own frame ("local", its
    standalone particle order) and its particles right after the rigid placement ("after", global
    {id: [x, y, z]}); (b) for the first seam or border round, if any: "before" and "after" of
    placeRound (P9 round the assembly, P10). The app test runs its own pieceTransform / placePiece
    and placeRound on the same inputs and compares within 1e-6."""
    from .params import load_sim_config
    from .project import simulate_project
    cfg = load_sim_config()
    net = build_network(pattern, None, cfg)
    trace: dict = {}
    simulate_project(net, cfg, 1e-6, 1e-6, trace=trace)
    rd = lambda v: round(float(v), 9)  # noqa: E731

    def rows(X):
        return [None if np.isnan(row[0]) else [rd(v) for v in row] for row in X]
    out: dict = {}
    pieces = trace.get("pieces", {})
    if pieces:
        k = max(pieces)
        before, Y, T, after = pieces[k]
        out["piece"] = {"piece": int(k), "before": rows(before), "local": rows(Y),
                        "after": {str(q): [rd(v) for v in x] for q, x in sorted(after.items())}}
    rounds = trace.get("rounds", {})
    if rounds:
        r = min(rounds)
        before, after = rounds[r]
        out["round"] = {"round": int(r), "before": rows(before),
                        "after": {str(q): [rd(v) for v in x] for q, x in sorted(after.items())}}
    return out


def debug_dump(name: str) -> dict:
    """Lab growth trace: positions right after placement of each round (before relaxation), the
    relaxed energy per round and the final metric."""
    from .metrics import classify_result, public
    from .params import load_sim_config
    from .sim import SimResult, _Placer, _relax_placed
    pat = G.load(TINY if name == "tiny" else G.fixture_graph_path(name))
    cfg = load_sim_config()
    net = build_network(pat, None, cfg)
    pl = _Placer(net, cfg)
    rounds = []
    for r in range(len(net.graph.rounds)):
        pl.place_round(r)
        mask = pl.placed_mask()
        X0 = pl.X.copy()
        X, E, ok, it = _relax_placed(net, pl.X, mask, 1e-6)
        pl.X[mask] = X[mask]
        rounds.append({"round": r, "placed": np.where(mask, 1, 0).tolist(),
                       "initial": [[round(float(v), 9) for v in row] if not np.isnan(row[0]) else None for row in X0],
                       "energy": float(E), "iterations": it})
    mask = pl.placed_mask()
    X, E, ok, it = _relax_placed(net, pl.X, mask, 1e-8)
    res = SimResult(positions=X, energy=E, converged=ok, strain=np.zeros(net.m), network=net, snapshots=[])
    return {"name": name, "rounds": rounds, "final_energy": float(E),
            "final_positions": [[round(float(v), 9) for v in row] for row in X],
            "metric": public(classify_result(res))}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="compare only, do not write")
    ap.add_argument("--debug", default="", help="print the lab growth trace of this fixture as JSON")
    a = ap.parse_args(argv)
    if a.debug:
        json.dump(debug_dump(a.debug), sys.stdout)
        return 0
    bad = 0
    total = 0
    if a.check:
        # The spring network is rebuilt and compared numerically (TypeScript parity tolerances,
        # docs/review.md R11); placement records are replayed from their stored inputs, because
        # re-simulating the relaxed "before" state is CPU-dependent (see placement_replay_diff).
        for name, pat in all_patterns().items():
            p = path_for(name)
            if not p.exists():
                print(f"{name:28s} STALE: missing")
                bad += 1
                continue
            ref = json.loads(p.read_text(encoding="utf-8"))
            diff = reference_diff(name, pat, ref)
            bad += bool(diff)
            print(f"{name:28s} {'ok' if not diff else 'STALE: ' + '; '.join(diff[:3])}")
        return 1 if bad else 0
    for name, rec in all_records().items():
        text = dumps(rec)
        total += len(text)
        p = path_for(name)
        kind = "full" if "springs" in rec else "summary"
        if False:
            pass
        else:
            p.write_text(text, encoding="utf-8")
            print(f"{name:20s} {kind:8s} {rec['n_springs']:6d} springs  {len(text):8d} B")
    print(f"total {total} B")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())

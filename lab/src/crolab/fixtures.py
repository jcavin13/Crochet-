"""`python -m crolab.fixtures`: simulate every canonical fixture and write the lab reference
metrics `spec/fixtures/<name>.lab.json` (physics.md §5). Uses the compiled graph
`<name>.graph.json` when present, else the lab builder (solid fixtures only; lace fixtures
without a compiled graph are skipped). Exits non-zero if a class differs from expected.json.

Extra references with an outline layout (rows / borders / polygons, SPEC_NOTES N8-N10; today
`spec/fixtures/extra/blanket_border` and the declared-shape polygons) get `spec/fixtures/extra/<name>.lab.json` too: the same metric
record plus the per-region report (`crolab.regions`); they must come out flat everywhere (except the
region report of the references in REGIONS_KNOWN, which says why).

Options: --check (do not write; also compare with the committed lab.json, floats within the
tolerance of `crolab.compare`, and exit non-zero if one is stale), --only NAME[,NAME].
"""
from __future__ import annotations

import argparse
import json
import sys
import time

from . import FIXTURES_DIR
from . import graph as G
from .compare import lab_diff
from .builders import builder_for_fixture
from .metrics import classify_result, public
from .sim import simulate


def r4(x: float) -> float:
    v = round(float(x), 4)
    return 0.0 if v == 0 else v


def fixture_pattern(name: str, allow_lace_builder: bool = False) -> tuple[dict | None, str]:
    p = G.fixture_graph_path(name)
    if p.exists():
        return G.load(p), "compiled"
    b = builder_for_fixture(name, include_lace=allow_lace_builder)
    return b, "builder"


def lab_record(name: str, pattern: dict, source: str, res=None) -> tuple[dict, object]:
    """The lab.json record of a fixture; `res` reuses an existing `simulate(pattern)` result."""
    res = simulate(pattern) if res is None else res
    m = public(classify_result(res))
    per_round = []
    for r in range(len(res.snapshots)):
        mr = classify_result(res, upto=r)
        per_round.append({"round": r, "class": mr["class"], "A": r4(mr["A"]), "W": r4(mr["W"]), "Rg": r4(mr["Rg"])})
    rec = {
        "name": name, "source": source, "class": m["class"], "A": r4(m["A"]), "W": r4(m["W"]),
        "Rg": r4(m["Rg"]), "outer_radius": r4(m["outer_radius"]), "n_nodes": res.network.n_nodes,
        "energy": r4(res.energy), "per_round": per_round,
    }
    return rec, res


def regions_record(res) -> dict | None:
    """The per-region report of a result, floats to 4 decimals."""
    from .regions import region_shape
    rep = region_shape(res.network, res.positions)
    if rep is None:
        return None

    def rd(d):
        return {k: (r4(v) if isinstance(v, float) else v) for k, v in d.items()}
    return {"kind": rep["kind"], "overall": rep["overall"], "body": rd(rep["body"]),
            "sides": [rd(x) for x in rep["sides"]], "corners": [rd(x) for x in rep["corners"]]}


#: extra references whose per-region report is recorded but not required to be flat everywhere
#: (the overall class must still be flat), with the reason
REGIONS_KNOWN = {
    "mitred_square": "its body curls slightly in the region report (curl ~0.155 against 0.15), as every 6-8 round "
                     "sc mitred square does here with or without the shape declaration; overall it is flat",
}


def outline_extras() -> list[tuple[str, object]]:
    """Extra references whose network has an outline layout."""
    from .export_network import extra_sources
    from .network import build_network
    out = []
    for name, p in extra_sources():
        pat = G.load(p)
        if build_network(pat).outline is not None:
            out.append((name, pat))
    return out


def dumps(rec: dict) -> str:
    return json.dumps(rec, indent=1, ensure_ascii=False) + "\n"


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check", action="store_true", help="compare only, do not write")
    ap.add_argument("--only", default="")
    a = ap.parse_args(argv)
    names = [n for n in G.iter_fixture_names() if not a.only or n in a.only.split(",")]
    bad = 0
    print(f"{'fixture':20s} {'source':9s} {'expected':8s} {'got':8s} {'A':>7s} {'W':>7s} {'Rg':>7s} {'time':>6s}")
    for name in names:
        exp = G.load_expected(name)
        pat, src = fixture_pattern(name)
        if pat is None:
            print(f"{name:20s} skipped (no compiled graph; lace fixtures need the app compiler)")
            continue
        t0 = time.perf_counter()
        rec, _ = lab_record(name, pat, src)
        dt = time.perf_counter() - t0
        ok = rec["class"] == exp["shape"]
        bad += not ok
        note = "" if ok else "   <-- MISMATCH"
        if a.check:
            path = FIXTURES_DIR / f"{name}.lab.json"
            diff = lab_diff(rec, json.loads(path.read_text(encoding="utf-8"))) if path.exists() else ["missing"]
            if diff:
                bad += 1
                note += "   <-- STALE " + "; ".join(diff[:3])
        print(f"{name:20s} {src:9s} {exp['shape']:8s} {rec['class']:8s} {rec['A']:7.4f} {rec['W']:7.4f} {rec['Rg']:7.2f} {dt:5.1f}s"
              + note)
        if not a.check:
            (FIXTURES_DIR / f"{name}.lab.json").write_text(dumps(rec), encoding="utf-8")
    for name, pat in outline_extras():
        if a.only and name not in a.only.split(","):
            continue
        t0 = time.perf_counter()
        rec, res = lab_record(name, pat, "compiled")
        rec["regions"] = regions_record(res)
        dt = time.perf_counter() - t0
        ok = rec["class"] == "flat" and rec["regions"] is not None and (rec["regions"]["overall"] == "flat" or name in REGIONS_KNOWN)
        bad += not ok
        note = "" if ok else "   <-- NOT FLAT"
        if ok and rec["regions"]["overall"] != "flat":
            note = "   (known: " + REGIONS_KNOWN[name][:60] + "…)"
        path = FIXTURES_DIR / "extra" / f"{name}.lab.json"
        if a.check:
            diff = lab_diff(rec, json.loads(path.read_text(encoding="utf-8"))) if path.exists() else ["missing"]
            if diff:
                bad += 1
                note += "   <-- STALE " + "; ".join(diff[:3])
        print(f"{name:20s} {'extra':9s} {'flat':8s} {rec['class']:8s} {rec['A']:7.4f} {rec['W']:7.4f} {rec['Rg']:7.2f} {dt:5.1f}s"
              + f"  regions {rec['regions']['overall'] if rec['regions'] else '-'}" + note)
        if not a.check:
            path.write_text(dumps(rec), encoding="utf-8")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())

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
        if pat["graph"].get("pieces"):
            continue
        if build_network(pat).outline is not None:
            out.append((name, pat))
    return out


def project_record(name: str, pattern: dict) -> dict:
    """lab.json of a project (SPEC_NOTES N16, P12): the whole assembly by the PCA axis, each piece's
    own class (on the relaxed assembly rested on a table), each join's verdict, the border's
    regions, overall; floats to 4 decimals."""
    from .regions import project_report
    from .project import rest_on_table
    res = simulate(pattern)
    # P12: each piece of a joined assembly is judged resting on a table (its free hinges lie down)
    rep = project_report(res.network, res.positions, rested=rest_on_table(res.network, res.positions))
    asm = rep["assembly"]
    rec = {"name": name, "source": "compiled", "class": asm["class"], "A": r4(asm["A"]), "W": r4(asm["W"]),
           "Rg": r4(asm["Rg"]), "n_nodes": res.network.n_nodes, "energy": r4(res.energy), "overall": rep["overall"],
           "pieces": [{"name": p["name"], "role": p["role"], "class": p["class"], "A": r4(p["A"]), "W": r4(p["W"])} for p in rep["pieces"]],
           "joins": [{"a": j["a"], "b": j["b"], "seam": j["seam"], "verdict": j["verdict"], "gap": r4(j["gap"]),
                      "wave": r4(j["wave"]), "strain": r4(j["strain"]), "mismatch": r4(j["mismatch"])} for j in rep["joins"]]}
    if rep["border"] is not None:
        b = rep["border"]

        def rd(d):
            return {k: (r4(v) if isinstance(v, float) else v) for k, v in d.items()}
        rec["regions"] = {"kind": b["kind"], "overall": b["overall"], "body": rd(b["body"]),
                          "sides": [rd(x) for x in b["sides"]], "corners": [rd(x) for x in b["corners"]]}
    return rec


#: projects whose lab record is not expected to come out flat everywhere, with the reason
PROJECTS_KNOWN: dict[str, str] = {}

# The bordered 2x2's body curl sits near its line (reference 0.091, 0.086 on another machine,
# against REGION_TAU["body"] = 0.10) and the relaxed state differs between CPUs: on 2026-12-05 the
# same commit read "flat" on one GitHub runner and "curling" on another. Its body class (and the
# overall verdicts derived from it) is therefore not asserted; pieces, joins, sides and corners are,
# as in the app's test of the same project (app/src/core/sim/project.test.ts).
BODY_CURL_KNIFE_EDGE = {"project_granny_2x2_border"}

# Flowers in a chain, each joined to the next at one picot: they fold about those points at no energy
# cost, so how far the assembly is folded is arbitrary. Measured 2026-12-22: rest lengths nudged by 1e-9
# give Rg 16.1, 16.8 or 11.1 (and "ruffle" for the last) at energies within 0.3 %; the same commit gave
# 16.1 on three GitHub runners and 17.1 on a fourth. The assembly's own shape (class, A, W, Rg) is not
# asserted; its pieces, joins and overall verdict are, and its energy, which is determined, is as well.
FREE_FOLD = {"project_picot_flowers"}
FREE_FOLD_ENERGY_REL = 0.02


def project_diff(name: str, rec: dict, ref: dict) -> list[str]:
    """`lab_diff` of a project record, without the verdicts that differ between machines."""
    diff = lab_diff(rec, ref)
    if name in BODY_CURL_KNIFE_EDGE:
        # only the body's curl class and the two overall verdicts derived from it may differ
        diff = [d for d in diff if not d.startswith(("/overall:", "/regions/overall:", "/regions/body/class:"))]
    if name in FREE_FOLD:
        diff = [d for d in diff if not d.startswith(("/class:", "/A:", "/W:", "/Rg:"))]
        if abs(rec["energy"] - ref["energy"]) > FREE_FOLD_ENERGY_REL * abs(ref["energy"]):
            diff.append(f"/energy: {rec['energy']} != {ref['energy']}")
    return diff


def project_flat(name: str, rec: dict) -> bool:
    """The project lies flat everywhere (all but its body's curl, where that is a knife edge)."""
    if name not in BODY_CURL_KNIFE_EDGE:
        return rec["overall"] == "flat"
    reg = rec["regions"]
    return all(x.get("class", x.get("verdict")) == "flat" for x in rec["pieces"] + rec["joins"] + reg["sides"] + reg["corners"])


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
    from .export_network import project_sources
    for name, p in project_sources():
        if a.only and name not in a.only.split(","):
            continue
        pat = G.load(p)
        t0 = time.perf_counter()
        rec = project_record(name, pat)
        dt = time.perf_counter() - t0
        ok = project_flat(name, rec) or name in PROJECTS_KNOWN
        bad += not ok
        note = "" if ok else "   <-- NOT FLAT"
        if rec["overall"] != "flat" and name in PROJECTS_KNOWN:
            note = "   (known: " + PROJECTS_KNOWN[name][:60] + "…)"
        path = p.parent / f"{name}.lab.json"
        if a.check:
            diff = project_diff(name, rec, json.loads(path.read_text(encoding="utf-8"))) if path.exists() else ["missing"]
            if diff:
                bad += 1
                note += "   <-- STALE " + "; ".join(diff[:3])
        joins = " ".join(j["verdict"][0] for j in rec["joins"])
        print(f"{name:28s} project  {rec['class']:8s} {rec['A']:7.4f} {rec['W']:7.4f} {rec['Rg']:7.2f} {dt:5.1f}s  "
              f"pieces {''.join(p['class'][0] for p in rec['pieces'])} joins {joins} overall {rec['overall']}" + note)
        if not a.check:
            path.write_text(dumps(rec), encoding="utf-8")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())

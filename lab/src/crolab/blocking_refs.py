"""Blocking references (physics.md §7): `spec/fixtures/extra/blocking/<name>.blocking.json`.

For every canonical fixture, every single-piece extra reference (`spec/fixtures/extra/*.graph.json`)
and the vintage doilies copied into `spec/fixtures/extra/blocking/*.graph.json`, the record holds:

* the reference embedding (positions, 9 decimals) and its fold-free check — the app's
  `referenceEmbedding` must reproduce it within 1e-6 (structure, not relaxation: CPU independent);
* the selected pins (nodes, targets) — the app's `selectPins` must pick the same nodes;
* the blocking verdict and a few tolerant numbers (needed stretch, s) — compared as verdicts.

  python -m crolab.blocking_refs           write the records
  python -m crolab.blocking_refs --check   exit 1 when a record differs (embedding > 1e-6, pins,
                                           verdict) — the CPU-dependent numbers are not compared
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

from . import graph as G
from .blocking import block_flat
from .embedding import embedding_issues, reference_embedding, select_pins
from .export_network import EXTRA_DIR, FIXTURES_DIR
from .network import build_network

BLOCKING_DIR = EXTRA_DIR / "blocking"


def sources() -> list[tuple[str, Path]]:
    out = [(n, G.fixture_graph_path(n)) for n in sorted(G.iter_fixture_names())]
    out += [(p.name[: -len(".graph.json")], p) for p in sorted(EXTRA_DIR.glob("*.graph.json"))]
    out += [(p.name[: -len(".graph.json")], p) for p in sorted(BLOCKING_DIR.glob("*.graph.json"))]
    return [(n, p) for n, p in out if p.exists()]


def _r(x: float, d: int = 9) -> float | None:
    return None if x is None or not np.isfinite(x) else round(float(x), d) + 0.0


def record(name: str, pattern: dict) -> dict:
    net = build_network(pattern)
    emb = reference_embedding(net)
    pins = select_pins(net, emb)
    res = block_flat(net)
    return {
        "name": name,
        "kind": emb.kind,
        "centre": [_r(emb.centre[0]), _r(emb.centre[1])],
        "positions": [[_r(x), _r(y)] for x, y in emb.P],
        "filled": [int(p) for p in emb.filled],
        "issues": embedding_issues(net, emb),
        "pins": {"nodes": [int(i) for i in pins.nodes], "targets": [[_r(x), _r(y)] for x, y in pins.targets],
                 "repeats": pins.repeats, "symmetric": pins.symmetric, "valleys": pins.valleys},
        "verdict": res["verdict"],
        "reason": res["reason"],
        "needed": _r(res["needed"], 3),
        "s": _r(res["s"], 3),
    }


def dumps(rec: dict) -> str:
    return json.dumps(rec, separators=(",", ":")) + "\n"


def diff(old: dict, new: dict) -> list[str]:
    out = []
    for k in ("kind", "filled", "issues", "pins", "verdict"):
        if k == "pins":
            if old[k]["nodes"] != new[k]["nodes"]:
                out.append("pins differ")
            elif np.max(np.abs(np.array(old[k]["targets"], float).reshape(-1, 2) - np.array(new[k]["targets"], float).reshape(-1, 2)), initial=0) > 1e-6:
                out.append("pin targets differ")
        elif old[k] != new[k]:
            out.append(f"{k}: {old[k]} != {new[k]}")
    a = np.array([[np.nan if v is None else v for v in xy] for xy in old["positions"]], float)
    b = np.array([[np.nan if v is None else v for v in xy] for xy in new["positions"]], float)
    if a.shape != b.shape or not np.array_equal(np.isnan(a), np.isnan(b)) or np.nanmax(np.abs(a - b), initial=0) > 1e-6:
        out.append("embedding differs")
    return out


def main(argv=None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    check = "--check" in argv
    BLOCKING_DIR.mkdir(parents=True, exist_ok=True)
    bad = 0
    for name, path in sources():
        rec = record(name, G.load(path))
        out = BLOCKING_DIR / f"{name}.blocking.json"
        if check:
            if not out.exists():
                print(f"{out}: missing")
                bad += 1
                continue
            d = diff(json.loads(out.read_text()), rec)
            if d:
                print(f"{name}: " + "; ".join(d))
                bad += 1
        else:
            out.write_text(dumps(rec))
        print(f"{name:34s} {rec['kind']:8s} pins {len(rec['pins']['nodes']):3d} {rec['verdict']:20s} needed {rec['needed']} s {rec['s']}")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())

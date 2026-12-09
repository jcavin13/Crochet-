"""Inside-out blocking experiment (2026-12-09), corpus runs. See crolab.insideout for the method and
docs/blocking_inside_out_2026-12-09.md for the write-up.

Input: the cache of compiled corpus patterns written by `python -m crolab.bendproto_export --out DIR`
(the app's own compiler; nothing in app/ is touched), plus the canonical fixtures
(spec/fixtures, `crolab.graph.iter_fixture_names`). Output: one JSON line per (piece, part) appended
to DIR/insideout.jsonl (a pair already there is skipped, so a run can be resumed).

Parts:
  A    block_flat as it is ("base"), and with its solver replaced by a cold all-at-once solve
       ("cold"), the staged solve "absent" and "frozen"; plus, at the base's shown pin-out size, the
       final energy and state of cold / absent / frozen / "unpinnedB" (B's state, inner pins taken out)
  Bt   pins left in, rule "taut", every k = 1, 2, 3 rounds (template), k = 1 with fixed inner pins;
       the greedy radius rows; C: the joint radii for k = 1
  Bn   the same with rule "neutral" (template, k = 1, 2, 3)
  Btc  sensitivity: Bt's k = 1 (template) with every greedy trial started cold
  A0, Bt1  reduced parts for the largest pieces: block_flat as it is; B taut k = 1 (template) only

  uv run python -m crolab.insideout_corpus --cache DIR [--parts A,Bt,Bn] [--procs 3] [--only a,b] [--max-nodes N]
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time
import traceback
from multiprocessing import Pool
from pathlib import Path

import numpy as np

from . import graph as G
from . import insideout as io
from .network import build_network

PARTS = ("A", "Bt", "Bn")


def sources(cache: Path) -> list[tuple[str, Path]]:
    idx = json.loads((cache / "index.json").read_text())
    out = [(n, cache / f"{n}.graph.json") for n in sorted(idx) if idx[n].get("compiled")]
    out += [(n, G.fixture_graph_path(n)) for n in sorted(G.iter_fixture_names())]
    return [(n, p) for n, p in out if p.exists()]


def _clean(x):
    if isinstance(x, dict):
        return {str(k): _clean(v) for k, v in x.items() if k not in ("X", "Y", "T", "nodes", "rs", "positions")}
    if isinstance(x, (list, tuple)):
        return [_clean(v) for v in x]
    if isinstance(x, (np.floating, float)):
        return None if not math.isfinite(float(x)) else float(x)
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, np.ndarray):
        return _clean(x.tolist())
    return x


def flatness_rows(net) -> dict:
    from .flatness import analyse
    out = {}
    for row in analyse(net.graph.pattern, net.params)["rounds"]:
        fit = row.get("fit") or {}
        out[row["round"]] = {"class": row["class"], "e": row.get("e"), "rho": row.get("rho"), "r": row.get("r"),
                             "fit_rho": fit.get("rho")}
    return out


def run_part(name: str, path: str, part: str) -> dict:
    t0 = time.perf_counter()
    for k in io.RETRIES:
        io.RETRIES[k] = 0
    net = build_network(G.load(path))
    p = io.prepare(net)
    rec: dict = {"name": name, "part": part, "nodes": net.n_nodes, "kind": p.emb.kind, "edge": p.edge,
                 "rounds": len(net.graph.rounds)}
    try:
        if part == "A":
            base, raw = io.run_block(p, "base")
            rec["base"] = base
            rec["flatness"] = flatness_rows(net)
            for m in ("cold", "absent", "frozen"):
                rec[m] = io.run_block(p, m)[0]
            gr = io.greedy_radii(p, io.pinned_rounds(p, 1), "taut") if p.edge >= 1 else None
            rec["same_s"] = io.same_s_energies(p, base["shown_s"], raw, gr)
        elif part == "A0":
            # large pieces: block_flat as it is only
            rec["base"] = io.run_block(p, "base")[0]
            rec["flatness"] = flatness_rows(net)
        elif part == "Bt1":
            # large pieces: pins in every round, rule taut, template only
            if p.edge < 1:
                rec["skipped"] = "not a piece of rounds pinned on a round"
            else:
                gr = io.greedy_radii(p, io.pinned_rounds(p, 1), "taut")
                rec["greedy1"] = gr["rows"]
                rec["k1"] = io.run_block(p, "B", gr)[0]
        elif part == "Btc":
            # sensitivity: the taut greedy search with every trial started cold (no warm start)
            if p.edge < 1:
                rec["skipped"] = "not a piece of rounds pinned on a round"
            else:
                gr = io.greedy_radii(p, io.pinned_rounds(p, 1), "taut", cold_trials=True)
                rec["greedy1"] = gr["rows"]
                rec["k1"] = io.run_block(p, "B", gr)[0]
        elif part in ("Bt", "Bn"):
            rule = "taut" if part == "Bt" else "neutral"
            if p.edge < 1:
                rec["skipped"] = "not a piece of rounds pinned on a round"
            else:
                for k in (1, 2, 3):
                    gr = io.greedy_radii(p, io.pinned_rounds(p, k), rule)
                    rec[f"greedy{k}"] = gr["rows"]
                    rec[f"k{k}"] = io.run_block(p, "B", gr)[0]
                    if k == 1 and part == "Bt":
                        rec["fixed1"] = io.run_block(p, "B", dict(gr, template=False))[0]
                        try:
                            j = io.joint_radii(p, gr)
                            j.pop("X", None)
                            rec["joint"] = j
                        except Exception as e:  # noqa: BLE001
                            rec["joint"] = {"error": repr(e)}
    except Exception as e:  # noqa: BLE001
        rec["error"] = repr(e)
        rec["trace"] = traceback.format_exc()
    rec["retries"] = dict(io.RETRIES)
    rec["seconds"] = time.perf_counter() - t0
    return _clean(rec)


def _task(args):
    name, path, part = args
    return run_part(name, str(path), part)


def load_runs(out: Path) -> dict:
    runs = {}
    if out.exists():
        for line in out.read_text().splitlines():
            if line.strip():
                r = json.loads(line)
                runs[(r["name"], r["part"])] = r
    return runs


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--cache", required=True, type=Path)
    ap.add_argument("--parts", default=",".join(PARTS))
    ap.add_argument("--procs", type=int, default=3)
    ap.add_argument("--only", default="")
    ap.add_argument("--max-nodes", type=int, default=10 ** 9)
    ap.add_argument("--min-nodes", type=int, default=0)
    a = ap.parse_args(argv)
    out = a.cache / "insideout.jsonl"
    done = load_runs(out)
    only = set(x for x in a.only.split(",") if x)
    tasks = []
    for name, path in sources(a.cache):
        if only and name not in only:
            continue
        n = len(G.load(path)["graph"]["nodes"])
        if not (a.min_nodes <= n <= a.max_nodes):
            continue
        for part in a.parts.split(","):
            if (name, part) not in done:
                tasks.append((n, name, path, part))
    tasks.sort(key=lambda t: -t[0])
    print(f"{len(tasks)} tasks", file=sys.stderr)
    with Pool(a.procs) as pool, out.open("a") as fh:
        for rec in pool.imap_unordered(_task, [(nm, p, part) for _, nm, p, part in tasks]):
            fh.write(json.dumps(rec) + "\n")
            fh.flush()
            print(f"{rec['name']} {rec['part']} {rec['seconds']:.0f}s {rec.get('error', '')}", file=sys.stderr)


if __name__ == "__main__":
    os.environ.setdefault("OMP_NUM_THREADS", "1")
    main()

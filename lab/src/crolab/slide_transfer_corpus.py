"""Sliding feet and yarn transfer (experiment, 2026-12-09), corpus runs. See crolab.slide_transfer for
the method and docs/sliding_transfer_experiment_2026-12-09.md for the write-up.

Input: the cache of compiled corpus patterns written by `python -m crolab.bendproto_export --out DIR`
(the app's own compiler; nothing in app/ is touched), plus the lab fixtures. Output: one JSON line per
(piece, variant) appended to DIR/slide_transfer.jsonl (pairs already there are skipped: a run resumes).

Order: (1) the lab fixtures and the focus pieces (FOCUS and every piece whose Level 0 verdict the
count rule disagrees with, from --level0), variants TIER_A; (2) the rest, TIER_A, smallest first (by
Level 0 time); (3) sensitivity: SENS with the cold start perturbed by N(0, sigma^2) mm, seeds 1..3,
on the fixtures and focus pieces; (4) TIER_B, smallest first; (5) tier A on the pieces above --large. Pieces whose Level 0 solve takes
longer than --big seconds get no "both" variant, no sensitivity runs and no tier B. No task starts
after --deadline minutes; the ones left are written as {"skipped": "deadline"}.

  uv run python -m crolab.slide_transfer_corpus --cache DIR [--procs 4] [--deadline 170] [--noise 0.05]
      [--stage focus|focusB|rest|sens]   (one stage at a time; the write-up's run used these in this order)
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
from . import slide_transfer as st
from .network import build_network

#: tier A: every piece, as time allows (Level 0, the matched control, each idea at its middle setting)
TIER_A = ("base", "cold", "slide", "xb10a", "xb10c", "xq01c", "both10c")
#: tier B: the rest of the transfer sweep, smallest pieces first
TIER_B = ("xb05a", "xb20a", "xb05c", "xb20c", "xq1a", "xq01a", "xq1c", "both10a")
SENS = ("cold", "slide", "xb10c")
FOCUS = ("vintage-white-cosy-rosette-8", "vintage-priscilla-gap-shell-rosette-6", "vintage-riego-vine-leaf-3",
         "hyperbolic_plane")


def sources(cache: Path) -> list[tuple[str, Path]]:
    idx = json.loads((cache / "index.json").read_text())
    out = [(n, cache / f"{n}.graph.json") for n in sorted(idx) if idx[n].get("compiled")]
    out += [(n, G.fixture_graph_path(n)) for n in sorted(G.iter_fixture_names())]
    return [(n, p) for n, p in out if p.exists()]


def _clean(x):
    if isinstance(x, dict):
        return {str(k): _clean(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [_clean(v) for v in x]
    if isinstance(x, (np.floating, float)):
        return None if not math.isfinite(float(x)) else float(x)
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, np.bool_):
        return bool(x)
    if isinstance(x, np.ndarray):
        return _clean(x.tolist())
    return x


def count_rule(net) -> dict:
    """The lab's count rule (flatness v0.4.4, circles only, issues F2): final class and per-round classes."""
    from .flatness import analyse
    fl = analyse(net.graph.pattern, net.params, rule="v0.4.4")
    return {"final": fl["final"], "rounds": {int(r["round"]): {"class": r["class"], "e": r.get("e")} for r in fl["rounds"]}}


def run_task(name: str, path: str, variant: str, noise: float, seed: int, deadline: float) -> dict:
    rec: dict = {"name": name, "variant": variant, "noise": noise, "seed": seed}
    if time.time() > deadline:
        rec["skipped"] = "deadline"
        return rec
    t0 = time.perf_counter()
    try:
        net = build_network(G.load(path))
        rec["nodes"] = net.n_nodes
        if variant == "base" and noise == 0:
            rec["count_rule"] = count_rule(net)
        rec.update(st.run_variant(net, variant, noise=noise, seed=seed))
    except Exception as e:  # noqa: BLE001
        rec["error"] = repr(e)
        rec["trace"] = traceback.format_exc()
    rec["wall"] = time.perf_counter() - t0
    return _clean(rec)


def _task(args):
    return run_task(*args)


def load_runs(out: Path) -> dict:
    runs = {}
    if out.exists():
        for line in out.read_text().splitlines():
            if line.strip():
                r = json.loads(line)
                if "skipped" not in r:
                    runs[(r["name"], r["variant"], r.get("noise", 0.0), r.get("seed", 0))] = r
    return runs


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--cache", required=True, type=Path)
    ap.add_argument("--procs", type=int, default=4)
    ap.add_argument("--deadline", type=float, default=170.0, help="minutes after which no task starts")
    ap.add_argument("--big", type=float, default=15.0,
                    help="Level 0 seconds above which a piece gets no 'both' variant, no sensitivity and no tier B")
    ap.add_argument("--large", type=float, default=30.0, help="Level 0 seconds above which a piece is run last")
    ap.add_argument("--noise", type=float, default=0.05)
    ap.add_argument("--only", default="")
    ap.add_argument("--variants", default="")
    ap.add_argument("--stage", default="", choices=("", "focus", "focusB", "rest", "sens"),
                    help="run one stage only (default: every stage in the order above)")
    ap.add_argument("--level0", type=Path, default=None,
                    help="an earlier run's jsonl (e.g. insideout.jsonl) for Level 0 times, to order and size tasks")
    a = ap.parse_args(argv)
    out = a.cache / "slide_transfer.jsonl"
    done = load_runs(out)
    deadline = time.time() + 60 * a.deadline
    only = set(x for x in a.only.split(",") if x)
    # Level 0 times (task order and size) and the disagreement flag (focus pieces)
    secs, focus = {}, set(FOCUS)
    if a.level0 and a.level0.exists():
        for line in a.level0.read_text().splitlines():
            r = json.loads(line)
            if r.get("part") in ("A", "A0") and "base" in r:
                secs[r["name"]] = r["base"]["seconds"]
                if r["base"].get("disagrees"):
                    focus.add(r["name"])
    fixtures = set(G.iter_fixture_names())
    srcs = [t for t in sources(a.cache) if not only or t[0] in only]
    size = {n: len(G.load(p)["graph"]["nodes"]) for n, p in srcs}
    cost = {n: secs.get(n, size[n] / 50.0) for n, _ in srcs}
    first = sorted([t for t in srcs if t[0] in fixtures or t[0] in focus], key=lambda t: (t[0] not in fixtures, cost[t[0]]))
    rest = sorted([t for t in srcs if t not in first], key=lambda t: cost[t[0]])
    tasks = []

    def add(name, path, vs, noise=0.0, seeds=(0,)):
        for v in vs:
            for sd in seeds:
                if (name, v, noise, sd) not in done:
                    tasks.append((name, str(path), v, noise, sd, deadline))
    tier_a = lambda name: [v for v in TIER_A if not (v.startswith("both") and cost[name] > a.big)]  # noqa: E731
    if a.variants:
        for name, path in first + rest:
            add(name, path, [v for v in a.variants.split(",") if v])
    elif a.stage == "focus":        # fixtures and focus pieces, tier A, whatever their size
        for name, path in first:
            add(name, path, tier_a(name))
    elif a.stage == "focusB":       # fixtures and focus pieces, tier B ("both" only up to --big)
        for name, path in first:
            add(name, path, [v for v in TIER_B if not (v.startswith("both") and cost[name] > a.big)])
    elif a.stage == "rest":         # the rest of the corpus, tier A, smallest first
        for name, path in rest:
            add(name, path, tier_a(name))
    elif a.stage == "sens":         # perturbed cold starts, fixtures and focus pieces up to --big
        for name, path in first:
            if cost[name] <= a.big:
                add(name, path, SENS, a.noise, (1, 2, 3))
    else:
        # 1. fixtures and focus pieces, tier A (the costliest variant left out on pieces above --big)
        for name, path in first:
            add(name, path, [v for v in TIER_A if not (v.startswith("both") and cost[name] > a.big)])
        # 2. the rest up to --large, tier A, smallest first
        for name, path in rest:
            if cost[name] <= a.large:
                add(name, path, [v for v in TIER_A if not (v.startswith("both") and cost[name] > a.big)])
        # 3. sensitivity: perturbed cold starts, fixtures and focus pieces up to --big
        if a.noise > 0:
            for name, path in first:
                if cost[name] <= a.big:
                    add(name, path, SENS, a.noise, (1, 2, 3))
        # 4. tier B, smallest first
        for name, path in sorted(first + rest, key=lambda t: cost[t[0]]):
            if cost[name] <= a.big:
                add(name, path, TIER_B)
        # 5. the largest pieces, tier A, as time allows
        for name, path in rest:
            if cost[name] > a.large:
                add(name, path, [v for v in TIER_A if not v.startswith("both")])
    print(f"{len(tasks)} tasks; focus {len(focus)}", file=sys.stderr)
    with Pool(a.procs, maxtasksperchild=20) as pool, out.open("a") as fh:
        for rec in pool.imap_unordered(_task, tasks, chunksize=1):
            fh.write(json.dumps(rec) + "\n")
            fh.flush()
            print(f"{rec['name']} {rec['variant']} {rec.get('seed', 0)} {rec.get('verdict', rec.get('skipped', ''))} "
                  f"{rec.get('wall', 0):.0f}s {rec.get('error', '')}", file=sys.stderr)


if __name__ == "__main__":
    os.environ.setdefault("OMP_NUM_THREADS", "1")
    main()

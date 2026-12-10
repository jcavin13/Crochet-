"""Blocked-view solver convergence (2026-12-10; docs/blocking_solver_convergence_2026-12-10.md).

Runs `blocking.block_flat` as it is on every lab corpus piece (the compiled cache written by
`python -m crolab.bendproto_export --out DIR`, plus the canonical fixtures) and on every source of
`crolab.blocking_refs`, and appends one JSON line per piece to DIR/<tag>.jsonl: the verdict, the
needed stretch, s, the natural size, the `disagrees` count, the run time and, per solve, its
iterations, whether it converged and its final largest gradient component relative to the force
scale f_taut (= k_course x chain stiffness x taut_strain). A piece already in the file is skipped,
so a run can be resumed. The tag names the solver state being measured (for example "before",
"after"); comparing two files gives the before/after table.

  uv run python -m crolab.solver_convergence --cache DIR --tag after [--procs 2] [--only a,b]
  uv run python -m crolab.solver_convergence --cache DIR --table before,after
"""
from __future__ import annotations

import argparse
import json
import math
import time
import traceback
from multiprocessing import Pool
from pathlib import Path

import numpy as np

from . import blocking as B
from . import graph as G
from .network import build_network
from .params import load_sim_config


def sources(cache: Path | None) -> list[tuple[str, str, str]]:
    """(name, path, set) for the lab corpus (cache + fixtures) and the blocking references."""
    from .blocking_refs import sources as ref_sources
    out: dict[str, tuple[str, str, str]] = {}
    if cache is not None:
        idx = json.loads((cache / "index.json").read_text())
        for n in sorted(idx):
            p = cache / f"{n}.graph.json"
            if idx[n].get("compiled") and p.exists():
                out[n] = (n, str(p), "corpus")
    for n in sorted(G.iter_fixture_names()):
        p = G.fixture_graph_path(n)
        if p.exists():
            out[n] = (n, str(p), "fixture")
    for n, p in ref_sources():
        if n not in out:
            out[n] = (n, str(p), "ref")
        elif out[n][2] == "fixture":
            out[n] = (n, out[n][1], "fixture+ref")
    return sorted(out.values())


def f_taut(net, config=None) -> float:
    cfg = config or load_sim_config()
    return float(cfg["k_course"]) * float(net.params.stiffness("ch")) * B.blocking_config(cfg)["taut_strain"]


def run_piece(name: str, path: str, kind: str, retry: bool = True) -> dict:
    rec: dict = {"name": name, "set": kind}
    if hasattr(B, "SOLVE_RETRY"):
        B.SOLVE_RETRY = retry
    log: list = []
    real = B.minimize

    def spy(fun, x0, **kw):
        r = real(fun, x0, **kw)
        log.append(r)
        return r
    B.minimize = spy
    try:
        net = build_network(G.load(path))
        rec["nodes"] = int(net.n_nodes)
        ft = f_taut(net)
        t0 = time.perf_counter()
        res = B.block_flat(net)
        rec["seconds"] = time.perf_counter() - t0
        for k in ("verdict", "reason", "needed", "s", "shown_s", "natural", "converged"):
            v = res.get(k)
            rec[k] = None if v is None else (bool(v) if k == "converged" else v if isinstance(v, str) else float(v))
        rec["disagrees"] = len(res.get("disagrees") or [])
        rec["f_taut"] = ft
        conv = res.get("convergence")
        if conv is not None:
            rec["convergence"] = conv
            rec["solves"] = res.get("solve_reports")
        else:
            # before the convergence report existed: one scipy minimize per solve, in order
            sol = []
            for (s, _c, _st, it, ok), r in zip(res["solves"], log):
                gn = float(np.max(np.abs(r.jac))) if r.jac is not None and r.jac.size else 0.0
                sol.append({"s": float(s), "iters": int(it), "converged": bool(ok), "grad_rel": gn / ft,
                            "message": str(r.message)})
            rec["solves"] = sol
            shown = [x for x in sol if abs(x["s"] - rec["shown_s"]) < 1e-12]
            sh = shown[-1] if shown else None
            rec["convergence"] = None if sh is None else {
                "converged": rec["converged"], "grad_rel": sh["grad_rel"], "iters": sh["iters"]}
    except Exception as e:  # noqa: BLE001
        rec["error"] = repr(e)
        rec["trace"] = traceback.format_exc()[-2000:]
    finally:
        B.minimize = real
    return _clean(rec)


def _clean(x):
    if isinstance(x, dict):
        return {str(k): _clean(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [_clean(v) for v in x]
    if isinstance(x, (np.bool_,)):
        return bool(x)
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, (np.floating, float)):
        return None if not math.isfinite(float(x)) else float(x)
    return x


def _task(a):
    return run_piece(*a)


def load(path: Path) -> dict[str, dict]:
    out = {}
    if path.exists():
        for line in path.read_text().splitlines():
            if line.strip():
                r = json.loads(line)
                out[r["name"]] = r
    return out


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--cache", type=Path, required=True)
    ap.add_argument("--tag", default="")
    ap.add_argument("--procs", type=int, default=2)
    ap.add_argument("--only", default="")
    ap.add_argument("--no-retry", action="store_true", help="solve_pinned without its retry fallback")
    ap.add_argument("--table", default="", help="two tags, before,after: print the comparison table")
    a = ap.parse_args(argv)
    if a.table:
        t0, t1 = a.table.split(",")
        print(table(load(a.cache / f"{t0}.jsonl"), load(a.cache / f"{t1}.jsonl")))
        return
    out = a.cache / f"{a.tag}.jsonl"
    done = load(out)
    only = {x for x in a.only.split(",") if x}
    todo = [t + (not a.no_retry,) for t in sources(a.cache) if t[0] not in done and (not only or t[0] in only)]
    # the largest last, so that a stopped run has the most pieces
    todo.sort(key=lambda t: len(G.load(t[1])["graph"]["nodes"]))
    with Pool(a.procs) as pool, out.open("a") as fh:
        for rec in pool.imap_unordered(_task, todo):
            fh.write(json.dumps(rec) + "\n")
            fh.flush()
            print(f"{rec['name']:48s} {rec.get('verdict', rec.get('error'))!s:22s} "
                  f"conv {rec.get('converged')} {rec.get('seconds', 0):.1f}s", flush=True)


def _pct(x) -> str:
    return "—" if x is None else f"{100 * x:.1f}"


def table(before: dict, after: dict) -> str:
    rows = ["| piece | set | verdict before | verdict after | needed % before | after | converged before | after "
            "| grad/f_taut before | after | s before | after | time s before | after |",
            "|---|---|---|---|---:|---:|---|---|---:|---:|---:|---:|---:|---:|"]
    for n in sorted(set(before) | set(after)):
        b, a = before.get(n, {}), after.get(n, {})
        gb = (b.get("convergence") or {}).get("grad_rel")
        ga = (a.get("convergence") or {}).get("grad_rel")
        rows.append(f"| {n} | {a.get('set', b.get('set'))} | {b.get('verdict', b.get('error', '—'))} | "
                    f"{a.get('verdict', a.get('error', '—'))} | {_pct(b.get('needed'))} | {_pct(a.get('needed'))} | "
                    f"{b.get('converged', '—')} | {a.get('converged', '—')} | "
                    f"{'—' if gb is None else f'{gb:.2g}'} | {'—' if ga is None else f'{ga:.2g}'} | "
                    f"{'—' if b.get('s') is None else round(b['s'], 3)} | {'—' if a.get('s') is None else round(a['s'], 3)} | "
                    f"{b.get('seconds', 0):.1f} | {a.get('seconds', 0):.1f} |")
    return "\n".join(rows)


if __name__ == "__main__":
    main()

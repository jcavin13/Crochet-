"""Bending experiment (2026-12-08), step 3: the free 3D solve on every corpus pattern, today's
network against the angular bending term (crolab.bendproto), compared with the count rule.

Input: the cache written by `python -m crolab.bendproto_export --out DIR` (compiled patterns, the
count rule's class per pattern, the app's reference embedding). Output: one JSON line per run,
appended to DIR/runs.jsonl (a run already there is skipped, so the command can be resumed).

Runs per pattern (configs x starts):
  configs  today            the network as it is (2-hop bend springs)
           straight-<beta>  2-hop bend springs removed, angular form "straight", beta in BETAS
           rest-<beta>      the same with form "rest"
  starts   report           the growth placement crolab.sim uses (P0-P9, with its deterministic
                            P6 perturbation): the start of docs/sim_corpus_report.md
           perturbed        the same plus Gaussian z noise, sd 0.05 x mean round width, added to
                            each round's new nodes; numpy default_rng(crc32(name))
Tolerances: the report's FAST ones (L-BFGS gtol 1e-4 per round, 1e-5 final; scipy's gtol is on
the largest gradient component), at most 20000 iterations per L-BFGS run.

Recorded per run: class, A, W (crolab.metrics.shape_metric, spec/physics.md section 5, tau_flat
from spec/sim_config.json), converged (final run reached gtol, or its largest gradient component
is within 10 x gtol, as crolab.sim), rounds_unsettled, iterations, seconds (wall), energy.
For the start "report" also E_planar: the energy of the same network after an in-plane relaxation
(z held at 0) from the app's reference embedding - a flat state; E_planar < energy means the
free solve stopped in a non-flat state that has more energy than a flat one.

  uv run python -m crolab.bendproto_corpus --cache DIR [--max-nodes N] [--configs a,b] [--only name]
  uv run python -m crolab.bendproto_corpus --cache DIR --table          # markdown tables from runs.jsonl
  uv run python -m crolab.bendproto_corpus --cache DIR --energy-table   # flat vs free energies
  uv run python -m crolab.bendproto_corpus --cache DIR --cost-table     # solve cost against today
"""
from __future__ import annotations

import argparse
import json
import math
import time
import zlib
from pathlib import Path

import numpy as np
from scipy.optimize import minimize

from . import graph as G
from .bendproto import build_triples, bend_energy_and_grad, simulate_bend
from .metrics import shape_metric, uses_pca_axis
from .network import BEND_COURSE, BEND_WALE, build_network
from .params import load_sim_config, select_set
from .sim import energy_and_grad

BETAS = (0.01, 0.1, 1.0)
CONFIGS = ["today"] + [f"straight-{b:g}" for b in BETAS] + [f"rest-{b:g}" for b in BETAS]
STARTS = ("report", "perturbed")
NOISE = 0.05


def parse_config(c: str) -> tuple[float | None, str]:
    if c == "today":
        return None, "straight"
    form, b = c.split("-")
    return float(b), form


def load_reference(cache: Path, name: str, net) -> np.ndarray | None:
    p = cache / f"{name}.ref.json"
    if not p.exists():
        return None
    P = np.array([np.nan if v is None else v for v in json.loads(p.read_text())["P"]], float).reshape(-1, 2)
    if len(P) != net.n_particles:
        return None
    X = np.zeros((net.n_particles, 3))
    X[:, :2] = P
    bad = np.isnan(P[:, 0])
    if bad.any():
        # a particle without a reference position (rare): the mean of its placed spring neighbours
        for _ in range(5):
            for q in np.nonzero(bad)[0]:
                nb = np.concatenate([net.j[net.i == q], net.i[net.j == q]])
                nb = nb[~bad[nb]]
                if len(nb):
                    X[q, :2] = X[nb, :2].mean(axis=0)
                    bad[q] = False
        X[bad, :2] = np.nanmean(X[~bad, :2], axis=0)
    return X


def energy_fn(net, beta, form):
    if beta is None:
        keep = np.ones(net.m, dtype=bool)
        T = None
    else:
        keep = ~np.isin(net.kind, (BEND_COURSE, BEND_WALE))
        T = build_triples(net, beta)
    I, J, L = net.i[keep], net.j[keep], net.L[keep]
    kL, sl = net.k[keep] / L, net.slack[keep]
    n = net.n_particles

    def fun(x):
        E, g = energy_and_grad(x, I, J, L, kL, n, sl)
        if T is not None and T.n:
            E2, g2 = bend_energy_and_grad(x, T, n, form)
            E, g = E + E2, g + g2
        return E, g
    return fun


def planar_energy(net, X0: np.ndarray, beta, form, gtol: float = 1e-5, maxiter: int = 20000) -> tuple[float, np.ndarray, bool]:
    """Relax in the plane z = 0 from X0 (z ignored); returns (energy, positions, converged)."""
    fun = energy_fn(net, beta, form)
    n = net.n_particles

    def f2(xy):
        X = np.zeros((n, 3))
        X[:, :2] = xy.reshape(n, 2)
        E, g = fun(X.ravel())
        return E, g.reshape(n, 3)[:, :2].ravel()
    res = minimize(f2, X0[:, :2].ravel(), jac=True, method="L-BFGS-B",
                   options={"maxiter": maxiter, "maxcor": 20, "gtol": gtol, "ftol": 1e-15, "maxfun": 2 * maxiter})
    X = np.zeros((n, 3))
    X[:, :2] = res.x.reshape(n, 2)
    ok = bool(res.success or float(np.max(np.abs(res.jac))) <= 10 * gtol)
    return float(res.fun), X, ok


def run_one(cache: Path, name: str, config: str, start: str, cfg: dict, net=None) -> dict:
    p = G.load(cache / f"{name}.graph.json")
    net = net or build_network(p, select_set(p), cfg)
    beta, form = parse_config(config)
    noise = NOISE if start == "perturbed" else 0.0
    r = simulate_bend(net, cfg, beta, form, noise=noise, seed=zlib.crc32(name.encode()))
    nn = net.n_nodes
    m = shape_metric(r.positions[:nn], net.particle_round[:nn], cfg, pca=uses_pca_axis(net.graph))
    row = {"name": name, "config": config, "start": start, "nodes": nn, "class": m["class"],
           "A": round(m["A"], 4), "W": round(m["W"], 4), "converged": r.converged,
           "rounds_unsettled": r.rounds_unsettled, "iterations": r.iterations,
           "seconds": round(r.seconds, 2), "energy": r.energy,
           "finite": bool(np.isfinite(r.positions[~np.isnan(r.positions[:, 0])]).all())}
    if start == "report":
        X0 = load_reference(cache, name, net)
        if X0 is not None:
            t0 = time.perf_counter()
            Ep, _, okp = planar_energy(net, X0, beta, form)
            row.update(E_planar=Ep, planar_converged=okp, planar_seconds=round(time.perf_counter() - t0, 2))
    return row


def done_keys(out: Path) -> set:
    if not out.exists():
        return set()
    return {(d["name"], d["config"], d["start"]) for d in map(json.loads, out.read_text().splitlines()) if d}


def main_run(a) -> None:
    cache = Path(a.cache)
    idx = json.loads((cache / "index.json").read_text())
    names = sorted((k for k, v in idx.items() if v.get("compiled")), key=lambda k: (idx[k]["nodes"], k))
    if a.only:
        names = [k for k in names if k in a.only.split(",")]
    if a.max_nodes:
        names = [k for k in names if idx[k]["nodes"] <= a.max_nodes]
    if a.min_nodes:
        names = [k for k in names if idx[k]["nodes"] > a.min_nodes]
    configs = a.configs.split(",") if a.configs else CONFIGS
    starts = a.starts.split(",") if a.starts else list(STARTS)
    out = cache / "runs.jsonl"
    have = done_keys(out)
    cfg = load_sim_config()
    for name in names:
        p = G.load(cache / f"{name}.graph.json")
        net = build_network(p, select_set(p), cfg)
        for c in configs:
            for s in starts:
                if (name, c, s) in have:
                    continue
                row = run_one(cache, name, c, s, cfg, net)
                row["analytic"] = idx[name]["analytic"]
                with out.open("a") as f:
                    f.write(json.dumps(row) + "\n")
                print(f"{name} {c} {s}: {row['class']} (A {row['A']:.2f} W {row['W']:.2f}) "
                      f"{'conv' if row['converged'] else 'NOT conv'} {row['iterations']} it {row['seconds']} s", flush=True)


# ------------------------------------------------------------------------------------------
# tables
# ------------------------------------------------------------------------------------------
def load_runs(cache: Path) -> list[dict]:
    return [json.loads(x) for x in (cache / "runs.jsonl").read_text().splitlines() if x]


def tables(cache: Path) -> str:
    idx = json.loads((cache / "index.json").read_text())
    runs = load_runs(cache)
    by = {(d["name"], d["config"], d["start"]): d for d in runs}
    configs = [c for c in CONFIGS if any(k[1] == c for k in by)]
    # patterns with every config and both starts
    names = sorted({k[0] for k in by})
    full = [n for n in names if all((n, c, s) in by for c in configs for s in STARTS)]
    lines = [f"Patterns with all {len(configs)} configs x {len(STARTS)} starts: {len(full)} of {len(idx)}.", ""]
    lines += ["| config | start | agree (all) | agree (count rule flat) | agree (count rule cup/ruffle) | sim flat / cup / ruffle | converged | median iterations | total wall s | E_planar < E_free |",
              "|---|---|---:|---:|---:|---|---:|---:|---:|---:|"]
    nf = [n for n in full if idx[n]["analytic"] == "flat"]
    ncr = [n for n in full if idx[n]["analytic"] in ("cup", "ruffle")]
    for c in configs:
        for s in STARTS:
            rs = [by[(n, c, s)] for n in full]
            ag = sum(r["class"] == idx[r["name"]]["analytic"] for r in rs)
            agf = sum(by[(n, c, s)]["class"] == "flat" for n in nf)
            agc = sum(by[(n, c, s)]["class"] == idx[n]["analytic"] for n in ncr)
            cls = [sum(r["class"] == k for r in rs) for k in ("flat", "cup", "ruffle")]
            conv = sum(r["converged"] for r in rs)
            it = int(np.median([r["iterations"] for r in rs])) if rs else 0
            wall = sum(r["seconds"] for r in rs)
            lower = "" if s != "report" else str(sum(1 for r in rs if "E_planar" in r and r["E_planar"] < r["energy"] - 1e-9 * max(1, abs(r["energy"]))))
            lines.append(f"| {c} | {s} | {ag}/{len(rs)} | {agf}/{len(nf)} | {agc}/{len(ncr)} | {cls[0]} / {cls[1]} / {cls[2]} | {conv}/{len(rs)} | {it} | {wall:.0f} | {lower} |")
    # fidelity of the Python mirror: 'today' / report start against the app's committed report
    rep = Path(__file__).resolve().parents[3] / "docs" / "sim_corpus_report.md"
    if rep.exists():
        ts = {}
        for ln in rep.read_text().splitlines():
            c = [x.strip() for x in ln.split("|")]
            if len(c) > 6 and c[1] in idx:
                ts[c[1]] = c[5]
        both = [n for n in full if n in ts]
        same = [n for n in both if by[(n, "today", "report")]["class"] == ts[n]]
        lines += ["", f"Python mirror, config today / start report, against the app's docs/sim_corpus_report.md: same class on {len(same)} of {len(both)} patterns"
                  + (f"; differs on {', '.join(sorted(set(both) - set(same)))}." if len(same) < len(both) else ".")]
    # stability: class changed between the two starts
    lines += ["", "| config | class differs between the two starts | of |", "|---|---:|---:|"]
    for c in configs:
        diff = [n for n in full if by[(n, c, "report")]["class"] != by[(n, c, "perturbed")]["class"]]
        lines.append(f"| {c} | {len(diff)} | {len(full)} |")
    # per pattern
    lines += ["", "| pattern | nodes | count rule | " + " | ".join(configs) + " |",
              "|---|---:|---|" + "---|" * len(configs)]
    for n in sorted(full, key=lambda n: n):
        cells = []
        for c in configs:
            a, b = by[(n, c, "report")], by[(n, c, "perturbed")]
            mark = "" if a["class"] == idx[n]["analytic"] else "*"
            cc = a["class"] + mark + ("" if a["class"] == b["class"] else f" / {b['class']}")
            if not a["converged"] or not b["converged"]:
                cc += " (nc)"
            cells.append(cc)
        lines.append(f"| {n} | {idx[n]['nodes']} | {idx[n]['analytic']}{' (loose loops)' if idx[n].get('slackOnly') else ''} | " + " | ".join(cells) + " |")
    # patterns run with fewer configs / starts (the large ones)
    part = [n for n in names if n not in full]
    if part:
        cs = [c for c in CONFIGS if any((n, c, "report") in by for n in part)]
        lines += ["", f"Patterns run with a subset of configs, start 'report' only: {len(part)}.", "",
                  "| pattern | nodes | count rule | " + " | ".join(f"{c} (class, converged, wall s)" for c in cs) + " |",
                  "|---|---:|---|" + "---|" * len(cs)]
        for n in sorted(part, key=lambda n: idx[n]["nodes"]):
            cells = []
            for c in cs:
                r = by.get((n, c, "report"))
                cells.append("—" if r is None else f"{r['class']}{'' if r['class'] == idx[n]['analytic'] else '*'}, "
                             f"{'yes' if r['converged'] else 'no'}, {r['seconds']:.0f}")
            lines.append(f"| {n} | {idx[n]['nodes']} | {idx[n]['analytic']} | " + " | ".join(cells) + " |")
    return "\n".join(lines)


def cost_table(cache: Path) -> str:
    """Solve cost against 'today' over the patterns run with every config and both starts."""
    by = {(d["name"], d["config"], d["start"]): d for d in load_runs(cache)}
    names = sorted({k[0] for k in by})
    full = [n for n in names if all((n, c, s) in by for c in CONFIGS for s in STARTS)]
    out = [f"{len(full)} patterns x {len(STARTS)} starts", "",
           "| config | total wall s | median wall-time ratio to today | 90th percentile | median iteration ratio | not converged |",
           "|---|---:|---:|---:|---:|---:|"]
    for c in CONFIGS:
        rs = [(by[(n, c, s)], by[(n, "today", s)]) for n in full for s in STARTS]
        t = [a["seconds"] / max(b["seconds"], 1e-3) for a, b in rs]
        it = [a["iterations"] / max(b["iterations"], 1) for a, b in rs]
        out.append(f"| {c} | {sum(a['seconds'] for a, _ in rs):.0f} | {np.median(t):.2f} | {np.percentile(t, 90):.2f} | "
                   f"{np.median(it):.2f} | {sum(not a['converged'] for a, _ in rs)} of {len(rs)} |")
    return "\n".join(out)


def energy_table(cache: Path, configs=("today", "straight-0.1", "straight-1", "rest-1")) -> str:
    """Is a flat state available at lower energy than the free solve's result? Per group of patterns
    (count rule flat and the sim agrees / disagrees; count rule cup or ruffle), start 'report':
    the median of the energies as an rms-strain equivalent sqrt(2 E / sum(k L)) (the strain every
    spring would carry if the energy were spread evenly), for the in-plane relaxed reference
    embedding (E_planar) and the free 3D result, and how often E_planar > E_free."""
    idx = json.loads((cache / "index.json").read_text())
    by = {(d["name"], d["config"], d["start"]): d for d in load_runs(cache)}
    cfg = load_sim_config()
    kl = {}
    out = ["| config | group | patterns | median rms-strain equivalent, flat (in-plane relaxed reference) | median, free 3D result | flat state has more energy than the free result |",
           "|---|---|---:|---:|---:|---:|"]
    for c in configs:
        grp: dict[str, list] = {"count rule flat, sim flat": [], "count rule flat, sim not flat": [], "count rule cup or ruffle": []}
        for (n, cc, s), r in sorted(by.items()):
            if cc != c or s != "report" or "E_planar" not in r or idx[n]["analytic"] == "n/a":
                continue
            if n not in kl:
                p = G.load(cache / f"{n}.graph.json")
                net = build_network(p, select_set(p), cfg)
                kl[n] = float(np.sum(net.k * net.L))
            a = idx[n]["analytic"]
            key = "count rule cup or ruffle" if a != "flat" else ("count rule flat, sim flat" if r["class"] == "flat" else "count rule flat, sim not flat")
            grp[key].append((math.sqrt(2 * r["E_planar"] / kl[n]), math.sqrt(2 * max(r["energy"], 0) / kl[n]), r["E_planar"] > r["energy"]))
        for k, v in grp.items():
            if not v:
                continue
            v = np.array(v, float)
            out.append(f"| {c} | {k} | {len(v)} | {np.median(v[:, 0]) * 100:.1f} % | {np.median(v[:, 1]) * 100:.1f} % | {int(v[:, 2].sum())} of {len(v)} |")
    return "\n".join(out)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--cache", required=True)
    ap.add_argument("--max-nodes", type=int, default=0)
    ap.add_argument("--min-nodes", type=int, default=0)
    ap.add_argument("--configs", default="")
    ap.add_argument("--starts", default="")
    ap.add_argument("--only", default="")
    ap.add_argument("--table", action="store_true")
    ap.add_argument("--energy-table", action="store_true")
    ap.add_argument("--cost-table", action="store_true")
    a = ap.parse_args()
    if a.table:
        print(tables(Path(a.cache)))
    elif a.energy_table:
        print(energy_table(Path(a.cache)))
    elif a.cost_table:
        print(cost_table(Path(a.cache)))
    else:
        main_run(a)


if __name__ == "__main__":
    main()

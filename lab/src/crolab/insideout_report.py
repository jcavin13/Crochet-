"""Inside-out blocking experiment (2026-12-09): tables and figures from DIR/insideout.jsonl
(crolab.insideout_corpus). Prints markdown; with --fig-dir writes the three JPG figures.

  uv run python -m crolab.insideout_report --cache DIR [--app DIR/appblock.json] [--fig-dir ../docs/feedback]
"""
from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path

import numpy as np

from .insideout_corpus import load_runs

RANK = {"blocks flat": 0, "firm pinning": 1, "will not block flat": 2, "not judged": -1}
SHORT = {"blocks flat": "flat", "firm pinning": "firm", "will not block flat": "will not", "not judged": "n/j"}
FOCUS_EXTRA = ["vintage-white-cosy-rosette-8", "vintage-priscilla-gap-shell-rosette-6", "hyperbolic_plane"]
CTAB = ["flat_sc_circle", "flat_dc_circle", "simple_doily", "hyperbolic_plane", "sunburst-dtr-doily-20",
        "spiral-sc-mat-fan-edge", "vintage-beeton-doyley-mesh-wheel-8", "vintage-white-cosy-rosette-8",
        "vintage-priscilla-gap-shell-rosette-6", "vintage-beeton-doyley-rosette-8", "wheel-mesh-centrepiece-8",
        "vintage-lambert-star-bottom-7", "vintage-white-fringe-wheel-20", "vintage-beeton-doyley-star-16"]
PROFILE = ["sunburst-dtr-doily-20", "vintage-beeton-doyley-mesh-wheel-8", "vintage-white-cosy-rosette-8"]


def pct(x, d=0):
    return "—" if x is None else f"{100 * x:.{d}f} %"


def v(rec, key):
    return SHORT.get(rec[key]["verdict"], rec[key]["verdict"]) if rec and key in rec and "verdict" in rec[key] else "—"


def configs(runs):
    """(label, part, key) of every block_flat variant."""
    return [("cold", "A", "cold"), ("staged absent", "A", "absent"), ("staged frozen", "A", "frozen"),
            ("B taut k=1", "Bt", "k1"), ("B taut k=2", "Bt", "k2"), ("B taut k=3", "Bt", "k3"),
            ("B taut k=1 fixed", "Bt", "fixed1"), ("B taut k=1 cold trials", "Btc", "k1"),
            ("B neutral k=1", "Bn", "k1"), ("B neutral k=2", "Bn", "k2"), ("B neutral k=3", "Bn", "k3")]


def names(runs, corpus_only=True):
    out = sorted({n for n, _ in runs})
    return out


def transitions(runs, pieces, part, key):
    moved = []
    same = n = 0
    for name in pieces:
        a, b = runs.get((name, "A")), runs.get((name, part))
        if not a or not b or "base" not in a or key not in (b if part != "A" else a):
            continue
        rec = a if part == "A" else b
        base, new = a["base"]["verdict"], rec[key]["verdict"]
        n += 1
        if base == new:
            same += 1
        else:
            moved.append((name, base, new))
    return n, same, moved


def main(argv=None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", required=True, type=Path)
    ap.add_argument("--app", type=Path)
    ap.add_argument("--fig-dir", type=Path)
    a = ap.parse_args(argv)
    runs = load_runs(a.cache / "insideout.jsonl")
    idx = json.loads((a.cache / "index.json").read_text())
    corpus = sorted(n for n in idx if (n, "A") in runs)
    fixtures = sorted({n for n, _ in runs} - set(idx))
    app = json.loads(a.app.read_text()) if a.app and a.app.exists() else {}
    errs = [(n, p, r.get("error")) for (n, p), r in runs.items() if r.get("error")]
    print(f"runs: {len(runs)}; corpus pieces with part A: {len(corpus)} of {len(idx)}; fixtures: {fixtures}")
    for n, p, e in errs:
        print(f"ERROR {n} {p}: {e}")
    missing = sorted({n for n in idx for p in ("A", "Bt", "Bn") if (n, p) not in runs})
    print("pieces missing a full part:", missing)
    print("reduced runs:", sorted((n, p) for (n, p) in runs if p in ("A0", "Bt1")))

    # parity with the app's verdicts
    if app:
        diff = [(n, app[n]["verdict"], runs[(n, "A")]["base"]["verdict"]) for n in corpus
                if n in app and "verdict" in app[n] and "base" in runs[(n, "A")]
                and app[n]["verdict"] != runs[(n, "A")]["base"]["verdict"]]
        print(f"\nlab base verdict = app verdict on {len(corpus) - len(diff)} of {len(corpus)}; differ: {diff}")
        dis = sorted(n for n in app if app[n].get("disagrees"))
        print("app disagreement pieces:", len(dis))
    else:
        dis = []

    # ---- verdict changes per configuration ---------------------------------------------------
    print("\n### Verdicts against block_flat as it is (corpus)\n")
    print("| configuration | pieces | same verdict | flatter | less flat | changes |")
    print("|---|---:|---:|---:|---:|---|")
    for lab, part, key in configs(runs):
        n, same, moved = transitions(runs, corpus, part, key)
        fl = [m for m in moved if RANK[m[2]] < RANK[m[1]]]
        ls = [m for m in moved if RANK[m[2]] > RANK[m[1]]]
        ch = "; ".join(f"{m[0]} ({SHORT[m[1]]} → {SHORT[m[2]]})" for m in moved)
        print(f"| {lab} | {n} | {same} | {len(fl)} | {len(ls)} | {ch} |")
    print("\nstaged against cold (the same cold start, relaxed all at once):")
    for var in ("absent", "frozen"):
        moved = [(n, runs[(n, "A")]["cold"]["verdict"], runs[(n, "A")][var]["verdict"]) for n in corpus
                 if "cold" in runs[(n, "A")] and runs[(n, "A")]["cold"]["verdict"] != runs[(n, "A")][var]["verdict"]]
        print(f"  {var}: {len(moved)} of {len(corpus)} differ: " + "; ".join(f"{m[0]} ({SHORT[m[1]]} → {SHORT[m[2]]})" for m in moved))
    print("\nshown state not converged (corpus + fixtures):")
    allq = corpus + fixtures
    for lab, part, key in [("base", "A", "base")] + configs(runs):
        recs = [runs[(n, part)][key] for n in allq if (n, part) in runs and key in runs[(n, part)]]
        print(f"  {lab}: {sum(1 for r in recs if not r['converged'])} of {len(recs)}")
    tot = Counter()
    for (n, p_), r in runs.items():
        for k, x in (r.get("retries") or {}).items():
            tot[(p_, k)] += x
    print("  solver retries (calls / failed / rescued) per part:",
          {p_: (tot[(p_, 'calls')], tot[(p_, 'failed')], tot[(p_, 'rescued')]) for p_ in ("A", "Bt", "Bn", "Btc", "Bt1")})
    print("\nfixtures:")
    for name in fixtures:
        A, Bt, Bn = runs.get((name, "A")), runs.get((name, "Bt")), runs.get((name, "Bn"))
        print(f"  {name}: base {v(A, 'base')}; cold {v(A, 'cold')}; absent {v(A, 'absent')}; frozen {v(A, 'frozen')}; "
              f"taut k1/k2/k3 {v(Bt, 'k1')}/{v(Bt, 'k2')}/{v(Bt, 'k3')}; fixed {v(Bt, 'fixed1')}; "
              f"neutral {v(Bn, 'k1')}/{v(Bn, 'k2')}/{v(Bn, 'k3')}")

    # ---- A: same pins, same size: different minimum? ------------------------------------------
    print("\n### A: final state at the base's pin-out size, against a cold all-at-once solve (both converged)\n")
    allp = corpus + fixtures
    for var in ("absent", "frozen", "unpinnedB"):
        rows = [runs[(n, "A")]["same_s"][var] for n in allp if (n, "A") in runs and var in runs[(n, "A")].get("same_s", {})
                and runs[(n, "A")]["same_s"]["cold"]["ok"] and runs[(n, "A")]["same_s"][var]["ok"]]
        if not rows:
            continue
        ratio = np.array([r["ratio"] for r in rows if r["ratio"] is not None])
        mx = np.array([r["max"] for r in rows])
        dc = np.array([r["dcourse"] for r in rows])
        line = [f"{var}: n={len(rows)}"]
        for th in (1e-4, 1e-3, 1e-2):
            line.append(f"|dE|/E>{th:g}: {int(np.sum(np.abs(ratio - 1) > th))} (lower {int(np.sum(ratio < 1 - th))}, higher {int(np.sum(ratio > 1 + th))})")
        for th in (0.1, 1.0):
            line.append(f"max move>{th:g} w: {int(np.sum(mx > th))}")
        line.append(f"course strain change > 1 %: {int(np.sum(dc > 0.01))}; median ratio {np.median(ratio):.4f}, "
                    f"min {ratio.min():.3f}, max {ratio.max():.3f}; not converged {sum(1 for r in rows if not r['ok'])}")
        print("; ".join(line))
    print("\nlargest energy differences (|ratio - 1| > 1e-2):")
    for n in allp:
        r = runs.get((n, "A"))
        if not r or "same_s" not in r:
            continue
        ss = r["same_s"]
        parts = [f"{var} {ss[var]['ratio']:.3f} (max move {ss[var]['max']:.1f} w)" for var in ("absent", "frozen", "unpinnedB")
                 if var in ss and ss[var]["ratio"] is not None and abs(ss[var]["ratio"] - 1) > 1e-2]
        if parts:
            print(f"  {n} (s {ss['s']:.3f}, cold E {ss['cold']['E']:.4g}{'' if ss['cold']['ok'] else ' NOT CONVERGED'}): " + "; ".join(parts))

    # ---- B: hidden fullness ---------------------------------------------------------------
    print("\n### B: what the pins hold (corpus + fixtures)\n")
    print("| configuration | pieces | blocks flat / firm / will not | flat or firm with a pinned inner round compressed > 10 % | flat or firm with wale stretch > 20 % | flat or firm with wale compression > 10 % |")
    print("|---|---:|---|---:|---:|---:|")
    for lab, part, key in [("edge only (base)", "A", "base")] + [c for c in configs(runs) if c[1] != "A"]:
        recs = [(n, runs[(n, part)][key]) for n in allp if (n, part) in runs and key in runs[(n, part)]]
        if part == "A":
            recs = [(n, r) for n, r in recs if (n, "Bt") in runs and "k1" in runs[(n, "Bt")]]
        c = Counter(r["verdict"] for _, r in recs)
        ok = [(n, r) for n, r in recs if r["verdict"] in ("blocks flat", "firm pinning")]
        ic = [n for n, r in ok if r["inner_compression"] > 0.10]
        ws = [n for n, r in ok if r["wale_stretch"] > 0.20]
        wc = [n for n, r in ok if r["wale_compression"] > 0.10]
        print(f"| {lab} | {len(recs)} | {c['blocks flat']} / {c['firm pinning']} / {c['will not block flat']} | "
              f"{len(ic)} | {len(ws)} | {len(wc)} |")

    # ---- focus tables -------------------------------------------------------------------------
    focus = []
    for n in dis:
        focus.append((n, "disagreement"))
    for n in corpus:
        if n in app and app[n].get("verdict") in ("firm pinning", "will not block flat") and n not in dis:
            focus.append((n, SHORT[app[n]["verdict"]]))
    for n in FOCUS_EXTRA:
        if n not in [f[0] for f in focus]:
            focus.append((n, "asked"))
    print("\n### Focus pieces\n")
    print("| piece | why | edge only: verdict, needed, s | staged absent / frozen | B taut k=1: verdict, needed | worst course stretch / compression (inner) | worst wale stretch / compression | E / E edge-only | B taut k=2 / k=3 | B neutral k=1 / 2 / 3 | k=1 fixed |")
    print("|---|---|---|---|---|---|---|---:|---|---|---|")
    for n, why in focus:
        A, Bt, Bn = runs.get((n, "A")), runs.get((n, "Bt")), runs.get((n, "Bn"))
        if not A and (n, "A0") in runs:
            A, Bt = runs[(n, "A0")], runs.get((n, "Bt1"))
            why += " (reduced run)"
        if not A or "base" not in A:
            print(f"| {n} | {why} | not run | | | | | | | | |")
            continue
        b = A["base"]
        k1 = Bt.get("k1") if Bt else None
        if k1:
            st = f"{pct(k1['stretch'])} / {pct(k1['inner_compression'])}"
            wl = f"{pct(k1['wale_stretch'])} / {pct(k1['wale_compression'])}"
            er = f"{k1['energy'] / b['energy']:.2f}" if b["energy"] > 0 else "—"
            k1s = f"{SHORT[k1['verdict']]}, {pct(k1['needed'])}"
        else:
            st = wl = er = "—"
            k1s = Bt.get("skipped", "—") if Bt else "—"
        print(f"| {n} | {why} | {SHORT[b['verdict']]}, {pct(b['needed'])}, {b['shown_s']:.2f} | {v(A, 'absent')} / {v(A, 'frozen')} | "
              f"{k1s} | {st} | {wl} | {er} | {v(Bt, 'k2')} / {v(Bt, 'k3')} | {v(Bn, 'k1')} / {v(Bn, 'k2')} / {v(Bn, 'k3')} | {v(Bt, 'fixed1')} |")

    # ---- greedy radii vs edge-only, all rounds ---------------------------------------------------
    print("\n### Greedy ring scales (taut, k=1): spread over the corpus\n")
    lams, bounds, used = [], Counter(), Counter()
    for n in allp:
        Bt = runs.get((n, "Bt"))
        if not Bt or "greedy1" not in Bt:
            continue
        for r in Bt["greedy1"]:
            if r.get("pinned"):
                lams.append(r["lam"])
                bounds[r["bound"]] += 1
                used[r["rule"]] += 1
            else:
                bounds["not pinned"] += 1
    if lams:
        q = np.percentile(lams, [5, 25, 50, 75, 95])
        print(f"rings {len(lams)}; lam percentiles 5/25/50/75/95: {', '.join(f'{x:.3f}' for x in q)}; bounds {dict(bounds)}")
    for rule, part in (("neutral", "Bn"),):
        ls, bd, us = [], Counter(), Counter()
        for n in allp:
            R = runs.get((n, part))
            if R and "greedy1" in R:
                for r in R["greedy1"]:
                    if r.get("pinned"):
                        ls.append(r["lam"])
                        bd[r["bound"]] += 1
                        us[r["rule"]] += 1
        if ls:
            q = np.percentile(ls, [5, 25, 50, 75, 95])
            print(f"{rule}: rings {len(ls)}; lam percentiles: {', '.join(f'{x:.3f}' for x in q)}; bounds {dict(bd)}; rule used {dict(us)}")

    # ---- C: greedy vs joint ------------------------------------------------------------------
    print("\n### C: greedy against joint ring scales (taut, k = 1)\n")
    print("| piece | rings | max abs(lam joint - lam greedy) | median | edge lam greedy / joint | Phi greedy → joint | E joint / E greedy | worst pull/f_taut at greedy end | converged |")
    print("|---|---:|---:|---:|---|---|---:|---:|---|")
    dl = []
    for n in allp:
        Bt = runs.get((n, "Bt"))
        if not Bt or "joint" not in Bt or "error" in Bt["joint"]:
            continue
        j = Bt["joint"]
        d = np.abs(np.array(j["lam_joint"]) - np.array(j["lam_greedy"]))
        dl.append((n, float(d.max()), float(np.median(d))))
        pg = max(abs(x / j["f_taut"] - 1) for x in j["pull_greedy"])
        if n not in CTAB:
            continue
        print(f"| {n} | {len(d)} | {d.max():.3f} | {np.median(d):.3f} | {j['lam_greedy'][-1]:.3f} / {j['lam_joint'][-1]:.3f} | "
              f"{j['phi_greedy']:.4g} → {j['phi_joint']:.4g} | {j['E_joint'] / j['E_greedy'] if j['E_greedy'] else float('nan'):.3f} | "
              f"{pg:.1f} | {'yes' if j['converged'] else 'no'} |")
    if dl:
        conv = [n for n in allp if (n, "Bt") in runs and runs[(n, "Bt")].get("joint", {}).get("converged")]
        mx = np.array([x[1] for x in dl])
        mxc = np.array([x[1] for x in dl if x[0] in conv])
        pulls = [max(abs(x / runs[(n, "Bt")]["joint"]["f_taut"] - 1) for x in runs[(n, "Bt")]["joint"]["pull_greedy"]) for n, *_ in dl]
        print(f"\njoint converged on {len(conv)} of {len(dl)}; on those max |dlam| median {np.median(mxc):.3f}, "
              f"90th pct {np.percentile(mxc, 90):.3f}, <= 0.02: {int(np.sum(mxc <= 0.02))}, <= 0.05: {int(np.sum(mxc <= 0.05))}; "
              f"greedy end pulls: median worst ring {np.median(pulls):.1f} x f_taut off")
        print(f"\npieces {len(dl)}: max |dlam| median {np.median(mx):.3f}, 90th pct {np.percentile(mx, 90):.3f}; "
              f"<= 0.02: {int(np.sum(mx <= 0.02))}; <= 0.05: {int(np.sum(mx <= 0.05))}")

    # ---- F: profiles ---------------------------------------------------------------------------
    print("\n### F: per-round radius profiles (mm, stitch tops)\n")
    for n in PROFILE:
        A, Bt = runs.get((n, "A")), runs.get((n, "Bt"))
        if not A or not Bt or "greedy1" not in Bt:
            print(f"{n}: not run")
            continue
        fl = A["flatness"]
        base_r = A["base"]["rounds"]
        k1r = Bt["k1"]["rounds"]
        jr = Bt.get("joint", {}).get("radius_joint", {})
        print(f"\n{n} (edge-only shown s {A['base']['shown_s']:.3f}; B taut k=1 shown s {Bt['k1']['shown_s']:.3f})\n")
        print("| round | flatness rho (drawn, E2) | v0.4.1 fit rho | flatness hand-on r | greedy lam | greedy ring radius (mm) | B k=1 blocked radius | joint radius | edge-only blocked radius |")
        print("|---|---:|---:|---:|---:|---:|---:|---:|---:|")
        for row in Bt["greedy1"]:
            r = row["round"]
            f = fl.get(str(r), {})
            print(f"| {r + 1} | {_f(row.get('rho_drawn'))} | {_f(f.get('fit_rho'))} | {_f(f.get('r'))} | "
                  f"{_f(row.get('lam'), 3)} | {_f(row.get('radius'))} | {_f((k1r.get(str(r)) or {}).get('radius'))} | "
                  f"{_f(jr.get(str(r)))} | {_f((base_r.get(str(r)) or {}).get('radius'))} |")

    print("\n### Greedy radii: warm against cold trial starts (taut, k = 1)\n")
    dd, vv = [], []
    for n in allp:
        Bt, Bc = runs.get((n, "Bt")), runs.get((n, "Btc"))
        if not Bt or not Bc or "greedy1" not in Bt or "greedy1" not in Bc:
            continue
        a_ = {r["round"]: r["lam"] for r in Bt["greedy1"] if r.get("pinned")}
        b_ = {r["round"]: r["lam"] for r in Bc["greedy1"] if r.get("pinned")}
        d = [abs(a_[r] - b_[r]) for r in a_ if r in b_]
        if d:
            dd.append((n, max(d)))
        if Bt["k1"]["verdict"] != Bc["k1"]["verdict"]:
            vv.append((n, Bt["k1"]["verdict"], Bc["k1"]["verdict"]))
    if dd:
        m = np.array([x[1] for x in dd])
        print(f"pieces {len(dd)}: largest |dlam| per piece median {np.median(m):.3f}, 90th pct {np.percentile(m, 90):.3f}, "
              f"max {m.max():.3f} ({max(dd, key=lambda x: x[1])[0]}); > 0.05 on {int(np.sum(m > 0.05))}")
        print("verdict differs:", "; ".join(f"{n} ({SHORT[x]} → {SHORT[y]})" for n, x, y in vv) or "none")
    print("\n### Largest pieces (reduced runs)\n")
    for n in sorted({n for (n, p_) in runs if p_ in ("A0", "Bt1")}):
        A0, B1 = runs.get((n, "A0")), runs.get((n, "Bt1"))
        b = A0.get("base") if A0 else None
        k = B1.get("k1") if B1 else None
        print(f"  {n}: edge only {b and SHORT[b['verdict']]} {b and pct(b['needed'])} ({A0 and round(A0['seconds'])} s); "
              f"B taut k=1 {k and SHORT[k['verdict']]} {k and pct(k['needed'])}, wale stretch {k and pct(k['wale_stretch'])}, "
              f"inner compression {k and pct(k['inner_compression'])} ({B1 and round(B1['seconds'])} s)")

    if a.fig_dir:
        figures(runs, corpus, fixtures, a.fig_dir, a.cache)
        pictures(a.fig_dir, a.cache)


def _f(x, d=1):
    return "—" if x is None else f"{x:.{d}f}"


def figures(runs, corpus, fixtures, fig_dir: Path, cache: Path) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig_dir.mkdir(parents=True, exist_ok=True)
    allp = corpus + fixtures
    # 1. needed stretch: edge-only against pins in every round (taut k=1, neutral k=1)
    f, axs = plt.subplots(1, 2, figsize=(11, 5))
    col = {"blocks flat": "#2a7", "firm pinning": "#d90", "will not block flat": "#c33", "not judged": "#999"}
    for ax, (part, key, title) in zip(axs, (("Bt", "k1", "pins in every round, rule taut"),
                                           ("Bn", "k1", "pins in every round, rule neutral"))):
        for n in allp:
            A, Bx = runs.get((n, "A")), runs.get((n, part))
            if not A or not Bx or key not in Bx or "base" not in A:
                continue
            x, y = A["base"]["needed"], Bx[key]["needed"]
            ax.scatter(max(x, 1e-3), max(y, 1e-3), c=col[Bx[key]["verdict"]], s=22,
                       edgecolors=col[A["base"]["verdict"]], linewidths=1.5)
            if n in FOCUS_EXTRA:
                ax.annotate(n.replace("vintage-", ""), (max(x, 1e-3), max(y, 1e-3)), fontsize=7)
        ax.set_xscale("log")
        ax.set_yscale("log")
        lim = (1e-3, 20)
        ax.plot(lim, lim, color="#888", lw=0.8)
        for t in (0.1, 0.2):
            ax.axvline(t, color="#bbb", lw=0.6, ls="--")
            ax.axhline(t, color="#bbb", lw=0.6, ls="--")
        ax.set_xlim(lim)
        ax.set_ylim(lim)
        ax.set_xlabel("needed, edge-only pins (as now)")
        ax.set_ylabel("needed, " + title)
        ax.set_title(title, fontsize=10)
    from matplotlib.lines import Line2D
    axs[0].legend(handles=[Line2D([], [], marker="o", ls="", color=c, label=k) for k, c in col.items()],
                  fontsize=8, loc="upper left", title="fill: new verdict; ring: old", title_fontsize=8)
    f.suptitle("Needed stretch (0.1 % floor; dashed: t1, t2) — corpus and fixtures", fontsize=11)
    f.tight_layout()
    f.savefig(fig_dir / "2026-12-09-insideout-needed.jpg", pil_kwargs={"quality": 85}, dpi=110)
    plt.close(f)
    # 2. radius profiles
    f, axs = plt.subplots(1, len(PROFILE), figsize=(5 * len(PROFILE), 4.5))
    for ax, n in zip(np.atleast_1d(axs), PROFILE):
        A, Bt = runs.get((n, "A")), runs.get((n, "Bt"))
        if not A or not Bt or "greedy1" not in Bt:
            continue
        rows = Bt["greedy1"]
        rr = [r["round"] for r in rows]
        fl = A["flatness"]

        def series(fn):
            return [fn(r) for r in rr]
        ax.plot([r + 1 for r in rr], series(lambda r: _get(fl, r, "rho")), "k--", label="flatness ρ (reference embedding)")
        ax.plot([r + 1 for r in rr], series(lambda r: _get(fl, r, "fit_rho")), "k:", label="v0.4.1 fit ρ")
        ax.plot([r + 1 for r in rr], series(lambda r: _get(fl, r, "r")), color="#999", ls="-.", label="flatness hand-on r")
        ax.plot([r["round"] + 1 for r in rows], [r.get("radius") for r in rows], "o-", color="#26a", label="greedy ring (taut, k=1)")
        ax.plot([r + 1 for r in rr], series(lambda r: (Bt["k1"]["rounds"].get(str(r)) or {}).get("radius")), "s-",
                color="#2a7", ms=4, label="blocked, pins in every round")
        ax.plot([r + 1 for r in rr], series(lambda r: (A["base"]["rounds"].get(str(r)) or {}).get("radius")), "^-",
                color="#c33", ms=4, label="blocked, edge pins only")
        ax.set_title(n, fontsize=9)
        ax.set_xlabel("round")
        ax.set_ylabel("mean stitch-top radius (mm)")
    np.atleast_1d(axs)[0].legend(fontsize=7)
    f.tight_layout()
    f.savefig(fig_dir / "2026-12-09-insideout-profiles.jpg", pil_kwargs={"quality": 85}, dpi=110)
    plt.close(f)


PICTURES = ["hyperbolic_plane", "vintage-white-cosy-rosette-8", "vintage-priscilla-gap-shell-rosette-6"]


def pictures(fig_dir: Path, cache: Path) -> None:
    """Blocked states drawn: edge pins only, pins in every round (taut), and (neutral rule, fixed inner
    pins) -- springs coloured by strain."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.collections import LineCollection

    from . import graph as G
    from . import insideout as io
    from .network import build_network
    cols = [("edge pins only (as now)", None), ("pins in every round, taut rule", ("taut", True)),
            ("pins in every round, neutral rule, fixed", ("neutral", False))]
    f, axs = plt.subplots(len(PICTURES), len(cols), figsize=(4.2 * len(cols), 4.2 * len(PICTURES)))
    for i, name in enumerate(PICTURES):
        path = cache / f"{name}.graph.json"
        net = build_network(G.load(path if path.exists() else G.fixture_graph_path(name)))
        p = io.prepare(net)
        for j, (title, how) in enumerate(cols):
            ax = axs[i, j]
            if how is None:
                s, raw = io.run_block(p, "base")
                inner = []
            else:
                gr = io.greedy_radii(p, io.pinned_rounds(p, 1), how[0])
                s, raw = io.run_block(p, "B", dict(gr, template=how[1]))
                inner = gr["nodes"]
            Y = raw["positions"][:, :2]
            st = np.hypot(*(Y[net.i] - Y[net.j]).T) / net.L - 1
            ok = p.inc[net.i] & p.inc[net.j] & (net.kind <= 1)
            segs, cs = [], []
            for q in np.nonzero(ok)[0]:
                e = st[q]
                if net.slack[q] and e < 0:
                    e = 0.0
                segs.append([Y[net.i[q]], Y[net.j[q]]])
                cs.append("#c33" if e > 0.10 else "#36c" if e < -0.10 else ("#88a" if net.kind[q] == 0 else "#bbb"))
            ax.add_collection(LineCollection(segs, colors=cs, linewidths=0.6))
            pn = raw["pin_nodes"]
            ax.plot(Y[pn, 0], Y[pn, 1], "o", color="#000", ms=3)
            if len(inner):
                ax.plot(Y[inner, 0], Y[inner, 1], "o", color="#e80", ms=2)
            ax.set_aspect("equal")
            ax.autoscale()
            ax.set_xticks([])
            ax.set_yticks([])
            ax.set_title(f"{name.replace('vintage-', '')}\n{title}\n{s['verdict']}, needed {100 * s['needed']:.0f} %, "
                         f"wale stretch {100 * s['wale_stretch']:.0f} %", fontsize=8)
    f.suptitle("Blocked states. Red: spring stretched > 10 %; blue: compressed > 10 %; black dots: edge pins; "
               "orange: inner pins", fontsize=9)
    f.tight_layout()
    f.savefig(fig_dir / "2026-12-09-insideout-states.jpg", pil_kwargs={"quality": 85}, dpi=100)
    plt.close(f)


def _get(fl, r, key):
    x = fl.get(str(r)) or {}
    return x.get(key)


if __name__ == "__main__":
    main()

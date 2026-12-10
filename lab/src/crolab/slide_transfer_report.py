"""Tables and figures for docs/sliding_transfer_experiment_2026-12-09.md from the corpus run
(`crolab.slide_transfer_corpus`, DIR/slide_transfer.jsonl).

  uv run python -m crolab.slide_transfer_report --cache DIR [--fig-dir ../docs/feedback] > tables.md
"""
from __future__ import annotations

import argparse
import json
import math
import statistics as S
from collections import Counter, defaultdict
from pathlib import Path

RANK = {"blocks flat": 0, "firm pinning": 1, "will not block flat": 2}
SHORT = {"blocks flat": "flat", "firm pinning": "firm", "will not block flat": "will not", "not judged": "n/j"}
TIER_A = ("slide", "xb10a", "xb10c", "xq01c", "both10c")
ALLV = ("slide", "xb05a", "xb10a", "xb20a", "xb05c", "xb10c", "xb20c", "xq1a", "xq01a", "xq1c", "xq01c", "both10a", "both10c")
NAMES = {"slide": "sliding feet", "xb05a": "transfer ±5 %, all", "xb10a": "transfer ±10 %, all", "xb20a": "transfer ±20 %, all",
         "xb05c": "transfer ±5 %, chains", "xb10c": "transfer ±10 %, chains", "xb20c": "transfer ±20 %, chains",
         "xq1a": "penalty f=1, all", "xq01a": "penalty f=0.1, all", "xq1c": "penalty f=1, chains",
         "xq01c": "penalty f=0.1, chains", "both10a": "slide + ±10 % all", "both10c": "slide + ±10 % chains"}
FIXT = ("flat_sc_circle", "flat_dc_circle", "sc_cone", "sc_sphere", "hyperbolic_plane", "chain_space_motif", "simple_doily")


def load(cache: Path):
    plain, sens = {}, defaultdict(dict)
    for line in (cache / "slide_transfer.jsonl").read_text().splitlines():
        r = json.loads(line)
        if "skipped" in r:
            continue
        if r.get("noise", 0) > 0:
            sens[(r["name"], r["variant"])][r["seed"]] = r
        else:
            plain[(r["name"], r["variant"])] = r
    return plain, sens


def ok(r) -> bool:
    return r is not None and "error" not in r and r.get("verdict") in RANK and (r["variant"] == "base" or r.get("all_converged"))


def v(r) -> str:
    if r is None:
        return "–"
    if "error" in r:
        return "error"
    s = f"{SHORT.get(r['verdict'], r['verdict'])} {100 * r['needed']:.0f}"
    if r["variant"] != "base" and not r.get("all_converged"):
        s += "*"
    return s


def pct(x, d=0):
    return "–" if x is None else f"{100 * x:.{d}f}"


def geom_reading(g: dict) -> str:
    """The Level 0 thresholds applied to the shown state read against the original yarn (no s search)."""
    if not g:
        return "–"
    if (g.get("compression") or 0) > 0.10:
        return "will not (compressed)"
    s = g.get("stretch") or 0
    return "flat" if s <= 0.10 else "firm" if s <= 0.20 else "will not (stretched)"


def main(argv=None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", required=True, type=Path)
    ap.add_argument("--fig-dir", type=Path, default=None)
    a = ap.parse_args(argv)
    plain, sens = load(a.cache)
    idx = json.loads((a.cache / "index.json").read_text())
    names = sorted({n for n, _ in plain}, key=lambda n: (n not in FIXT, plain.get((n, "base"), {}).get("seconds", 1e9)))
    level0_dis = {n for n in names if (plain.get((n, "base")) or {}).get("disagrees")}
    focus = sorted(level0_dis | {"vintage-white-cosy-rosette-8", "vintage-priscilla-gap-shell-rosette-6",
                                 "vintage-riego-vine-leaf-3", "hyperbolic_plane"})

    def count(n):
        b = plain.get((n, "base"))
        cr = (b or {}).get("count_rule", {}).get("final")
        return cr if cr else (idx[n].get("analytic", "n/a") if n in idx else "n/a")

    # ---- convergence ----------------------------------------------------------------------
    print("## Convergence by variant\n")
    print("| variant | runs | runs with every solve converged | solves | converged | retried | median / max residual (x f_taut) of converged runs | median s per run |")
    print("|---|---:|---:|---:|---:|---:|---|---:|")
    for var in ("cold",) + ALLV:
        rs = [r for (n, vv), r in plain.items() if vv == var and "error" not in r]
        if not rs:
            continue
        conv = [r for r in rs if r.get("all_converged")]
        sol = sum(r.get("n_solves", 0) for r in rs)
        sc = sum(r.get("n_conv", 0) for r in rs)
        ret = sum(1 for r in rs if r.get("retries", 0) > 0)
        rel = [r["max_rel"] for r in conv]
        print(f"| {var} | {len(rs)} | {len(conv)} | {sol} | {sc} | {ret} | "
              f"{S.median(rel):.4f} / {max(rel):.4f} | {S.median([r['seconds'] for r in rs]):.1f} |" if rel else
              f"| {var} | {len(rs)} | 0 | {sol} | {sc} | {ret} | – | – |")
    errs = [(n, vv, r["error"]) for (n, vv), r in plain.items() if "error" in r]
    print(f"\nErrors: {len(errs)}")
    for e in errs[:20]:
        print(f"* {e[0]} {e[1]}: {e[2][:120]}")
    unconv = defaultdict(list)
    for (n, vv), r in plain.items():
        if vv != "base" and "error" not in r and not r.get("all_converged"):
            unconv[n].append(f"{vv} ({r.get('n_conv')}/{r.get('n_solves')}, {r.get('max_rel', 0):.2g})")
    print("\nUnconverged runs (variant (solves converged / solves, largest residual x f_taut)):\n")
    for n in sorted(unconv):
        print(f"* {n}: " + "; ".join(unconv[n]))

    # ---- controls: Level 0 (warm) against the matched cold control -----------------------------
    print("\n## Level 0 against the matched cold control\n")
    diff = []
    nb = 0
    for n in names:
        b, c = plain.get((n, "base")), plain.get((n, "cold"))
        if not (b and c) or "error" in b or "error" in c:
            continue
        nb += 1
        if b["verdict"] != c["verdict"]:
            diff.append((n, v(b), v(c)))
    print(f"{len(diff)} of {nb} pieces change verdict between Level 0 (warm-started bisection) and the cold control:\n")
    for d in diff:
        print(f"* {d[0]}: Level 0 {d[1]}, cold {d[2]}")

    # ---- headline: each variant against the cold control, converged pairs only ------------------
    print("\n## Verdict changes against the cold control (both runs converged)\n")
    print("| variant | pieces compared | changed | flatter | less flat | not judged changes | median needed change (pts) | excluded (unconverged) |")
    print("|---|---:|---:|---:|---:|---:|---:|---:|")
    changes = {}
    for var in ALLV:
        cmp_, ch, fl, lf, nj, dn, ex = 0, [], 0, 0, 0, [], 0
        for n in names:
            c, r = plain.get((n, "cold")), plain.get((n, var))
            if r is None or c is None:
                continue
            if not (ok(c) and ok(r)):
                if c is not None and r is not None:
                    ex += 1
                continue
            cmp_ += 1
            dn.append(100 * (r["needed"] - c["needed"]))
            if r["verdict"] != c["verdict"]:
                ch.append(n)
                if RANK[r["verdict"]] < RANK[c["verdict"]]:
                    fl += 1
                else:
                    lf += 1
        changes[var] = ch
        if cmp_:
            print(f"| {var} ({NAMES[var]}) | {cmp_} | {len(ch)} | {fl} | {lf} | {nj} | {S.median(dn):+.1f} | {ex} |")
    print()
    for var in ALLV:
        if changes.get(var):
            print(f"* {var}: " + ", ".join(f"{n} ({v(plain[(n, 'cold')])} → {v(plain[(n, var)])})" for n in changes[var]))

    # ---- fixtures ---------------------------------------------------------------------------
    print("\n## Lab fixtures (verdict and needed %, * = a solve did not converge)\n")
    cols = ("base", "cold") + ALLV
    print("| piece | " + " | ".join(cols) + " |")
    print("|---|" + "---|" * len(cols))
    for n in FIXT:
        if (n, "base") in plain:
            print(f"| {n} | " + " | ".join(v(plain.get((n, c))) for c in cols) + " |")
    hp = [(c, plain.get(("hyperbolic_plane", c))) for c in cols]
    print("\nHyperbolic plane, distance to the thresholds (compression at the shown size against tol 0.10; needed against t2 0.20; wave):\n")
    for c, r in hp:
        if r and "error" not in r:
            g = r.get("geom") or {}
            print(f"* {c}: {r['verdict']}, reason {r['reason'] or '-'}, needed {pct(r['needed'], 1)} %, compression {pct(r['compression'], 1)} % "
                  f"(Rnd {r['compression_round']}), stretch {pct(r['stretch'], 1)} %, wave {pct(r['wave'], 1)} %, natural {r['natural']:.3f}, s* {r['s']}"
                  + (f"; against the original yarn: compression {pct(g.get('compression'), 1)} %, stretch {pct(g.get('stretch'), 1)} %, wale stretch {pct(g.get('wale_stretch'), 1)} %" if g else ""))

    # ---- focus pieces --------------------------------------------------------------------------
    print("\n## Focus pieces\n")
    print("| piece | count rule | Level 0 | cold | " + " | ".join(TIER_A) + " |")
    print("|---|---|---|---|" + "---|" * len(TIER_A))
    for n in focus:
        if (n, "base") not in plain:
            print(f"| {n} | {count(n)} | not run |")
            continue
        print(f"| {n} | {count(n)} | {v(plain.get((n, 'base')))} | {v(plain.get((n, 'cold')))} | "
              + " | ".join(v(plain.get((n, c))) for c in TIER_A) + " |")
    print("\nFocus pieces, what moved (shown state): worst round; slide max mm (fraction of its space); yarn max % of a node, "
          "yarn moved mm, largest flux mm; wale stretch %\n")
    print("| piece | variant | needed round | slide mm (frac) | yarn max % | moved mm | flux mm | wale % | geometric stretch % / compression % |")
    print("|---|---|---|---|---|---|---|---|---|")
    for n in focus:
        for c in ("cold",) + TIER_A:
            r = plain.get((n, c))
            if not r or "error" in r:
                continue
            g = r.get("geom") or {}
            sl = f"{r['slide_max_mm']:.2f} ({r['slide_max_frac']:.2f})" if r.get("slide_max_mm") is not None else "–"
            print(f"| {n} | {c} | {r['needed_round']} | {sl} | {pct(r.get('yarn_max_frac'), 1)} | "
                  f"{r.get('yarn_moved_mm', 0) or 0:.1f} | {r.get('yarn_flux_mm', 0) or 0:.1f} | {pct(r['wale_stretch'], 1)} | "
                  f"{pct(g.get('stretch'), 1)} / {pct(g.get('compression'), 1)} |")

    # ---- how far things move, corpus-wide -------------------------------------------------------
    print("\n## How far feet slide and yarn moves (converged runs)\n")
    print("| variant | runs | median / max slide mm | median / max slide fraction | median / max yarn % of a node | median moved mm | median moved % of the yarn free to move | max flux mm |")
    print("|---|---:|---|---|---|---:|---:|---:|")
    for var in ALLV:
        rs = [r for (n, vv), r in plain.items() if vv == var and ok(r)]
        if not rs:
            continue
        sm = [r["slide_max_mm"] for r in rs if r.get("slide_max_mm") is not None]
        sf = [r["slide_max_frac"] for r in rs if r.get("slide_max_frac") is not None]
        ym = [r["yarn_max_frac"] for r in rs if r.get("yarn_max_frac") is not None]
        mv = [r["yarn_moved_mm"] for r in rs if r.get("yarn_moved_mm") is not None]
        mvp = [r["yarn_moved_mm"] / r["yarn_total_mm"] for r in rs if r.get("yarn_moved_mm") is not None and r.get("yarn_total_mm")]
        fx = [r["yarn_flux_mm"] for r in rs if r.get("yarn_flux_mm") is not None]
        f = lambda xs, k=2: f"{S.median(xs):.{k}f} / {max(xs):.{k}f}" if xs else "–"  # noqa: E731
        print(f"| {var} | {len(rs)} | {f(sm)} | {f(sf)} | {f([100 * x for x in ym], 1)} | {S.median(mv) if mv else 0:.1f} | "
              f"{100 * S.median(mvp) if mvp else 0:.2f} | {max(fx) if fx else 0:.1f} |")

    # ---- hiding fullness (P17) ------------------------------------------------------------------
    print("\n## Does a pass hide fullness? (variant flatter than the cold control, both converged)\n")
    print("Flags: wale stretch > 20 % (P17); the shown state against the original yarn compressed beyond tol 0.10 or stretched beyond t2 0.20.\n")
    for var in ALLV:
        rows = []
        for n in changes.get(var, []):
            c, r = plain[(n, "cold")], plain[(n, var)]
            if RANK[r["verdict"]] >= RANK[c["verdict"]]:
                continue
            g = r.get("geom") or {}
            flags = []
            if r["wale_stretch"] > 0.2:
                flags.append(f"wale {pct(r['wale_stretch'])} %")
            if g.get("compression", 0) > 0.10:
                flags.append(f"geom compression {pct(g['compression'])} %")
            if g.get("stretch", 0) > 0.20:
                flags.append(f"geom stretch {pct(g['stretch'])} %")
            if g.get("wale_stretch", 0) > 0.20:
                flags.append(f"geom wale {pct(g['wale_stretch'])} %")
            rows.append(f"{n} ({v(c)} → {v(r)}: {', '.join(flags) if flags else 'no flag'})")
        if rows:
            print(f"* {var}: " + "; ".join(rows))
    print("\n## Every verdict change, read against the original yarn\n")
    print("The shown state of the variant, its strains read against the *original* rest lengths (no yarn moved). "
          "'Reading' applies the thresholds to that state only (compression > tol 0.10 → will not; else the "
          "largest course stretch against t1 / t2); it is not a new s search.\n")
    print("| piece | variant | cold | variant verdict | course stretch / compression vs moved yarn % | "
          "vs original yarn % | wale stretch vs original % | reading vs original yarn |")
    print("|---|---|---|---|---|---|---|---|")
    for var in ALLV:
        for n in changes.get(var, []):
            c, r = plain[(n, "cold")], plain[(n, var)]
            g = r.get("geom") or {}
            print(f"| {n} | {var} | {v(c)} | {v(r)} | {pct(r['stretch'], 1)} / {pct(r['compression'], 1)} | "
                  f"{pct(g.get('stretch'), 1)} / {pct(g.get('compression'), 1)} | {pct(g.get('wale_stretch'), 1)} | "
                  f"{geom_reading(g) if g else 'same yarn'} |")
    print("\nHyperbolic plane under every variant that moves yarn through all stitches:\n")
    for var in ("xb05a", "xb10a", "xb20a", "xq1a", "xq01a", "both10a"):
        r = plain.get(("hyperbolic_plane", var))
        if r and "error" not in r:
            g = r.get("geom") or {}
            print(f"* {var}: {v(r)} (reason {r['reason'] or '-'}, converged {r.get('all_converged')}); against the original yarn "
                  f"stretch {pct(g.get('stretch'), 1)} %, compression {pct(g.get('compression'), 1)} %, wale {pct(g.get('wale_stretch'), 1)} % "
                  f"→ {geom_reading(g)}; yarn max {pct(r.get('yarn_max_frac'), 1)} % of a node, moved {r.get('yarn_moved_mm', 0):.0f} mm")
    wl = Counter()
    for (n, vv), r in plain.items():
        if ok(r) and r["verdict"] in ("blocks flat", "firm pinning") and r["wale_stretch"] > 0.2:
            wl[vv] += 1
    print("\nPieces judged flat or firm with a wale stretched > 20 %, per variant: " + ", ".join(f"{k} {x}" for k, x in sorted(wl.items())))

    # ---- ring and loop rounds -------------------------------------------------------------------
    print("\n## Ring and loop rounds (reported, not judged): course strain, cold → slide\n")
    rr = []
    for n in names:
        c, r = plain.get((n, "cold")), plain.get((n, "slide"))
        if not (ok(c) and ok(r)) or not r.get("feet"):
            continue
        for key in ("ring_rounds", "loop_rounds"):
            for rd, x in (c.get(key) or {}).items():
                y = (r.get(key) or {}).get(rd)
                if y and x.get("course") is not None and y.get("course") is not None:
                    rr.append((n, key[:4], rd, x["course"], y["course"]))
    print(f"{len(rr)} rounds. Median |course strain| cold {100 * S.median([abs(x[3]) for x in rr]) if rr else 0:.1f} %, "
          f"slide {100 * S.median([abs(x[4]) for x in rr]) if rr else 0:.1f} %. Largest changes:\n")
    for x in sorted(rr, key=lambda x: -abs(x[4] - x[3]))[:12]:
        print(f"* {x[0]} {x[1]} Rnd {x[2]}: {pct(x[3], 1)} % → {pct(x[4], 1)} %")

    # ---- sensitivity ----------------------------------------------------------------------------
    print("\n## Sensitivity: cold start perturbed by N(0, 0.05²) mm, seeds 1–3\n")
    print("| variant | pieces | pieces whose verdict differs between seeds or from the unperturbed run | runs unconverged |")
    print("|---|---:|---:|---:|")
    flips = defaultdict(list)
    for var in ("cold", "slide", "xb10c"):
        pcs = [n for (n, vv) in sens if vv == var]
        nflip, nunc = 0, 0
        for n in pcs:
            runs = list(sens[(n, var)].values()) + ([plain[(n, var)]] if (n, var) in plain else [])
            vs = {r.get("verdict") for r in runs if "error" not in r}
            nunc += sum(1 for r in runs if not r.get("all_converged"))
            if len(vs) > 1:
                nflip += 1
                flips[var].append(f"{n} ({', '.join(v(r) for r in runs)})")
        print(f"| {var} | {len(pcs)} | {nflip} | {nunc} |")
    print()
    for var, xs in flips.items():
        print(f"* {var}: " + "; ".join(xs))

    # ---- cost ------------------------------------------------------------------------------------
    print("\n## Cost against Level 0 (seconds of one block_flat call, same machine, 4 and later 2 processes)\n")
    print("| variant | pieces | total s | median ratio to Level 0 | max ratio |")
    print("|---|---:|---:|---:|---:|")
    for var in ("base", "cold") + ALLV:
        ratios, tot = [], 0.0
        for n in names:
            b, r = plain.get((n, "base")), plain.get((n, var))
            if b and r and "error" not in r and "error" not in b:
                tot += r["seconds"]
                ratios.append(r["seconds"] / max(b["seconds"], 1e-3))
        if ratios:
            print(f"| {var} | {len(ratios)} | {tot:.0f} | {S.median(ratios):.1f} | {max(ratios):.0f} |")

    # ---- not run ---------------------------------------------------------------------------------
    print("\n## Not run\n")
    allp = sorted(set(idx) | set(FIXT))
    for n in allp:
        miss = [c for c in ("base", "cold") + ALLV if (n, c) not in plain]
        if miss:
            print(f"* {n}: " + ("everything" if len(miss) == len(ALLV) + 2 else ", ".join(miss)))

    # ---- per-piece table -----------------------------------------------------------------------
    print("\n## Every piece run (verdict and needed %; * = a solve did not converge)\n")
    cols = ("base", "cold") + TIER_A
    print("| piece | nodes | count rule | " + " | ".join(cols) + " |")
    print("|---|---:|---|" + "---|" * len(cols))
    for n in names:
        b = plain.get((n, "base"))
        print(f"| {n} | {(b or {}).get('nodes', '')} | {count(n)} | " + " | ".join(v(plain.get((n, c))) for c in cols) + " |")

    print("\n## Every piece run: what moved\n")
    print("Worst (needed) round of the cold control; slide: furthest foot mm (fraction of its space); "
          "xb10a / xb10c: yarn moved mm (% of the yarn free to move: the nodes of its transfer groups); worst wale stretch % cold / slide / xb10a "
          "(each against its own rest lengths) and xb10a against the original yarn. – = not run or no feet / "
          "no transfer group; * = that run did not converge.\n")
    print("| piece | needed round | slide mm (frac) | xb10a moved mm (%) | xb10c moved mm (%) | wale % cold / slide / xb10a / xb10a orig |")
    print("|---|---:|---|---|---|---|")

    def mv(r):
        if not r or "error" in r or r.get("yarn_moved_mm") is None:
            return "–"
        s = f"{r['yarn_moved_mm']:.0f} ({100 * r['yarn_moved_mm'] / max(r['yarn_total_mm'], 1e-9):.1f})"
        return s + ("" if r.get("all_converged") else "*")

    def wl(r, geom=False):
        if not r or "error" in r:
            return "–"
        x = (r.get("geom") or {}).get("wale_stretch") if geom else r.get("wale_stretch")
        return "–" if x is None else f"{100 * x:.0f}" + ("" if r.get("all_converged") else "*")
    for n in names:
        c, s_, xa, xc = (plain.get((n, k)) for k in ("cold", "slide", "xb10a", "xb10c"))
        sl = (f"{s_['slide_max_mm']:.1f} ({s_['slide_max_frac']:.2f})" + ("" if s_.get("all_converged") else "*")
              if s_ and s_.get("slide_max_mm") is not None else "–")
        print(f"| {n} | {(c or {}).get('needed_round', '–')} | {sl} | {mv(xa)} | {mv(xc)} | "
              f"{wl(c)} / {wl(s_)} / {wl(xa)} / {wl(xa, True)} |")

    if a.fig_dir:
        figures(plain, names, a.fig_dir)


def figures(plain, names, out: Path) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    out.mkdir(parents=True, exist_ok=True)
    blue, orange, aqua, yellow, magenta, green, violet = "#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2"
    ink, ink2 = "#191919", "#666666"
    plt.rcParams.update({"font.size": 9, "axes.edgecolor": ink2, "axes.labelcolor": ink, "xtick.color": ink2,
                         "ytick.color": ink2, "axes.spines.top": False, "axes.spines.right": False})

    # 1. needed stretch: cold control against each idea (converged pairs)
    fig, axs = plt.subplots(1, 3, figsize=(11, 3.9), sharex=True, sharey=True)
    for ax, var, col in zip(axs, ("slide", "xb10c", "xb10a"), (blue, aqua, orange)):
        xs, ys, ch = [], [], []
        for n in names:
            c, r = plain.get((n, "cold")), plain.get((n, var))
            if ok(c) and ok(r):
                xs.append(min(100 * c["needed"], 60))
                ys.append(min(100 * r["needed"], 60))
                ch.append(c["verdict"] != r["verdict"])
        ax.plot([0, 60], [0, 60], color=ink2, lw=0.8)
        for t in (10, 20):
            ax.axhline(t, color="#cccccc", lw=0.8, zorder=0)
            ax.axvline(t, color="#cccccc", lw=0.8, zorder=0)
        ax.scatter([x for x, c_ in zip(xs, ch) if not c_], [y for y, c_ in zip(ys, ch) if not c_], s=18, color=col,
                   edgecolor="white", linewidth=0.8, label="same verdict")
        ax.scatter([x for x, c_ in zip(xs, ch) if c_], [y for y, c_ in zip(ys, ch) if c_], s=34, marker="D", color=ink,
                   edgecolor="white", linewidth=0.8, label="verdict changed")
        ax.set_title(f"{NAMES[var]} (n = {len(xs)})", fontsize=9, color=ink)
        ax.set_xlabel("needed, cold control (%)")
    axs[0].set_ylabel("needed, with the idea (%)")
    axs[0].legend(frameon=False, fontsize=8, loc="upper left")
    fig.suptitle("Needed stretch per piece, idea on against idea off (same cold start; capped at 60 %; grid at t1, t2)",
                 fontsize=10, color=ink)
    fig.tight_layout()
    fig.savefig(out / "2026-12-09-sliding-needed.jpg", dpi=150)
    plt.close(fig)

    # 2. the transfer sweep: verdict changes against the bound, all vs chains; and yarn moved
    fig, axs = plt.subplots(1, 2, figsize=(10, 3.6))
    sweep = ("cold",) + tuple(f"xb{b_}{m_}" for b_ in ("05", "10", "20") for m_ in "ac")
    common = [n for n in names if all(ok(plain.get((n, k))) for k in sweep)]
    for mode, col, lab in (("a", orange, "through every stitch"), ("c", aqua, "through chains only")):
        xs, fl, lf = [], [], []
        for beta in ("05", "10", "20"):
            var = f"xb{beta}{mode}"
            f_ = l_ = 0
            n_ = 0
            for n in common:
                c, r = plain.get((n, "cold")), plain.get((n, var))
                if ok(c) and ok(r):
                    n_ += 1
                    if RANK[r["verdict"]] < RANK[c["verdict"]]:
                        f_ += 1
                    elif RANK[r["verdict"]] > RANK[c["verdict"]]:
                        l_ += 1
            if n_:
                xs.append(int(beta))
                fl.append(100 * f_ / n_)
                lf.append(100 * l_ / n_)
        axs[0].plot(xs, fl, "-o", color=col, lw=2, ms=6, label=f"flatter, {lab}")
        axs[0].plot(xs, lf, "--s", color=col, lw=2, ms=6, label=f"less flat, {lab}")
        ys = []
        for beta in ("05", "10", "20"):
            vals = [100 * r["yarn_moved_mm"] / r["yarn_total_mm"] for n in common
                    for r in [plain[(n, f"xb{beta}{mode}")]] if r.get("yarn_total_mm")]
            ys.append(S.median(vals) if vals else math.nan)
        axs[1].plot([5, 10, 20], ys, "-o", color=col, lw=2, ms=6, label=lab)
    axs[0].set_xlabel("bound on each stitch's yarn change (± %)")
    axs[0].set_ylabel("pieces changing verdict (%)")
    axs[0].set_xticks([5, 10, 20])
    axs[0].legend(frameon=False, fontsize=7.5)
    axs[0].set_title("Verdict changes against the cold control", fontsize=9, color=ink)
    axs[1].set_xlabel("bound on each stitch's yarn change (± %)")
    axs[1].set_ylabel("yarn moved, median (% of the yarn free to move)")
    axs[1].set_xticks([5, 10, 20])
    axs[1].legend(frameon=False, fontsize=8)
    axs[1].set_title("How much yarn the solve moves", fontsize=9, color=ink)
    fig.suptitle(f"Bounded yarn transfer, the same {len(common)} pieces at every bound (all runs converged)",
                 fontsize=10, color=ink)
    fig.tight_layout()
    fig.savefig(out / "2026-12-09-sliding-transfer-sweep.jpg", dpi=150)
    plt.close(fig)

    # 3. hyperbolic plane per round: cold control against transfer ±10 % all (read against the moved yarn)
    c, r = plain.get(("hyperbolic_plane", "cold")), plain.get(("hyperbolic_plane", "xb10a"))
    if c and r:
        fig, axs = plt.subplots(1, 2, figsize=(10, 3.4), sharey=True)
        for ax, key, ttl in zip(axs, ("course", "wale"), ("course (along the round)", "wale (radial)")):
            for rec, col, lab in ((c, blue, f"cold control, s = {c['shown_s']:.3f}"),
                                  (r, orange, f"transfer ±10 %, all, s = {r['shown_s']:.3f}")):
                rd = sorted(rec["rounds"], key=int)
                ax.plot([int(x) for x in rd], [100 * rec["rounds"][x][key] for x in rd], "-o", color=col, lw=2, ms=6, label=lab)
            ax.axhline(0, color=ink2, lw=0.8)
            for t in (-10, 10, 20):
                ax.axhline(t, color="#cccccc", lw=0.8, ls="--", zorder=0)
            ax.set_xlabel("round")
            ax.set_title(f"{ttl} strain per round", fontsize=9, color=ink)
        axs[0].set_ylabel("strain (%), read against each run's own rest lengths")
        axs[0].legend(frameon=False, fontsize=8)
        fig.suptitle("Hyperbolic plane, the shown state: yarn transfer flattens the per-round strain profile "
                     "(dashed: compression tol, t1, t2)", fontsize=10, color=ink)
        fig.tight_layout()
        fig.savefig(out / "2026-12-09-sliding-hyperbolic-rounds.jpg", dpi=150)
        plt.close(fig)


if __name__ == "__main__":
    main()

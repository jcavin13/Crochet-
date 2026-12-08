"""Bending experiment (2026-12-08), step 4: can a piece be "blocked" flat without the hand-written
reference-embedding rules (spec/physics.md section 7)?

Recipe (the audit's proposal, with nothing piece-specific):
  1. start: concentric rings by round index (node of round r at radius sum of the mean stitch
     heights of rounds 0..r, angle 2 pi k / n_r for the k-th of the n_r nodes of the round; magic-ring
     particles at the centre), then stress majorisation (SMACOF, weights d^-2, 300 iterations) on the
     graph distance: shortest paths over the course / wale / shear springs with their rest lengths;
  2. small z noise (sd 0.05 x the sc width, numpy default_rng(SEED));
  3. relax in 3D with the network (the 2-hop bend springs replaced by the angular term, or today's
     network as a control) plus a soft pin to the plane, E_pin = 1/2 kappa sum z_i^2, kappa ramped
     kappa_j = KAPPA0 * 10^j, j = 0..4, KAPPA0 = 1e-3 x (mean k/L of the course springs);
     L-BFGS to gtol 1e-5 at each kappa;
  4. finally an in-plane relaxation (z set to 0) to gtol 1e-5: the blocked layout.

Compared with the app's reference embedding (exported by crolab.bendproto_export), which is the start
the app's blocked solve uses: RMS distance between corresponding nodes after Procrustes alignment,
rigid (rotation / reflection + translation) and similarity (plus one scale factor), in units of the
sc width; course-segment crossings in the plane (folds); the energy of the blocked layout against
the energy of the reference embedding relaxed in the plane with the same energy.

  uv run python -m crolab.bendproto_block --cache DIR --extra DIR2 --fig-dir ../docs/feedback
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np
from scipy.optimize import minimize
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import shortest_path

from . import graph as G
from .bendproto_corpus import energy_fn, load_reference, parse_config, planar_energy
from .network import BEND_COURSE, BEND_WALE, COURSE, build_network
from .params import load_sim_config, select_set

SEED = 20261208
PIECES = [
    ("spiral-sc-mat-fan-edge", "solid disc (sc spiral)"),
    ("hexagon-motif-6", "solid hexagon"),
    ("vintage-beeton-doyley-mesh-wheel-8", "open mesh"),
    ("vintage-beeton-doyley-loop-rose-5", "long chain loops"),
    ("vintage-white-mat-leaves-8", "pointed leaves"),
    ("vintage-beeton-doyley-star-16", "star points"),
    ("granny-square-motif", "square with corners"),
    ("oval_mat", "oval"),
    ("vintage-kerzman-scallop-edging", "edging (rows)"),
    ("vintage-white-cosy-rosette-8", "truly ruffles (+353 %)"),
]
CONFIGS = ("straight-0.1", "rest-0.1", "today")


def ring_start(net) -> np.ndarray:
    g = net.graph
    X = np.zeros((net.n_particles, 3))
    R = 0.0
    for r, rd in enumerate(g.rounds):
        ids = g.round_nodes(r)
        if not ids:
            continue
        h = float(np.mean(net.height[ids]))
        circ = float(np.sum(net.width[ids]))
        R = max(R + h, circ / (2 * np.pi)) if r == 0 else R + h
        for k, i in enumerate(ids):
            a = 2 * np.pi * k / len(ids)
            X[i, :2] = (R * np.cos(a), R * np.sin(a))
    return X


def graph_distance(net) -> np.ndarray:
    sel = ~np.isin(net.kind, (BEND_COURSE, BEND_WALE))
    n = net.n_particles
    A = coo_matrix((net.L[sel], (net.i[sel], net.j[sel])), shape=(n, n)).tocsr()
    D = shortest_path(A, method="D", directed=False)
    fin = np.isfinite(D)
    D[~fin] = D[fin].max() * 1.5
    return D


def smacof(D: np.ndarray, X0: np.ndarray, iters: int = 300) -> np.ndarray:
    n = len(D)
    W = np.zeros_like(D)
    m = D > 0
    W[m] = D[m] ** -2.0
    V = -W
    V[np.diag_indices(n)] = W.sum(axis=1)
    Vp = np.linalg.pinv(V + 1.0 / n) - 1.0 / n   # V is singular (translations)
    X = X0.copy()
    for _ in range(iters):
        dx = X[:, None, :] - X[None, :, :]
        d = np.sqrt((dx ** 2).sum(-1))
        Bm = np.zeros_like(D)
        nz = d > 1e-12
        Bm[nz] = -W[nz] * D[nz] / d[nz]
        Bm[np.diag_indices(n)] = -Bm.sum(axis=1)
        X = Vp @ (Bm @ X)
    return X


def procrustes(A: np.ndarray, B: np.ndarray, scale: bool) -> tuple[float, float, np.ndarray]:
    """Align A onto B (n x 2); rotation or reflection, translation, optional scale. Returns
    (rms, scale, aligned A)."""
    a0, b0 = A.mean(axis=0), B.mean(axis=0)
    Ac, Bc = A - a0, B - b0
    U, S, Vt = np.linalg.svd(Ac.T @ Bc)
    Rm = U @ Vt
    s = float(S.sum() / (Ac ** 2).sum()) if scale else 1.0
    Al = s * Ac @ Rm + b0
    return float(np.sqrt(np.mean(((Al - B) ** 2).sum(axis=1)))), s, Al


def crossings(net, P: np.ndarray) -> int:
    """Pairs of non-adjacent course segments (springs of kind course) that cross in the plane."""
    sel = net.kind == COURSE
    I, J = net.i[sel], net.j[sel]
    p, q = P[I, :2], P[J, :2]
    m = len(I)
    cnt = 0
    for s in range(0, m, 400):
        a, b = p[s:s + 400, None, :], q[s:s + 400, None, :]
        c, d = p[None, :, :], q[None, :, :]

        def orient(x, y, z):
            return (y[..., 0] - x[..., 0]) * (z[..., 1] - x[..., 1]) - (y[..., 1] - x[..., 1]) * (z[..., 0] - x[..., 0])
        o1, o2 = orient(a, b, c), orient(a, b, d)
        o3, o4 = orient(c, d, a), orient(c, d, b)
        x = (o1 * o2 < 0) & (o3 * o4 < 0)
        shared = ((I[s:s + 400, None] == I[None, :]) | (I[s:s + 400, None] == J[None, :])
                  | (J[s:s + 400, None] == I[None, :]) | (J[s:s + 400, None] == J[None, :]))
        x &= ~shared
        cnt += int(x.sum())
    return cnt // 2


def block_free(net, config: str, X0: np.ndarray, gtol: float = 1e-5, maxiter: int = 20000) -> dict:
    beta, form = parse_config(config)
    fun = energy_fn(net, beta, form)
    n = net.n_particles
    cs = net.kind == COURSE
    kappa0 = 1e-3 * float(np.mean(net.k[cs] / net.L[cs]))
    x = X0.ravel().copy()
    t0 = time.perf_counter()
    iters = 0
    zmax = []
    for j in range(5):
        kap = kappa0 * 10 ** j

        def f(x):
            E, g = fun(x)
            z = x[2::3]
            g = g.copy()
            g[2::3] += kap * z
            return E + 0.5 * kap * float(z @ z), g
        res = minimize(f, x, jac=True, method="L-BFGS-B",
                       options={"maxiter": maxiter, "maxcor": 20, "gtol": gtol, "ftol": 1e-15, "maxfun": 2 * maxiter})
        x, iters = res.x, iters + int(res.nit)
        zmax.append(float(np.max(np.abs(x[2::3]))))
    X3 = x.reshape(n, 3)
    Ep, Xp, okp = planar_energy(net, X3, beta, form, gtol=gtol)
    return {"X3": X3, "X": Xp, "E": Ep, "converged": okp, "iterations": iters,
            "seconds": time.perf_counter() - t0, "zmax": zmax}


def run(cache: Path, extra: Path | None, fig_dir: Path | None, pieces=PIECES, configs=CONFIGS) -> list[dict]:
    cfg = load_sim_config()
    rows = []
    figs = []
    for name, what in pieces:
        src = cache if (cache / f"{name}.graph.json").exists() else extra
        idx = json.loads((src / "index.json").read_text())
        p = G.load(src / f"{name}.graph.json")
        net = build_network(p, select_set(p), cfg)
        w = net.params.width("sc")
        ref = load_reference(src, name, net)
        t0 = time.perf_counter()
        D = graph_distance(net)
        X0 = ring_start(net)
        Xs = np.zeros_like(X0)
        Xs[:, :2] = smacof(D, X0[:, :2])
        t_start = time.perf_counter() - t0
        rng = np.random.default_rng(SEED)
        Xs[:, 2] = 0.05 * w * rng.standard_normal(len(Xs))
        nn = net.n_nodes
        row_fig = {"name": name, "what": what, "start": Xs, "ref": ref, "net": net, "res": {}}
        for c in configs:
            b = block_free(net, c, Xs)
            beta, form = parse_config(c)
            Eref, Xref_relaxed, _ = planar_energy(net, ref, beta, form)
            E2d, X2d, _ = planar_energy(net, Xs, beta, form)   # control: the same start, in the plane only
            r2d, _, _ = procrustes(X2d[:nn, :2], ref[:nn, :2], scale=False)
            rr, _, _ = procrustes(b["X"][:nn, :2], ref[:nn, :2], scale=False)
            rs, s, _ = procrustes(b["X"][:nn, :2], ref[:nn, :2], scale=True)
            rr2, _, _ = procrustes(b["X"][:nn, :2], Xref_relaxed[:nn, :2], scale=False)
            row = {"name": name, "what": what, "nodes": nn, "config": c, "count_rule": idx[name]["analytic"],
                   "rms_rigid_w": rr / w, "rms_similarity_w": rs / w, "scale": s,
                   "rms_vs_relaxed_ref_w": rr2 / w,
                   "crossings": crossings(net, b["X"]), "crossings_ref": crossings(net, ref),
                   "crossings_ref_relaxed": crossings(net, Xref_relaxed),
                   "crossings_start": crossings(net, Xs),
                   "crossings_2d_only": crossings(net, X2d), "rms_2d_only_w": r2d / w, "E_2d_only": E2d,
                   "E_blocked": b["E"], "E_ref_relaxed": Eref, "converged": b["converged"],
                   "iterations": b["iterations"], "seconds": round(b["seconds"] + t_start, 2),
                   "start_seconds": round(t_start, 2), "zmax_w": [round(z / w, 4) for z in b["zmax"]]}
            rows.append(row)
            row_fig["res"][c] = b["X"]
            row_fig.setdefault("res2d", {})[c] = X2d
            row_fig.setdefault("ref_relaxed", {})[c] = Xref_relaxed
            print(json.dumps({k: (round(v, 4) if isinstance(v, float) else v) for k, v in row.items()}), flush=True)
        figs.append(row_fig)
    if fig_dir:
        draw(figs, fig_dir)
    return rows


def _draw_net(ax, net, P, title):
    for kind, col, lw in ((1, "#b0b0b0", 0.3), (0, "#1f4e9c", 0.5)):
        sel = net.kind == kind
        segs = np.stack([P[net.i[sel], :2], P[net.j[sel], :2]], axis=1)
        from matplotlib.collections import LineCollection
        ax.add_collection(LineCollection(segs, colors=col, linewidths=lw))
    ax.autoscale()
    ax.set_aspect("equal")
    ax.set_xticks([])
    ax.set_yticks([])
    ax.set_title(title, fontsize=7)


def draw(figs, fig_dir: Path) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig_dir.mkdir(parents=True, exist_ok=True)
    for part, chunk in enumerate((figs[:5], figs[5:]), start=1):
        if not chunk:
            continue
        f, ax = plt.subplots(len(chunk), 5, figsize=(13.5, 2.8 * len(chunk)), dpi=110)
        ax = np.atleast_2d(ax)
        for r, d in enumerate(chunk):
            net = d["net"]
            _draw_net(ax[r, 0], net, d["start"], f"{d['name']}\n({d['what']}) start: rings + stress majorisation")
            _draw_net(ax[r, 1], net, d["res"]["straight-0.1"], "blocked: angular straight, beta 0.1, pin z->0")
            _draw_net(ax[r, 2], net, d["res"]["today"], "blocked: today's network, pin z->0")
            _draw_net(ax[r, 3], net, d["res2d"]["straight-0.1"], "control: same start, in-plane relaxation only\n(angular straight, beta 0.1)")
            _draw_net(ax[r, 4], net, d["ref"], "app reference embedding (hand-written rules)")
        f.tight_layout()
        f.savefig(fig_dir / f"2026-12-08-bending-blocking-{part}.jpg", pil_kwargs={"quality": 85})
        plt.close(f)


def table(rows: list[dict]) -> str:
    out = ["| piece | kind | nodes | count rule | config | crossings: start / blocked / reference / reference relaxed | RMS vs reference (w, rigid) | RMS (w, with scale) | scale | RMS vs relaxed reference (w) | E blocked / E reference relaxed | max abs z (w) at the softest pin | in-plane only control: crossings / RMS (w) / E ratio | converged | wall s |",
           "|---|---|---:|---|---|---|---:|---:|---:|---:|---:|---:|---|:---:|---:|"]
    for r in rows:
        ratio = r["E_blocked"] / r["E_ref_relaxed"] if r["E_ref_relaxed"] > 0 else float("nan")
        out.append(f"| {r['name']} | {r['what']} | {r['nodes']} | {r['count_rule']} | {r['config']} | "
                   f"{r['crossings_start']} / {r['crossings']} / {r['crossings_ref']} / {r['crossings_ref_relaxed']} | {r['rms_rigid_w']:.2f} | "
                   f"{r['rms_similarity_w']:.2f} | {r['scale']:.3f} | {r['rms_vs_relaxed_ref_w']:.2f} | {ratio:.3f} | {r['zmax_w'][0]:.2f} | "
                   f"{r['crossings_2d_only']} / {r['rms_2d_only_w']:.2f} / {r['E_2d_only'] / r['E_ref_relaxed'] if r['E_ref_relaxed'] > 0 else float('nan'):.3f} | "
                   f"{'yes' if r['converged'] else 'no'} | {r['seconds']:.1f} |")
    return "\n".join(out)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--cache", required=True, type=Path)
    ap.add_argument("--extra", type=Path, default=None)
    ap.add_argument("--fig-dir", type=Path, default=None)
    ap.add_argument("--only", default="")
    ap.add_argument("--out", type=Path, default=None, help="write the rows as JSON here")
    a = ap.parse_args()
    pieces = [p for p in PIECES if not a.only or p[0] in a.only.split(",")]
    rows = run(a.cache, a.extra, a.fig_dir, pieces)
    if a.out:
        a.out.write_text(json.dumps(rows, indent=1))
    print(table(rows))


if __name__ == "__main__":
    main()

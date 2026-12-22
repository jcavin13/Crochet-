"""Shape metric and flat / cup / ruffle classifier (`spec/physics.md` §5)."""
from __future__ import annotations

import numpy as np

from .params import load_sim_config


#: rounds that enclose less than this share of Rg^2 each, on average, face nowhere (a piece folded flat)
MIN_LOOP_AREA = 1e-3


def rounds_normal(D: np.ndarray, rr: np.ndarray, rounds: list[int], Rg: float) -> np.ndarray | None:
    """The fabric's normal of a piece worked in rounds (physics.md §5 step 2; TypeScript `roundsNormal`):
    the direction most of the area its rounds enclose faces, the principal axis of sum(a a^T / |a|) over
    the rounds' area vectors a. A flat piece: its plane's normal; a ball, tube or cone: its axis. None
    when the rounds enclose next to nothing."""
    M = np.zeros((3, 3))
    total = 0.0
    for r in rounds:
        P = D[rr == r]
        if len(P) < 3:
            continue
        E = P[1:] - P[0]
        a = 0.5 * np.cross(E[:-1], E[1:]).sum(axis=0)
        ln = float(np.linalg.norm(a))
        if not ln > 0:
            continue
        total += ln
        M += np.outer(a, a) / ln
    if not total > MIN_LOOP_AREA * Rg * Rg * len(rounds):
        return None
    return np.linalg.eigh(M)[1][:, 2]


def shape_metric(X: np.ndarray, node_rounds: np.ndarray, config: dict | None = None,
                 mask: np.ndarray | None = None, pca: bool = False, axis: np.ndarray | None = None) -> dict:
    """X: [n_nodes, 3] real-particle positions; node_rounds: round index per node.
    `mask` selects the particles that exist (default: non-NaN rows). `pca`: use the PCA axis
    (pieces made in rows: a row encloses nothing, SPEC_NOTES "Shape metric"). `axis`: the direction to
    measure along (on a table: its normal).
    Returns {class, A, W, Rg, outer_radius} (+ axis and centroid for plotting)."""
    cfg = config or load_sim_config()
    X = np.asarray(X, float)
    node_rounds = np.asarray(node_rounds)
    if mask is None:
        mask = ~np.isnan(X[:, 0])
    P = X[mask]
    rr = node_rounds[mask]
    c = P.mean(axis=0)
    D = P - c
    Rg = float(np.sqrt(np.mean(np.einsum("ij,ij->i", D, D))))
    rounds = sorted(set(int(r) for r in rr))
    first, last = rounds[0], rounds[-1]
    a = P[rr == last].mean(axis=0) - P[rr == first].mean(axis=0)
    nr = rounds_normal(D, rr, rounds, Rg) if axis is None and not pca and Rg > 0 else None
    if axis is not None:
        n = np.asarray(axis, float)
        axis_kind = "given"
    else:
        # rows, or rounds that enclose nothing: the direction of least variance
        n = nr if nr is not None else np.linalg.eigh(D.T @ D / len(D))[1][:, 0]
        axis_kind = "rounds" if nr is not None else "pca"
        # sign: the way the rounds march (a cup opens upwards), else the largest component positive
        up = float(a @ n)
        k = int(np.argmax(np.abs(n)))
        if (up if nr is not None and abs(up) > cfg["axis_min"] * Rg else n[k]) < 0:
            n = -n
    z = D @ n
    zbar, sig = [], []
    for r in rounds:
        sel = rr == r
        if sel.sum() >= 3:
            zbar.append(float(z[sel].mean()))
            sig.append(float(z[sel].std()))
    if Rg <= 0 or not zbar:
        A = W = 0.0
    else:
        A = (max(zbar) - min(zbar)) / Rg
        W = max(sig) / Rg
    tau = cfg["tau_flat"]
    if A < tau and W < tau:
        cls = "flat"
    elif W > A:
        cls = "ruffle"
    else:
        cls = "cup"
    Ql = D[rr == last]
    radial = Ql - np.outer(Ql @ n, n)
    outer = float(np.mean(np.linalg.norm(radial, axis=1))) if len(Ql) else 0.0
    return {"class": cls, "A": float(A), "W": float(W), "Rg": Rg, "outer_radius": outer,
            "axis": n, "centroid": c, "axis_kind": axis_kind}


def classify_result(res, config: dict | None = None, upto: int | None = None) -> dict:
    """Metric of a SimResult (final) or of its snapshot `upto` (round index)."""
    net = res.network
    nr = net.particle_round[: net.n_nodes]
    X = res.positions if upto is None else res.snapshots[upto]
    return shape_metric(X[: net.n_nodes], nr, config, pca=uses_pca_axis(net.graph))


def uses_pca_axis(g) -> bool:
    """A row encloses nothing, so a piece made in rows has no rounds' normal: the PCA axis (the normal
    of a flat piece) instead (TypeScript `usesPcaAxis`)."""
    if g.pattern["graph"].get("pieces"):
        return True  # a project: pieces side by side (SPEC_NOTES N16)
    return any(r["kind"] == "row" for r in g.rounds)


def public(m: dict) -> dict:
    return {k: m[k] for k in ("class", "A", "W", "Rg", "outer_radius")}

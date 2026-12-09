"""Bending experiment (2026-12-08), step 1: is the audit right about the 2-hop bend springs?

Three small numerical checks, no crochet pattern involved (units: segment length 1, the network's
k_course = 1, k_bend = 0.05 from spec/sim_config.json, angular stiffness k_theta = 0.1, i.e.
beta = 0.1 in crolab.bendproto):

 (a) a straight 3-node chain bent by theta: energy of the 2-hop spring (rest length 2) and of the
     angular term; log-log slope of E against theta;
 (b) a ring of N = 12 nodes, a flat regular 12-gon (course springs at the side length plus either
     2-hop springs at the 2-step chord, the "rest" angular form at theta0 = 2 pi / N, or the
     "straight" form), deformed out of plane by the saddle mode z_i = delta cos(2 phi_i) (the first
     ruffle mode); energy against delta, log-log slope;
 (c) the same rings: eigenvalues of the Hessian at the flat equilibrium (the straight form's
     equilibrium radius is found first, it is slightly larger). Rigid motions give 6 zero
     eigenvalues; any further (near-)zero eigenvalue is a mode that costs nothing to first order.

  uv run python -m crolab.bendproto_checks --fig ../docs/feedback/2026-12-08-bending-energy-vs-angle.jpg
"""
from __future__ import annotations

import argparse
import math

import numpy as np
from scipy.optimize import minimize_scalar

from .bendproto import Triples, bend_energy_and_grad
from .network import BEND_COURSE
from .sim import energy_and_grad

K_COURSE, K_BEND, K_THETA = 1.0, 0.05, 0.1


def chain_energies(thetas: np.ndarray) -> dict[str, np.ndarray]:
    out = {"2-hop spring": [], "angular (straight or rest, theta0 = 0)": []}
    T = Triples(np.array([0]), np.array([1]), np.array([2]), np.array([K_THETA]), np.array([0.0]), np.array([BEND_COURSE]), 1e-6)
    for th in thetas:
        X = np.array([[-1.0, 0, 0], [0, 0, 0], [math.cos(th), math.sin(th), 0]])
        E, _ = energy_and_grad(X.ravel(), np.array([0]), np.array([2]), np.array([2.0]), np.array([K_BEND / 2.0]), 3)
        out["2-hop spring"].append(E)
        out["angular (straight or rest, theta0 = 0)"].append(bend_energy_and_grad(X.ravel(), T, 3, "straight")[0])
    return {k: np.array(v) for k, v in out.items()}


class Ring:
    """A ring of N nodes with course springs and one of three bending models."""

    def __init__(self, N: int, model: str):
        self.N, self.model = N, model
        self.side = 1.0
        self.R0 = 0.5 / math.sin(math.pi / N)
        i = np.arange(N)
        self.ci, self.cj = i, (i + 1) % N
        self.bi, self.bj = i, (i + 2) % N
        self.Lc = np.full(N, self.side)
        self.Lb = np.full(N, 2 * self.R0 * math.sin(2 * math.pi / N))
        self.T = Triples(i, (i + 1) % N, (i + 2) % N, np.full(N, K_THETA), np.full(N, 2 * math.pi / N),
                         np.full(N, BEND_COURSE), 1e-6)
        self.R = self.R0
        if model == "straight":
            self.R = minimize_scalar(lambda R: self.energy(self.circle(R).ravel())[0], bounds=(0.9 * self.R0, 1.5 * self.R0),
                                     method="bounded", options={"xatol": 1e-13}).x

    def circle(self, R: float, z: np.ndarray | None = None) -> np.ndarray:
        ph = 2 * math.pi * np.arange(self.N) / self.N
        X = np.stack([R * np.cos(ph), R * np.sin(ph), np.zeros(self.N)], axis=1)
        if z is not None:
            X[:, 2] = z
        return X

    def energy(self, x: np.ndarray) -> tuple[float, np.ndarray]:
        E, g = energy_and_grad(x, self.ci, self.cj, self.Lc, K_COURSE / self.Lc, self.N)
        if self.model == "2-hop":
            E2, g2 = energy_and_grad(x, self.bi, self.bj, self.Lb, K_BEND / self.Lb, self.N)
        else:
            E2, g2 = bend_energy_and_grad(x, self.T, self.N, self.model)
        return E + E2, g + g2

    def saddle(self, delta: float) -> float:
        ph = 2 * math.pi * np.arange(self.N) / self.N
        return self.energy(self.circle(self.R, delta * np.cos(2 * ph)).ravel())[0] - self.energy(self.circle(self.R).ravel())[0]

    def hessian_eigs(self, h: float = 1e-6) -> np.ndarray:
        x0 = self.circle(self.R).ravel()
        n = len(x0)
        H = np.zeros((n, n))
        for q in range(n):
            xp, xm = x0.copy(), x0.copy()
            xp[q] += h
            xm[q] -= h
            H[:, q] = (self.energy(xp)[1] - self.energy(xm)[1]) / (2 * h)
        return np.sort(np.linalg.eigvalsh(0.5 * (H + H.T)))


MODELS = ("2-hop", "rest", "straight")


def slope(x: np.ndarray, y: np.ndarray) -> float:
    return float(np.polyfit(np.log(x), np.log(y), 1)[0])


def run(fig: str | None = None, N: int = 12) -> dict:
    th = np.logspace(-3, -0.5, 30)
    ch = chain_energies(th)
    dl = np.logspace(-3, -1, 30)
    rings = {m: Ring(N, m) for m in MODELS}
    ring_E = {m: np.array([r.saddle(d) for d in dl]) for m, r in rings.items()}
    out = {"chain_slope": {k: slope(th, v) for k, v in ch.items()},
           "ring_slope": {m: slope(dl, np.abs(v)) for m, v in ring_E.items()},
           "ring_eigs": {m: r.hessian_eigs() for m, r in rings.items()},
           "ring_R": {m: r.R / r.R0 for m, r in rings.items()}}
    if fig:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        f, ax = plt.subplots(1, 3, figsize=(13, 4.2), dpi=110)
        for k, v in ch.items():
            ax[0].loglog(th, v, label=f"{k}: slope {slope(th, v):.2f}")
        ax[0].set_xlabel("bend angle theta (rad)")
        ax[0].set_ylabel("energy")
        ax[0].set_title("(a) straight 3-node chain")
        ax[0].legend(fontsize=7)
        for m, v in ring_E.items():
            ax[1].loglog(dl, np.abs(v), label=f"{m}: slope {slope(dl, np.abs(v)):.2f}")
        ax[1].set_xlabel("saddle amplitude delta (segment lengths)")
        ax[1].set_title(f"(b) flat ring N={N}, out-of-plane saddle mode")
        ax[1].legend(fontsize=7)
        for q, m in enumerate(MODELS):
            e = out["ring_eigs"][m]
            ax[2].semilogy(np.arange(len(e)) + 0.15 * q, np.maximum(np.abs(e), 1e-16), "o", ms=3, label=m)
        ax[2].axhline(1e-8, color="grey", lw=0.6)
        ax[2].set_xlabel("eigenvalue index")
        ax[2].set_ylabel("|Hessian eigenvalue|")
        ax[2].set_title("(c) ring Hessian at the flat equilibrium")
        ax[2].legend(fontsize=7)
        f.tight_layout()
        f.savefig(fig, pil_kwargs={"quality": 88})
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--fig", default=None)
    ap.add_argument("--N", type=int, default=12)
    a = ap.parse_args()
    o = run(a.fig, a.N)
    print("chain log-log slope:", {k: round(v, 3) for k, v in o["chain_slope"].items()})
    print("ring saddle-mode log-log slope:", {k: round(v, 3) for k, v in o["ring_slope"].items()})
    print("| bending model | equilibrium radius / R0 | zero eigenvalues (abs < 1e-8) | smallest nonzero eigenvalue |")
    print("|---|---:|---:|---:|")
    for m, e in o["ring_eigs"].items():
        z = int(np.sum(np.abs(e) < 1e-8))
        nz = e[np.abs(e) >= 1e-8]
        print(f"| {m} | {o['ring_R'][m]:.5f} | {z} | {nz.min():.3g} |")


if __name__ == "__main__":
    main()

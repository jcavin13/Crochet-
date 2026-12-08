"""Bending experiment (2026-12-08): the angular bending term of crolab.bendproto."""
import math

import numpy as np
import pytest

from crolab import graph as G
from crolab.bendproto import Triples, angles, bend_energy_and_grad, build_triples, simulate_bend
from crolab.bendproto_checks import Ring, chain_energies, slope
from crolab.metrics import shape_metric
from crolab.network import BEND_COURSE, BEND_WALE, build_network
from crolab.params import load_sim_config


def _one(theta0, eps=1e-4, k=1.3):
    return Triples(np.array([0]), np.array([1]), np.array([2]), np.array([k]), np.array([theta0]),
                   np.array([BEND_COURSE]), eps)


def _fd_error(X, T, form, h):
    n = len(X)
    x = X.ravel().astype(float)
    _, g = bend_energy_and_grad(x, T, n, form)
    fd = np.zeros_like(x)
    for q in range(len(x)):
        xp, xm = x.copy(), x.copy()
        xp[q] += h
        xm[q] -= h
        fd[q] = (bend_energy_and_grad(xp, T, n, form)[0] - bend_energy_and_grad(xm, T, n, form)[0]) / (2 * h)
    return float(np.max(np.abs(fd - g)) / max(1.0, np.max(np.abs(g))))


CASES = {
    "nearly straight": np.array([[0, 0, 0], [1, 0, 0], [2, 1e-3, 2e-4]], float),
    "nearly folded": np.array([[0, 0, 0], [1, 0, 0], [1e-3, 1e-3, 0]], float),
    "nearly coincident": np.array([[0, 0, 0], [1e-2, 0, 0], [1, 1, 0]], float),
}


@pytest.mark.parametrize("form", ["straight", "rest"])
@pytest.mark.parametrize("theta0", [0.0, 0.7])
def test_gradient_matches_finite_differences(form, theta0):
    rng = np.random.default_rng(7)
    T = _one(theta0)
    for _ in range(25):
        assert _fd_error(rng.normal(size=(3, 3)), T, form, 1e-6) < 1e-6
    for name, X in CASES.items():
        assert _fd_error(X, T, form, 1e-7) < 1e-6, name


@pytest.mark.parametrize("theta0", [0.0, 0.7])
def test_coincident_nodes_are_safe(theta0):
    X = np.array([[0, 0, 0], [0, 0, 0], [1, 1, 0]], float)
    for form in ("straight", "rest"):
        E, g = bend_energy_and_grad(X.ravel(), _one(theta0), 3, form)
        assert np.isfinite(E) and np.isfinite(g).all()
    # "straight" is smooth there (u = e / sqrt(|e|^2 + eps^2) is linear near e = 0)
    assert _fd_error(X, _one(theta0), "straight", 1e-9) < 1e-6
    # "rest" is C1 there (the factor q = |u1|^2 |u2|^2 vanishes): gradient 0, and central
    # differences agree to O(h / eps^2)
    _, g = bend_energy_and_grad(X.ravel(), _one(theta0, eps=1e-2), 3, "rest")
    assert np.allclose(g[:6], 0.0)
    assert _fd_error(X, _one(theta0, eps=1e-2), "rest", 1e-12) < 1e-6


def test_energy_near_rest_is_half_k_dtheta_squared():
    for form, th0 in (("straight", 0.0), ("rest", 0.0), ("rest", 0.6)):
        T = _one(th0, eps=1e-9, k=2.0)
        th = th0 + 1e-3
        X = np.array([[-1, 0, 0], [0, 0, 0], [math.cos(th), math.sin(th), 0]])
        E, _ = bend_energy_and_grad(X.ravel(), T, 3, form)
        assert E == pytest.approx(0.5 * 2.0 * 1e-6, rel=1e-3)
        assert angles(X, T)[0] == pytest.approx(th, rel=1e-9)


def test_two_hop_spring_is_quartic_angular_term_quadratic():
    th = np.logspace(-3, -0.5, 20)
    e = chain_energies(th)
    assert slope(th, e["2-hop spring"]) == pytest.approx(4.0, abs=0.01)
    assert slope(th, e["angular (straight or rest, theta0 = 0)"]) == pytest.approx(2.0, abs=0.01)


def test_ring_zero_modes():
    # a flat 12-ring: 6 rigid motions; 2-hop springs and the rest-angle form leave all 12 out-of-plane
    # displacements at zero stiffness (9 beyond the 3 rigid ones), the straight form none
    zero = {m: int(np.sum(np.abs(Ring(12, m).hessian_eigs()) < 1e-8)) for m in ("2-hop", "rest", "straight")}
    assert zero == {"2-hop": 15, "rest": 15, "straight": 6}


def test_triples_replace_bend_springs_one_for_one():
    p = G.load(G.fixture_graph_path("simple_doily"))
    net = build_network(p)
    T = build_triples(net, 0.1)
    bends = np.isin(net.kind, (BEND_COURSE, BEND_WALE)) & ~net.slack
    assert T.n == int(bends.sum())
    assert (T.theta0 >= 0).all() and (T.theta0 <= math.pi).all()
    assert (T.k > 0).all()
    # straight-rest triples of the reference geometry: the network's own rest lengths
    assert ((T.a != T.v) & (T.v != T.c) & (T.a != T.c)).all()


@pytest.mark.parametrize("form", ["straight", "rest"])
def test_flat_circle_stays_flat(form):
    cfg = load_sim_config()
    p = G.load(G.fixture_graph_path("flat_sc_circle"))
    net = build_network(p, config=cfg)
    r = simulate_bend(net, cfg, 0.1, form)
    assert r.converged
    m = shape_metric(r.positions[: net.n_nodes], net.particle_round[: net.n_nodes], cfg)
    assert m["class"] == "flat"

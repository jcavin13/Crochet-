"""Sliding feet and yarn transfer (crolab.slide_transfer; docs/sliding_transfer_experiment_2026-12-09.md)."""
from __future__ import annotations

import numpy as np
import pytest

from crolab import blocking as B
from crolab import embedding as EM
from crolab import graph as G
from crolab import insideout as io
from crolab import slide_transfer as st
from crolab.network import build_network


def net_of(name: str):
    return build_network(G.load(G.fixture_graph_path(name)))


@pytest.fixture(scope="module")
def motif():
    return net_of("chain_space_motif")


@pytest.fixture(scope="module")
def doily():
    return net_of("simple_doily")


def _terms(m: st.Model, s: float = 1.1):
    emb, inc = m.emb, m.inc
    pins = EM.select_pins(m.net, emb, "auto", m.cfg)
    pinned = np.zeros(m.net.n_particles, bool)
    pinned[pins.nodes] = True
    bars = B.chain_bars(m.net, inc, emb.P)
    contact = B.bar_pairs(m.net, bars, 10.0)
    order = B.order_pairs(m.net, emb, inc, 10.0, contact)
    rings = B.ring_pairs(m.net, inc, 50.0)
    X0 = m.c + (m.Z - m.c) * s
    return X0, inc, pinned, order, s, rings, contact


def _fd_check(m: st.Model, seed: int = 1, n_pos: int = 20, n_extra: int = 60):
    X0, inc, pinned, order, s, rings, contact = _terms(m)
    al = {"mu": np.full(m.tr.G, 0.003), "rho": m.rho} if m.tr is not None else None
    fun, _, free, nu, nz = m.make_fun(X0, inc, pinned, order, s, rings, contact, al)
    rng = np.random.default_rng(seed)
    nf = len(free)
    v = np.concatenate([X0[free].ravel() + rng.normal(0, 0.5, 2 * nf),
                        np.clip(m.feet.u0 + rng.normal(0, 0.3, nu), m.feet.lo + 1e-3, m.feet.hi - 1e-3) if nu else np.zeros(0),
                        rng.uniform(-0.9, 0.9, nz) * (m.tr.half if nz else 1.0)])
    E, g = fun(v)
    idx = list(rng.choice(2 * nf, min(n_pos, 2 * nf), replace=False))
    extra = np.arange(2 * nf, len(v))
    idx += list(rng.choice(extra, min(n_extra, len(extra)), replace=False)) if len(extra) else []
    h = 1e-6
    for k in idx:
        vp, vm = v.copy(), v.copy()
        vp[k] += h
        vm[k] -= h
        fd = (fun(vp)[0] - fun(vm)[0]) / (2 * h)
        assert abs(fd - g[k]) <= 1e-6 + 1e-4 * max(abs(fd), abs(g[k])), (k, fd, g[k])
    return nu, nz


@pytest.mark.parametrize("variant", ["slide", "xb10c", "xb10a", "xq01a", "both10a"])
def test_gradient_matches_finite_differences(motif, variant):
    slide, tk = st.VARIANTS[variant]
    m = st.Model(motif, slide=slide, transfer=st.TRANSFER[tk] if tk else None)
    nu, nz = _fd_check(m)
    assert (nu > 0) == slide and (nz > 0) == (tk is not None)


def test_gradient_ring_feet(doily):
    # simple_doily has stitches worked into a chain ring: periodic feet
    m = st.Model(doily, slide=True)
    assert m.feet.periodic.any()
    _fd_check(m, seed=3, n_extra=80)


def test_foot_points_sit_on_their_chains_at_u0(doily):
    m = st.Model(doily, slide=True)
    ft = m.feet
    P = m.emb.P
    n0 = m.net0.n_particles
    # the extended embedding's foot rows are exactly the chain particles the network attached them to
    for q, which, ph in ft.redirect:
        a, b = int(m.net0.i[q]), int(m.net0.j[q])
        orig = b if which == "j" else a
        f = int(ft.phi_foot[ph - n0])
        if ft.phi_off[ph - n0] == 0 and orig in m.net0.anchor_particles[int(ft.node[f])]:
            assert np.allclose(P[ph], P[orig], atol=1e-12)


def test_frozen_feet_reproduce_the_control(motif):
    """The extended network with every u held at u0 is Level 0: same verdict, same size, same pins."""
    cold = st.run_variant(motif, "cold")
    m = st.Model(motif, slide=True)
    m.frozen_u = True
    with st.patched(m):
        r = B.block_flat(m.net)
    assert r["verdict"] == cold["verdict"]
    assert r["s"] == pytest.approx(cold["s"], abs=1e-12)
    assert r["needed"] == pytest.approx(cold["needed"], abs=1e-6)


def test_cold_control_matches_insideout_cold(motif):
    """Both ideas off: the same cold start and energy as the inside-out experiment's control."""
    p = io.prepare(motif)
    ref, _ = io.run_block(p, "cold")
    c = st.run_variant(motif, "cold")
    assert c["verdict"] == ref["verdict"]
    assert c["s"] == pytest.approx(ref["s"], abs=1e-9)
    assert c["needed"] == pytest.approx(ref["needed"], abs=1e-6)
    assert c["all_converged"]


def test_zero_transfer_reproduces_the_control(motif):
    st.TRANSFER["_zero"] = ("all", 1e-12, 0.0)
    st.VARIANTS["_zero"] = (False, "_zero")
    try:
        z = st.run_variant(motif, "_zero")
    finally:
        st.TRANSFER.pop("_zero")
        st.VARIANTS.pop("_zero")
    c = st.run_variant(motif, "cold")
    assert z["verdict"] == c["verdict"]
    assert z["s"] == pytest.approx(c["s"], abs=1e-9)


def test_transfer_conserves_yarn_and_keeps_bounds():
    net = net_of("hyperbolic_plane")
    for v in ("xb10a", "xq01a"):
        o = st.run_variant(net, v)
        assert o["yarn_conservation"] <= 1e-9
        beta = st.TRANSFER[v][1]
        assert o["yarn_max_frac"] <= beta + 1e-12
        assert o["all_converged"]


def test_transfer_groups():
    net = net_of("chain_space_motif")
    m_all = st.Model(net, transfer=st.TRANSFER["xb10a"])
    m_ch = st.Model(net, transfer=st.TRANSFER["xb10c"])
    g = net.graph
    # chains only: every group holds a chain, and every boundary inside a group touches one
    for gi in range(m_ch.tr.G):
        nodes = m_ch.tr.nodes[m_ch.tr.group == gi]
        chain = [g.nodes[int(v)]["type"] == "ch" and not g.counts_as_stitch(int(v)) for v in nodes]
        assert all(a or b for a, b in zip(chain[:-1], chain[1:]))
    assert len(m_ch.tr.nodes) < len(m_all.tr.nodes)
    # the spring map leaves rest lengths unchanged at l = l0 and rows sum to one where they act
    rows = np.asarray(m_all.tr.M.sum(axis=1)).ravel()
    assert np.all((np.abs(rows) < 1e-12) | (np.abs(rows - 1) < 1e-12))
    # no chains: a solid disc has nothing to transfer through chains
    assert st.Model(net_of("flat_sc_circle"), transfer=st.TRANSFER["xb10c"]).tr is None


@pytest.mark.parametrize("name", ["flat_sc_circle", "flat_dc_circle"])
@pytest.mark.parametrize("variant", ["slide", "xb10c", "xb10a", "xq01a"])
def test_flat_discs_still_block_flat(name, variant):
    o = st.run_variant(net_of(name), variant)
    assert o["verdict"] == "blocks flat"
    assert o["all_converged"]


@pytest.mark.parametrize("name", ["sc_cone", "sc_sphere"])
@pytest.mark.parametrize("variant", ["slide", "xb10c", "xb10a"])
def test_cone_and_sphere_still_fail(name, variant):
    assert st.run_variant(net_of(name), variant)["verdict"] == "will not block flat"


@pytest.mark.parametrize("variant", ["slide", "xb10c"])
def test_hyperbolic_plane_still_fails(variant):
    assert st.run_variant(net_of("hyperbolic_plane"), variant)["verdict"] == "will not block flat"


def test_hyperbolic_plane_transfer_through_stitches_hides_fullness():
    """Documented failure (write-up): with yarn free to move through every stitch (+-10 %), the
    stretched inner rounds draw yarn from the compressed outer ones, no course reads compressed beyond
    tol at the natural size, and the hyperbolic plane is no longer "will not block flat". Against the
    original yarn its inner rounds are stretched far more than the verdict reads."""
    o = st.run_variant(net_of("hyperbolic_plane"), "xb10a")
    assert o["verdict"] != "will not block flat"
    assert o["geom"]["stretch"] > o["stretch"] + 0.05

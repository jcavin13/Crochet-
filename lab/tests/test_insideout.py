"""Inside-out blocking experiment (crolab.insideout; docs/blocking_inside_out_2026-12-09.md)."""
from __future__ import annotations

import numpy as np
import pytest

from crolab import blocking as B
from crolab import graph as G
from crolab import insideout as io
from crolab.network import build_network


def piece(name: str) -> io.Piece:
    return io.prepare(build_network(G.load(G.fixture_graph_path(name))))


@pytest.fixture(scope="module")
def disc():
    return piece("flat_sc_circle")


@pytest.fixture(scope="module")
def hyper():
    return piece("hyperbolic_plane")


def test_patch_is_undone(disc):
    orig = B.solve_pinned
    with io.patched(io.make_solver(disc, "cold")):
        assert B.solve_pinned is not orig
    assert B.solve_pinned is orig


def test_ring_pins_lie_on_their_round(disc):
    g = disc.net.graph
    for r in io.pinned_rounds(disc, 1):
        nodes, T = io.ring_pin_set(disc, r)
        assert len(nodes) >= 2 and T.shape == (len(nodes), 2)
        assert {g.nodes[i]["round"] for i in nodes} == {r}


def test_joint_phi_gradient_matches_finite_differences(disc):
    """The new term: pins of each ring at c + lam (T - c), minus the work f_taut W lam."""
    gr = io.greedy_radii(disc, io.pinned_rounds(disc, 2), "taut")
    rows = [r for r in gr["rows"] if r.get("pinned")]
    rings = [(r["nodes"], r["T"]) for r in rows]
    inc = disc.inc & (disc.prnd <= disc.edge)
    pinned = np.zeros(disc.net.n_particles, bool)
    for nodes, _ in rings:
        pinned[nodes] = True
    free = inc & ~pinned
    fun, _, _ = io.joint_phi(disc, inc, disc.sub_terms(disc.edge), rings, free, gr["X"])
    rng = np.random.default_rng(20261209)
    w = float(disc.net.params.width("sc"))
    v = np.concatenate([gr["X"][free].ravel() + 0.05 * w * rng.standard_normal(2 * int(free.sum())),
                        np.array([r["lam"] for r in rows]) + 0.02 * rng.standard_normal(len(rows))])
    _, g = fun(v)
    nf = 2 * int(free.sum())
    idx = list(rng.choice(nf, 25, replace=False)) + list(range(nf, len(v)))
    h = 1e-6
    for k in idx:
        e = np.zeros_like(v)
        e[k] = h
        fd = (fun(v + e)[0] - fun(v - e)[0]) / (2 * h)
        assert abs(fd - g[k]) <= 1e-5 * max(1.0, abs(g[k])), (k, fd, g[k])


def test_staged_solve_reproduces_the_all_at_once_disc(disc):
    """A: on a flat sc disc the staged solves (both variants) end in the all-at-once equilibrium."""
    base, raw = io.run_block(disc, "base")
    e = io.same_s_energies(disc, base["shown_s"], raw)
    for v in ("absent", "frozen"):
        assert e[v]["ok"]
        assert abs(e[v]["ratio"] - 1) < 1e-4, (v, e[v])
        assert e[v]["max"] < 0.01, (v, e[v])     # sc widths
    for m in ("cold", "absent", "frozen"):
        s, _ = io.run_block(disc, m)
        assert s["verdict"] == base["verdict"] == "blocks flat"
        assert abs(s["energy"] - base["energy"]) <= 1e-4 * max(1.0, base["energy"])


def test_disc_blocks_flat_with_pins_in_every_round(disc):
    gr = io.greedy_radii(disc, io.pinned_rounds(disc, 1), "taut")
    s, _ = io.run_block(disc, "B", gr)
    assert s["verdict"] == "blocks flat"
    # every ring found inside the bracket, none folded onto the ring inside it
    lam = [r["lam"] for r in gr["rows"] if r.get("pinned")]
    assert all(0.85 < x < 1.1 for x in lam), lam


def test_hyperbolic_plane_does_not_block_flat_with_pins_in(hyper):
    """With pins left in every round at the taut rule the hyperbolic plane still will not block flat;
    under the 'neutral' rule with fixed inner pins it reads 'firm pinning' -- its excess is pinned in as
    radial (wale) stretch, which the verdict does not judge (see the write-up)."""
    gr = io.greedy_radii(hyper, io.pinned_rounds(hyper, 1), "taut")
    s, _ = io.run_block(hyper, "B", gr)
    assert s["verdict"] == "will not block flat"
    gn = io.greedy_radii(hyper, io.pinned_rounds(hyper, 1), "neutral")
    f, _ = io.run_block(hyper, "B", dict(gn, template=False))
    assert f["verdict"] == "firm pinning"
    assert f["wale_stretch"] > 0.2

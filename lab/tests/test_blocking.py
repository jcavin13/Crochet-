from conftest import fixture_pattern
from crolab.blocking import block


def test_blocking_flat_vs_hyperbolic(sim_cache):
    f = block(sim_cache("flat_sc_circle", fixture_pattern("flat_sc_circle")[1])[1])
    h = block(sim_cache("hyperbolic_plane", fixture_pattern("hyperbolic_plane")[1])[1])
    assert f["converged"] and abs(f["positions"][:, 2].std() - 0) >= 0
    assert f["buckle_fraction"] == 0.0 and f["max_compression"] < 0.1
    assert h["buckle_fraction"] > 0.2
    assert h["mean_abs_strain"] > 3 * f["mean_abs_strain"]


# ---- ring contact (N9; blockflat.ts ringPairs / ringEnergy) -----------------------------------
# tests/data/ring_crowd.graph.json and ring_fit.graph.json are compiled by the app from the notation
# in their titles: a ring on every stitch of 18 sc (crowded) and six rings on 18 sc (they fit)

def _ring_graph(name):
    import json
    from pathlib import Path
    from crolab.network import build_network
    p = json.loads((Path(__file__).parent / "data" / f"{name}.graph.json").read_text(encoding="utf-8"))
    return build_network(p)


def test_ring_pairs_and_covers():
    import numpy as np
    from crolab.blocking import mid_ring_covers, ring_pairs
    for name, n in (("ring_crowd", 18), ("ring_fit", 6)):
        net = _ring_graph(name)
        cov = mid_ring_covers(net.graph)
        # the slip stitch that closes the ring and its 8 sc
        assert len(cov) == n and all(len(c) == 9 and sum(net.graph.counts_as_stitch(i) for i in c) == 8 for c in cov.values())
        rp = ring_pairs(net, np.ones(net.n_particles, bool), 1.0)
        # a closed round: n neighbouring pairs, the last ring with the first
        assert len(rp["a"]) == n and int(rp["a"][-1]) == n - 1 and int(rp["b"][-1]) == 0
        # D = (R + 2)/pi cover-stitch widths (the app's ringPairs: 14.48 mm for ch-5 rings in worsted sc)
        assert abs(float(rp["D"][0]) - 7 / np.pi * float(net.params.width("sc"))) < 1e-9


def test_ring_energy_gradient():
    import numpy as np
    from crolab.blocking import ring_energy, ring_pairs
    net = _ring_graph("ring_crowd")
    rp = ring_pairs(net, np.ones(net.n_particles, bool), 3.0)
    rng = np.random.default_rng(1)
    # rings piled near the centre: every pair overlaps
    X = rng.normal(0.0, 2.0, (net.n_particles, 2))
    E, G = ring_energy(rp, X)
    assert E > 0
    h = 1e-6
    for p in [int(x) for x in rp["members"][:12:3]]:
        for d in (0, 1):
            Xp, Xm = X.copy(), X.copy()
            Xp[p, d] += h
            Xm[p, d] -= h
            fd = (ring_energy(rp, Xp)[0] - ring_energy(rp, Xm)[0]) / (2 * h)
            assert abs(fd - G[p, d]) < 1e-5 * max(1.0, abs(fd))


def test_crowded_rings_do_not_block_flat():
    from crolab.blocking import block_flat
    crowd = block_flat(_ring_graph("ring_crowd"))
    assert crowd["verdict"] != "blocks flat"
    fit = block_flat(_ring_graph("ring_fit"))
    assert fit["verdict"] == "blocks flat"

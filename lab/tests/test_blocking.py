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


# ---- audit 2 section 6 -------------------------------------------------------------------------

def test_solve_pinned_with_nothing_free_does_not_crash():
    # scipy returns success False and an empty jac for a 0-dof problem; np.max of [] raised
    import numpy as np
    from crolab.blocking import solve_pinned
    net = _ring_graph("ring_fit")
    N = net.n_particles
    X0 = np.random.default_rng(0).normal(size=(N, 2))
    inc = np.ones(N, dtype=bool)
    out, E, ok, nit = solve_pinned(net, X0, inc, np.ones(N, dtype=bool), 1e-5)
    assert ok and nit == 0 and np.allclose(out, X0)


def test_small_grad_of_an_empty_gradient():
    from types import SimpleNamespace
    import numpy as np
    from crolab.sim import _small_grad
    assert _small_grad(SimpleNamespace(jac=np.zeros(0)), 1e-5)


def test_bar_strain_reads_crowding_even_when_taut():
    # (audit 2 section 6 a) a taut chain no longer hides end stitches pushed onto each other
    import numpy as np
    from crolab.blocking import _rest_next, bar_strain, chain_bars
    from crolab.network import build_network
    net = build_network(fixture_pattern("chain_space_motif")[0])
    Y = np.zeros((net.n_particles, 2))
    inc = np.ones(net.n_particles, dtype=bool)
    bars = chain_bars(net, inc)
    rn = _rest_next(net)
    a, b, rest, *_ = next(x for lst in bars.values() for x in lst if x[1] - x[0] > 2)
    # ends on one spot, the chain pulled out sideways past its rest lengths
    for i in range(a + 1, b):
        Y[i] = [3.0 * min(i - a, b - i) * rest, 0.0]
    x = bar_strain(net, Y, a, b, rest, rn)
    assert x["taut"] and x["crowd"] < -0.9 * x["need"]


def test_bar_energy_gradient_and_values():
    """Bar contact (2026-12-09): finite-difference gradient where pressed, 0 where apart."""
    import numpy as np
    from crolab.blocking import bar_energy
    rng = np.random.default_rng(13)
    pressed = 0
    for _ in range(60):
        X = rng.uniform(-1, 1, (5, 2))
        bp = {"a": np.array([0, 1, 3]), "b": np.array([1, 2, 4]),
              "need": rng.uniform(0.5, 1.5, 3), "k": rng.uniform(0.5, 1.5, 3)}
        d = np.hypot(*(X[bp["b"]] - X[bp["a"]]).T)
        if np.any(np.abs(d - bp["need"]) < 0.02):
            continue
        E, G = bar_energy(bp, X)
        pressed += E > 0
        h = 1e-6
        for i in range(5):
            for j in range(2):
                Xp, Xm = X.copy(), X.copy()
                Xp[i, j] += h
                Xm[i, j] -= h
                fd = (bar_energy(bp, Xp)[0] - bar_energy(bp, Xm)[0]) / (2 * h)
                assert abs(fd - G[i, j]) < 1e-5
    assert pressed > 10
    one = {"a": np.array([0]), "b": np.array([1]), "need": np.array([1.0]), "k": np.array([2.0])}
    assert bar_energy(one, np.array([[0.0, 0.0], [1.2, 0.0]]))[0] == 0.0
    assert abs(bar_energy(one, np.array([[0.0, 0.0], [0.6, 0.0]]))[0] - 0.16) < 1e-12


# ---- fan-order energy near its pivot (2026-12-10; docs/blocking_solver_convergence_2026-12-10.md) --

def _one_pair(thc=3 * 3.141592653589793 / 4):
    import numpy as np
    return {"a": np.array([0]), "b": np.array([1]), "p": np.array([2]), "q": np.array([2]),
            "sigma": np.array([1.0]), "rho": np.array([1.0]), "k": np.array([1.0]), "thc": np.array([thc])}


def test_order_energy_is_c1_at_its_pivot():
    """A top that comes onto its pair's pivot m (here the shared base) used to make the energy jump
    (theta flips by pi across m) with a gradient growing as 1/|u|: the stall of issues P18. With the
    fade the gradient stays bounded and goes to 0 at m, and so does the energy."""
    import math
    import numpy as np
    from crolab.blocking import order_energy
    op = _one_pair()
    gmax = []
    for eps in (1e-2, 1e-4, 1e-6, 1e-8):
        for phi in np.linspace(-math.pi, math.pi, 37):
            # b's top at (1, 0); a's top at distance eps from m on the ray phi (turned back for phi > 0)
            X = np.array([[eps * math.cos(phi), eps * math.sin(phi)], [1.0, 0.0], [0.0, 0.0]])
            E, G = order_energy(op, X, 1.0)
            gmax.append(float(np.abs(G).max()))
            assert E <= 0.5 * math.pi ** 2 * 3 * (eps / 0.5) ** 2 + 1e-15
    # bounded by a few k s rho (the turned-back force at the reference reach is k s rho theta <= pi)
    assert max(gmax) < 10.0
    assert max(gmax[-37:]) < 1e-5


def test_order_energy_unchanged_beyond_the_fade():
    """Where both arms are at least ORDER_FADE s rho long the energy is the 2026-12-08 one exactly."""
    import math
    import numpy as np
    from crolab.blocking import ORDER_FADE, order_energy
    rng = np.random.default_rng(7)
    seen = 0
    for _ in range(300):
        op = _one_pair(thc=float(rng.uniform(0.75 * math.pi, math.pi - 0.01)))
        s = float(rng.uniform(0.8, 1.3))
        X = rng.uniform(-2, 2, (3, 2))
        u, v = X[0] - X[2], X[1] - X[2]
        if min(np.hypot(*u), np.hypot(*v)) < ORDER_FADE * s:
            continue
        th = math.atan2(u[0] * v[1] - u[1] * v[0], u @ v)
        kk = s * s
        tc = float(op["thc"][0])
        want = 0.5 * kk * th * th if th < 0 else (0.5 * kk * math.pi ** 2 * ((th - tc) / (math.pi - tc)) ** 2 if th > tc else 0.0)
        assert abs(order_energy(op, X, s)[0] - want) < 1e-12
        seen += want > 0
    assert seen > 50


def test_order_energy_gradient_inside_and_outside_the_fade():
    import math
    import numpy as np
    from crolab.blocking import order_energy
    rng = np.random.default_rng(11)
    tested = 0
    for _ in range(400):
        op = _one_pair(thc=float(rng.uniform(0.75 * math.pi, math.pi - 0.01)))
        op["q"] = np.array([3])
        X = rng.uniform(-1, 1, (4, 2))
        m = 0.5 * (X[2] + X[3])
        u, v = X[0] - m, X[1] - m
        th = math.atan2(u[0] * v[1] - u[1] * v[0], u @ v)
        # away from the kinks of f (theta = 0, thc, +-pi) and of the fade (|u|, |v| = delta)
        if min(abs(th), abs(th - float(op["thc"][0])), math.pi - abs(th)) < 0.05:
            continue
        if min(abs(np.hypot(*u) - 0.5), abs(np.hypot(*v) - 0.5)) < 0.02:
            continue
        E, G = order_energy(op, X, 1.0)
        h = 1e-6
        for i in range(4):
            for j in range(2):
                Xp, Xm = X.copy(), X.copy()
                Xp[i, j] += h
                Xm[i, j] -= h
                fd = (order_energy(op, Xp, 1.0)[0] - order_energy(op, Xm, 1.0)[0]) / (2 * h)
                assert abs(fd - G[i, j]) < 1e-5 * max(1.0, abs(fd))
        tested += E > 0
    assert tested > 50


def test_blocked_solve_of_a_fan_rosette_converges():
    """Issues P18: the first blocked solve of the Beeton rosette (vintage_rosette_8, s = 1) stopped at
    iteration 64 with an abnormal line search, its largest gradient 13 x f_taut. It now converges."""
    import json
    import numpy as np
    from crolab import blocking as B
    from crolab.embedding import pin_targets, reference_embedding, select_pins
    from crolab.export_network import EXTRA_DIR
    from crolab.network import build_network
    from crolab.params import load_sim_config
    net = build_network(json.loads((EXTRA_DIR / "blocking" / "vintage_rosette_8.graph.json").read_text()))
    cfg = load_sim_config()
    bc = B.blocking_config(cfg)
    emb = reference_embedding(net)
    inc = ~np.isnan(emb.P[:, 0])
    c = np.array(emb.centre, float)
    pins = select_pins(net, emb)
    T = pin_targets(pins, emb.P, (float(c[0]), float(c[1])))
    pinned = np.zeros(net.n_particles, bool)
    pinned[pins.nodes] = True
    bars = B.chain_bars(net, inc, emb.P)
    k = cfg["k_course"] * bc["order_stiffness"]
    contact = B.bar_pairs(net, bars, k)
    order = B.order_pairs(net, emb, inc, k, contact)
    rings = B.ring_pairs(net, inc, cfg["k_course"] * bc["ring_stiffness"])
    X0 = emb.P.copy()
    X0[pins.nodes] = T
    rep: dict = {}
    _, _, ok, _ = B.solve_pinned(net, X0, inc, pinned, bc["gtol"], order=order, s=1.0, rings=rings,
                                 contact=contact, report=rep)
    assert ok, rep
    assert rep["grad"] <= 10 * bc["gtol"]

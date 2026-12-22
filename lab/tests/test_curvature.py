import math

import pytest

from conftest import fixture_pattern
from crolab.curvature import extrinsic_curvature, intrinsic_curvature


@pytest.mark.parametrize("name", ["flat_sc_circle", "flat_dc_circle", "sc_sphere", "sc_cone", "hyperbolic_plane"])
def test_gauss_bonnet_and_signs(name, sim_cache):
    pat, src = fixture_pattern(name)
    _, res = sim_cache(name, src)
    ex = extrinsic_curvature(res)
    assert ex["manifold"] and ex["chi"] == 1
    assert ex["total"] == pytest.approx(2 * math.pi, abs=1e-8)             # disc: interior + boundary
    cap = extrinsic_curvature(res, cap=True)
    assert cap["chi"] == 2 and cap["total"] == pytest.approx(4 * math.pi, abs=1e-8)
    ki = intrinsic_curvature(pat)[-1]["K_enclosed"]
    K = ex["K_interior"]
    if name.startswith("flat"):
        assert abs(K) < 0.3 and abs(ki) < 0.3
    elif name == "sc_sphere":
        assert K == pytest.approx(4 * math.pi, rel=0.05) and ki == pytest.approx(4 * math.pi, rel=0.05)
    elif name == "sc_cone":
        assert 0.5 * math.pi < K < 1.5 * math.pi and K == pytest.approx(ki, rel=0.1)
    else:
        assert K < -4 * math.pi and ki < -4 * math.pi
    # intrinsic (rest lengths) and extrinsic (simulated surface) agree
    assert K == pytest.approx(ki, abs=0.1 * max(1.0, abs(ki)))


def test_ring_areas_add_up_to_the_disc():
    """Each round is a ring between the edge below it and its own edge: its area is its height times
    the mean of the two lengths. Worked out here for a flat sc circle (6, 12, 18 ... stitches of
    6.5 x 6.175 mm); the rings together must fill the disc they lie on."""
    pat, _ = fixture_pattern("flat_sc_circle")
    rows = intrinsic_curvature(pat)
    w, h = 6.5, 6.175
    assert rows[0]["area"] == pytest.approx(0.5 * (0 + 6 * w) * rows[0]["rho"], rel=1e-9)
    assert rows[1]["area"] == pytest.approx(0.5 * (6 * w + 12 * w) * h, rel=1e-9)
    total, last = sum(r["area"] for r in rows), rows[-1]
    assert total == pytest.approx(0.5 * last["C"] * last["rho"], rel=0.02)

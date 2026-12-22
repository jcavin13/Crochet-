"""The shape metric's axis (physics.md §5 step 2): the fabric's own normal."""
import numpy as np
import pytest

from crolab.metrics import shape_metric


def stack(rows):
    X, rr = [], []
    for q, (r, z, dx, way) in enumerate(rows):
        for k in range(12):
            t = way * 2 * np.pi * k / 12
            X.append([r * np.cos(t) + dx, r * np.sin(t), z])
            rr.append(q)
    return shape_metric(np.array(X), np.array(rr))


def test_off_centre_flat_piece_is_flat():
    m = stack([(5, 0, 6, 1), (10, 0, 3, 1), (15, 0, 0, 1)])
    assert m["axis"][2] == pytest.approx(1) and m["class"] == "flat"


def test_closed_forms_keep_their_axis():
    a = np.pi * np.arange(1, 8) / 8
    ball = stack([(10 * np.sin(t), 10 * np.cos(t), 0, 1 if k % 2 else -1) for k, t in enumerate(a)])
    assert ball["axis"][2] == pytest.approx(-1) and ball["class"] == "cup"
    tube = stack([(4, 6 * k, 0, 1 if k % 2 else -1) for k in range(6)])
    assert tube["axis"][2] == pytest.approx(1) and tube["class"] == "cup"


def test_folded_rounds_and_given_axis():
    X = np.array([[8.0 * x, 0, 3 * r] for r in (1, 2, 3) for x in (-r, 0, r, 0)])
    rr = np.repeat([0, 1, 2], 4)
    m = shape_metric(X, rr)
    assert m["axis_kind"] == "pca" and m["axis"][1] == pytest.approx(1)
    assert shape_metric(X, rr, axis=[0, 0, 1])["axis_kind"] == "given"

"""Analytic per-round flatness check (`spec/flatness.md` v0.4), mirroring the TypeScript reference
`app/src/core/flatness/index.ts` line for line (same course elements, same radii, same rounding
free floats) for the circle rule — v0.4 by default (now v0.4.3: crowded chain rings), v0.3 with
rule="v0.3", "v0.4.1" / "v0.4.2" for comparison as in the app, "v0.4.4" opt-in (audit 2026-12-08) — and for the polygon rule of pieces
worked from the centre (spec/flatness.md "Polygons": detection by `outline.polygon_info`, guided or
unguided, stars judged as circles, the squaring and base rounds, packing on polygon sides, plain
rounds of a declared alternate-round polygon). `rho`, `r`, `C_min`, `C_max` and `C` keep their v0.3
meaning in both (the sim network and the embedding read them). Not ported: border rounds (issues
F2), mid-round ring crowding, the oval side check, and the polygon corner edit in messages.
Pure function of (graph, params, config)."""
from __future__ import annotations

import math

from .graph import Graph
from .params import StitchParams, load_sim_config, select_set


def knot_length(nd: dict) -> float:
    from .network import knot_length as _k
    return _k(nd)

TAU = 2 * math.pi
#: (rule v0.4.4) the most a crowded chain ring opens: its stitches' packed width up to this many ring
#: lengths (index.ts `RING_OPEN_MAX`; a corpus-fitted placeholder, spec/flatness.md v0.4.4 item 1)
RING_OPEN_MAX = 2.6


def analyse(pattern: dict, params: StitchParams | None = None, config: dict | None = None,
            tol: float | None = None, rule: str = "v0.4", corners: str = "third") -> dict:
    """Returns {rounds: [...], final, worst, applicable, polygon, rule}. Each round:
    {round, label, class, shape, e_min, e_max, e, stitches_off, rho, rho_prev, r, g, C_min, C_max, C,
    after_blocking, fit, polygon, message}. `corners`: the declared-shape threshold
    (`outline.CORNER_SHARES`; "half" for motif generator 3 and later, issue M12)."""
    g = Graph(pattern)
    params = params or select_set(pattern)
    cfg = (config or load_sim_config())["flatness"]
    tol = cfg["tol"] if tol is None else tol
    slack, nominal = cfg["chain_slack_min"], cfg["chain_nominal"]
    legacy = rule == "v0.3"
    pack = cfg.get("pack_min", 0.6)
    tol_b = max(tol, cfg.get("block_tol", tol))
    wch = params.width("ch")
    chsp_of = {c: s["id"] for s in g.spaces if s["kind"] == "chsp" for c in s["chains"]}
    # (a ring made in the middle of a round, notation 3.13 N1, is not the piece's start; stitches worked
    # into it stand off the course with it, and so do the chains it stands on: flatness/midring.ts)
    first_ring = next((s for s in g.spaces if s["kind"] == "ring" and not s.get("mid")), None)
    off_course = mid_ring_stitches(g)
    stalk = set(mid_ring_stalks(g))
    # (notation 3.15) a chain loop closed with a drop-loop join on a stitch of its own round and covered
    # there is a petal standing out from that stitch: its chains and its covering stitches are off course
    from .network import closed_loops
    for lp in closed_loops(g).values():
        if g.nodes[lp["cover"][0]].get("tag") != "drop":
            continue
        sp = g.spaces[lp["space"]]
        on = [i for i in lp["cover"] if g.counts_as_stitch(i) and any("space" in a and a["space"] == sp["id"] for a in g.nodes[i]["into"])]
        if on:
            off_course.update(on)
            stalk.update(sp["chains"])
    in_round = any(r["kind"] == "round" for r in g.rounds) and not any(r["kind"] == "row" for r in g.rounds)
    # polygons worked from the centre (spec/flatness.md "Polygons"); v0.4.2 (F5): packing on polygon
    # sides, an undeclared star judged as a circle; v0.4.3: crowded chain rings
    v042 = rule not in ("v0.3", "v0.4.1")
    v043 = v042 and rule != "v0.4.2"
    # v0.4.4 (opt-in; audit 2026-12-08 §4.1): a crowded ring opens only to RING_OPEN_MAX ring lengths, a
    # round of points is judged one-sided, a corner split at the start / join seam is one corner
    v044 = v043 and rule == "v0.4.4"
    from .outline import detect_stadium_rectangle, group_spans, polygon_info, star_polygon
    poly = None
    if in_round:
        det = polygon_info(g, corners, v044)
        poly = det if det is not None and not (v042 and star_polygon(g, det, v044)) else None
        if poly is None:
            poly = detect_stadium_rectangle(g, corners, v044)

    fit_of = _CircleFit(g, params, wch, slack, nominal, pack, tol, tol_b, chsp_of)
    fit_of.stalk = stalk
    fit_of.v043 = v043
    fit_of.v044 = v044
    #: v0.4.2 polygon rounds: width factor of stitches pressed together on a chain, and of those on them
    squeeze: dict[int, float] = {}

    out = []
    r_prev = len(first_ring["chains"]) * wch / TAU if first_ring else 0.0
    fit_of.loop_prev = r_prev
    rho_prev, c_prev, k = r_prev, 0.0, 0
    # the polygon's own track: apothem handed on, the previous round's stitch-top apothem, its need
    a_prev = a_top_prev = need_prev = math.nan
    for rd in g.rounds:
        nodes = g.round_nodes(rd["index"])
        st = [i for i in nodes if g.counts_as_stitch(i) and i not in off_course]
        sum_w = sum(params.width(g.effective_type(i)) for i in st)
        space_ids = set()
        n_ch = 0
        for i in nodes:
            if g.nodes[i]["type"] == "ch" and i in chsp_of and i not in stalk:
                n_ch += 1
                space_ids.add(chsp_of[i])
        base = {"round": rd["index"], "label": rd["label"], "class": "n/a", "e_min": 0.0, "e_max": 0.0,
                "e": 0.0, "stitches_off": 0.0, "rho": rho_prev, "rho_prev": rho_prev, "r": r_prev,
                "g": math.nan, "C_min": 0.0, "C_max": 0.0, "C": 0.0, "after_blocking": False, "fit": None,
                "shape": "circle" if rd["kind"] == "round" else "rows", "polygon": None,
                "message": f"{rd['label']}: not worked in the round — flatness does not apply."}
        if not in_round or rd["kind"] != "round" or (not st and n_ch == 0):
            out.append(base)
            continue
        k += 1
        hbar = sum(_height(g, params, i) for i in st) / len(st) if st else 0.0
        knots = sum(knot_length(g.nodes[i]) for i in nodes if g.nodes[i].get("tag") == "knot")
        cmax, cmin, c = sum_w + n_ch * wch + knots, sum_w + (n_ch * wch + knots) * slack, sum_w + (n_ch * wch + knots) * nominal
        magic_start = k == 1 and r_prev == 0
        rho = max(hbar, c / TAU) if magic_start else r_prev + hbar
        rise = 0.0
        if space_ids:
            d = max(0.0, TAU * rho - sum_w) / len(space_ids)
            L = (n_ch / len(space_ids)) * wch
            if L > d:
                rise = 0.5 * math.sqrt(L * L - d * d)
        need = TAU * rho
        wbar = sum_w / len(st) if st else wch
        ri = rd["index"]
        # ---- which rule: the n-gon rule from the polygon's first cornered round on (not for a round 1
        # into a magic ring); a polygon's base round (round 1 into a chain ring with n chain spaces)
        base_round = (poly is not None and ri == poly["from"] - 1 and k == 1 and not magic_start
                      and len(space_ids) == poly["n"])
        is_poly = poly is not None and (ri >= poly["from"] or base_round) and not magic_start
        tol_k, top, polygon = tol, rho, None
        side_inc, poly_rise, poly_corner = math.nan, 0.0, set()
        if is_poly:
            nP = poly["n"]
            T = math.tan(math.pi / nP)
            first = not math.isfinite(a_prev)
            gs = poly["groups"].get(ri) or _corner_groups(g, ri, v044)
            groups = gs if len(gs) == nP else []
            in_corner = {i for gr in groups for i in gr}
            poly_corner = in_corner
            side = [i for i in st if i not in in_corner]
            side_h = [_height(g, params, i) for i in side] if groups and side else [hbar]
            # a squaring round after two or more circle rounds: judged against the polygon it makes
            transition = first and k > 2
            if base_round:
                a = rho
                need = 2 * nP * a * T
            elif transition:
                a = r_prev + min(side_h)
                need = 2 * nP * a * T
            else:
                a = (rho_prev if first else a_prev) + _mean(side_h)
                need = (c_prev if first else need_prev) + 2 * nP * T * (a - (rho_prev if first else a_top_prev))
            if first:
                a_top_prev = rho_prev
            tol_k = max(tol, nP * wbar / need)
            top = a
            # loops along the sides stand out; the corner groups' chain spaces are the corners themselves
            # (v0.4.4 a group split at the seam spans the join, `group_spans`, not the whole round)
            spans = [sp for gr in groups for sp in group_spans(g, gr, True)] if v044 else [(gr[0], gr[-1]) for gr in groups]
            side_sp: set = set()
            side_ch = corner_ch = 0
            for i in nodes:
                if g.nodes[i]["type"] != "ch" or i not in chsp_of:
                    continue
                if any(lo <= i <= hi for lo, hi in spans):
                    corner_ch += 1
                else:
                    side_ch += 1
                    side_sp.add(chsp_of[i])
            if side_sp:
                d = max(0.0, need - sum_w - corner_ch * wch * nominal) / len(side_sp)
                L = side_ch / len(side_sp) * wch
                poly_rise = 0.5 * math.sqrt(L * L - d * d) if L > d else 0.0
            if groups:
                # increases along the sides: side stitches minus the stitches of the round below they use
                anchors: set = set()
                n_s = 0
                for i in side:
                    into = g.nodes[i]["into"]
                    if not into or not all("node" in x and not x.get("part") and g.nodes[x["node"]]["round"] == ri - 1 for x in into):
                        continue
                    n_s += 1
                    anchors.update(_anchor_id(x) for x in into)
                side_inc = (n_s - len(anchors)) / nP
            polygon = {"n": nP, "apothem": a, "need": need, "per_corner": 0.0, "side_increase": side_inc,
                       "transition": transition, "plain": False}
        e_max, e_min, e = cmax / need - 1, cmin / need - 1, c / need - 1
        # v0.4.2 (F5) R3 on a polygon round: side stitches worked one into a chain of a chain space or
        # ring may be pushed together to pack_min; a stitch worked alone into a pressed stitch is as
        # narrow as the column it stands on. Only e_min moves.
        poly_packed, carry, pack_cut = False, 0.0, 0.0
        if polygon is not None and v042:
            Wd = lambda i: params.width(g.effective_type(i))  # noqa: E731
            per_place: dict[str, int] = {}
            for i in st:
                into = g.nodes[i]["into"]
                if into:
                    per_place[_anchor_id(into[0])] = per_place.get(_anchor_id(into[0]), 0) + 1
            pack_w = 0.0
            packable, carried = [], []
            for i in st:
                into = g.nodes[i]["into"]
                a0 = into[0] if into else None
                if a0 is None or "space" in a0 or i in poly_corner:
                    continue
                if not a0.get("part") and (a0["node"] in chsp_of or a0["node"] in fit_of.ring_of_chain):
                    pack_w += Wd(i)
                    packable.append(i)
                    continue
                f = squeeze.get(a0["node"])
                if f is not None and per_place.get(_anchor_id(a0)) == 1:
                    carry += (1 - f) * Wd(i)
                    carried.append((i, f))
            e_min0 = e_min
            if carry > 0:
                e_min = (cmin - carry) / need - 1
            for i, f in carried:
                squeeze[i] = f
            if e_min > tol_k and pack_w > 0 and (cmin - carry - (1 - pack) * pack_w) / need - 1 <= tol_k:
                pack_cut = (1 - pack) * pack_w
                e_min = (cmin - carry - pack_cut) / need - 1
                q = min(1.0, max(pack, 1 - max(0.0, cmin - carry - need) / pack_w))
                for i in packable:
                    squeeze[i] = q
            poly_packed = e_min0 > tol_k and e_min <= tol_k
            if v044 and poly_packed:
                polygon["packed"] = True   # (v0.4.4) the verdict reads 'flat (packed)'
        # a plain round of a declared alternate-round polygon may lag by its own share
        cup_tol = tol_k
        no_corner_inc = poly is not None and poly["declared"] and (ri not in poly["groups"] or ri in poly["plain"])
        if (polygon is not None and no_corner_inc and not polygon["transition"] and not base_round
                and math.isfinite(need_prev) and polygon["need"] > need_prev and e_max < -tol_k):
            own_need = polygon["need"] - need_prev
            if c - c_prev < 0.5 * own_need and e_max >= -(tol_k + own_need / polygon["need"]):
                polygon["plain"] = True
                cup_tol = tol_k + own_need / polygon["need"]
        cls, off, after_blocking = "flat", 0.0, False
        fit = None if legacy or polygon is not None else fit_of.fit(ri, st, magic_start)
        if fit:
            # R6: cup beyond tol; too full by tol … block_tol lies flat after blocking; beyond, ruffle
            e_min, e_max, e = fit["e_min"], fit["e_max"], fit["e"]
            ff = fit["fit"]
            points = ff["kind"] == "points"
            if points and v044:
                # (v0.4.4) judged one-sided: the course without the points' bases is a lower bound
                e_max, e = max(e_max, 0.0), max(e, 0.0)
            if points and not v044:
                e_min = e_max = e = 0.0
            elif e_max < -tol:
                cls, off = "cup", (fit["c_max"] - ff["need"]) / fit["w_bar"]
            elif e_min > tol_b:
                cls, off = "ruffle", (fit["c_min"] - ff.get("need_lo", ff["need_max"])) / fit["w_bar"]
            elif e_min > tol:
                after_blocking, off = True, (fit["c_min"] - ff.get("need_lo", ff["need_max"])) / fit["w_bar"]
        elif e_max < -cup_tol:
            cls, off = "cup", (cmax - need) / wbar
        elif e_min > tol_k:
            cls, off = "ruffle", (cmin - carry - pack_cut - need) / wbar
        if is_poly:
            nP = poly["n"]
            gk = math.nan if (k == 1 or top == a_top_prev) else (c - c_prev) / (2 * nP * math.tan(math.pi / nP) * (top - a_top_prev)) - 1
        else:
            gk = math.nan if (k == 1 or rho == rho_prev) else (c - c_prev) / (TAU * (rho - rho_prev)) - 1
        nominal_off = (c - need) / wbar
        if fit:
            ff = fit["fit"]
            nominal_off = (0.0 if ff["kind"] == "points" and (not v044 or fit["c"] < ff["need"]) else (fit["c"] - ff["need"]) / fit["w_bar"] if fit["c"] < ff["need"]
                           else (fit["c"] - ff["need_max"]) / fit["w_bar"] if fit["c"] > ff["need_max"] else 0.0)
        packed_flat = (cls == "flat" and not after_blocking and (bool(fit and fit["fit"]["packed"]) or poly_packed)
                       and e > tol_k)
        n_off = max(1, round(abs(off)))
        pl = "" if n_off == 1 else "es"
        # (v0.4.4) a round of points flat after blocking or packed says so, as its label does
        if cls == "flat" and fit and fit["fit"]["kind"] == "points" and not (v044 and (after_blocking or packed_flat)):
            msg = f"{rd['label']} makes points that stand off the edge — they are shaped when the piece is blocked, not by this count."
        elif after_blocking:
            msg = (f"{rd['label']} lies flat after blocking: about {n_off} stitch{pl} over flat ({_pct(e_min)})"
                   " — pin it out a little larger to take up the fullness.")
        elif cls == "flat" and polygon is not None and packed_flat:
            msg = f"{rd['label']} lies flat with its stitches pushed together on the chain ({_pct(e)} at full stitch width)."
        elif cls == "flat" and polygon is not None:
            word = "rectangle" if poly.get("stadium") else _shape_name(polygon["n"])
            note = (("squaring round, judged against the " if polygon["transition"] else "") + word
                    + ("; a plain round — the corners catch up next round" if polygon["plain"] else ""))
            nn = round(nominal_off)
            msg = (f"{rd['label']} lies flat ({note})." if nn == 0
                   else f"{rd['label']} lies flat ({note}; {'+' if nn > 0 else '−'}{abs(nn)} sts, within tolerance).")
        elif cls == "flat":
            msg = f"{rd['label']} lies flat."
        elif polygon is not None:
            q = max(1, round(abs(off) / polygon["n"]))
            qs = f"{q} stitch{'' if q == 1 else 'es'}"
            if cls == "ruffle" and not polygon["transition"] and side_inc >= 1:
                sI = round(side_inc)
                msg = (f"{rd['label']}: the sides will wave — about {sI} stitch{'' if sI == 1 else 'es'} per side over flat"
                       f" ({_pct(e_min)}); work one stitch in each stitch along the sides and keep the increases in the corners.")
            elif cls == "cup":
                msg = f"{rd['label']}: corners are about {qs} short — the corners will cup ({_pct(e_max)})."
            else:
                msg = f"{rd['label']}: corners are about {qs} over — the corners will ruffle ({_pct(e_min)})."
        elif cls == "cup":
            msg = f"{rd['label']} will cup: about {n_off} stitch{pl} under flat ({_pct(e_max)})."
        else:
            msg = f"{rd['label']} will ruffle: about {n_off} stitch{pl} over flat ({_pct(e_min)})."
        if polygon is not None:
            polygon["per_corner"] = nominal_off / polygon["n"]
        out.append({"round": rd["index"], "label": rd["label"], "class": cls, "e_min": e_min, "e_max": e_max,
                    "e": e, "stitches_off": off, "rho": rho, "rho_prev": rho_prev if k > 1 else (0.0 if magic_start else r_prev),
                    "r": rho + rise, "g": gk, "C_min": cmin, "C_max": cmax, "C": c,
                    "after_blocking": after_blocking, "fit": fit["fit"] if fit else None, "message": msg,
                    "shape": "polygon" if polygon is not None else "circle", "polygon": polygon,
                    "stitches_nominal": nominal_off})
        if not fit:
            fit_of.outl[rd["index"]] = _Outline(rho, 0, 0.0, 0.0, TAU * rho)
        fit_of.loop4[rd["index"]] = fit["loop"] if fit else rho + rise
        fit_of.top4[rd["index"]] = fit["fit"]["rho"] if fit else rho
        fit_of.loop_prev = fit_of.loop4[rd["index"]]
        r_prev, rho_prev, c_prev = rho + rise, rho, c
        # after a squaring round the polygon grows from what that round actually made
        if polygon is not None:
            a_top_prev = polygon["apothem"]
            a_prev = polygon["apothem"] + (0.0 if base_round else poly_rise)
            need_prev = c if polygon["transition"] or base_round else need
    real = [r for r in out if r["class"] != "n/a"]

    def dev(r):
        return -r["e_max"] if r["class"] == "cup" else r["e_min"] if r["class"] == "ruffle" else 0.0
    bad = sorted([r for r in real if r["class"] != "flat"], key=dev, reverse=True)
    if poly is not None:
        rule_of = {"shape": "polygon", "name": "rectangle" if poly.get("stadium") else _shape_name(poly["n"]),
                   "source": "declared" if poly["declared"] else "detected"}
    elif not in_round:
        rule_of = {"shape": "rows", "name": "rows", "source": "default"}
    else:
        decl = (pattern.get("graph") or {}).get("shape")
        rule_of = {"shape": "circle", "name": "circle", "source": "declared" if decl and decl.get("n") == 0 else "default"}
    return {"rounds": out, "final": real[-1]["class"] if real else "n/a",
            "worst": bad[0] if bad else None, "applicable": bool(real), "polygon": poly, "rule": rule_of}


_SHAPE_NAMES = {3: "triangle", 4: "square", 5: "pentagon", 6: "hexagon", 7: "heptagon", 8: "octagon"}


def _shape_name(n: int) -> str:
    return _SHAPE_NAMES.get(n, f"{n}-gon")


def _corner_groups(g: Graph, k: int, seam: bool = False) -> list:
    from .outline import corner_groups
    return corner_groups(g, k, seam)


def _mean(xs) -> float:
    xs = list(xs)
    return sum(xs) / len(xs) if xs else 0.0


def _anchor_id(a: dict) -> str:
    if "space" in a:
        return f"s{a['space']}"
    if a.get("part"):
        return f"n{a['node']}:{a['part']}"
    return f"n{a['node']}~{a['between']}" if a.get("between") is not None else f"n{a['node']}"


class _Outline:
    """A round's stitch-top outline: a circle of radius Rc whose course is `other` plus n scallops,
    each an arc of length `ell` over a chord `chord` (n = 0: a plain circle)."""
    __slots__ = ("Rc", "n", "chord", "ell", "other")

    def __init__(self, Rc: float, n: int, chord: float, ell: float, other: float):
        self.Rc, self.n, self.chord, self.ell, self.other = Rc, n, chord, ell, other


def _grow(o: _Outline, h: float) -> _Outline:
    if not o.n or o.Rc <= 0:
        return _Outline(o.Rc + h, 0, 0.0, 0.0, TAU * (o.Rc + h))
    f = (o.Rc + h) / o.Rc
    c2 = o.chord * f
    semi = math.pi * o.chord / 2
    if o.ell >= semi:
        ell2 = o.ell - semi + _arc_of_radius(c2, o.chord / 2 + h)
    else:
        lo, hi = 1e-9, math.pi
        for _ in range(60):
            m = 0.5 * (lo + hi)
            if (m / 2) / math.sin(m / 2) < o.ell / o.chord:
                lo = m
            else:
                hi = m
        R = o.ell / (0.5 * (lo + hi))
        ell2 = _arc_of_radius(c2, R + h)
    return _Outline(o.Rc + h, o.n, c2, max(c2, ell2), o.other * f)


def _grown_length(o: _Outline, h: float) -> float:
    g = _grow(o, h)
    return g.other + g.n * g.ell


def _arc_of_radius(c: float, R: float) -> float:
    if R <= c / 2:
        return math.pi * c / 2
    return 2 * R * math.asin(c / (2 * R))


def arc_length(c: float, s: float) -> float:
    """Length of a circular arc over chord c with sagitta s (0 ≤ s ≤ c/2)."""
    if c <= 0:
        return 0.0
    if s <= 1e-12:
        return c
    R = (c * c / 4 + s * s) / (2 * s)
    return 2 * R * math.asin(min(1.0, c / (2 * R)))


def _arc_angle(L: float, d: float) -> float:
    lo, hi = 1e-9, 2 * math.pi - 1e-9
    for _ in range(60):
        mid = 0.5 * (lo + hi)
        if (mid / 2) / math.sin(mid / 2) < L / d:
            lo = mid
        else:
            hi = mid
    return 0.5 * (lo + hi)


def loop_turn(L: float, d: float) -> float:
    """Turning angle of a chain loop of length L hung as a circular arc over a gap d (0 when taut)."""
    if L <= d:
        return 0.0
    if d <= 1e-9:
        return 2 * math.pi
    return _arc_angle(L, d)


def loop_rise(L: float, d: float, m: int) -> float:
    """How far m stitches worked into a loop of length L over a gap d stand beyond its feet: one
    pulls it into a V (½√(L² − d²)); m ≥ 2 hold it as a circular arc, at their mean height on it."""
    if L <= d:
        return 0.0
    if m <= 1:
        return 0.5 * math.sqrt(L * L - d * d)
    theta = 2 * math.pi - 1e-6 if d <= 1e-9 else _arc_angle(L, d)
    R = L / theta
    tot = 0.0
    for i in range(m):
        phi = -theta / 2 + theta * (i + 0.5) / m
        tot += R * (math.cos(phi) - math.cos(theta / 2))
    return tot / m


class _CircleFit:
    """The v0.4 circle rule for one round at a time (spec/flatness.md v0.4, R1–R5), with the track
    it keeps between rounds: outlines, loop radii, chain-space geometry, packed rounds."""

    def __init__(self, g: Graph, params: StitchParams, wch, slack, nominal, pack, tol, tol_b, chsp_of):
        self.g, self.params, self.wch, self.slack, self.nominal = g, params, wch, slack, nominal
        self.pack, self.tol, self.tol_b, self.chsp_of = pack, tol, tol_b, chsp_of
        self.outl: dict[int, _Outline] = {}
        self.loop4: dict[int, float] = {}
        self.top4: dict[int, float] = {}
        # chain node -> its chain ring; R5 points (v0.4.1): node -> its point and its place on it;
        # R4: per scalloped round, its stitch tops inside a fan -> the fan
        self.ring_of_chain = {c: sp["id"] for sp in g.spaces if sp["kind"] == "ring" for c in sp["chains"]}
        self.point_of: dict[int, int] = {}
        self.point_r: dict[int, float] = {}
        self.fan_tops: dict[int, dict[int, int]] = {}
        self.sp_info: dict[int, dict] = {}
        # R5 (v0.4.1) a chain space made on a point (the ch-1 round a leaf's tip): where it sits
        self.sp_at_point: dict[int, float] = {}
        self.packed_tops: set[int] = set()
        self.loop_prev = 0.0
        #: v0.4.3 crowded chain rings (rule "v0.4.2" reads rings as before)
        self.v043 = True
        #: v0.4.4 (audit 2026-12-08 §4.1): capped ring opening, seam-split fans
        self.v044 = False

    def W(self, i: int) -> float:
        return self.params.width(self.g.effective_type(i))

    def H(self, i: int) -> float:
        return _height(self.g, self.params, i)

    def plain_chain(self, t: dict) -> bool:
        """A chain worked from the hook (not a chain space, ring or turning chain): a point's spine."""
        return (t["type"] == "ch" and t["id"] not in self.chsp_of and t["id"] not in self.ring_of_chain
                and not t.get("countsAs") and t.get("role") != "tch")

    def loop_radius(self, s: int, m: int) -> float:
        if s in self.sp_at_point:
            return self.sp_at_point[s]
        info = self.sp_info.get(s)
        if info is None:
            sp = self.g.spaces[s] if 0 <= s < len(self.g.spaces) else None
            return self.loop4.get(sp["round"] if sp else -1, math.nan)
        return info["top"] + loop_rise(info["L"], info["d"], m)

    def fit(self, ri: int, st: list[int], magic_start: bool) -> dict:
        g, nodes, spaces, wch = self.g, self.g.nodes, self.g.spaces, self.wch
        slack, nominal, pack, tol, tol_b = self.slack, self.nominal, self.pack, self.tol, self.tol_b
        first = lambda i: nodes[i]["into"][0] if nodes[i]["into"] else None  # noqa: E731
        # R5 points: stitches worked back along a chain of their own round stand radially (a chain of
        # a ring is the ring; a counting turning chain is a stitch)
        radial = set()
        if not magic_start:
            for i in st:
                a = first(i)
                if a is not None and "node" in a:
                    t = nodes[a["node"]]
                    if t["round"] == ri and self.plain_chain(t):
                        radial.add(i)
        # R5 (v0.4.1) a point finished in a later round: along the other side of its chain or on its
        # stitches' tops, two or more stitches of the round on one point stand radially; one stitch
        # joins the point and sits on the course where it is worked into the point
        on_point: dict[int, int] = {}
        per_point: dict[int, int] = {}
        for i in st:
            if i in radial:
                continue
            a = first(i)
            if a is None or "node" not in a:
                continue
            t = nodes[a["node"]]
            if t["round"] == ri or t["id"] not in self.point_of:
                continue
            if (a.get("part") != "base") if t["type"] == "ch" else bool(a.get("part")):
                continue
            # a stitch between two stitches is on the point only when both are on it
            if a.get("between") is not None and self.point_of.get(a["between"]) != self.point_of[t["id"]]:
                continue
            on_point[i] = t["id"]
            key = self.point_of[t["id"]]
            per_point[key] = per_point.get(key, 0) + 1
        for i, t in on_point.items():
            if per_point.get(self.point_of[t], 0) >= 2:
                radial.add(i)
        st4 = [i for i in st if i not in radial]
        sum_w = sum(self.W(i) for i in st4)
        h = _mean(self.H(i) for i in st4)
        # R3 packing: stitches in a chain space or ring, and one-per-place stitches on packed tops
        per_place: dict[str, int] = {}
        for i in st:
            a = first(i)
            if a is not None:
                per_place[_anchor_id(a)] = per_place.get(_anchor_id(a), 0) + 1

        def space_leg(i):
            a = first(i)
            if a is None:
                return False
            if "space" in a:
                return True
            # (v0.4.1) a stitch worked into one chain of a chain space or ring sits on that chain too
            if not a.get("part") and (a["node"] in self.chsp_of or a["node"] in self.ring_of_chain):
                return True
            t = nodes[a["node"]]
            return (t["round"] != ri and t["round"] in self.packed_tops and g.counts_as_stitch(t["id"])
                    and per_place.get(_anchor_id(a)) == 1)
        pack_w = sum(self.W(i) for i in st4 if space_leg(i))
        stalk = getattr(self, "stalk", set())
        own = [s for s in spaces if s["kind"] == "chsp" and s["round"] == ri and s["chains"]
               and not all(c in stalk for c in s["chains"])]
        Ls = [sum(1 for c in s["chains"] if c not in stalk) * wch for s in own]
        n_ch4 = sum(sum(1 for c in s["chains"] if c not in stalk) for s in own)
        # (notation 3.15) knot stitches: loops drawn out their length along the course, slack as chains
        rk = g.rounds[ri]
        knot_l = sum(knot_length(g.nodes[i]) for i in (range(rk["first"], rk["last"] + 1) if rk["first"] >= 0 else ())
                     if i < g.n and g.nodes[i].get("tag") == "knot")

        def sp_of_leg(i):
            a = first(i)
            if a is None:
                return None
            if "space" in a:
                return a["space"] if spaces[a["space"]]["kind"] == "chsp" else None
            return self.chsp_of.get(a["node"])
        m_in: dict[int, int] = {}
        for i in st4:
            s = sp_of_leg(i)
            if s is not None:
                m_in[s] = m_in.get(s, 0) + 1
        def ring_of(i):
            a = first(i)
            if a is None:
                return None
            if "space" in a:
                return a["space"] if spaces[a["space"]]["kind"] == "ring" else None
            return None if a.get("part") else self.ring_of_chain.get(a["node"])
        ring = bool(st4) and all(ring_of(i) is not None for i in st4)
        kind = "plain"
        need_open = 0.0
        on_tops: dict[int, int] = {}
        followed: dict[int, set] = {}
        if magic_start or ring:
            # R2 a round worked into a ring: a magic ring opens to any size; a chain ring between
            # chain_slack_min of its length and its length
            sp = spaces[ring_of(st4[0])] if ring else None
            r0 = len(sp["chains"]) * wch / TAU if sp else 0.0
            magic = sp is None or len(sp["chains"]) == 0
            lo, hi = (h, math.inf) if magic else (slack * r0 + h, r0 + h)
            rho = min(hi, max(lo, (sum_w + (n_ch4 * wch + knot_l) * nominal) / TAU))
            base = rho - h
            need = TAU * rho
            kind = "ring"
            # (v0.4.3, V2) crowded — a ruffle at the ring's own size — the stitches open a chain ring
            # until their feet fit on it pushed together to pack_min (R3): judged so for the ruffle test
            # only (e_min); the round's place and what it hands on stay at the ring's own size
            if self.v044 and not magic:
                # (v0.4.4, audit 2 §7) the ring at its most favourable size for every count: its own
                # length, or opened by the packed feet up to RING_OPEN_MAX lengths (continuous, monotone)
                L = len(sp["chains"]) * wch
                need_open = min(max(pack * sum_w, L), RING_OPEN_MAX * L) + TAU * h
            elif self.v043 and not magic and pack * sum_w / TAU > r0:
                need_open = TAU * (pack * sum_w / TAU + h)
        else:
            # R1 what each stitch is worked into
            bases = []
            for i in st4:
                a = first(i)
                if a is None:
                    continue
                s = sp_of_leg(i)
                if s is not None:
                    b = self.loop_radius(s, m_in.get(s, 1))
                    if math.isfinite(b):
                        bases.append(b)
                        continue
                if "space" in a:
                    sp = spaces[a["space"]]
                    b = len(sp["chains"]) * wch / TAU if sp["kind"] == "ring" else self.loop4.get(sp["round"])
                    if b is not None:
                        bases.append(b)
                    continue
                t = nodes[a["node"]]
                if t["round"] == ri:
                    continue
                if i in on_point:
                    bt = a.get("between")
                    bases.append(self.point_r[t["id"]] if bt is None else (self.point_r[t["id"]] + self.point_r[bt]) / 2)
                    continue
                if t["id"] in self.ring_of_chain and not a.get("part"):
                    bases.append(len(spaces[self.ring_of_chain[t["id"]]]["chains"]) * wch / TAU)
                    continue
                if t["type"] == "picot":
                    # (v0.4.1) a picot is closed at the top of its round's stitches
                    b = self.top4.get(t["round"], self.loop4.get(t["round"]))
                    if b is not None:
                        bases.append(b)
                    continue
                if t["type"] == "ch":
                    b = self.loop4.get(t["round"])
                    if b is not None:
                        bases.append(b)
                    continue
                o = self.outl.get(t["round"])
                if o is not None:
                    bases.append(o.Rc)
                    on_tops[t["round"]] = on_tops.get(t["round"], 0) + 1
                    # a stitch between two stitches follows a fan when either of them is inside it
                    ft = self.fan_tops.get(t["round"], {})
                    f = ft.get(t["id"])
                    if f is None and a.get("between") is not None:
                        f = ft.get(a["between"])
                    if f is not None:
                        followed.setdefault(t["round"], set()).add(f)
            base = _mean(bases) if bases else self.loop_prev
            rho = base + h
            need = TAU * rho
            for j, cnt in on_tops.items():
                o = self.outl[j]
                # (v0.4.1) only the scallops the round follows (works into tops inside them)
                if o.n:
                    share = len(followed.get(j, ())) / o.n if self.fan_tops.get(j) else 1.0
                    need += (cnt / len(st4)) * share * (_grown_length(o, h) - TAU * (o.Rc + h))
        d = max(0.0, need - sum_w) / len(own) if own else 0.0
        c_max, c = sum_w + n_ch4 * wch + knot_l, sum_w + (n_ch4 * wch + knot_l) * nominal
        c_min_loops = sum(min(slack * L, max(d, 0.0)) for L in Ls) + slack * knot_l
        c_min_no_pack = sum_w + c_min_loops
        c_min = c_min_no_pack - (1 - pack) * pack_w
        # R4 scallops
        need_max, scallop = need, None
        if not ring and not magic_start and st4:
            groups: dict[str, list[int]] = {}
            for i in st4:
                a = first(i)
                if a is None:
                    continue
                groups.setdefault(_anchor_id(a), []).append(i)
            fans = [gr for gr in groups.values() if len(gr) >= 3]
            in_fans = sum(len(gr) for gr in fans)
            if len(fans) >= 2 and in_fans * 3 >= 2 * len(st4):
                G = 0.0
                for gr in fans:
                    G += sum(self.W(i) for i in gr)
                    from .outline import group_spans, span_ids
                    walk = span_ids(group_spans(self.g, gr, True)) if self.v044 else range(gr[0], gr[-1] + 1)
                    for nid in walk:
                        if nodes[nid]["type"] == "ch" and nid in self.chsp_of:
                            G += wch * nominal
                other = c - G
                chord = max(0.0, need - other) / len(fans)
                cap = 0.0
                for gr in fans:
                    hF = _mean(self.H(i) for i in gr)
                    cap_g = arc_length(chord, min(chord / 2, hF))
                    s = sp_of_leg(gr[0])
                    info = self.sp_info.get(s) if s is not None else None
                    if info and info["L"] > info["d"]:
                        cap_g = max(cap_g, info["L"] + hF * loop_turn(info["L"], info["d"]))
                    cap += cap_g
                need_max = max(need, other + cap)
                if need_max > need * (1 + 1e-9) and chord > 0:
                    kind = "scallop"
                    if self.v044:
                        # (v0.4.4) in working order: a fan split at the seam runs round the join
                        from .outline import group_spans, span_ids
                        orders = [[i for i in span_ids(group_spans(self.g, gr, True)) if i in set(gr)] for gr in fans]
                    else:
                        orders = fans
                    self.fan_tops[ri] = {od[q]: f for f, od in enumerate(orders) for q in range(1, len(od) - 1)}
                    T = min(max(c, need), need_max)
                    scallop = _Outline(rho, len(fans), chord, (T - other) / len(fans), other)
        if radial:
            kind = "points"
        # (v0.4.3) the ring opens only when crowded: when the round would ruffle on it at its own size
        need_lo = (max(need_max, need_open) if self.v044
                   else need_open if need_open > need_max and c_min / need_max - 1 > tol else need_max)
        e_max, e_min = c_max / need - 1, c_min / need_lo - 1
        e = c / need - 1 if c < need else c / need_max - 1 if c > need_max else 0.0
        packed = c_min / need_lo - 1 <= tol and c_min_no_pack / need_max - 1 > tol
        o = _Outline(need / TAU, 0, 0.0, 0.0, need)
        if scallop is not None:
            o = scallop
        elif kind not in ("ring", "points") and len(on_tops) == 1:
            (j, cnt), = on_tops.items()
            p = self.outl[j]
            if p.n and cnt >= 0.8 * len(st4):
                o = _grow(p, h)
                pt = self.fan_tops.get(j)
                if pt:
                    tops = {}
                    for i in st4:
                        a = first(i)
                        if a is not None and "node" in a and not a.get("part") and a["node"] in pt:
                            tops[i] = pt[a["node"]]
                    self.fan_tops[ri] = tops
        self.outl[ri] = o
        if radial:
            # R5 (v0.4.1) the points this round makes or finishes: chain runs worked back along, and
            # each radial stitch the place of what it stands on
            R = g.rounds[ri]
            runs: list[list[int]] = []
            prev_plain = False
            for nid in range(R["first"], R["last"] + 1) if R["first"] >= 0 else ():
                if self.plain_chain(nodes[nid]):
                    if not prev_plain:
                        runs.append([])
                    runs[-1].append(nid)
                    prev_plain = True
                else:
                    prev_plain = False
            anchored = {first(i)["node"] for i in radial if nodes[first(i)["node"]]["round"] == ri}
            for run in runs:
                if any(c in anchored for c in run):
                    for q, c in enumerate(run):
                        self.point_of[c] = run[0]
                        self.point_r[c] = rho + (q + 0.5) * wch
            for i in sorted(radial):
                a = first(i)["node"]
                if a in self.point_of:
                    self.point_of[i], self.point_r[i] = self.point_of[a], self.point_r[a]
        # R5 (v0.4.1) a slip stitch worked onto a point (into one of its chains, either side, or on one
        # of its stitches) takes the place of what it is worked into
        R = g.rounds[ri]
        for nid in range(R["first"], R["last"] + 1) if R["first"] >= 0 else ():
            a = first(nid) if nodes[nid]["type"] == "slst" else None
            if a is None or "node" not in a or a.get("between") is not None or a["node"] not in self.point_of:
                continue
            part = a.get("part")
            if (part and part != "base") if nodes[a["node"]]["type"] == "ch" else bool(part):
                continue
            self.point_of[nid], self.point_r[nid] = self.point_of[a["node"]], self.point_r[a["node"]]
        # a chain space made on a point — its chains between two nodes of this round on one point (the
        # ch 1 round a leaf's tip) — is out there: a later stitch worked into it sits at their mean place
        for s in own:
            b, f = s["chains"][0] - 1, s["chains"][-1] + 1
            if b < R["first"] or f > R["last"] or b not in self.point_of or self.point_of[b] != self.point_of.get(f):
                continue
            self.sp_at_point[s["id"]] = (self.point_r[b] + self.point_r[f]) / 2
        if pack_w > 0 and c > need_max * (1 + tol) and c_min / need_max - 1 <= tol_b:
            self.packed_tops.add(ri)
        L = _mean(Ls) if own else 0.0
        loop = rho + (0.5 * math.sqrt(L * L - d * d) if L > d else 0.0)
        for s in own:
            self.sp_info[s["id"]] = {"top": rho, "L": len(s["chains"]) * wch, "d": d}
        w_bar = sum_w / len(st4) if st4 else wch
        return {"e_min": e_min, "e_max": e_max, "e": e, "c": c, "c_min": c_min, "c_max": c_max, "w_bar": w_bar,
                "loop": loop, "fit": {"base": base, "rho": rho, "need": need, "need_max": need_max, "top": o.Rc,
                                      "kind": kind, "packed": packed, **({"need_lo": need_lo} if self.v044 else {})}}


def _pct(x: float) -> str:
    return f"{'+' if x >= 0 else '−'}{round(abs(x) * 100)}%"


def table(pattern: dict, **kw) -> list[dict]:
    """Compact per-round rows {round, class, e_min, e_max, stitches_off, rho, r, g}."""
    return [{k: row[k] for k in ("round", "label", "class", "e_min", "e_max", "e", "stitches_off", "rho", "r", "g")}
            for row in analyse(pattern, **kw)["rounds"]]


#: per-round fields of the cross-language golden file `spec/fixtures/<name>.flatness.json`
GOLDEN_FIELDS = ("e_min", "e_max", "e", "rho", "r")


def golden_record(name: str, pattern: dict) -> dict:
    """The lab's version of `spec/fixtures/<name>.flatness.json`, written by the TypeScript
    analyzer (`app/src/core/flatness`) and asserted in `tests/test_flatness.py` (docs/review.md
    R8): {"name", "rounds": [{"round", "class", "e_min", "e_max", "e", "rho", "r"}, ...]} for every
    round of the graph in order (n/a rounds included), floats rounded to 6 decimals."""
    rows = []
    for row in analyse(pattern)["rounds"]:
        rec = {"round": row["round"], "class": row["class"]}
        for k in GOLDEN_FIELDS:
            v = round(float(row[k]), 6)
            rec[k] = 0.0 if v == 0 else v
        rows.append(rec)
    return {"name": name, "rounds": rows}


def _mid_chains(g: Graph) -> dict[int, int]:
    return {c: s["id"] for s in g.spaces if s["kind"] == "ring" and s.get("mid") for c in s["chains"]}


def mid_ring_stitches(g: Graph) -> set[int]:
    """Every counting stitch worked into a ring made mid-round (flatness/midring.ts midRingStitches)."""
    chain_ring = _mid_chains(g)
    out: set[int] = set()
    if not chain_ring:
        return out
    for nd in g.nodes:
        if not g.counts_as_stitch(nd["id"]):
            continue
        for a in nd["into"]:
            if "space" in a:
                sp = g.spaces[a["space"]]
                if sp["kind"] == "ring" and sp.get("mid") and sp["chains"]:
                    out.add(nd["id"])
                    break
            elif not a.get("part") and a["node"] in chain_ring:
                out.add(nd["id"])
                break
    return out


def mid_ring_stalks(g: Graph) -> set[int]:
    """The chains a mid ring stands on: its stem, and the chains back down after its cover when it has a
    stem, each run's foot left out (flatness/midring.ts midRingStalks)."""
    from .blocking import mid_ring_covers
    any_ring_chain = {c for s in g.spaces if s["kind"] == "ring" for c in s["chains"]}

    def plain(i: int, r: int) -> bool:
        return (0 <= i < g.n and g.nodes[i]["round"] == r and g.nodes[i]["type"] == "ch"
                and not g.nodes[i].get("countsAs") and i not in any_ring_chain)
    covers = mid_ring_covers(g)
    out: set[int] = set()
    for s in g.spaces:
        if s["kind"] != "ring" or not s.get("mid") or not s["chains"]:
            continue
        stem, back = [], []
        i = s["chains"][0] - 1
        while plain(i, s["round"]):
            stem.append(i)
            i -= 1
        cov = covers.get(s["id"], [])
        end = cov[-1] if cov else s["chains"][-1]
        if stem:
            i = end + 1
            while plain(i, s["round"]):
                back.append(i)
                i += 1
        for run in (stem, back):
            out.update(run[:-1])
    return out


def _height(g: Graph, params, i: int) -> float:
    """A node's height, with a roll stitch's wraps and a drop-loop join's zero (flatness/stitch315.ts)."""
    from .network import roll_height
    nd = g.nodes[i]
    if nd.get("tag") == "roll":
        return roll_height(params, nd)
    if nd.get("tag") == "drop":
        return 0.0
    return params.height(g.effective_type(i))

"""Analytic per-round flatness check (`spec/flatness.md` v0.4), mirroring the TypeScript reference
`app/src/core/flatness/index.ts` line for line (same course elements, same radii, same rounding
free floats) for the circle rule — v0.4 by default, v0.3 with rule="v0.3". `rho`, `r`, `C_min`,
`C_max` and `C` keep their v0.3 meaning in both (the sim network and the embedding read them).
Polygon and border rounds are not ported (issues F2). Pure function of (graph, params, config)."""
from __future__ import annotations

import math

from .graph import Graph
from .params import StitchParams, load_sim_config, select_set

TAU = 2 * math.pi


def analyse(pattern: dict, params: StitchParams | None = None, config: dict | None = None,
            tol: float | None = None, rule: str = "v0.4") -> dict:
    """Returns {rounds: [...], final, worst, applicable}. Each round:
    {round, label, class, e_min, e_max, e, stitches_off, rho, rho_prev, r, g, C_min, C_max, C,
    after_blocking, fit, message}."""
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
    first_ring = next((s for s in g.spaces if s["kind"] == "ring"), None)
    in_round = any(r["kind"] == "round" for r in g.rounds) and not any(r["kind"] == "row" for r in g.rounds)

    fit_of = _CircleFit(g, params, wch, slack, nominal, pack, tol, tol_b, chsp_of)

    out = []
    r_prev = len(first_ring["chains"]) * wch / TAU if first_ring else 0.0
    fit_of.loop_prev = r_prev
    rho_prev, c_prev, k = r_prev, 0.0, 0
    for rd in g.rounds:
        nodes = g.round_nodes(rd["index"])
        st = [i for i in nodes if g.counts_as_stitch(i)]
        sum_w = sum(params.width(g.effective_type(i)) for i in st)
        space_ids = set()
        n_ch = 0
        for i in nodes:
            if g.nodes[i]["type"] == "ch" and i in chsp_of:
                n_ch += 1
                space_ids.add(chsp_of[i])
        base = {"round": rd["index"], "label": rd["label"], "class": "n/a", "e_min": 0.0, "e_max": 0.0,
                "e": 0.0, "stitches_off": 0.0, "rho": rho_prev, "rho_prev": rho_prev, "r": r_prev,
                "g": math.nan, "C_min": 0.0, "C_max": 0.0, "C": 0.0, "after_blocking": False, "fit": None,
                "message": f"{rd['label']}: not worked in the round — flatness does not apply."}
        if not in_round or rd["kind"] != "round" or (not st and n_ch == 0):
            out.append(base)
            continue
        k += 1
        hbar = sum(params.height(g.effective_type(i)) for i in st) / len(st) if st else 0.0
        cmax, cmin, c = sum_w + n_ch * wch, sum_w + n_ch * wch * slack, sum_w + n_ch * wch * nominal
        magic_start = k == 1 and r_prev == 0
        rho = max(hbar, c / TAU) if magic_start else r_prev + hbar
        rise = 0.0
        if space_ids:
            d = max(0.0, TAU * rho - sum_w) / len(space_ids)
            L = (n_ch / len(space_ids)) * wch
            if L > d:
                rise = 0.5 * math.sqrt(L * L - d * d)
        need = TAU * rho
        e_max, e_min, e = cmax / need - 1, cmin / need - 1, c / need - 1
        wbar = sum_w / len(st) if st else wch
        cls, off, after_blocking = "flat", 0.0, False
        fit = None if legacy else fit_of.fit(rd["index"], st, magic_start)
        if fit:
            # R6: cup beyond tol; too full by tol … block_tol lies flat after blocking; beyond, ruffle
            e_min, e_max, e = fit["e_min"], fit["e_max"], fit["e"]
            ff = fit["fit"]
            if ff["kind"] == "points":
                e_min = e_max = e = 0.0
            elif e_max < -tol:
                cls, off = "cup", (fit["c_max"] - ff["need"]) / fit["w_bar"]
            elif e_min > tol_b:
                cls, off = "ruffle", (fit["c_min"] - ff["need_max"]) / fit["w_bar"]
            elif e_min > tol:
                after_blocking, off = True, (fit["c_min"] - ff["need_max"]) / fit["w_bar"]
        elif e_max < -tol:
            cls, off = "cup", (cmax - need) / wbar
        elif e_min > tol:
            cls, off = "ruffle", (cmin - need) / wbar
        gk = math.nan if (k == 1 or rho == rho_prev) else (c - c_prev) / (TAU * (rho - rho_prev)) - 1
        n_off = max(1, round(abs(off)))
        pl = "" if n_off == 1 else "es"
        if cls == "flat" and fit and fit["fit"]["kind"] == "points":
            msg = f"{rd['label']} makes points that stand off the edge — they are shaped when the piece is blocked, not by this count."
        elif after_blocking:
            msg = (f"{rd['label']} lies flat after blocking: about {n_off} stitch{pl} over flat ({_pct(e_min)})"
                   " — pin it out a little larger to take up the fullness.")
        elif cls == "flat":
            msg = f"{rd['label']} lies flat."
        elif cls == "cup":
            msg = f"{rd['label']} will cup: about {n_off} stitch{pl} under flat ({_pct(e_max)})."
        else:
            msg = f"{rd['label']} will ruffle: about {n_off} stitch{pl} over flat ({_pct(e_min)})."
        out.append({"round": rd["index"], "label": rd["label"], "class": cls, "e_min": e_min, "e_max": e_max,
                    "e": e, "stitches_off": off, "rho": rho, "rho_prev": rho_prev if k > 1 else (0.0 if magic_start else r_prev),
                    "r": rho + rise, "g": gk, "C_min": cmin, "C_max": cmax, "C": c,
                    "after_blocking": after_blocking, "fit": fit["fit"] if fit else None, "message": msg})
        if not fit:
            fit_of.outl[rd["index"]] = _Outline(rho, 0, 0.0, 0.0, TAU * rho)
        fit_of.loop4[rd["index"]] = fit["loop"] if fit else rho + rise
        fit_of.loop_prev = fit_of.loop4[rd["index"]]
        r_prev, rho_prev, c_prev = rho + rise, rho, c
    real = [r for r in out if r["class"] != "n/a"]

    def dev(r):
        return -r["e_max"] if r["class"] == "cup" else r["e_min"] if r["class"] == "ruffle" else 0.0
    bad = sorted([r for r in real if r["class"] != "flat"], key=dev, reverse=True)
    return {"rounds": out, "final": real[-1]["class"] if real else "n/a",
            "worst": bad[0] if bad else None, "applicable": bool(real)}


def _mean(xs) -> float:
    xs = list(xs)
    return sum(xs) / len(xs) if xs else 0.0


def _anchor_id(a: dict) -> str:
    if "space" in a:
        return f"s{a['space']}"
    return f"n{a['node']}:{a['part']}" if a.get("part") else f"n{a['node']}"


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
        self.sp_info: dict[int, dict] = {}
        self.packed_tops: set[int] = set()
        self.loop_prev = 0.0

    def W(self, i: int) -> float:
        return self.params.width(self.g.effective_type(i))

    def H(self, i: int) -> float:
        return self.params.height(self.g.effective_type(i))

    def loop_radius(self, s: int, m: int) -> float:
        info = self.sp_info.get(s)
        if info is None:
            sp = self.g.spaces[s] if 0 <= s < len(self.g.spaces) else None
            return self.loop4.get(sp["round"] if sp else -1, math.nan)
        return info["top"] + loop_rise(info["L"], info["d"], m)

    def fit(self, ri: int, st: list[int], magic_start: bool) -> dict:
        g, nodes, spaces, wch = self.g, self.g.nodes, self.g.spaces, self.wch
        slack, nominal, pack, tol, tol_b = self.slack, self.nominal, self.pack, self.tol, self.tol_b
        first = lambda i: nodes[i]["into"][0] if nodes[i]["into"] else None  # noqa: E731
        # R5 points: stitches worked back along a chain of their own round stand radially
        radial = set()
        if not magic_start:
            for i in st:
                a = first(i)
                if a is not None and "node" in a:
                    t = nodes[a["node"]]
                    if t["round"] == ri and t["type"] == "ch" and t["id"] not in self.chsp_of:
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
            t = nodes[a["node"]]
            return (t["round"] != ri and t["round"] in self.packed_tops and g.counts_as_stitch(t["id"])
                    and per_place.get(_anchor_id(a)) == 1)
        pack_w = sum(self.W(i) for i in st4 if space_leg(i))
        own = [s for s in spaces if s["kind"] == "chsp" and s["round"] == ri and s["chains"]]
        Ls = [len(s["chains"]) * wch for s in own]
        n_ch4 = sum(len(s["chains"]) for s in own)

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
        ring = bool(st4) and all(first(i) is not None and "space" in first(i) and spaces[first(i)["space"]]["kind"] == "ring" for i in st4)
        kind = "plain"
        on_tops: dict[int, int] = {}
        if magic_start or ring:
            # R2 a round worked into a ring: a magic ring opens to any size; a chain ring between
            # chain_slack_min of its length and its length
            sp = spaces[first(st4[0])["space"]] if ring else None
            r0 = len(sp["chains"]) * wch / TAU if sp else 0.0
            magic = sp is None or len(sp["chains"]) == 0
            lo, hi = (h, math.inf) if magic else (slack * r0 + h, r0 + h)
            rho = min(hi, max(lo, (sum_w + n_ch4 * wch * nominal) / TAU))
            base = rho - h
            need = TAU * rho
            kind = "ring"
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
                if t["type"] in ("ch", "picot"):
                    b = self.loop4.get(t["round"])
                    if b is not None:
                        bases.append(b)
                    continue
                o = self.outl.get(t["round"])
                if o is not None:
                    bases.append(o.Rc)
                    on_tops[t["round"]] = on_tops.get(t["round"], 0) + 1
            base = _mean(bases) if bases else self.loop_prev
            rho = base + h
            need = TAU * rho
            for j, cnt in on_tops.items():
                o = self.outl[j]
                if o.n:
                    need += (cnt / len(st4)) * (_grown_length(o, h) - TAU * (o.Rc + h))
        d = max(0.0, need - sum_w) / len(own) if own else 0.0
        c_max, c = sum_w + n_ch4 * wch, sum_w + n_ch4 * wch * nominal
        c_min_loops = sum(min(slack * L, max(d, 0.0)) for L in Ls)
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
                    for nid in range(gr[0], gr[-1] + 1):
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
                    T = min(max(c, need), need_max)
                    scallop = _Outline(rho, len(fans), chord, (T - other) / len(fans), other)
        if radial:
            kind = "points"
        e_max, e_min = c_max / need - 1, c_min / need_max - 1
        e = c / need - 1 if c < need else c / need_max - 1 if c > need_max else 0.0
        packed = c_min / need_max - 1 <= tol and c_min_no_pack / need_max - 1 > tol
        o = _Outline(need / TAU, 0, 0.0, 0.0, need)
        if scallop is not None:
            o = scallop
        elif kind not in ("ring", "points") and len(on_tops) == 1:
            (j, cnt), = on_tops.items()
            p = self.outl[j]
            if p.n and cnt >= 0.8 * len(st4):
                o = _grow(p, h)
        self.outl[ri] = o
        if pack_w > 0 and c > need_max * (1 + tol) and c_min / need_max - 1 <= tol_b:
            self.packed_tops.add(ri)
        L = _mean(Ls) if own else 0.0
        loop = rho + (0.5 * math.sqrt(L * L - d * d) if L > d else 0.0)
        for s in own:
            self.sp_info[s["id"]] = {"top": rho, "L": len(s["chains"]) * wch, "d": d}
        w_bar = sum_w / len(st4) if st4 else wch
        return {"e_min": e_min, "e_max": e_max, "e": e, "c": c, "c_min": c_min, "c_max": c_max, "w_bar": w_bar,
                "loop": loop, "fit": {"base": base, "rho": rho, "need": need, "need_max": need_max, "top": o.Rc,
                                      "kind": kind, "packed": packed}}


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

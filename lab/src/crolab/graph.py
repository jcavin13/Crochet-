"""Loading, validating and querying stitch-graph pattern JSON (`spec/pattern.schema.json`)."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Iterable, Mapping

from . import FIXTURES_DIR, SPEC_DIR

SCHEMA_PATH = SPEC_DIR / "pattern.schema.json"

#: Node types that never count as a stitch (notation.md 3.3 / 3.8).
NON_COUNTING = frozenset({"ch", "slst", "picot"})


@lru_cache(maxsize=1)
def _schema() -> dict:
    with open(SCHEMA_PATH, encoding="utf-8") as f:
        return json.load(f)


def validate(pattern: Mapping) -> None:
    """Raise jsonschema.ValidationError if the pattern is not schema-valid, ValueError on id inconsistencies."""
    import jsonschema

    jsonschema.validate(pattern, _schema())
    g = pattern["graph"]
    for i, n in enumerate(g["nodes"]):
        if n["id"] != i:
            raise ValueError(f"node at index {i} has id {n['id']}")
    for i, s in enumerate(g["spaces"]):
        if s["id"] != i:
            raise ValueError(f"space at index {i} has id {s['id']}")


def load(path: Path | str, check: bool = True) -> dict:
    with open(path, encoding="utf-8") as f:
        p = json.load(f)
    if check:
        validate(p)
    return p


def fixture_graph_path(name: str) -> Path:
    return FIXTURES_DIR / f"{name}.graph.json"


def load_expected(name: str) -> dict:
    with open(FIXTURES_DIR / f"{name}.expected.json", encoding="utf-8") as f:
        return json.load(f)


class Graph:
    """Convenience view over a pattern dict. Pure accessors; no physics."""

    def __init__(self, pattern: Mapping):
        self.pattern = pattern
        g = pattern["graph"]
        self.nodes: list[dict] = g["nodes"]
        self.spaces: list[dict] = g["spaces"]
        self.rounds: list[dict] = g["rounds"]
        self.n = len(self.nodes)
        # chain node id -> space id (chains of chain spaces and chain rings)
        self.chain_space: dict[int, int] = {}
        for s in self.spaces:
            for c in s["chains"]:
                self.chain_space[c] = s["id"]

    # ---- node classification ----------------------------------------------------------
    def counts_as_stitch(self, i: int) -> bool:
        n = self.nodes[i]
        if n.get("countsAs"):
            return True
        if n.get("role") == "tch":
            return False
        return n["type"] not in NON_COUNTING

    def effective_type(self, i: int) -> str:
        """Stitch type a node acts as for height (and flatness width): countsAs if present."""
        n = self.nodes[i]
        return n.get("countsAs") or n["type"]

    def is_magic_ring(self, s: int) -> bool:
        sp = self.spaces[s]
        return sp["kind"] == "ring" and len(sp["chains"]) == 0

    # ---- rounds -----------------------------------------------------------------------
    def round_nodes(self, r: int) -> list[int]:
        rd = self.rounds[r]
        if rd["first"] < 0:
            return []
        return list(range(rd["first"], rd["last"] + 1))

    def round_of(self, i: int) -> int:
        return self.nodes[i]["round"]

    def stitch_nodes(self, r: int) -> list[int]:
        return [i for i in self.round_nodes(r) if self.counts_as_stitch(i)]

    def stitch_count(self, r: int) -> int:
        return len(self.stitch_nodes(r))

    def round_spaces(self, r: int, kind: str | None = None) -> list[dict]:
        return [s for s in self.spaces if s["round"] == r and (kind is None or s["kind"] == kind)]

    def is_worked_in_round(self, r: int) -> bool:
        return self.rounds[r]["kind"] == "round"

    # ---- anchors ----------------------------------------------------------------------
    def anchors(self, i: int) -> list[dict]:
        return self.nodes[i]["into"]

    def nodes_in_space(self, s: int) -> list[int]:
        """Distinct nodes anchored in space s, in working order."""
        out = []
        seen = set()
        for n in self.nodes:
            for a in n["into"]:
                if a.get("space") == s and n["id"] not in seen:
                    seen.add(n["id"])
                    out.append(n["id"])
        return out

    def ring_spaces(self) -> list[int]:
        return [s["id"] for s in self.spaces if s["kind"] == "ring"]

    def magic_rings(self) -> list[int]:
        return [s["id"] for s in self.spaces if self.is_magic_ring(s["id"])]


def iter_fixture_names() -> Iterable[str]:
    for p in sorted(FIXTURES_DIR.glob("*.expected.json")):
        yield p.name[: -len(".expected.json")]


def dumps(obj: Any) -> str:
    return json.dumps(obj, indent=1, ensure_ascii=False) + "\n"


# ------------------------------------------------------------------------------------------
# Multi-piece patterns ("projects", spec/project.md): a port of the piece queries of
# app/src/core/project/pieces.ts (piecesOf, pieceOfNode, yarnPrev, yarnNext, isJoin, pieceView).
# Every function also works on a single-piece graph, which is one implicit piece (id 0).
# ------------------------------------------------------------------------------------------
def _graph_dict(g) -> dict:
    return g.pattern["graph"] if isinstance(g, Graph) else g


def pieces(g) -> list[dict]:
    """`piecesOf`: the pieces; a single-piece graph is one implicit piece covering everything."""
    gd = _graph_dict(g)
    if gd.get("pieces"):
        return gd["pieces"]
    n = len(gd["nodes"])
    return [{"id": 0, "name": "Piece", "role": "piece", "firstRound": 0, "lastRound": len(gd["rounds"]) - 1,
             "firstNode": 0 if n else -1, "lastNode": n - 1}]


def is_project(g) -> bool:
    return bool(_graph_dict(g).get("pieces"))


def piece_of_round(g, r: int) -> int:
    gd = _graph_dict(g)
    return gd["rounds"][r].get("piece", 0) if 0 <= r < len(gd["rounds"]) else 0


def piece_of_node(g, i: int) -> int:
    """`pieceOfNode`."""
    gd = _graph_dict(g)
    return piece_of_round(gd, gd["nodes"][i]["round"]) if 0 <= i < len(gd["nodes"]) else 0


def piece_of_anchor(g, a: dict) -> int:
    gd = _graph_dict(g)
    if "node" in a:
        return piece_of_node(gd, a["node"])
    return piece_of_round(gd, gd["spaces"][a["space"]]["round"])


def yarn_prev(g, i: int):
    """`yarnPrev`: the previous node along the yarn, None at the start of a piece."""
    gd = _graph_dict(g)
    if i <= 0 or i >= len(gd["nodes"]):
        return None
    if not gd.get("pieces"):
        return i - 1
    return i - 1 if piece_of_node(gd, i) == piece_of_node(gd, i - 1) else None


def yarn_next(g, i: int):
    """`yarnNext`: the next node along the yarn, None at the end of a piece."""
    gd = _graph_dict(g)
    if i < 0 or i + 1 >= len(gd["nodes"]):
        return None
    if not gd.get("pieces"):
        return i + 1
    return i + 1 if piece_of_node(gd, i) == piece_of_node(gd, i + 1) else None


def is_join(g, i: int) -> bool:
    """`isJoin`: some anchor of node i lies in another piece."""
    gd = _graph_dict(g)
    if not gd.get("pieces"):
        return False
    p = piece_of_node(gd, i)
    return any(piece_of_anchor(gd, a) != p for a in gd["nodes"][i]["into"])


def _node_counts(n: dict) -> bool:
    """core/graph/targets `nodeCounts` (crolab.borders.node_counts)."""
    from .borders import node_counts
    return node_counts(n)


def piece_view(g, piece_id: int) -> dict:
    """`pieceView` (core/project/pieces.ts buildView, line by line): one piece as a standalone graph
    with local ids. Returns {"graph", "nodes" (local -> global), "spaces" (local space -> global
    anchor), "rounds" (local -> global), "local" (global -> local)}."""
    gd = _graph_dict(g)
    cache = _VIEWS.setdefault(id(gd), (gd, {}))[1]
    if piece_id in cache:
        return cache[piece_id]
    v = _build_view(gd, piece_id)
    cache[piece_id] = v
    return v


_VIEWS: dict = {}


def _build_view(gd: dict, piece_id: int) -> dict:
    ps = pieces(gd)
    P = ps[piece_id] if 0 <= piece_id < len(ps) else None
    nodes_g, spaces_g, rounds_g = gd["nodes"], gd["spaces"], gd["rounds"]
    if not gd.get("pieces") or P is None:
        ids = [n["id"] for n in nodes_g]
        return {"graph": gd, "nodes": ids, "spaces": [{"space": s["id"]} for s in spaces_g],
                "rounds": [r["index"] for r in rounds_g], "local": {i: i for i in ids}}
    r0, n0 = P["firstRound"], P["firstNode"]
    local: dict[int, int] = {}
    gnodes: list[int] = []
    if n0 >= 0:
        for i in range(n0, P["lastNode"] + 1):
            local[i] = len(gnodes)
            gnodes.append(i)

    def in_piece(a):
        return piece_of_anchor(gd, a) == piece_id

    def is_join_node(gid):
        n = nodes_g[gid]
        return len(n["into"]) > 0 and not any(in_piece(a) for a in n["into"])

    def plain_ch(gid):
        return 0 <= gid < len(nodes_g) and nodes_g[gid]["type"] == "ch" and not nodes_g[gid].get("role")

    converted: set[int] = set()
    dropped: set[int] = set()
    restored: set[int] = set()   # picots joined at their middle chain
    for gid in gnodes:
        if not is_join_node(gid):
            continue
        n = nodes_g[gid]
        if P["role"] != "piece":
            converted.add(gid)
            continue
        # a picot joined at its middle chain (spec/project.md 4, `at picots`): the join slip stitch right
        # after the picot is dropped and the picot gets its chain back (= core/project/pieces.ts)
        prev = nodes_g[gid - 1] if gid - 1 >= 0 else None
        if (n.get("joinAt") != "stitch" and prev is not None and prev["type"] == "picot"
                and prev["round"] == n["round"] and gid - 1 >= P["firstNode"]):
            dropped.add(gid)
            restored.add(gid - 1)
            continue
        # the compiler records what the join slip stitch did (node.joinAt; core/project/pieces.ts)
        if n.get("joinAt"):
            (converted if n["joinAt"] == "chain" else dropped).add(gid)
            continue
        a = b = gid
        while a - 1 >= P["firstNode"] and is_join_node(a - 1) and nodes_g[a - 1]["round"] == n["round"]:
            a -= 1
        while b + 1 <= P["lastNode"] and is_join_node(b + 1) and nodes_g[b + 1]["round"] == n["round"]:
            b += 1

        def same_round(x):
            return 0 <= x < len(nodes_g) and nodes_g[x]["round"] == n["round"]
        chain_next = (a - 1 >= P["firstNode"] and same_round(a - 1) and plain_ch(a - 1)) or \
                     (b + 1 <= P["lastNode"] and same_round(b + 1) and plain_ch(b + 1))
        if any("space" in x for x in n["into"]) or chain_next:
            converted.add(gid)
        else:
            dropped.add(gid)
    for gid in dropped:
        local.pop(gid, None)
    if dropped:
        gnodes = []
        local = {}
        if n0 >= 0:
            for i in range(n0, P["lastNode"] + 1):
                if i not in dropped:
                    local[i] = len(gnodes)
                    gnodes.append(i)
    rebuilt = {nodes_g[gid]["round"] for gid in converted} | {nodes_g[gid]["round"] for gid in dropped}
    space_local: dict[int, int] = {}
    spaces: list[dict] = []
    space_global: list[dict] = []
    for s in spaces_g:
        if piece_of_round(gd, s["round"]) != piece_id or s["round"] in rebuilt:
            continue
        space_local[s["id"]] = len(spaces)
        space_global.append({"space": s["id"]})
        spaces.append({"id": len(spaces), "kind": s["kind"], "round": s["round"] - r0, "chains": [local[c] for c in s["chains"]]})

    def map_anchor(a):
        if "node" in a:
            l = local.get(a["node"])
            if l is None:
                return None
            return {"node": l, "part": a["part"]} if a.get("part") else {"node": l}
        l = space_local.get(a["space"])
        return None if l is None else {"space": l}
    nodes: list[dict] = []
    for gid in gnodes:
        n = nodes_g[gid]
        nid = len(nodes)
        if gid in converted:
            out = {"id": nid, "type": "ch", "round": n["round"] - r0, "into": []}
            if n.get("color") is not None:
                out["color"] = n["color"]
            if n.get("src"):
                out["src"] = n["src"]
            nodes.append(out)
            continue
        into = [m for m in (map_anchor(a) for a in n["into"]) if m is not None]
        out = dict(n)
        out.update(id=nid, round=n["round"] - r0, into=into)
        if out.get("tag") == "sewn":
            del out["tag"]
        if gid in restored:
            out["chains"] = (n.get("chains") or 3) + 1
        nodes.append(out)
    for gr in sorted(rebuilt):
        R = rounds_g[gr]
        if R["first"] < 0:
            continue
        run: list[int] = []

        def flush():
            if not run:
                return
            first_real = next((gnodes[l] for l in run if gnodes[l] not in converted), None)
            anchor = {"node": gnodes[run[0]]}
            if first_real is not None:
                gs = next((s for s in spaces_g if s["round"] == gr and first_real in s["chains"]), None)
                if gs is not None:
                    anchor = {"space": gs["id"]}
            spaces.append({"id": len(spaces), "kind": "chsp", "round": gr - r0, "chains": list(run)})
            space_global.append(anchor)
            run.clear()
        ring_chains = {c for s in spaces_g if s["round"] == gr and s["kind"] == "ring" for c in s["chains"]}
        for gi in range(R["first"], R["last"] + 1):
            l = local.get(gi)
            if l is None:
                continue
            nd = nodes[l]
            if nd["type"] == "ch" and not nd.get("role") and gi not in ring_chains:
                run.append(l)
            else:
                flush()
        flush()
        for s in spaces_g:
            if s["round"] == gr and s["kind"] == "ring":
                space_local[s["id"]] = len(spaces)
                space_global.append({"space": s["id"]})
                spaces.append({"id": len(spaces), "kind": "ring", "round": gr - r0, "chains": [local[c] for c in s["chains"]]})

    def first_local(R):
        for gi in range(R["first"], R["last"] + 1) if R["first"] >= 0 else []:
            if gi in local:
                return local[gi]
        return -1

    def last_local(R):
        for gi in range(R["last"], R["first"] - 1, -1) if R["first"] >= 0 else []:
            if gi in local:
                return local[gi]
        return -1
    rounds: list[dict] = []
    for R in rounds_g[r0:P["lastRound"] + 1]:
        o = dict(R)
        o.update(index=R["index"] - r0, first=first_local(R), last=last_local(R))
        o.pop("piece", None)
        cnt = 0
        if o["first"] >= 0:
            for k in range(o["first"], o["last"] + 1):
                if _node_counts(nodes[k]):
                    cnt += 1
        o["stitchCount"] = cnt
        rounds.append(o)
    graph = {"nodes": nodes, "spaces": spaces, "rounds": rounds}
    sh = P.get("shape")
    if sh and not sh.get("part"):
        s2 = {"n": sh["n"]}
        if sh.get("rect"):
            s2["rect"] = True
        if sh.get("from") is not None:
            s2["from"] = sh["from"] - r0
        graph["shape"] = s2
    return {"graph": graph, "nodes": gnodes, "spaces": space_global, "rounds": [r0 + i for i in range(len(rounds))], "local": local}


def piece_graph(g, piece_id: int) -> dict:
    """`pieceGraph`: the piece as a standalone graph dict."""
    return piece_view(g, piece_id)["graph"]


def turn_parity(rounds: list[dict]):
    """(s, r) -> does round r meet the chains of a loop made in round s from their far end? Yes when the
    two rounds are worked in opposite directions (physics.md §3; TypeScript `turnParity`): `turned`
    turns the work from that round on, `reversed` (crab stitch) runs back for that round alone.
    Within one piece only."""
    n, k = [], 0
    for R in rounds:
        if R.get("turned"):
            k += 1
        n.append(k + (1 if R.get("reversed") else 0))
    return lambda s, r: r > s and rounds[r].get("piece") == rounds[s].get("piece") and (n[r] - n[s]) % 2 == 1

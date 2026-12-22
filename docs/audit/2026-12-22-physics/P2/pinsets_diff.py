"""python pinsets_diff.py before.json after.json : every changed pin set."""
import json, sys
a, b = (json.load(open(f)) for f in sys.argv[1:3]); ch = [k for k in b if a.get(k) != b[k] and a[k]["nodes"] != b[k]["nodes"]]
print(len(b), "pieces;", len(ch), "pin sets changed;", "of circles:", sum(b[k]["kind"] == "circle" for k in ch), "; pieces with inside pins:", sum(bool(v and v["inside"]) for v in a.values() if v), "->", sum(bool(v and v["inside"]) for v in b.values() if v)); print("not run (over 30000 stitches):", [k for k in b if b[k] is None])
print("still inside:", {k: v["inside"][:4] for k, v in b.items() if v and v["inside"]})
print("%-56s %-8s %-10s %7s %7s %17s" % ("piece", "layout", "size mm", "pins", "inside", "widest gap mm"))
for k in sorted(ch, key=lambda k: -b[k]["gap"]):
    x, y = a[k], b[k]; print("%-56s %-8s %-10s %3d>%3d %3d>%3d  %5.0f > %5.0f  at %s" % (k[:56], y["kind"], "%dx%d" % tuple(y["size"]), x["n"], y["n"], len(x["inside"]), len(y["inside"]), x["gap"], y["gap"], y["at"]))

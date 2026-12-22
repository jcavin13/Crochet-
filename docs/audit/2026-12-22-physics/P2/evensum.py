"""python evensum.py evenall.jsonl : summary of the drawing remedy (B9)."""
import json, statistics as st, sys
L = [l for l in open(sys.argv[1])]; R = [json.loads(l) for l in L if l[0] == "{"]; N = [r for r in R if "none" in r]; R = [r for r in R if "none" not in r]
print(len(R) + len(N), "round pieces;", len(N), "without a repeat in the flat layout (left as solved); compile differently now:", sum(l[0] == "#" for l in L)); K = [r for r in R if r["lay"][1] <= 0.25]
def show(t, S):
    print(f"{t}: {len(S)}")
    for k, lab in (("lay", "flat layout"), ("a", "solved"), ("b", "drawn evenly")): v = [r[k][1] for r in S]; print(f"   {lab:13} 90 % distance: median {st.median(v):.2f}, over 0.5: {sum(x > .5 for x in v)}, over 1: {sum(x > 1 for x in v)}, worst {max(v):.2f}")
show("all with a repeat", R); show("layout repeats within 0.25", K)
print("worse than solved by > 0.05:", [(r["name"], round(r["a"][1], 2), round(r["b"][1], 2)) for r in R if r["b"][1] > r["a"][1] + .05])
print("moved (90 %% of nodes, stitch widths): median %.2f, largest %.2f" % (st.median(r["moved"] for r in R), max(r["moved"] for r in R)), "; time ms: median %.0f, 90 %% %.0f, largest %.0f" % (st.median(r["ms"] for r in R), sorted(r["ms"] for r in R)[int(.9 * len(R))], max(r["ms"] for r in R)))
print("energy with the join's own springs: lower in", sum(r["E1"] < r["E0"] - 1e-6 for r in R), "of", len(R), "; ratio median %.1f" % st.median(r["E1"] / max(r["E0"], 1e-6) for r in R))
print("solved states with gradient > 1e-2 (network changed since the cache):", [r["name"] for r in R if r["g0"] > 1e-2])
print("largest compression / stretch reading changes by > 0.03 (if it were read from the drawn state; it is not):", [(r["name"], round(r["c0"], 2), round(r["c1"], 2), round(r["t0"], 2), round(r["t1"], 2)) for r in R if abs(r["c1"] - r["c0"]) > .03 or abs(r["t1"] - r["t0"]) > .03])
for r in sorted(R, key=lambda r: -r["a"][1])[:14]: print(f"   {r['name']:48} n {r['n']:2}  solved {r['a'][0]:.2f}/{r['a'][1]:.2f}  drawn {r['b'][0]:.2f}/{r['b'][1]:.2f}  E {r['E0']:.3f} -> {r['E1']:.3f}  {r['ms']:.0f} ms")

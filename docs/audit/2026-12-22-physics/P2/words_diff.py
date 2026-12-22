"""python words_diff.py before.json after.json : what the wording change changed; fails if a verdict, size or stretch moved."""
import collections, json, sys
a, b = (json.load(open(f)) for f in sys.argv[1:3]); n = collections.Counter(); ex = collections.defaultdict(list)
for k in a:
    x, y = a[k], b[k]
    if "error" in x or "error" in y: assert x == y, k; n["not run: " + x["error"][:40]] += 1; continue
    assert (x["verdict"], x["s"], x["needed"]) == (y["verdict"], y["s"], y["needed"]), k; n["pieces"] += 1
    for f in ("head", "card", "joins", "disagrees"):
        if x[f] != y[f]: n[f + " changed"] += 1; ex[f].append((k, x[f], y[f]))
print(dict(n)); cj = [k for k, y in b.items() if "error" not in y and "judge" in y["head"]]; print("can't judge:", len(cj), "; still with a verdict or stretch in the card:", [k for k in cj if any(w in b[k]["card"] for w in ("Blocks flat", "Needs ", "would ruffle", "would cup"))])
print("cards changed that are not can't judge:", [k for k, _, _ in ex["card"] if k not in cj])
for k, x, y in ex["card"]: print("\n" + k + "\n  before: " + a[k]["head"] + " " + x + "\n  after:  " + b[k]["head"] + " " + y)
for k, x, y in ex["joins"]: print("\n" + k + " joins\n  before: " + "; ".join(x) + "\n  after:  " + "; ".join(y))

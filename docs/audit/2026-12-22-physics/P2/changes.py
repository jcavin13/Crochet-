"""python changes.py v0.json v1.json j0.json j1.json : verdicts and join words that changed."""
import json, sys
a, b, c, d = (json.load(open(f)) for f in sys.argv[1:5])
print("== solved again with the new pins:", len(b), "pieces; headline changed:", [k for k in b if a[k].get("shown") != b[k].get("shown")], "; not run:", [k for k in b if "skipped" in b[k]])
for k in b:
    x, y = a[k], b[k]
    if "skipped" in y or (x["verdict"], x["message"]) == (y["verdict"], y["message"]) and abs((x["needed"] or 0) - (y["needed"] or 0)) < .01: continue
    print(f"{k}: {x['shown']} -> {y['shown']}; solver {x['verdict']} -> {y['verdict']}; stretch {100 * (x['needed'] or 0):.0f} % -> {100 * (y['needed'] or 0):.0f} %; pins {x['pins']} -> {y['pins']}")
print("\n== join words:")
for k in d:
    if c[k] == d[k] or isinstance(d[k], str): continue
    print(k, c[k]["overall"], "->", d[k]["overall"])
    for x, y in zip(c[k]["joins"], d[k]["joins"]): print("  ", x["m"], f"(strain {x['strain']})", "->", y["m"], f"(strain {y['strain']})")

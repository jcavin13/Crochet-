"""python evensum2.py evenengine.jsonl evenall.jsonl : the guarded remedy inside the solve (B9)."""
import json, statistics as st, sys
E, R = ([json.loads(l) for l in open(f) if l[0] == "{"] for f in sys.argv[1:3]); ev = {r["name"]: r for r in R if "none" not in r}
print(len(E), "round pieces solved with the patch; verdict, message, size and stretch as before:", sum(e["same"] for e in E), "; largest change of a solved position %.1e mm" % max(e["off"] for e in E))
print("not the same:", [e["name"] for e in E if not e["same"]])
D = [e for e in E if e["drawn"]]; print("drawn evenly:", len(D), "; have a repeat but fail the guard:", sum(not e["drawn"] and e["name"] in ev for e in E), "; no repeat:", sum(e["name"] not in ev for e in E))
K = [e for e in E if e["name"] in ev and ev[e["name"]]["lay"][1] <= .25 and ev[e["name"]]["n"] >= 3]; f = lambda v: (sum(x > .5 for x in v), sum(x > 1 for x in v), round(st.median(v), 2))
print("layout repeats exactly:", len(K), "; (over 0.5, over 1, median) before", f([ev[e["name"]]["a"][1] for e in K]), "after, with the guard", f([ev[e["name"]]["b" if e["drawn"] else "a"][1] for e in K]))
x = [(e["ms"] - e["solve"]) / e["solve"] for e in D]; print("time outside the solves / solves, drawn pieces: median %.0f %%, 90 %% %.0f %%" % (100 * st.median(x), 100 * sorted(x)[int(.9 * len(x))]), "; drawing step alone ms: median %.0f, largest %.0f" % (st.median(ev[e["name"]]["ms"] for e in D), max(ev[e["name"]]["ms"] for e in D)))
print("still uneven over 0.5 (not drawn evenly):", [(e["name"], e["verdict"], round(ev[e["name"]]["a"][1], 2)) for e in K if not e["drawn"] and ev[e["name"]]["a"][1] > .5])

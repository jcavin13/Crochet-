# states_diff.py <before.jsonl> <after.jsonl>: every piece of states.ts whose shape word, region or blocked verdict differs
import json, sys
A, B = ({(r := json.loads(l))['p']: r for l in open(f)} for f in sys.argv[1:3])
n = moved = 0
for p in A:
    if p not in B: print('missing', p); continue
    a, b = A[p], B[p]; out = []; n += 1
    for w in ('free', 'grown', 'table'):
        x, y = a.get(w, {}), b.get(w, {})
        for k in ('class', 'regions', 'project', 'err'):
            if x.get(k) != y.get(k): out.append(f"{w} {k if k != 'class' else ''} {x.get(k)} (A {x.get('A')} W {x.get('W')}) -> {y.get(k)} (A {y.get('A')} W {y.get('W')})")
    x, y = a.get('blocked', {}), b.get('blocked', {})
    if x.get('verdict') != y.get('verdict'): out.append(f"BLOCKED {x.get('verdict')} {x.get('needed')} -> {y.get('verdict')} {y.get('needed')}")
    elif x.get('needed') != y.get('needed') and '-v' in sys.argv: out.append(f"(blocked, same word: {x.get('needed')} -> {y.get('needed')})")
    if out: moved += 1; print(p.replace('spec/fixtures/', 'fx/').replace('data/', '')); [print('   ', o) for o in out]
print(n, 'compared,', moved, 'with a change')

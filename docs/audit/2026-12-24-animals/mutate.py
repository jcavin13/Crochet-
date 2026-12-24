import subprocess, sys
import os
A=os.environ['APP']+'/'
T='src/core/sim/toy.ts'; W='src/core/project/sewing.ts'; M='src/core/animal/maker.ts'; P='src/core/notation/project.ts'; Y='src/core/yarn/index.ts'
toy='src/core/sim/toy.test.ts'; sew='src/core/project/sewing.test.ts'; no='src/core/notation/sewing.test.ts'; an='src/core/animal/animal.test.ts'
muts=[
 ('edges float', T, "const HALF_THICK = 0.3, LIFT = 0.3;", "const HALF_THICK = 0.3, LIFT = 1.4;", [toy]),
 ('edge not laid on the surface', T, "const known = rim.filter((r) => r.d !== null).map((r) => r.d!), low", "rim.forEach((r) => { r.d = 0; }); const known = rim.filter((r) => r.d !== null).map((r) => r.d!), low", [toy]),
 ('never rests', T, "    bend = lo; lay(lo); resting = true;", "    lay(ask); resting = true;", [toy, an]),
 ('hanging arm not held out', T, "  lay(lo);\n  return { X, resting: true };", "  lay(ask);\n  return { X, resting: true };", [toy, an]),
 ('front and back swapped', T, "front: [0, -1, 0], back: [0, 1, 0]", "front: [0, 1, 0], back: [0, -1, 0]", [toy, an]),
 ('inside out part', T, "g = cross([-f.n[0], -f.n[1], -f.n[2]], e)", "g = cross(f.n, e)", [toy, an]),
 ('patch sinks in', T, "lift = 0.55 * S.w", "lift = -0.4 * S.w", [toy]),
 ('eyes inside', T, "return { at: t === null || Math.abs(t) > 4 * w ? p : add(p, out, t), out };", "return { at: add(p, out, -2 * w), out };", [toy]),
 ('one-sided pair', M, "return [norm(c + s.sense * d, n), norm(c - s.sense * d, n)];", "return [norm(c + s.sense * d, n), norm(c - s.sense * (d + 5), n)];", [an]),
 ('left is right', M, "return [norm(c + s.sense * d, n), norm(c - s.sense * d, n)];", "return [norm(c - s.sense * d, n), norm(c + s.sense * d, n)];", [an]),
 ('round one off', W, "if (g.rounds[r].label === `Rnd ${n}`) return r;", "if (g.rounds[r].label === `Rnd ${n}`) return Math.min(P.lastRound, r + 1);", [sew]),
 ('overlap not seen', W, "if (gap < 0.8 * (a.reach + b.reach))", "if (gap < 0.1 * (a.reach + b.reach))", [sew]),
 ('fit too kind', W, "OPEN_FIT: [number, number] = [0.62, 1.55]", "OPEN_FIT: [number, number] = [0.1, 9]", [sew]),
 ('spiral does not fall back', W, "const LEAN = 1.1;", "const LEAN = -1.1;", [sew]),
 ('gap at the start read wrong', P, "wrap ? Math.max(a, b) + 0.5", "wrap ? 0.5", [no]),
 ('yarn counts a shut edge twice', Y, "/ (shut ? 2 : 1) / 1000;", "* 2 / 1000;", [sew]),
 ('planner too tall', M, "Math.max(...z) - Math.min(0, ...z) + 0.5 * this.w;", "0.8 * (Math.max(...z) - Math.min(0, ...z)) + 0.5 * this.w;", [an]),

 ('own measures kept', 'src/core/animal/looks.ts', "for (const k of MEASURES[part]) out[k] = from[k];", "void from;", [an]),
 ('fat horns', 'src/core/animal/face.ts', "Math.min(0.22, L.earW)", "L.earW", [an]),
 ('wide back wings', 'src/core/animal/limbs.ts', "Math.min(0.32 * H, (0.64 * m.tall(body)) / 0.83)", "0.32 * H", [an]),
 ('no safety word', 'src/core/animal/text.ts', "Safety eyes are not for children under 3", "Safety eyes are nice", [an]),
 ('eyes too late', 'src/core/animal/face.ts', "if (d.eyes !== 'stitched') early(head.def, round + 3,", "if (d.eyes !== 'stitched') early(head.def, 999,", [an]),
]
only=sys.argv[1:]
for name,f,a,b,tests in muts:
    if only and name not in only: continue
    if not tests: continue
    s=open(A+f).read()
    if a not in s: print('NOT FOUND',name); continue
    open(A+f,'w').write(s.replace(a,b,1))
    try:
        r=subprocess.run(['npx','vitest','run','--maxWorkers=1',*tests],cwd=A,capture_output=True,text=True,timeout=200)
        failed=[l.strip() for l in r.stdout.split('\n') if l.strip().startswith('×')]
        print(('caught ' if r.returncode else 'MISSED ')+name, len(failed), failed[:1]); sys.stdout.flush()
    finally: open(A+f,'w').write(s)

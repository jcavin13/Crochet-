# The page and what this milestone changed in the core, broken in one place at a time on a copy: do the tests notice?
import subprocess, sys
R=sys.argv[1]+'/app/'; F='src/features/animals/'; C='src/core/animal/'
M=[
 ('paper without the warning about the eyes', F+'Results.tsx', '      <EyesWarning needs={needs} />\n', '', [F], -1),
 ('the memory of shapes does not tell feet apart', F+'work.ts', 'const { title: _t, colours: _c, extras,', 'const { title: _t, colours: _c, feet: _f, extras,', [F,C+'choices.test.ts'], 0),
 ('the memory of shapes does not tell sizes of parts apart', F+'work.ts', 'const { title: _t, colours: _c, extras, proportions,', 'const { title: _t, colours: _c, extras, proportions: _p,', [F], 0),
 ('the camera forgets how far it was moved', 'src/features/sim/Scene3D.tsx', 'const k = now.r / was.r;', 'const k = 1;', ['src/features/sim/camera.test.ts'], 0),
 ('wings on four legs are kept', C+'choices.ts', "    drop('wings', 'posture',", "    if (!d) drop('wings', 'posture',", [C], 0),
 ('no filling pressure from the outline', 'src/core/sim/stuff.ts', 'if (known) body.parts[0].V0 *= known.over;', '', ['src/core/sim/toy.test.ts'], 0),
 ('outline upside down', 'src/core/sim/stuff.ts', '>= mid[0] ? 1 : -1', '>= mid[0] ? -1 : 1', ['src/core/sim/toy.test.ts'], 0),
 ('numbers for the solver not rounded', 'src/core/sim/puff.ts', "import { same } from './detmath';", 'const same = (v: number) => v;', [C+'animal.test.ts'], 0),
 ('notes above sewing lines move when terms are switched', 'src/core/notation/printer.ts', 'at(sec.span)', 'at(undefined as never)', ['src/core/notation/sewing.test.ts'], 0),
 ('stuffing weighed twice', C+'needs.ts', '0.04', '0.08', [C], 0),
 ('the animal is not marked as sewn for the symmetry card', 'src/core/symmetry/index.ts', '...(graph.sewing ? { sewn: true as const } : {})', '', [C+'animal.test.ts'], 0),
 ('a card shows another animal than the one it opens', C+'looks.ts', "tail: 'ball', colours: { main: c('Honey'", "tail: 'stub', colours: { main: c('Honey'", [F], 0),
 ('surprise ignores what is kept', C+'random.ts', 'keep.species ?? drawn', 'drawn', [C,F], 0),
]
pick=sys.argv[2:]
M=[m for m in M if not pick or any(x in m[0] for x in pick)]
bad=0
for what,file,a,b,tests,which in M:
    p=R+file; s=open(p).read()
    if a not in s: print('NOT FOUND   ',what); bad+=1; continue
    if which==-1: i=s.rindex(a); t=s[:i]+b+s[i+len(a):]
    else: t=s.replace(a,b,1)
    open(p,'w').write(t)
    r=subprocess.run(['npx','vitest','run','--maxWorkers=2','--testTimeout=180000',*tests],cwd=R,capture_output=True,text=True)
    open(p,'w').write(s); ok=r.returncode!=0; bad+=not ok
    first=[l.strip() for l in r.stdout.splitlines() if '×' in l][:1]
    print('noticed     ' if ok else 'NOT NOTICED ',what,'|',(first or [''])[0][:110],flush=True)
print(len(M)-bad,'of',len(M),'noticed')

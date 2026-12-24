import subprocess, sys
R=sys.argv[1]+'/app/'; F='src/core/animal/face.ts'
M=[('eyes do not ask for room',F,"(t) => room.free(...dots(t)), CLEAR * m.w);","() => 99, CLEAR * m.w);",'dragon: as'),
 ('cheeks do not ask for room',F,"(t) => room.free(...two(t)), ROUND_CHEEK * m.w);","() => 99, ROUND_CHEEK * m.w);",'sheep: as'),
 ('patches do not ask for room',F,"(t) => room.free(...two(t.n, t.round, t.angle)), CLEAR * m.w);","() => 99, CLEAR * m.w);",'bear: as'),
 ('whiskers do not ask for room',F,"(t) => room.free(...lines(t)), 0.16 * m.w);","() => 99, 0.16 * m.w);",'sheep: as'),
 ('horns do not ask for room',F,"(t) => room.free(...two(t)), BULGE * m.w);\n  if (free < CLEAR * m.w) { leave(g, 'horns'","() => 99, BULGE * m.w);\n  if (free < CLEAR * m.w) { leave(g, 'horns'",'mouse: as'),
 ('ears do not ask for room',F,"room.free(...standing(g, t, cupped ? 0.21 * e.edge : 0))), CLEAR * m.w)","99), CLEAR * m.w)",'other ears'),
 ('hanging ears are not noted',F,"    room.put(...hanging(g, e.def, r, a));","",'hang down'),
 ('left out without a word',F,"g.m.notes.push(","[].push(",'nearest place')]
M=[m for m in M if len(sys.argv)<3 or sys.argv[2] in m[0]]
n=0
for what,file,a,b,t in M:
    p=R+file; s=open(p).read(); assert s.count(a)==1,(what,s.count(a)); open(p,'w').write(s.replace(a,b))
    r=subprocess.run(['npx','vitest','run','--maxWorkers=2','--testTimeout=300000','src/core/animal/face.test.ts','-t',t],cwd=R,capture_output=True,text=True); open(p,'w').write(s)
    ok=r.returncode!=0; n+=ok; print('noticed    ' if ok else 'NOT NOTICED',what,'|',([l.strip() for l in r.stdout.splitlines() if '×' in l or 'AssertionError' in l] or [''])[0][:120],flush=True)
print(n,'of',len(M))

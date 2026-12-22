import json,collections
R=[json.loads(l) for l in open(__file__.replace('an2.py','refstart.jsonl'))]; R.sort(key=lambda r:r['p'])
print(len(R),'pieces; energy from the flat layout: lower (>1 %)',sum(r['Eref']<r['E']*0.99 for r in R),', same',sum(abs(r['Eref']/r['E']-1)<=.01 for r in R),', higher',sum(r['Eref']>r['E']*1.01 for r in R))
print('class changes with the start',sum(r['cls']!=r['rcls'] for r in R),collections.Counter((r['cls'],r['rcls']) for r in R))
print('largest energies per stitch',[(r['p'],r['n'],round(r['E'],2),round(r['Eref'],2),r['cls'],r['rcls']) for r in sorted(R,key=lambda r:-r['E']/r['n'])[:14]])
b=[r for r in R if r['axis']=='rounds' and r['cos']<.7]
print('shape axis more than 45 deg off the fabric normal:',len(b),'(corpus',sum(not r['p'].startswith('fx') for r in b),'of',sum(not r['p'].startswith('fx') for r in R),') class differs with the normal:',sum(r['cls']!=r['pcls'] for r in b))
for r in b: print('  ',r['p'],r['cls'],r['A'],r['W'],'->',r['pcls'],r['pA'],r['pW'])

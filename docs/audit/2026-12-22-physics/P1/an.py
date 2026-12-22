import json, collections
R=[json.loads(l) for l in open(__file__.replace('an.py','survey.jsonl'))]
seen=set(); R=[r for r in R if not (r['p'] in seen or seen.add(r['p']))]
print(len(R),'pieces', collections.Counter(r['kind'] for r in R))
for k in ['rows','outline','oval','round']:
    q=[r for r in R if r['kind']==k]
    print(k,len(q),'free',dict(collections.Counter(r['cls'] for r in q)),'table',dict(collections.Counter(r['tcls'] for r in q)),
      'worst course strain median/max %.2f %.2f'%(sorted(r['courseStrain'] for r in q)[len(q)//2],max(r['courseStrain'] for r in q)),
      'wale %.2f %.2f'%(sorted(r['waleStrain'] for r in q)[len(q)//2],max(r['waleStrain'] for r in q)))
print('free not converged',[ (r['p'],r['g']) for r in R if not r['conv']])
print('free "converged" but |g|>1e-4 (10x gtol 1e-5)',[(r['p'],r['g']) for r in R if r['conv'] and r['g']>1.01e-4])
print('table not converged',[r['p'] for r in R if not r['tconv']]); print('NaN on table',[(r['p'],r['nan']) for r in R if r['nan']])
print('largest strains',[(r['p'],r['courseStrain'],r['waleStrain']) for r in sorted(R,key=lambda r:-max(r['courseStrain'],r['waleStrain']))[:14]])
s=[r for r in R if r['scale']]
print('worsted vs thread',len(s),'class changes',[(r['p'],r['scale']) for r in s if r['scale'][0]!=r['scale'][1]])
print('A or W moved >0.05:',sum(max(abs(r['scale'][2]-r['scale'][3]),abs(r['scale'][4]-r['scale'][5]))>.05 for r in s))
print('table height in stitch widths, top',[(r['p'],r['cls'],r['tcls'],r['tz'],r['tzw']) for r in sorted(R,key=lambda r:-r['tzw'])[:20]])
print('table min z',min(r['tzmin'] for r in R),'free->table class',collections.Counter((r['cls'],r['tcls']) for r in R))
print('rows/outline/oval not flat on free',[(r['p'],r['kind'],r['cls'],r['A'],r['W'],r['tcls']) for r in R if r['kind']!='round' and r['cls']!='flat'])

import { it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { compilePattern } from '../notation';
import { analyzeSymmetry, buildSequences } from './index';
it('probe', () => {
  const out: string[] = [];
  for (const f of (process.env.SYM_FILES ?? '').split(',')) {
    const r = compilePattern(readFileSync(f, 'utf8'));
    const g = r.pattern!.graph;
    out.push(`== ${f}\nrounds: ${g.rounds.map((R: any) => `${R.index}:${R.label}:${R.kind}:${R.first}-${R.last}`).join(' ')}`);
    const S = buildSequences(g, { slipLoopAnchors: true });
    for (const rs of S.rounds) out.push(`seq ${rs.round} ${rs.label} L=${rs.elems.length} first: ${rs.elems.slice(0, 6).map((e) => e.base + '|' + e.legs.map((l) => `${l.round}:${l.pos}`).join(',')).join('  ')}`);
    const rep = analyzeSymmetry(g);
    out.push(`group ${rep.group}`);
    for (const x of rep.rounds) out.push(`  ${x.label} own ${x.order} mirror ${x.mirror} cum ${x.cumulative} cumM ${x.cumulativeMirror} near ${x.nearOrder ?? ''}`);
    for (const d of rep.defects) out.push(`  DEFECT ${d.message}`);
  }
  writeFileSync(process.env.OWED_OUT!, out.join('\n') + '\n');
});

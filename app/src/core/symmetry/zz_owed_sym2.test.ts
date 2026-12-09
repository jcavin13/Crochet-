import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { paramSetById, paramsFile } from '../params';
import { OVAL_PRESETS, generateOval } from '../generate/oval';
import { analyzeSymmetry } from './index';
it('ovals', () => {
  const out: string[] = [];
  for (const p of OVAL_PRESETS) {
    const params = paramSetById('thread-10_1.5mm')!;
    const r = generateOval({ oval: p.oval, title: p.title }, params);
    const rep = analyzeSymmetry(r.pattern!.graph, { intended: 'D2' });
    out.push(`${p.id}\t${createHash('sha256').update(r.text).digest('hex').slice(0, 16)}\t${r.text.match(/^symmetry: .*$/m)?.[0] ?? '(no header)'}\t${rep.group}\t${rep.defects.length}\t${rep.rounds.map((x) => `${x.order}/${x.cumulative}${x.cumulativeMirror ? 'm' : ''}`).join(' ')}`);
  }
  writeFileSync(process.env.OWED_OUT!, out.join('\n') + '\n');
});

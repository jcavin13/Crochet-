import { designMotif, MOTIF_PRESETS } from '../../src/core/motif';
import { paramsFor } from '../../src/core/params';
import { compilePattern } from '../../src/core/notation';
import { sidesOf } from '../../src/core/project';
import { describeNode } from '../../src/core/graph/queries';
const P = paramsFor();
const id = process.argv[2];
const d = designMotif(MOTIF_PRESETS.find((p) => p.id === id)!.spec, P);
const def = ['piece Hexagon:', ...d.text.split('\n').filter((l) => /^(shape|shape-from|colors)\s*:/i.test(l) || /^(Rnds?|Rows?|Round|Foundation)\b/i.test(l) || /^\s/.test(l))].join('\n');
console.log(d.text.split('\n').filter((l) => /^Rnd/.test(l)).slice(-1)[0]);
const r = compilePattern(`title: h\n\n${def}\n\nassembly: ${process.argv[3] ?? 'honeycomb 2 x 1 of Hexagon, joined as you go'}.\n`);
console.log(r.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message));
const g = r.pattern?.graph;
if (g) for (const p of g.pieces!) { const S = sidesOf(g, p.id); console.log(p.name, S.shape, S.n, S.sides.map((s) => `${s.index}:${s.interiorPoints}p/${s.interiorSpaces}sp`).join(' ')); }

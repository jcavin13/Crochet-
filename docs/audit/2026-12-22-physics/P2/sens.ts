// Q4: does the verdict depend on pin spacing, on yarn, on size?   npx tsx sens.ts spacing|yarn|size
// ("edge" compares with pins kept to the real edge; needs edgepins.patch applied, see P2_blocking.md)
import { displayed, load, run, simConfig, paramsFor } from './lib'; import { paramsFile } from '../../../../app/src/core/params/index'; import { sources } from './cache'; import { cases } from './families'; import { ladders } from './ladders';
const what = process.argv[2] ?? 'spacing', only = process.argv[3];
const names = ['edging~scallop', 'edging~ring-trim', 'edging~picot-arch-lace', 'motif~solid-triangle', 'motif~granny-square', 'vintage-beeton-doyley-rosette-6', 'vintage-beeton-doyley-rosette-8', 'vintage-beeton-doyley-star-petals-8', 'vintage-corticelli-1919-oval-cover', 'edging_crosswise_picot_mesh', 'oval_mat', 'blanket_border', 'project~circle-trio-coasters'];
const items = [...sources().filter((s) => names.includes(s.name)), ...cases.filter((c) => /oval|polygon|frame/.test(c.fam) || /as written/.test(c.v)).map((c) => ({ name: `${c.fam}: ${c.v}`, load: () => load(c.text) })), ...ladders['A4 sc disc, increases per round, 8 rounds'].map((c) => ({ name: `disc ${c.label}`, load: () => load(c.text) }))].filter((s) => !only || s.name.includes(only));
const cell = (b: any) => `${displayed(b).replace("can't judge", 'cj')} ${b.needed === null || b.needed === undefined ? '' : Math.round(b.needed * 100) + '%'} s${b.shownS.toFixed(2)} w${b.wave.toFixed(2)} (${b.pins.length}p)`;
for (const it of items) { try { const pat = it.load(); const row: string[] = [];
  if (what === 'yarn') for (const p of paramsFile.sets) row.push(`${p.id}: ${cell(run(pat, simConfig, p).b)}`);
  else if (what === 'edge') row.push(cell(run(pat).b));
  else for (const sp of [12, 25, 40]) row.push(`${sp} mm: ${cell(run(pat, { ...simConfig, blocking: { ...simConfig.blocking, pin_spacing: sp } }).b)}`);
  const v = new Set(row.map((r) => r.split(': ').pop()!.split(' ')[0])); console.log(`${v.size > 1 ? '* ' : '  '}${it.name} | ${row.join(' | ')}`); } catch (e: any) { console.log(it.name, e.message.slice(0, 90)); } }

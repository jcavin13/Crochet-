// Q1: for each family a piece that is flat by count, versions clearly too full, and versions clearly too tight.
import { readFileSync, writeFileSync } from 'node:fs';
import { analyzeFlatness, displayed, HERE, load, paramsFor, ROOT, run, svg } from './lib';
const W = 'params: worsted-4_5.0mm\nnotation: 2\n', T = 'params: thread-10_1.5mm\nnotation: 2\n';
const file = (f: string) => readFileSync(ROOT + f, 'utf8');
const sub = (t: string, a: string | RegExp, b: string) => { const r = t.replace(a as any, b); if (r === t) throw new Error('no match ' + a); return r; };
type Case = { fam: string; v: string; want: 'flat' | 'full' | 'tight'; text: string };
export const cases: Case[] = [];
const add = (fam: string, v: string, want: Case['want'], text: string) => cases.push({ fam, v, want, text });
// joined project: border round a granny 2x2
const g = file('spec/fixtures/extra/projects/project_granny_2x2_border.cro').replace(/ \(112\)| \(120\)/g, '');
const b1 = '*3 sc in corner, sc in each st and sp across to corner* x4';
const b2 = '*3 sc in corner, sc in each st across to corner* x4, join. Fasten off.';
add('project border', 'as written', 'flat', g);
add('project border', 'x2 (2 sc in each)', 'full', sub(g, b1, '*3 sc in corner, 2 sc in each st and sp across to corner* x4'));
add('project border', 'x4 (2 sc in each, twice)', 'full', sub(sub(g, b1, '*3 sc in corner, 2 sc in each st and sp across to corner* x4'), b2, '*3 sc in corner, 2 sc in each st across to corner* x4, join. Fasten off.'));
add('project border', 'no corner increases, 8 rounds', 'tight', g.replace(/Rnd 2: ch 1, sc in same st, \*3 sc in corner.*$/m, 'Rnds 2-8: ch 1, sc in each st around, join.'));
// joined project: over-full motif (no border)
const pj = file('spec/fixtures/extra/projects/project_granny_2x2_jayg.cro');
add('project motifs', 'as written', 'flat', pj);
{ const last = pj.split('\n').find((l) => l.startsWith('Rnd 3'))!;
  for (const [v, w, n] of [['last rnd groups 6 dc', 'full', 6], ['last rnd groups 12 dc', 'full', 12], ['last rnd groups 1 dc', 'tight', 1]] as const) {
    let l = last.replace(/\((\d+) dc[^)]*sps\)\s*$/, '').replace(/3 dc/g, `${n} dc`).replace(/2 dc, ch 2/g, `${Math.max(1, n - 1)} dc, ch 2`);
    add('project motifs', v, w as any, pj.replace(last, l)); } }
// row piece: sc rows
const rows = (mid: string, n: number, after = 6) => `title: r\n${W}Row 1: ch 21, sc in 2nd ch from hook, sc in each ch across.\nRows 2-6: ch 1, sc in each st across.\nRow 7: ch 1, ${mid}.\n` + (after ? `Rows 8-${7 + after}: ch 1, sc in each st across.\n` : '');
add('rows', 'as written', 'flat', rows('sc in each st across', 20));
add('rows', 'x2 from Row 7', 'full', rows('2 sc in each st across', 40));
add('rows', 'x3 from Row 7', 'full', rows('3 sc in each st across', 60));
add('rows', 'x2 last row only', 'full', rows('2 sc in each st across', 40, 0));
add('rows', 'x0.5 from Row 7', 'tight', rows('(sc2tog over next 2 sts) x10', 10));
// edging round a dc rectangle
const rect = `title: b\n${W}Foundation: ch 24.\nRow 1: dc in 4th ch from hook, dc in each ch across.\nRows 2-8: ch 3 (counts as dc), dc in each st across.\n`;
const rnd = (s: string, e: string) => `Rnd 1: ch 1, 3 sc in corner, ${s} across to corner, 3 sc in corner, (${e}) x8, 3 sc in corner, ${s.replace('st', 'ch')} across to corner, 3 sc in corner, (${e}) x8, join.\n`;
add('edging', 'as written', 'flat', rect + rnd('sc in each st', '2 sc in next row end'));
add('edging', 'x2', 'full', rect + rnd('2 sc in each st', '4 sc in next row end'));
add('edging', 'x3', 'full', rect + rnd('3 sc in each st', '6 sc in next row end'));
add('edging', 'sides 1 per row', 'tight', rect + rnd('sc in each st', 'sc in next row end'));
add('edging', 'plain corners, 4 rnds', 'tight', rect + rnd('sc in each st', '2 sc in next row end').replace(/3 sc in corner/g, 'sc in corner') + 'Rnds 2-4: ch 1, sc in each st around, join.\n');
// oval
const ov = file('spec/fixtures/extra/blocking/oval_mat.cro').split('\n').filter((l) => !/^Rnd [7-9]|^Rnd 1\d|^#|Fasten/.test(l)).join('\n').replace(/ \(\d+\)$/gm, '') + '\n';
const ov2 = ov.split('\n').filter((l) => !/^Rnd [3-6]/.test(l)).join('\n');
add('oval', 'as written', 'flat', ov);
add('oval', 'x2 last round', 'full', ov + 'Rnd 7: ch 1, 2 sc in each st around, join.\n');
add('oval', 'x2 then 3 plain', 'full', ov + 'Rnd 7: ch 1, 2 sc in each st around, join.\nRnds 8-10: ch 1, sc in each st around, join.\n');
add('oval', 'x3 last round', 'full', ov + 'Rnd 7: ch 1, 3 sc in each st around, join.\n');
add('oval', 'no increases from Rnd 3', 'tight', ov2 + 'Rnds 3-10: ch 1, sc in each st around, join.\n');
// polygon: dc square, stitches per corner
const sq = (c: number, R = 5) => {
  let t = `title: sq\n${W}shape: square\nRnd 1: mr, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join.\n`, k = 3;
  const grp = c === 1 ? '(dc, ch 2, dc)' : `(${c} dc, ch 2, ${c} dc)`, side = (n: number) => (n > 1 ? `dc in next ${n} sts` : 'dc in next st');
  for (let r = 2; r <= R; r++) { const e = c * (r - 2); t += `Rnd ${r}: ch 3 (counts as dc), ${side(k - e - 1)}, ${grp} in next ch-2 sp, *${side(k)}, ${grp} in next ch-2 sp* x3${e ? `, ${side(e)}` : ''}, join.\n`; k += 2 * c; }
  return t; };
add('polygon', '2+2 per corner', 'flat', sq(2)); add('polygon', '3+3', 'full', sq(3)); add('polygon', '4+4', 'full', sq(4)); add('polygon', '6+6', 'full', sq(6, 4)); add('polygon', '1+1', 'tight', sq(1, 6));
// leaves
const lv = file('spec/fixtures/extra/earlier/one_round_leaves.cro').replace(/^#.*\n/gm, '').replace(/ \(6 sc, 6 ch-15 sps\)/, '');
add('leaves', 'as written', 'flat', lv); add('leaves', 'frame ch 40', 'full', sub(lv, 'ch 15* x6', 'ch 40* x6')); add('leaves', 'frame ch 5', 'tight', sub(lv, 'ch 15* x6', 'ch 5* x6'));
{ const f = sub(lv, ', join, fasten off.', ', join.'); const base = f.includes('ch 15* x6, join.') ? f : lv.replace('ch 15* x6, join, fasten off.', 'ch 15* x6, join.');
  add('leaves', 'frame + 15 sc per loop', 'flat', base + '\nRnd 4: ch 1, *15 sc in next ch-15 sp* x6, join.\n');
  add('leaves', 'frame + 45 sc per loop', 'full', base + '\nRnd 4: ch 1, *45 sc in next ch-15 sp* x6, join.\n');
  add('leaves', 'frame + 4 sc per loop', 'tight', base + '\nRnd 4: ch 1, *4 sc in next ch-15 sp* x6, join.\n'); }
// layered flower
const lf = file('spec/fixtures/extra/earlier/layered_flower.cro').replace(/^#.*\n/gm, '').replace(/ \(72\)/, '').replace('yarn: dk-3', 'yarn: dk-3');
add('layered', 'as written', 'flat', lf); add('layered', 'last tier 15 dc petals', 'full', sub(lf, '(sc, hdc, 5 dc, hdc, sc)', '(sc, hdc, 15 dc, hdc, sc)')); add('layered', 'last tier 30 dc petals', 'full', sub(lf, '(sc, hdc, 5 dc, hdc, sc)', '(sc, hdc, 30 dc, hdc, sc)'));
add('layered', 'behind loops ch 2', 'tight', sub(sub(lf, 'x8, join. (8 sc, 8 ch-5 sps)', 'x8, join.'), /ch 5\* x8, join\.\nRnd 6: \*\(sc, hdc, 5 dc, hdc, sc\) in next ch-5 sp/, 'ch 2* x8, join.\nRnd 6: *(sc, hdc, 5 dc, hdc, sc) in next ch-2 sp'));
// rings mid-round
const ring = (n: number, sc: number) => `title: rings\n${T}Rnd 1: mr, ch 3 (does not count as st), 12 dc in ring, join.\nRnd 2: ch 3 (does not count as st), 2 dc in each st around, join.\nRnd 3: ch 1, *sc in next ${24 / n === 0.5 ? 'st' : 24 / n - (24 / n > 1 ? 0 : 0)} ${24 / n > 1 ? 'sts' : 'st'}, ch ${sc / 2 + 2}, sl st in ${sc / 2 + 2}th ch from hook to form ring, (${sc / 2} sc, picot, ${sc / 2} sc) in ring just made* x${n}, join.\n`.replace('next 1 st', 'next st');
add('mid-round rings', '6 rings', 'flat', ring(6, 12)); add('mid-round rings', '12 rings', 'full', ring(12, 12)); add('mid-round rings', '24 rings', 'full', ring(24, 12));
{ const rr = file('spec/fixtures/extra/earlier/ring_round.cro').replace(/^#.*\n/gm, '').replace(/ \(6 sc, 6 ch-9 sps\)/, ''); add('mid-round rings', 'joined ch 9', 'flat', rr); add('mid-round rings', 'joined ch 2', 'tight', sub(rr, 'ch 9*', 'ch 2*')); add('mid-round rings', 'joined ch 30', 'full', sub(rr, 'ch 9*', 'ch 30*')); }
// short rows
const sr = (wed: number, plain: number) => { let t = `title: wedge\n${W}Row 1: ch 13, sc in 2nd ch from hook, sc in each ch across.\n`, r = 2; for (let k = 0; k < wed; k++) { t += `Row ${r++}: ch 1, sc in next 6 sts, leave rem sts unworked.\nRow ${r++}: ch 1, sc in each st across.\nRow ${r++}: ch 1, sc in each st across.\n`; if (plain) t += `Row ${r++}: ch 1, sc in each st across.\n`; } return t; };
add('short rows', '1 wedge', 'flat', file('spec/fixtures/extra/n8/short_row_wedge.cro').replace(/^#.*\n/gm, ''));
{ const w = file('spec/fixtures/extra/n8/short_row_wedge.cro').replace(/^#.*\n/gm, '').replace(', fasten off. (12)', '. (12)'); const f = w; add('short rows', '1 wedge, x3 last row', 'full', f + 'Row 7: ch 1, 3 sc in each st across.\n'); add('short rows', '1 wedge, x0.5 last rows', 'tight', f + 'Row 7: ch 1, (sc2tog over next 2 sts) x6.\nRows 8-12: ch 1, sc in each st across.\n'); }
// solid snowflake-like frame (section 7 pins)
const fr = file('spec/fixtures/extra/blocking/snowflake_framed_6.cro').replace(/^#.*\n/gm, '').replace(/ \(6 sc, 6 ch-15 sps\)/, '');
add('snowflake frame', 'ch 15', 'flat', fr); add('snowflake frame', 'ch 40', 'full', sub(fr, 'ch 15* x6', 'ch 40* x6')); add('snowflake frame', 'ch 4', 'tight', sub(fr, 'ch 15* x6', 'ch 4* x6'));
if (process.argv[1]?.endsWith('families.ts')) {
  const only = process.argv[2]; const rows: string[] = [];
  console.log('| family | version | meant | shown | words | count rule (worst) | pins, stretch needed |\n|---|---|---|---|---|---|---|');
  for (const c of cases) {
    if (only && !c.fam.includes(only)) continue; let l: string;
    try {
      const pat = load(c.text), { net, b, usable } = run(pat); const fl = analyzeFlatness(pat.graph, paramsFor(pat), { rule: 'v0.4.4' } as any).rounds.filter((r: any) => r.class !== 'n/a');
      const w = [...fl].sort((x: any, y: any) => Math.abs(y.e) - Math.abs(x.e))[0] as any;
      l = `| ${c.fam} | ${c.v} | ${c.want} | ${displayed(b)}${usable ? '' : ' (section 7 not used by the app)'} | ${b.message.split(' Not judged')[0].slice(0, 170)} | ${w ? `${w.label} ${w.class} ${(w.e * 100).toFixed(0)} %` : '-'} | ${b.pins.length} pins, needed ${(b.needed * 100).toFixed(0)} % |`;
      svg(net, b, `${c.fam}: ${c.v} (${c.want}) -> ${displayed(b)}`, `${process.env.P2_SVG ?? '/tmp'}/${c.fam}-${c.v}`.replace(/[^\w/.-]+/g, '_') + '.svg');
    } catch (e: any) { l = `| ${c.fam} | ${c.v} | ${c.want} | ERROR ${e.message.slice(0, 200)} | | | |`; }
    console.log(l);
  }
}

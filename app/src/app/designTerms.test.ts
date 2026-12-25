// Every designer in UK terms (F1): its pattern compiles to exactly the stitches of the US one, no US-only word is left in it (its notes
// included), and in US terms it is the very text the designer writes.
import { describe, expect, it } from 'vitest';
import { animal, animalInTerms, planAnimal } from '@/core/animal';
import { inTerms as anyInTerms, planDrawing, SHAPES } from '@/core/anything';
import { BALL_STYLES, inTerms as ballInTerms, planBall } from '@/core/ball';
import { FORM_STYLES, planForm, SHAPES as FORM_SHAPES } from '@/core/form';
import { stripSrc } from '@/core/graph';
import { HAT_STYLES, planHat } from '@/core/hat';
import { mathDesign, planMaths } from '@/core/maths';
import { checkProject, DEFAULT_SPEC, planLayout } from '@/core/motif/layout';
import { designMotif, MOTIF_PRESETS, partialMotif } from '@/core/motif';
import { nameText } from '@/core/name';
import { compilePattern, designInTerms } from '@/core/notation';
import { paramsFile } from '@/core/params';
import { buildPixelExample, PIXEL_EXAMPLES, writePixelPattern } from '@/core/pixel';
import { inTerms as shawlInTerms, planShawl, STYLES } from '@/core/shawl';
import { READY } from '@/core/village';
import { planPiece } from '@/core/village';
import { presetCatalog, type Designer } from './frozen/catalog';
import { runGenerator } from './frozen/generators';
import { designWithProject, patternText, sectionsIn } from '@/features/blanket/withProject';
import { DEMOS } from '@/features/blanket/demos';
import { inTerms as villageInTerms } from '@/features/village/terms';

type T = 'US' | 'UK';
const graph = (text: string) => { const c = compilePattern(text); expect(c.pattern, JSON.stringify(c.diagnostics.slice(0, 3))).toBeDefined(); return JSON.stringify(stripSrc(c.pattern!).graph); };
/** US-only words. ("skipped ch" of a turning chain is the notation's in both.) */
const US_ONLY = /\b(?:(?:fp|bp)?(?:hdc|sc)(?:\d+tog)?|rsc|sk|skip|sl sts?|single crochet|half double crochet)\b/i;
/** The text a designer writes and what its page shows, for one term. */
function same(us: string, uk: string) {
  expect(uk).toMatch(/^terms: UK$/m);
  expect(uk.split('\n').filter((l) => US_ONLY.test(l))).toEqual([]);
  expect(graph(uk)).toBe(graph(us));
}
const both = (us: string, to: (text: string, terms: T) => string = designInTerms) => { expect(to(us, 'US')).toBe(us); same(us, to(us, 'UK')); };

describe('one pattern of every designer', () => {
  const ones: [Designer, number[]][] = [['doily', [0, 30]], ['mandala', [0, 6]], ['snowflake', [0, 5]], ['edging', [0, 9, 30]], ['motif', [0, 4]], ['amigurumi', [0, 2]]];
  for (const [d, at] of ones) it(d, () => { const all = presetCatalog(d); for (const k of at) if (all[k]) both(runGenerator(all[k].call)); });
  it('blankets: in rows, in the round and from squares, and their parts', () => {
    for (const how of ['rect', 'round', 'motif'] as const) {
      const d = designWithProject(DEMOS.filter((x) => x.spec.construction === how).at(-1)!.spec); both(patternText(d));
      expect(sectionsIn(d, 'US')).toBe(d.sections);
      if (d.project) continue;
      const uk = sectionsIn(d, 'UK'), rows = (t: string) => t.split('\n').filter((l) => /^(Rnds?|Rows?|Foundation)\b/.test(l)).length;
      expect(uk.map((s) => rows(s.text))).toEqual(d.sections.map((s) => rows(s.text)));
      expect(uk.filter((s) => US_ONLY.test(s.text))).toEqual([]);
    }
  });
  it('half motifs and motifs laid out as a project', () => {
    const P = paramsFile.sets.find((p) => p.id === paramsFile.default_set)!, d = designMotif(MOTIF_PRESETS[0].spec, P); both(partialMotif(d, 'half', P)!.text);
    const plan = planLayout({ ...DEFAULT_SPEC, region: { kind: 'rect', cols: 2, rows: 2 }, options: {}, kinds: { A: { designs: [{ id: 'one', weight: 1, colorways: [] }], blocks: 'checkerboard' } }, palette: d.colors, border: { enabled: true, rounds: [{ kind: 'sc', color: d.colors[0].key }] } }, [{ ...d, id: 'one' }], P);
    const c = checkProject(plan, { params: P, mode: 'full', noFlatness: true }); expect(c.status).toBe('ok'); both(c.text);
  });
  it('hats', () => { for (const s of HAT_STYLES) both(planHat(s.design).text); });
  it('lace shapes and balls', () => {
    for (const shape of FORM_SHAPES) both(planForm(FORM_STYLES.find((s) => s.design.shape === shape)!.design).text, ballInTerms);
    both(planBall(BALL_STYLES[0].design).text, ballInTerms);
  });
  it('name snowflakes', () => same(nameText('Mossy', { terms: 'US' }), nameText('Mossy', { terms: 'UK' })));
  it('shawls', () => { for (const s of STYLES.slice(0, 3)) both(planShawl(s).text, shawlInTerms); });
  it('animals and drawings', () => {
    for (const s of ['bear', 'octopus', 'dragon'] as const) both(planAnimal(animal(s)).text, animalInTerms);
    for (const s of SHAPES.slice(0, 2)) both(planDrawing(s.line, { title: s.label, sizeCm: 14, yarnId: 'dk-3_4.0mm', colours: [{ name: 'Oat', hex: '#eadfc8' }] } as never).plan.text, anyInTerms);
  });
  it('maths', () => { for (const p of ['mobius', 'coral', 'klein'] as const) both(planMaths(mathDesign(p)).text); });
  it('the tiny village', () => {
    const seen = new Set<string>();
    for (const r of READY) for (const d of r.make().pieces) { if (seen.has(d.what)) continue; seen.add(d.what); if (d.what === 'text' || d.what === 'animal') continue; both(planPiece(d).text, (t, terms) => villageInTerms(d, t, terms)); }
    expect(seen.size).toBeGreaterThan(3);
  });
  it('pixel pictures', () => {
    const P = paramsFile.sets.find((p) => p.id === paramsFile.default_set)!;
    for (const k of [0, 6, 11, 16]) { const g = buildPixelExample(PIXEL_EXAMPLES[k].id)!; same(writePixelPattern(g, { params: P, terms: 'US' }).text, writePixelPattern(g, { params: P, terms: 'UK' }).text); }
  });
});

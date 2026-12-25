import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '@/core/notation';
import { fence, house, planPiece, pond, READY, snowman, tree, villager } from '@/core/village';
import { build, inksOf, keyOf } from './build';
import { CutSheet } from './Booklet';
import { LACE_TREES } from './lace';
import { itemsOf, stitchesOf, yarnOfAll } from './needs';
import { readText, Reading } from './Reading';
import { cleanMine, cleanState, cleanVillage, initialVillage, turnedBy } from './state';
import { inTerms } from './terms';
import { VillagePage } from './VillagePage';
import { scaleWords } from './words';

const FIRST = READY[0].make();
describe('the page', () => {
  it('begins with the ready villages, then shows one with its list', () => {
    const page = (s: ReturnType<typeof initialVillage>) => renderToStaticMarkup(<MemoryRouter><VillagePage state={s} setState={() => {}} /></MemoryRouter>);
    const start = page(initialVillage(FIRST)); for (const r of READY) expect(start).toContain(r.label);
    const html = page({ ...initialVillage(FIRST), view: 'make', begun: true });
    for (const t of ['Tiny village', 'Surprise me', 'Keep this village', 'Evening', 'Falling snow', 'Everything to make', 'Print it as a booklet', 'LED tea light', 'children under 3', 'Berry cottage', 'Snowman']) expect(html).toContain(t);
  });
  it('reads what was stored with care', () => {
    const s = { ...initialVillage(FIRST), view: 'make' as const }; expect(cleanState(JSON.parse(JSON.stringify(s)), initialVillage(FIRST))).toEqual(s);
    expect(cleanVillage({ ...FIRST, stands: [...FIRST.stands, { id: 's1', piece: 1, x: 1e9, z: 'a', turn: 3 }, { id: 'x', piece: 99 }] })!.stands.map((x) => x.id)).toEqual(['s1', 's2', 's3', 's4', 's5', 's6']);
    for (const bad of [null, 3, {}, { v: 1, village: { pieces: [{ what: 'boat' }], stands: [{ id: 's1', piece: 0 }] } }]) expect(cleanState(bad, initialVillage(FIRST))).toEqual(initialVillage(FIRST));
    expect(cleanMine([{ id: 'a', at: 1, village: FIRST }, 7])).toHaveLength(1);
    for (const r of READY) expect(cleanVillage(JSON.parse(JSON.stringify(r.make())))).toEqual(r.make());
    expect(turnedBy(FIRST, 's2', -30).stands[1].turn).toBe(342);
  });
});

describe('what there is to make', () => {
  it('counts every piece, adds up the yarn of all of them by colour', () => {
    const v = { ...FIRST, stands: [...FIRST.stands, { id: 's9', piece: 2, x: 200, z: 0, turn: 0 }] }, made = new Map(v.pieces.filter((d) => d.what !== 'snowman').map((d) => [keyOf(d), build(d)] as const)), items = itemsOf(v, made);
    expect(items.map((i) => i.count)).toEqual([1, 1, 2, 1, 1]);
    const a = items[2].built!, sum = yarnOfAll(items), fir = sum.find((y) => y.name === 'Fir')!, other = items[3].built!;
    expect(fir.meters).toBeCloseTo(2 * a.yarn.find((y) => y.key === 'A')!.meters + other.yarn.find((y) => y.key === 'A')!.meters, 6);
    expect(stitchesOf(items)).toBe(items.reduce((s, i) => s + (i.built?.stitches ?? 0) * i.count, 0));
  });
  it('colours and names are no other stitches', () => { const d = house('cottage', 'cream'); expect(keyOf(house('cottage', 'sky', { title: 'Mine' }))).toBe(keyOf(d)); expect(keyOf(house('cottage', 'sky', { door: 'right' }))).not.toBe(keyOf(d)); });
  it('a snowman, an animal and a lace tree stand up', () => {
    for (const d of [snowman(24), villager('cat', 6), LACE_TREES[2].piece]) { const a = build(d); expect(a.ok, a.ok ? '' : a.message).toBe(true); if (!a.ok) continue; expect(a.built.problems).toEqual([]); expect(a.built.plan.size[2]).toBeGreaterThan(50); expect(a.built.plan.size[2]).toBeLessThan(160);
      let low = Infinity; for (let i = 0; i < a.built.stitches; i++) if (Number.isFinite(a.built.positions[3 * i + 2])) low = Math.min(low, a.built.positions[3 * i + 2]); expect(low).toBeCloseTo(0, 3); }
  });
  it('a pattern that cannot stand says so', () => { const a = build({ what: 'text', title: 'x', text: 'title: x\n\nRow 1: ch 11, sc in 2nd ch from hook and each ch across. (10)', from: '', yarnId: '' }); expect(a.ok).toBe(false); if (!a.ok) expect(a.message).toMatch(/does not say how it stands/); });
  it('UK terms: the same stitches, and no US word left in the notes', () => {
    for (const d of [house('shop', 'pine'), tree('snowy'), pond(), fence(), snowman(30)]) {
      const us = planPiece(d).text, uk = inTerms(d, us, 'UK'), a = compilePattern(us).pattern!, b = compilePattern(uk).pattern!;
      expect(b.graph.nodes.map((n) => [n.type, n.into])).toEqual(a.graph.nodes.map((n) => [n.type, n.into])); expect(uk).not.toMatch(/\b(sc|hdc)\b/); expect(inksOf(uk)).toEqual(inksOf(us));
    }
  });
  it('the text to read has every round, once', () => {
    const t = planPiece(house('church', 'cream')).text, r = readText(t); expect(r.parts.map((p) => p.name)).toEqual(['Walls', 'Back gable', 'Front gable', 'Roof', 'Tower', 'Spire', 'Door', 'Wreath']);
    expect(r.parts.reduce((s, p) => s + p.steps.filter((x) => x.label).length, 0)).toBe(t.split('\n').filter((l) => /^(Rnds?|Rows?|Foundation)\b/.test(l)).length);
    expect(renderToStaticMarkup(<Reading text={t} />)).toContain('Putting it together');
  });
  it('card forms are drawn in millimetres and fit on the sheet', () => { for (const k of ['cottage', 'town', 'church', 'shop'] as const) for (const c of planPiece(house(k)).cut!) expect(renderToStaticMarkup(<CutSheet part={c} title="x" />), `${k} ${c.name} ${c.wide} x ${c.high}`).toContain('data-fits="true"'); });
  it('says when an animal is as tall as a house', () => { const h = [{ title: 'Small', high: 100 }, { title: 'Tall', high: 170 }]; expect(scaleWords('Cat', 60, h)).toBeNull(); expect(scaleWords('Cat', 70, h)).toMatch(/comes up to the roof of Small/); expect(scaleWords('Cat', 100, h)).toMatch(/as tall as the house called Small/); expect(scaleWords('Cat', 200, h)).toMatch(/taller than/); expect(scaleWords('Cat', 200, [])).toBeNull(); });
});

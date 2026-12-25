import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { factsOf, mathDesign, mostOf, NAMES, PIECES, planMaths, type PieceId } from '@/core/maths';
import { compilePattern } from '@/core/notation';
import { MathsPage } from './MathsDesigner';
import { mathsOf } from './InSim';
import { pictured } from './pictures';
import { readMaths, ReadMaths } from './ReadMaths';
import { change, cleanDesign, cleanMaths, initialMaths, pick, savedMaths, sizeWords } from './state';
import { GROUPS, sizeLabel } from './words';
import { keyOf, make, type Answer } from './work';

const words = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');
const show = (piece: PieceId | null, made: Extract<Answer, { ok: true }>['made'] | null) => renderToStaticMarkup(<MemoryRouter><MathsPage state={piece ? pick(initialMaths(), piece) : initialMaths()} commit={() => {}} look={() => {}} shown={{ made, drawn: null, current: !!made, drawing: !made?.shape, share: 0 }} /></MemoryRouter>);
const done = async (piece: PieceId, size = 1) => { const a = await make(mathDesign(piece, { size }), async () => true); if (!a?.ok) throw new Error('not made'); return a.made; };

describe('the page', () => {
  it('starts with every piece once, each with its picture', () => {
    const html = show(null, null); expect(GROUPS.flatMap((g) => g.pieces).sort()).toEqual([...PIECES].sort());
    for (const p of PIECES) { expect(html).toContain(`data-id="${p}"`); expect(words(html)).toContain(NAMES[p].name); } expect(pictured().sort()).toEqual([...PIECES].sort());
  });
  it('the pictures show the pieces as they come', () => { const seen = JSON.parse(readFileSync(new URL('./pictures/shown.json', import.meta.url), 'utf8')); for (const p of PIECES) expect(seen[p]).toBe(keyOf(pick(initialMaths(), p).design)); });
  it('says what one is holding, with its numbers and its pattern', async () => {
    const m = await done('borromean'), t = words(show('borromean', m)); expect(t).toContain('no two of them are linked'); expect(t).toContain('0, 0, 0'); expect(t).toContain('16'); expect(t).toContain('Ring 3'); expect(t).toContain('Try this:'); expect(t).toContain('Checked: rounds count out');
    const k = await done('klein'); expect(words(show('klein', k))).toContain('one: the slit'); expect(words(show('mug', await done('mug')))).toMatch(/Holes one/);
    expect(factsOf(m.plan.design, m.shape!.numbers).find((f) => f.label === 'Linking numbers')!.value).toBe('0, 0, 0');
  });
  it('the written pattern is read whole: every round and every note of every piece', () => {
    for (const p of PIECES) for (const size of [1, mostOf(p)]) { const plan = planMaths(mathDesign(p, { size })), parts = readMaths(plan.text), rounds = plan.text.split('\n').filter((l) => /^(Rnds?|Rows?|Foundation)\b/.test(l)).length, notes = plan.text.split('\n').filter((l) => l.startsWith('# ')).length; expect(parts.flatMap((q) => q.steps).length).toBe(rounds + notes); }
    expect(renderToStaticMarkup(<ReadMaths text={planMaths(mathDesign('seifert')).text} yarns={planMaths(mathDesign('seifert')).yarns} />)).toContain('change to Sunflower');
  });
});
describe('what is kept', () => {
  it('reads a stored state with care', () => {
    expect(cleanMaths(null)).toEqual(initialMaths()); expect(cleanMaths({ v: 1, design: { piece: 'cube' } })).toEqual(initialMaths());
    const s = change(pick(initialMaths(), 'reef'), { seed: 77, size: 3, colours: 'berry' }); expect(cleanMaths(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(cleanDesign({ piece: 'coral', form: 'tree', size: 44, seed: 'x', colours: 'none' })).toMatchObject({ form: 'lettuce', size: 5, seed: 1, colours: 'reef' });
    expect(savedMaths({ generator: 'maths', input: { design: s.design, terms: 'UK' } }, initialMaths())).toMatchObject({ view: 'make', terms: 'UK', design: { piece: 'reef', seed: 77 } }); expect(savedMaths({ generator: 'ball', input: {} }, s)).toBeNull();
    expect(pick(s, 'klein').design).toMatchObject({ piece: 'klein', colours: 'berry' });
  });
  it('every size has a word, and sizes read well', () => { for (const p of PIECES) for (let size = 1; size <= mostOf(p); size++) expect(sizeLabel(mathDesign(p, { size }))).toMatch(/\w/); expect(sizeWords([107, 95.4, 42], 'cm')).toBe('11 × 9.5 × 4.2 cm'); });
  it('a saved pattern is known again in the 3D view by its stitches, a changed one is not', () => {
    const text = planMaths(mathDesign('mobius')).text, p = compilePattern(text).pattern!; expect(mathsOf(p)).toMatchObject({ piece: 'mobius', size: 2 });
    expect(mathsOf(compilePattern(text.replace('ch 65', 'ch 64').replace(/\(130\)/g, '(128)')).pattern!)).toBeNull(); expect(mathsOf(compilePattern('Rnd 1: mr, 6 sc in ring.').pattern!)).toBeNull();
  });
});

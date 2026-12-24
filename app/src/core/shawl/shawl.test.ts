/** The lace shawls: every design's text makes the stitches it was planned with, borders fit, sizes and yarn follow what is asked for. */
import { beforeAll, describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { rowFit } from '../sim/shawl';
import { BORDERS, draftShawl, fits, FORMS, IDEAS, inTerms, planShawl, SHAPES, ShawlError, STYLES, tryOut, verdictWords, widthOf, type ShawlDesign, type ShawlPlan } from './index';
import { foldRows, runs, type RowText } from './rows';

const plain: ShawlDesign = { title: 'Test', shape: 'triangle', idea: 'clusters', form: 0, border: 'shells', yarn: 'worsted', size: 'small', colors: [{ name: 'Ink', hex: '#334455' }] };
const nodes = (text: string) => compilePattern(text).pattern!.graph.nodes.map((n) => [n.type, n.round, n.into, n.color ?? null]);

describe('the premade designs', () => {
  const plans = new Map<string, ShawlPlan>();
  beforeAll(() => { for (const d of STYLES) plans.set(d.id!, planShawl(d)); }, 120_000);
  it('are twelve, each with its own name, in all three shapes and all four borders', () => {
    expect(STYLES).toHaveLength(12);
    expect(new Set(STYLES.map((d) => d.title)).size).toBe(12);
    expect(new Set(STYLES.map((d) => d.id)).size).toBe(12);
    expect(new Set(STYLES.map((d) => d.shape)).size).toBe(SHAPES.length);
    expect(new Set(STYLES.map((d) => d.border)).size).toBe(BORDERS.length);
  });
  for (const d of STYLES) it(`${d.title}: no warning, a count after every row, as wide as asked for, a pin for every point`, () => {
    const p = plans.get(d.id!)!, c = compilePattern(p.text);
    expect(c.diagnostics.filter((x) => x.severity !== 'info')).toEqual([]);
    const rows = p.text.split('\n').filter((l) => /^Rows? \d/.test(l));
    for (const l of rows) expect(l).toMatch(/\. \(\d+\)$/);
    // the rows told one by one and in repeats come to every row once
    let next = 1;
    for (const l of rows) { const m = /^Rows? (\d+)(?:-(\d+))?/.exec(l)!; expect(Number(m[1])).toBe(next); next = Number(m[2] ?? m[1]) + 1; }
    expect(next).toBe(p.rows + 1);
    expect(p.layout.kind).toBe(d.shape);
    expect(Math.abs(p.size.span / widthOf(d) - 1)).toBeLessThan(0.1);
    expect(p.pins.pointed).toBe(true);
    // … the two beside a spine too: as many pins as picots, or fans, and the tips (and the spine's end, where no point stands)
    const g = p.pattern.graph, last = g.rounds[g.rounds.length - 1], in5 = new Map<number, number>();
    for (let i = last.first; i <= last.last; i++) for (const a of g.nodes[i].into) if ('space' in a) in5.set(a.space, (in5.get(a.space) ?? 0) + 1);
    const points = d.border === 'open fans' ? [...in5.values()].filter((n) => n >= 5).length : g.nodes.filter((n) => n.type === 'picot').length;
    expect(p.pins.points - 2).toBe(points + (d.shape === 'triangle' && points % 2 === 0 ? 1 : 0));
    // the rows fit their places in the shape
    expect(Math.min(...rowFit(p.layout))).toBeGreaterThan(0.84);
    expect(Math.max(...rowFit(p.layout))).toBeLessThan(1.16);
  });
  it('are the same stitches in UK terms, and the notes are in UK terms too', () => {
    for (const p of plans.values()) {
      const uk = inTerms(p.text, 'UK');
      expect(uk).toContain('terms: UK');
      expect(nodes(uk)).toEqual(nodes(p.text));
      expect(uk).not.toMatch(/\bdc2tog\b|\bsc\b/);
    }
  }, 60_000);
});

describe('the first rows of a triangle, counted by hand', () => {
  it('8, 14, 20: two groups and two edge stitches, then two groups more in every row', () => {
    const p = planShawl(plain), counts = p.pattern.graph.rounds.map((r) => r.stitchCount);
    // Row 1: the turning chain, 3 + 3 trebles, the last treble; from there each wing gains one group of three
    expect(counts.slice(0, 5)).toEqual([8, 14, 20, 26, 32]);
    expect(p.text).toContain('Row 1 (A): mr, ch 5 (counts as tr, ch 1), (3 dc, ch 2, 3 dc) in ring, ch 1, tr in ring. (8)');
    expect(p.text).toMatch(/Rows 4-\d+: repeat Row 3\. \(\d+\)/);
  });
});

describe('the increases of a crescent', () => {
  it('stand the same number of spaces apart all along a row, so that it is told in one repeat', () => {
    for (const d of STYLES.filter((x) => x.shape === 'crescent')) {
      const f = draftShawl(d, 34), g = f.pattern.graph;
      let rows = 0;
      for (let r = 1; r < g.rounds.length - f.borderRows; r++) {
        const into = new Map<number, number>();
        for (let i = g.rounds[r].first; i <= g.rounds[r].last; i++) for (const a of g.nodes[i].into) if ('space' in a) into.set(a.space, (into.get(a.space) ?? 0) + 1);
        const c = [...into.values()], one = Math.min(...c);
        // (rows of figures have none but at the wing)
        if (one === 1 && c.includes(3)) continue;
        const at = c.map((n, k) => (n === 2 * one ? k : -1)).filter((k) => k > 0), gaps = at.slice(1).map((k, i) => k - at[i]);
        if (gaps.length) { rows++; expect(new Set(gaps).size, `${d.title}, row ${r + 1}: ${gaps}`).toBe(1); }
      }
      expect(rows).toBeGreaterThan(4);
    }
  }, 60_000);
});

describe('every idea in every shape it has, with every border', () => {
  for (const shape of SHAPES) for (const idea of IDEAS) for (let form = 0; form < (FORMS[idea][shape] ?? 0); form++) it(`${idea} ${form} ${shape}`, () => {
    for (const border of BORDERS) {
      const f = draftShawl({ ...plain, shape, idea, form, border }, 13);
      expect(f.layout.kind).toBe(shape);
      expect(f.pins.pointed).toBe(true);
      // no stitch of the row below forgotten, no space either, but where the border passes one over
      const g = f.pattern.graph, last = g.rounds.length - f.borderRows - 1, used = new Set(g.nodes.flatMap((n) => n.into.map((a) => ('space' in a ? a.space : -1)))), left = g.spaces.filter((s) => s.kind === 'chsp' && s.round < last && !used.has(s.id));
      // (rows between straight edges pass over the space at either end; round a pineapple the chains beside it are passed over)
      if (shape !== 'half circle') expect(left).toEqual([]);
      const picots = g.nodes.filter((n) => n.type === 'picot').length;
      if (border !== 'open fans') expect(f.pins.points - 2 - picots).toBe(shape === 'triangle' && border === 'picot loops' ? (picots % 2 ? 0 : 1) : 0);
    }
  }, 60_000);
  it('says so where there is none', () => {
    expect(() => planShawl({ ...plain, idea: 'pineapples' })).toThrow(ShawlError);
    expect(() => planShawl({ ...plain, idea: 'leaves', shape: 'crescent' })).toThrow(/no leaves crescent/);
    expect(() => planShawl({ ...plain, cm: 20 })).toThrow(/70 to 200 cm/);
  });
  it('borders fit only the numbers they say', () => {
    for (const b of BORDERS) for (const wing of [true, false]) { const ok = Array.from({ length: 40 }, (_, k) => k + 4).filter((n) => fits(b, n, wing)); expect(ok.length).toBeGreaterThan(8); }
    expect(fits('shells', 12, true)).toBe(false);
    expect(fits('leaf points', 14, true)).toBe(true);
    expect(fits('leaf points', 13, false)).toBe(true);
    expect(fits('leaf points', 14, false)).toBe(false);
  });
});

describe('sizes and yarn', () => {
  it('a larger shawl has more rows and takes more yarn; a finer yarn more rows and less weight', () => {
    const small = planShawl(plain), large = planShawl({ ...plain, size: 'large' }), fine = planShawl({ ...plain, yarn: 'fingering' });
    expect(large.rows).toBeGreaterThan(small.rows + 10);
    // (the length of the yarn grows as the area)
    expect(large.yarn.total.meters / small.yarn.total.meters).toBeGreaterThan(0.8 * (large.size.span / small.size.span) ** 2);
    expect(fine.rows).toBeGreaterThan(small.rows);
    expect(Math.abs(fine.size.span - small.size.span)).toBeLessThan(10);
    expect(fine.yarn.total.grams!).toBeLessThan(small.yarn.total.grams!);
  }, 60_000);
  it('a triangle is half as deep as it is wide, a half circle as well; a crescent far less, its tips raised', () => {
    const [t, h, c] = SHAPES.map((shape) => planShawl({ ...plain, shape }).size);
    expect(t.depth / t.span).toBeGreaterThan(0.48); expect(t.depth / t.span).toBeLessThan(0.54);
    expect(h.depth / h.span).toBeGreaterThan(0.48); expect(h.depth / h.span).toBeLessThan(0.53);
    expect(c.depth / c.span).toBeLessThan(0.38);
    expect([t.rise, h.rise, t.neck, h.neck]).toEqual([0, 0, 0, 0]);
    // every crescent bends about alike, however its increases fall (small ones with figures by leaps: seven to nineteen per cent)
    for (const idea of ['net', 'clusters', 'bands', 'diamonds'] as const) { const { rise, span, neck } = planShawl({ ...plain, shape: 'crescent', idea }).size; expect(rise / span).toBeGreaterThan(0.06); expect(rise / span).toBeLessThan(0.21); expect(neck).toBeGreaterThan(0); expect(neck).toBeLessThan(5); }
  }, 60_000);
  it('unpinned it is smaller, lace more so than cloth', () => {
    const cloth = planShawl(plain), lace = planShawl({ ...plain, idea: 'net' });
    expect(cloth.loose.span).toBeLessThan(cloth.size.span);
    expect(lace.loose.span / lace.size.span).toBeLessThan(cloth.loose.span / cloth.size.span);
  });
  it('a width of one\'s own', () => { for (const cm of [80, 140]) expect(Math.abs(planShawl({ ...plain, cm }).size.span - cm)).toBeLessThan(6); }, 60_000);
});

describe('pinned out', () => {
  for (const shape of SHAPES) it(`a small ${shape} lies flat, about as large as planned, and says so`, () => {
    const p = planShawl({ ...plain, shape, idea: 'bands', cm: 75 }), { plan, blocked } = tryOut(p);
    expect(['blocks flat', 'firm pinning']).toContain(blocked.verdict);
    expect(Math.abs(plan.size.span / p.size.span - 1)).toBeLessThan(0.12);
    expect(plan.verdict!.words).toMatch(new RegExp(`pinned (firmly )?to ${Math.round(plan.size.span)} cm`));
    expect(plan.text).toContain(`about ${Math.round(plan.size.span)} cm from tip to tip`);
    expect(nodes(plan.text)).toEqual(nodes(p.text));
  }, 120_000);
  it('the words name the row that pulls or ruffles', () => {
    const rows = [{ label: 'Row 1' }, { label: 'Row 2' }], size = { span: 150.4, depth: 75, rise: 0, neck: 0 }, b = (x: object) => ({ verdict: 'blocks flat', reason: '', needed: 0, neededRound: -1, ...x }) as unknown as Parameters<typeof verdictWords>[0];
    expect(verdictWords(b({}), size, rows)).toBe('Lies flat when it is pinned to 150 cm.');
    expect(verdictWords(b({ verdict: 'firm pinning', needed: 0.12, neededRound: 1 }), size, rows)).toBe('Lies flat when it is pinned firmly to 150 cm: Row 2 has to stretch about 12 %.');
    expect(verdictWords(b({ verdict: 'will not block flat', reason: 'ruffle', needed: 0.4, neededRound: 1 }), size, rows)).toMatch(/Row 2 is too full and would ruffle/);
    expect(verdictWords(b({ verdict: 'will not block flat', reason: 'cup', needed: 0.4, neededRound: 0 }), size, rows)).toMatch(/Row 1 is too tight/);
  });
});

describe('telling rows in few words', () => {
  const row = (text: string, color?: string): RowText => ({ text: text.padEnd(70, '~'), ...(color ? { color } : {}) });
  it('repeats of a block, of one row, and of a row in another colour', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((x) => row(x));
    expect(foldRows([c, a, b, a, b, a, b, a]).slice(3)).toEqual(['Rows 4-7: repeat Rows 2-3 2 times.', 'Row 8: repeat Row 2.']);
    expect(foldRows([c, a, a, a]).slice(2)).toEqual(['Rows 3-4: repeat Row 2.']);
    expect(foldRows([row('c', 'A'), row('a', 'A'), row('a', 'B'), row('a', 'B')]).slice(2)).toEqual(['Rows 3-4 (B): repeat Row 2.']);
  });
  it('steps along a row: a lone one stays, more become a repeat', () => {
    expect([runs(['x', 'y'], true)].flat().join(', ')).toBe('x, y');
    expect([runs(['x', 'x', 'x', 'y'], true)].flat().join(', ')).toBe('*x* x3, y');
  });
});

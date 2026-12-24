/** What the page of the designer needs of the core: plain data, the quick drawing, widths, names, the nearest that lies flat. */
import { describe, expect, it } from 'vitest';
import { chartVerdict, layoutChart } from '../chart';
import { colorOf } from '../graph';
import { buildSteps } from '../counter/steps';
import { roundEnd, seatAt, turnsOver } from '../along';
import { besides, drawShawl, FORMS, IDEAS, liesFlat, MOST_COLORS, nearestShawl, paramsOf, planShawl, randomOf, settled, shawlName, shawlSteps, shawlWord, sheetOf, sketchOf, sketchSvg, STYLES, tryOut, widthOf, type ShawlDesign, type ShawlPlan } from './index';

const plans = new Map<string, ShawlPlan>(), plan = (id: string) => plans.get(id) ?? plans.set(id, planShawl(STYLES.find((s) => s.id === id)!)).get(id)!;
const small: ShawlDesign = { title: 'Test', shape: 'triangle', idea: 'clusters', form: 0, border: 'shells', yarn: 'worsted', size: 'small', cm: 80, colors: [{ name: 'Ink', hex: '#34435e' }] };

describe('what goes from the worker to the page', () => {
  it('is plain data, and nothing of the solver', () => { const s = sheetOf(planShawl(small)); expect(structuredClone(s)).toEqual(s); expect(JSON.stringify(s).length).toBeLessThan(120_000); expect(Object.keys(s)).not.toContain('pattern'); });
  it('after the trial: the size the trial found, in the numbers and in the words alike', () => {
    const p = planShawl(small), q = settled(p, { verdict: 'firm pinning', reason: '', needed: 0.11, neededRound: 4, shownS: 1.1 });
    expect(q.size.span).toBeCloseTo(1.1 * p.drawn.span, 9); expect(q.size.depth).toBeCloseTo(1.1 * p.drawn.depth, 9); expect(q.text).toContain(`about ${Math.round(q.size.span)} cm from tip to tip`); expect(q.verdict!.words).toBe(`Lies flat when it is pinned firmly to ${Math.round(q.size.span)} cm: Row 5 has to stretch about 11 %.`);
    // the rows are the same, word for word
    const rows = (t: string) => t.split('\n').filter((l) => /^Row/.test(l)); expect(rows(q.text)).toEqual(rows(p.text));
  });
});

describe('the width asked for is the width it is pinned out to', () => {
  it('the guess before the trial is within 3 % of what the trial finds', () => { for (const d of [small, { ...small, shape: 'half circle', idea: 'bands' }, { ...small, shape: 'crescent', border: 'leaf points', cm: 120 }] as ShawlDesign[]) { const p = planShawl(d), { plan: q } = tryOut(p); expect(Math.abs(p.size.span / q.size.span - 1), d.shape).toBeLessThan(0.03); } }, 120_000);
  it('the widths offered are widths it can be made in, each a step wider', () => {
    for (const d of [{ ...small, border: 'leaf points' }, { ...small, shape: 'half circle', idea: 'pineapples' }] as ShawlDesign[]) {
      const all = shawlSteps(d); expect(all.length).toBeGreaterThan(8); for (let k = 1; k < all.length; k++) expect(all[k]).toBeGreaterThan(all[k - 1] + 1.4);
      for (const cm of [all[1], all[4], all[all.length - 2]]) expect(Math.abs(planShawl({ ...d, cm }).size.span - cm), `${d.shape} ${cm}`).toBeLessThan(0.015 * cm);
    }
    // (a triangle to the millimetre: also one that gives a lot, whose width is not that of its drawing)
    const net = { ...small, idea: 'net' } as ShawlDesign, all = shawlSteps(net); for (const cm of [all[2], all[7]]) { const p = planShawl({ ...net, cm }); expect(Math.abs(p.size.span - cm)).toBeLessThan(0.1); expect(p.size.span / p.drawn.span).toBeGreaterThan(1.1); }
    // (a crescent can be bent for nearly every width)
    const c = { ...small, shape: 'crescent' } as ShawlDesign; for (const cm of [90, 125, 160]) { expect(shawlSteps(c)).toContain(cm); expect(Math.abs(planShawl({ ...c, cm }).size.span - cm)).toBeLessThan(0.07 * cm); }
  }, 60_000);
});

describe('the quick drawing', () => {
  it('has a line up for every stitch and a way along for every node, in its own colour, inside its frame', () => {
    const p = plan('low-tide'), g = p.pattern.graph, s = sketchOf(p, paramsOf(p.design).stitches.sc.width), count = (t: string, c: string) => t.split(c).length - 1;
    expect(s.inks.map((i) => i.mark).sort()).toEqual(['A', 'B']);
    for (const ink of s.inks) { const own = g.nodes.filter((n) => p.layout.has[n.id] && (colorOf(g, n.id) ?? 'A') === ink.mark), up = own.filter((n) => n.type !== 'ch' && n.type !== 'picot' && n.into.length); expect(count(ink.up, 'M') + count(ink.thick, 'M'), ink.mark).toBe(up.length); expect(count(ink.along, 'M') + count(ink.along, 'l')).toBe(own.length); }
    const [x, y, w, h] = s.box, pts = s.inks.flatMap((i) => [...i.up.matchAll(/M(-?\d+) (-?\d+)/g)].map((m) => [+m[1], +m[2]])); for (const [a, b] of pts) { expect(a).toBeGreaterThan(x); expect(a).toBeLessThan(x + w); expect(b).toBeGreaterThan(y); expect(b).toBeLessThan(y + h); }
    // as wide for its height as the shawl
    expect(w / h).toBeCloseTo(p.size.span / p.size.depth, 0);
  });
  it('clusters are drawn thick, and another colour changes nothing but the colour', () => {
    const p = plan('bramble'), s = sketchOf(p, 5), a = sketchSvg(s, { A: '#112233' }), b = sketchSvg(s, { A: '#aabbcc' }); expect(s.inks[0].thick.split('M').length - 1).toBe(p.pattern.graph.nodes.filter((n) => n.tag === 'cluster').length); expect(s.inks[0].thick).not.toBe('');
    expect(a).not.toBe(b); expect(a.replaceAll('#112233', '#aabbcc')).toBe(b); expect(a).not.toMatch(/NaN|undefined/);
  });
});

describe('"Surprise me"', () => {
  it('a word from the number, then what it looks like; 32 numbers in a row have 32 words', () => {
    expect(shawlName(1, { idea: 'diamonds', shape: 'crescent' })).toMatch(/^[A-Z][a-z]+ diamond crescent$/); expect(new Set(Array.from({ length: 32 }, (_, k) => shawlWord(k + 100))).size).toBe(32);
    for (let s = 0; s < 40; s++) { const d = drawShawl(randomOf(s), s); expect(d.title).toBe(shawlName(s, d)); }
  });
  it('two colours that are kept are stripes, or a shawl and its border; a third only where there are three', () => {
    const colors = ['#112233', '#445566', '#778899'].map((hex, k) => ({ name: `c${k}`, hex })), seen = new Set<string>();
    for (let s = 0; s < 60; s++) { const d = drawShawl(randomOf(s), s, { colors }); seen.add(d.idea); expect(d.colors).toEqual(colors.slice(0, MOST_COLORS[d.idea])); } expect(seen.size).toBe(IDEAS.length);
  });
  it('every filling can have a border in a colour of its own, begun with the border', () => { for (const id of ['bramble', 'thin-moon']) { const p = planShawl({ ...STYLES.find((s) => s.id === id)!, cm: 80, colors: [{ name: 'One', hex: '#112233' }, { name: 'Two', hex: '#445566' }] }), rows = p.text.split('\n').filter((l) => /^Rows? /.test(l)), b = rows.findIndex((l) => /\(B\)/.test(l)); expect(b).toBeGreaterThan(5); expect(rows.length - b).toBeLessThanOrEqual(p.borderRows); expect(p.yarn.byColor!.B.meters).toBeGreaterThan(5); } });
});

describe('the nearest that lies flat', () => {
  it('beside a design: other widths and borders, each one change or two, none of them the same', () => {
    for (const d of STYLES) { const all = besides(d); expect(all.length).toBeGreaterThan(8); expect(new Set(all.map((x) => JSON.stringify(x))).size).toBe(all.length); for (const x of all) { expect(x.shape).toBe(d.shape); expect(x.idea).toBe(d.idea); expect(x.form).toBeLessThan(FORMS[x.idea][x.shape]!); expect(Math.abs(widthOf(x) / widthOf(d) - 1)).toBeLessThan(0.2); expect([x.cm, x.border, x.form]).not.toEqual([d.cm, d.border, d.form]); } }
  });
  it('is one that has been tried, near the one asked for; none when there is no time', () => { const p = nearestShawl(small)!; expect(liesFlat(p)).toBe(true); expect(Math.abs(p.size.span - 80)).toBeLessThan(12); expect(nearestShawl(small, -1)).toBeNull(); }, 120_000);
});

describe('opened elsewhere in the app', () => {
  it('the chart is a faithful one for every design: each stitch in its place, on what it is worked into', () => { for (const d of STYLES) { const p = plan(d.id!), v = chartVerdict(layoutChart(p.pattern.graph, paramsOf(d)), p.pattern.graph); expect(v.faults, d.title).toEqual([]); expect(v.unusable).toEqual([]); } }, 60_000);
  it('…and one whose rows would grow towards the start is not', () => { const p = planShawl(small), L = layoutChart(p.pattern.graph, paramsOf(small)); for (const n of L.nodes) if (n.kind === 'stitch' && n.legs.length === 1) { const q = n.legs[0]; n.legs = [{ x: n.x, y: n.y }]; n.x = q.x; n.y = q.y; } expect(chartVerdict(L, p.pattern.graph).faithful).toBe(false); });
  it('crochet along: the stitches stand up from the row below, the next one lies where the hand goes, every row turns the work', () => {
    for (const id of ['bramble', 'pineapple-moon', 'night-train']) {
      const p = plan(id), g = p.pattern.graph, L = layoutChart(g, paramsOf(p.design)), S = buildSteps(p.pattern).steps; let up = 0, on = 0, of = 0;
      for (let k = 0; k + 1 < S.length; k++) {
        if (S[k + 1].round !== S[k].round) continue;
        const a = seatAt(L, g, S[k], 'right'), b = seatAt(L, g, S[k + 1], 'right'), dx = ((b.x - a.x) * -a.uy + (b.y - a.y) * a.ux) * (a.over ? -1 : 1); if (Math.abs(dx) < 0.25) continue; of++; if (dx < 0) on++;
        // away from where the shawl begins
        if (a.x * a.ux + a.y * a.uy > 0) up++;
      }
      expect(of, id).toBeGreaterThan(300); expect(on / of, `${id}: on to the left`).toBeGreaterThan(0.96); expect(up / of, `${id}: up is away from the start`).toBeGreaterThan(0.99);
      const over = g.rounds.map((R) => turnsOver(L, g, R.index, 'right')); for (let r = 1; r < over.length; r++) expect(over[r], `${id} row ${r + 1}`).toBe(!over[r - 1]);
      expect(roundEnd(p.pattern, 3, 'US')!.todo.map((t) => t.kind)).toContain('turn');
    }
  }, 60_000);
});

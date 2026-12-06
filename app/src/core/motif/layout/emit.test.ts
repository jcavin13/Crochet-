/**
 * The planner's project as real notation (emit.ts) and compiled (compiled.ts): every tiling ×
 * join methods × sizes compiles with zero errors (or the documented fallback in words); the sides
 * the planner says meet are the sides the text joins, and they face each other once placed; join
 * counts follow the rule; colourways land on the right pieces; yarn per colour agrees with the
 * planner's; the border lies flat; patch-scaled totals equal the whole compile; determinism.
 */
import { describe, expect, it } from 'vitest';
import { blanketParams } from '../../blanket';
import { compilePattern } from '../../notation';
import { jaygCount, piecesOf, seamCount, sidesOf } from '../../project';
import { designMotif } from '../design';
import { fillerFor, partialMotif } from '../family';
import { MOTIF_PRESETS } from '../presets';
import { SIDES_OF, type MotifDesign } from '../types';
import {
  DEFAULT_SPEC, METHOD_MAP, TILINGS, checkBadge, checkProject, coreNormal, emitProject, generateColorways, measurePatch, migrateSpec, planLayout,
  polyNormal, sampleMotifs, touchPoint, type JoinMethodId, type LayoutPlan, type LayoutSpec, type TilingId,
} from '.';

const P = blanketParams('worsted-4_5.0mm');
const samples = sampleMotifs();
const ids: Record<string, string> = { square: 'sample:granny', hexagon: 'sample:hexagon', triangle: 'sample:triangle', octagon: 'sample:octagon', circle: 'sample:circle' };

const kinds = (tiling: TilingId, main?: string): LayoutSpec['kinds'] => {
  const t = TILINGS.find((x) => x.id === tiling)!;
  const out: LayoutSpec['kinds'] = {};
  for (const k of t.kinds) {
    let id = main && k.role === 'main' ? main : ids[k.shape === 'any' ? 'square' : k.shape];
    if (tiling === 'oct-square' && k.id === 'S') id = 'sample:small-square';
    if ((tiling === 'trihex' || tiling === 'rhombitrihex') && k.id === 'T') id = 'sample:triangle-small';
    if (tiling === 'rhombitrihex' && k.id === 'S') id = 'sample:square-hex';
    out[k.id] = { designs: [{ id, weight: 1, colorways: [] }], blocks: 'checkerboard' };
  }
  return out;
};
const specOf = (tiling: TilingId, cols: number, rows: number, method: JoinMethodId, extra: Partial<LayoutSpec> = {}): LayoutSpec => ({
  ...DEFAULT_SPEC, tiling, region: { kind: 'rect', cols, rows }, kinds: kinds(tiling), join: { method, color: 'E' }, ...extra,
});
const planOf = (spec: LayoutSpec, designs: MotifDesign[] = samples) => planLayout(spec, designs, P);
const errorsOf = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity === 'error');

const TILES: [TilingId, number, number, Partial<LayoutSpec>?][] = [
  ['square-grid', 3, 3], ['square-grid', 2, 1], ['square-diamond', 2, 2], ['square-brick', 3, 2], ['hex-pointy', 3, 3], ['hex-flat', 3, 2],
  ['hex-pointy', 2, 1, { region: { kind: 'hex', n: 2 } }], ['triangle-grid', 3, 2], ['oct-square', 2, 2, { options: { straighten: false } }], ['trihex', 2, 2], ['rhombitrihex', 2, 2],
  ['circle-square', 3, 2], ['circle-hex', 3, 2], ['strip', 4, 1], ['ring', 5, 1], ['bunting', 4, 1], ['rows', 3, 3],
];
const METHODS: JoinMethodId[] = ['jayg', 'sc-ridge', 'whip-blo', 'mattress', 'slst', 'braid', 'none'];

/** Every contact the planner joins, accounted for: compiled once or in words once. */
function accounted(plan: LayoutPlan, e: ReturnType<typeof emitProject>) {
  const joinable = plan.tiling.id === 'bunting' || plan.spec.join.method === 'none' ? [] : plan.contacts.filter((c) => !plan.slots[c.a].off && !plan.slots[c.b].off);
  const seen = e.joins.map((j) => j.contact).sort((a, b) => a - b);
  expect(new Set(seen).size).toBe(seen.length);
  expect(seen.length).toBe(joinable.length);
}

describe('emitProject: every tiling × join method compiles (or falls back in words, explained)', () => {
  for (const [tiling, c, r, extra] of TILES) for (const method of METHODS) {
    it(`${tiling} ${c}×${r} · ${method}`, () => {
      const plan = planOf(specOf(tiling, c, r, method, extra));
      const e = emitProject(plan);
      const errs = errorsOf(e.text);
      // a mismatch would be a compile error, never a silent join (seams take one point per corner,
      // so stitch corners and chain-space corners meet: the 3.6.3.6 and 3.4.6.4 tilings compile)
      if (errs.length) {
        expect(errs.every((d) => d.code === 'E_JOIN_MISMATCH')).toBe(true);
        expect(plan.kinds.length).toBeGreaterThan(1);
        const eased = errorsOf(emitProject(plan, { easing: true }).text);
        expect(eased.every((d) => d.code === 'E_JOIN_MISMATCH')).toBe(true);
        return;
      }
      accounted(plan, e);
      const words = e.joins.filter((j) => j.kind === 'words');
      for (const w of words) expect(w.why).toBeTruthy();
      if (!METHOD_MAP[method].method && tiling !== 'bunting' && method !== 'none') expect(words.length).toBe(e.joins.length);
      // the compiled pieces carry exactly the emitted joins
      const p = compilePattern(e.text).pattern!;
      const ps = piecesOf(p.graph);
      const byName = new Map(ps.map((x) => [x.name, x]));
      for (const j of e.joins.filter((x) => x.kind !== 'words')) {
        const A = byName.get(e.names[j.a]!)!, B = byName.get(e.names[j.b]!)!;
        const pj = ps.flatMap((x) => x.joins ?? []).find((x) => (x.piece === A.id && x.to === B.id) || (x.piece === B.id && x.to === A.id));
        expect(pj, `${A.name}–${B.name}`).toBeTruthy();
        if (j.kind === 'point') expect([pj!.point, pj!.toPoint]).toEqual(pj!.piece === A.id ? [j.sideA, j.sideB] : [j.sideB, j.sideA]);
        else expect(pj!.piece === A.id ? [pj!.side, pj!.toSide] : [pj!.toSide, pj!.side]).toEqual([j.sideA, j.sideB]);
      }
    });
  }
});

describe('half and quarter motifs compile for real (no fallback in words)', () => {
  const pre = (id: string) => ({ ...designMotif(MOTIF_PRESETS.find((p) => p.id === id)!.spec, P), id } as MotifDesign);
  const part = (d: MotifDesign, k: 'half' | 'quarter', id: string) => ({ ...partialMotif(d, k, P)!, id, part: k, parentTitle: d.id } as MotifDesign);
  const gr = pre('classic-granny'), oc = pre('octagon'), hx = pre('granny-hexagon');
  const sq = { ...fillerFor(oc, P)!, id: 'oc-sq' } as MotifDesign;
  const cases: [TilingId, MotifDesign[], Record<string, string>][] = [
    ['square-diamond', [gr, part(gr, 'half', 'gr-half'), part(gr, 'quarter', 'gr-quarter')], { A: 'classic-granny', 'A/half': 'gr-half', 'A/quarter': 'gr-quarter' }],
    ['oct-square', [oc, sq, part(sq, 'half', 'sq-half'), part(sq, 'quarter', 'sq-quarter')], { O: 'octagon', S: 'oc-sq', 'S/half': 'sq-half', 'S/quarter': 'sq-quarter' }],
    ['hex-pointy', [hx, part(hx, 'half', 'hx-half')], { A: 'granny-hexagon', 'A/half': 'hx-half' }],
  ];
  for (const [tiling, designs, kindIds] of cases) for (const method of ['jayg', 'sc-ridge', 'whip-blo'] as const) {
    it(`${tiling} straightened · ${method}`, () => {
      const spec: LayoutSpec = { ...DEFAULT_SPEC, tiling, region: { kind: 'rect', cols: 3, rows: 3 }, options: { straighten: true }, join: { method, color: 'E' }, kinds: Object.fromEntries(Object.entries(kindIds).map(([k, id]) => [k, { designs: [{ id, weight: 1, colorways: [] }], blocks: 'checkerboard' as const }])) };
      const plan = planOf(spec, [...designs, ...samples]);
      expect(plan.slots.some((x) => !x.off && x.part !== 'full')).toBe(true);
      const e = emitProject(plan);
      expect(e.fallbacks).toEqual([]);
      expect(errorsOf(e.text)).toEqual([]);
      accounted(plan, e);
      // a part motif joins as you go along its full sides; only its cut edges take seams
      if (method === 'jayg') for (const j of e.joins.filter((x) => x.kind === 'seam')) {
        const cut = (slot: number, side: number) => plan.slots[slot].part === 'quarter' ? side !== 1 : plan.slots[slot].part === 'half' && side === e.maps[slot]!.n;
        expect(cut(j.a, j.sideA) || cut(j.b, j.sideB)).toBe(true);
      }
    });
  }
});

describe('side numbering and placement: the sides that meet face each other once placed', () => {
  for (const [tiling, c, r, extra] of TILES) {
    it(tiling + (extra?.region ? ' (hexagon region)' : ''), () => {
      const plan = planOf(specOf(tiling, c, r, 'jayg', extra));
      const e = emitProject(plan);
      const p = compilePattern(e.text).pattern;
      const placeOf = new Map(piecesOf(p!.graph).map((x) => [x.name, x.place]));
      for (const s of e.order) {
        const sl = plan.slots[s];
        const pl = placeOf.get(e.names[s]!)!;
        expect(pl.x).toBeCloseTo(sl.x, 0); expect(pl.y).toBeCloseTo(sl.y, 0);
        const m = e.maps[s]!;
        if (m.kind === 'circle') continue;
        // every poly side ↔ core side, by the place convention (side 1 down at rot 0, counter-clockwise)
        for (let k = 0; k < sl.poly.length; k++) {
          const j = m.core(k);
          expect(m.poly(j)).toBe(k);
          const want = polyNormal(sl, k);
          const got = coreNormal(SIDES_OF[sl.shape], j, pl.rot, m.cw);
          if (m.kind === 'half' && (sl.part === 'quarter' ? j > 1 : j === m.n)) continue; // cut edges are not sides of the whole n-gon
          expect(Math.abs(((got - want + 540) % 360) - 180)).toBeLessThan(0.6);
        }
      }
      for (const j of e.joins) {
        if (j.kind === 'words') continue;
        const A = plan.slots[j.a], B = plan.slots[j.b];
        if (j.kind === 'point') {
          const th = Math.atan2(B.cy - A.cy, B.cx - A.cx) * 180 / Math.PI;
          expect(touchPoint(th)).toBe(j.sideA);
          expect(touchPoint(th + 180)).toBe(j.sideB);
          continue;
        }
        const ka = e.maps[j.a]!.poly(j.sideA), kb = e.maps[j.b]!.poly(j.sideB);
        const na0 = polyNormal(A, ka), nb0 = polyNormal(B, kb);
        expect(Math.abs(((na0 - nb0 + 360) % 360) - 180)).toBeLessThan(0.6);
        if (plan.contacts[j.contact].type === 'wrap') continue; // a ring is drawn opened out
        const mid = (s: typeof A, k: number) => { const q = s.poly[k], w = s.poly[(k + 1) % s.poly.length]; return [(q[0] + w[0]) / 2, (q[1] + w[1]) / 2]; };
        const [ax, ay] = mid(A, ka), [bx, by] = mid(B, kb);
        expect(Math.hypot(ax - bx, ay - by)).toBeLessThan(0.5);
        const na = polyNormal(A, ka), nb = polyNormal(B, kb);
        expect(Math.abs(((na - nb + 360) % 360) - 180)).toBeLessThan(0.6);
      }
    });
  }
});

describe('join counts follow the rule', () => {
  it('join as you go: Σ (2 + interior points or spaces) per joined side; seams: every stitch and chain', () => {
    for (const method of ['jayg', 'sc-ridge'] as const) {
      const plan = planOf(specOf('square-grid', 3, 2, method, { border: { enabled: false, rounds: [] } }));
      const c = checkProject(plan, { params: P, mode: 'full', noFlatness: true });
      expect(c.status).toBe('ok');
      const text = c.text;
      const pat = compilePattern(text).pattern!;
      const def = sidesOf(pat.graph, 0);
      const contacts = plan.contacts.length;
      expect(c.totals!.joins).toBe(contacts);
      const per = method === 'jayg' ? jaygCount(def.sides[0]) : seamCount(pat.graph, def.sides[0]);
      expect(c.totals!.joinStitches).toBe(contacts * per);
      expect(c.totals!.seams).toBe(method === 'jayg' ? 0 : contacts);
    }
  });
  it('circles: one slip stitch per touch point', () => {
    const plan = planOf(specOf('circle-hex', 3, 2, 'jayg'));
    const c = checkProject(plan, { params: P, mode: 'full', noFlatness: true });
    expect(c.totals!.joinStitches).toBe(plan.contacts.length);
  });
});

describe('colourways and yarn', () => {
  const g = samples.find((d) => d.id === 'sample:granny')!;
  const cws = generateColorways(g, DEFAULT_SPEC.palette, { kind: 'rotate', count: 3, seed: 1, outer: 'E', colors: ['A', 'B', 'C', 'D'] });
  const spec = specOf('square-grid', 3, 3, 'none', { kinds: { A: { designs: [{ id: g.id!, weight: 1, colorways: cws }], blocks: 'checkerboard' } }, border: { enabled: false, rounds: [] } });
  it('each piece carries its slot\'s colourway remap', () => {
    const plan = planOf(spec);
    const e = emitProject(plan);
    const p = compilePattern(e.text).pattern!;
    const byName = new Map(piecesOf(p.graph).map((x) => [x.name, x]));
    for (const s of e.order) {
      const cw = cws.find((x) => x.id === plan.placements[s]!.colorway)!;
      const want = Object.fromEntries(Object.entries(cw.map).filter(([k, v]) => k !== v));
      expect(byName.get(e.names[s]!)!.colors ?? {}).toEqual(want);
    }
  });
  it('yarn per colour of the motifs agrees with the planner\'s per-colour totals (±3 %)', () => {
    const plan = planOf(spec);
    const c = checkProject(plan, { params: P, mode: 'full', noFlatness: true });
    const planned = plan.totals.meters.motifs;
    expect(c.totals!.meters.motifs / planned).toBeGreaterThan(0.97);
    expect(c.totals!.meters.motifs / planned).toBeLessThan(1.03);
    for (const [k, a] of Object.entries(plan.yarn.byColor!)) expect(Math.abs((c.totals!.byColor[k] ?? 0) - a.meters) / a.meters, k).toBeLessThan(0.05);
    // stitches: exact (the motifs' own count × copies)
    expect(c.totals!.nodes).toBe(9 * compilePattern(`title: x\ncolors: A a #111111; B b #222222; C c #333333; D d #444444; E e #555555\n\npiece G:\n${emitProject(plan).text.split('piece ')[1].split('\n').slice(1).join('\n').split('\nmake')[0]}\nmake G1: G.\n`).pattern!.graph.nodes.length);
  });
});

describe('border', () => {
  const flatRuns = (c: ReturnType<typeof checkProject>) => c.border.fit!.runs.filter((r) => r.class !== 'ok').map((r) => r.message);
  it('a rectangle of squares: compiled, flat, 4 corners', () => {
    for (const m of ['jayg', 'sc-ridge'] as const) {
      const c = checkProject(planOf(specOf('square-grid', 3, 2, m)), { params: P });
      expect(c.border.compiled).toBe(true);
      expect(flatRuns(c)).toEqual([]);
      expect(c.border.fit!.corners.length).toBe(4);
      expect(c.border.lines[0]).toMatch(/3 sc in corner/);
    }
  });
  it('honeycomb with half-hexagon fillers: inner corners, row ends solved flat', () => {
    const hx = { ...designMotif(MOTIF_PRESETS.find((p) => p.id === 'granny-hexagon')!.spec, P), id: 'hex' } as MotifDesign;
    const hh = { ...partialMotif(hx, 'half', P)!, id: 'hexhalf', part: 'half' as const, parentTitle: 'hex' } as MotifDesign;
    const spec = { ...DEFAULT_SPEC, tiling: 'hex-pointy' as const, region: { kind: 'rect' as const, cols: 3, rows: 3 }, options: { straighten: true }, kinds: { A: { designs: [{ id: 'hex', weight: 1, colorways: [] }], blocks: 'checkerboard' as const }, 'A/half': { designs: [{ id: 'hexhalf', weight: 1, colorways: [] }], blocks: 'checkerboard' as const } }, join: { method: 'jayg' as const, color: 'E' } };
    const c = checkProject(planOf(spec, [hx, hh, ...samples]), { params: P });
    expect(c.status).toBe('ok');
    expect(c.emit.fallbacks).toEqual([]);
    expect(c.border.compiled).toBe(true);
    expect(c.border.lines[0]).toMatch(/inner corner/);
    expect(c.border.lines[0]).toMatch(/row end/);
    expect(flatRuns(c)).toEqual([]);
  });
  it('octagons + squares: compiled and flat', () => {
    const c = checkProject(planOf(specOf('oct-square', 2, 2, 'whip-blo', { options: { straighten: false } })), { params: P });
    expect(c.border.compiled).toBe(true);
    expect(flatRuns(c)).toEqual([]);
  });
  it('shell and picot rounds are compiled stitch by stitch over the round before (M1)', () => {
    for (const [t, c, r, rounds] of [['square-grid', 3, 2, ['sc', 'picot']], ['square-grid', 2, 2, ['sc', 'dc', 'shell', 'picot']], ['triangle-grid', 3, 2, ['sc', 'shell']], ['hex-pointy', 3, 3, ['sc', 'dc', 'shell']]] as const) {
      const spec = specOf(t, c, r, 'jayg', { border: { enabled: true, rounds: rounds.map((kind, i) => ({ kind, color: 'ABCDE'[i] })) } });
      const ck = checkProject(planOf(spec), { params: P });
      expect(ck.border.compiled, t).toBe(true);
      expect(ck.border.words, t).toEqual([]);
      expect(ck.border.lines, t).toHaveLength(rounds.length);
      expect(flatRuns(ck), t).toEqual([]);
      const pat = compilePattern(ck.text);
      expect(pat.diagnostics.filter((d) => d.severity === 'error' || d.code === 'W_UNWORKED'), t).toEqual([]);
      rounds.forEach((k, i) => {
        if (k === 'shell') expect(ck.border.lines[i]).toMatch(/5 dc in corner.*5 dc in next st/);
        if (k === 'picot') expect(ck.border.lines[i]).toMatch(/\(sc, picot, sc\) in corner.*\*picot, sc in next 3 sts\* x\d+/);
      });
      if (t === 'triangle-grid') expect(ck.border.lines[1]).toMatch(/sc in inner corner/);
    }
  });
  it('a larger triangle grid: the solved first round compiles and fits (it puckered: repeats nested)', () => {
    const ck = checkProject(planOf(specOf('triangle-grid', 6, 4, 'jayg')), { params: P });
    expect(ck.border.compiled).toBe(true);
    expect(ck.border.lines[0]).not.toMatch(/\*[^*]*\*[^*]*x\d+[^*]*\* x/);
    expect(flatRuns(ck)).toEqual([]);
  });
  it('circles, rings and partial joins keep the border in words, with the reason', () => {
    for (const [t, why] of [['circle-hex', /circles/], ['ring', /edges|ring/], ['square-brick', /words/]] as const) {
      const c = checkProject(planOf(specOf(t, 3, 2, 'jayg')), { params: P, noFlatness: true });
      expect(c.border.compiled).toBe(false);
      expect(c.border.why).toMatch(why);
      expect(c.border.words.length).toBeGreaterThan(0);
    }
  });
});

describe('mismatches are compile errors, with easing as the explicit way out', () => {
  // a circle-in-a-square (18 sc + 2 ch-2 per side) next to the granny sample (15 dc + 4 ch-1 sps): 22 vs 23 seam points
  const cis = { ...designMotif(MOTIF_PRESETS.find((p) => p.id === 'circle-in-square')!.spec, P), id: 'cis' } as MotifDesign;
  const spec = specOf('square-grid', 3, 2, 'sc-ridge', { kinds: { A: { designs: [{ id: 'sample:granny', weight: 1, colorways: [] }, { id: 'cis', weight: 1, colorways: [] }], blocks: 'checkerboard' } } });
  it('E_JOIN_MISMATCH → status mismatch, mapped to both motifs and designs; never a silent join', () => {
    const c = checkProject(planOf(spec, [...samples, cis]), { params: P, noFlatness: true });
    expect(c.status).toBe('mismatch');
    expect(c.totals).toBeUndefined();
    for (const m of c.mismatches) {
      expect(m.a).toBeDefined(); expect(m.b).toBeDefined();
      expect(new Set([m.designA, m.designB])).toEqual(new Set(['sample:granny', 'cis']));
    }
    expect(checkBadge(c).tone).toBe('error');
  });
  it('easing (≤ 10 %) compiles it, and says so in the text', () => {
    const c = checkProject(planOf({ ...spec, join: { ...spec.join, easing: true } }, [...samples, cis]), { params: P, noFlatness: true });
    expect(c.status).toBe('ok');
    expect(c.text).toMatch(/, easing\./);
  });
});

describe('patches: scaled totals equal the whole compile', () => {
  const g = samples.find((d) => d.id === 'sample:granny')!;
  const cws = generateColorways(g, DEFAULT_SPEC.palette, { kind: 'rotate', count: 3, seed: 1, outer: 'E', colors: ['A', 'B', 'C', 'D'] });
  const cases: [string, LayoutSpec][] = [
    ['granny 5×4 JAYG, colourways', specOf('square-grid', 5, 4, 'jayg', { kinds: { A: { designs: [{ id: g.id!, weight: 1, colorways: cws }], blocks: 'checkerboard' } } })],
    ['granny 4×4 sc seams', specOf('square-grid', 4, 4, 'sc-ridge')],
    ['hexagons 4×4 JAYG', specOf('hex-pointy', 4, 4, 'jayg')],
    ['octagons + squares 3×3 whip stitch', specOf('oct-square', 3, 3, 'whip-blo', { options: { straighten: false } })],
    ['circles 4×3', specOf('circle-hex', 4, 3, 'jayg')],
  ];
  for (const [name, spec] of cases) {
    it(name, () => {
      const plan = planOf(spec);
      const a = checkProject(plan, { params: P, mode: 'full', noFlatness: true });
      const b = checkProject(plan, { params: P, mode: 'patch', noFlatness: true });
      expect(b.scaled).toBe(true);
      expect(measurePatch(b.emit).length).toBeLessThan(a.emit.order.length + 1);
      const ta = a.totals!, tb = b.totals!;
      expect(tb.nodes).toBe(ta.nodes);
      expect(tb.stitches).toBe(ta.stitches);
      expect(tb.joinStitches).toBe(ta.joinStitches);
      expect(tb.seams).toBe(ta.seams);
      expect(tb.meters.total).toBeCloseTo(ta.meters.total, 6);
      expect(tb.meters.border).toBeCloseTo(ta.meters.border, 6);
      for (const k of Object.keys(ta.byColor)) expect(tb.byColor[k]).toBeCloseTo(ta.byColor[k], 6);
      for (const k of Object.keys(ta.byDef)) expect(tb.byDef[k].count).toBe(ta.byDef[k].count);
    });
  }
});

describe('determinism, sugar, ring, state', () => {
  it('the same plan emits the same text', () => {
    const spec = specOf('hex-pointy', 3, 3, 'jayg');
    expect(emitProject(planOf(spec)).text).toBe(emitProject(planOf(spec)).text);
  });
  it('the grid sugar is not used: it never reproduces the planner\'s order and places', () => {
    const plan = planOf(specOf('square-grid', 2, 2, 'jayg'));
    const e = emitProject(plan);
    expect(e.text).toMatch(/assembly: place /);
    expect(e.text).not.toMatch(/assembly: grid/);
    const general = compilePattern(e.text).pattern!;
    const sugar = compilePattern(e.text.replace(/\nmake [^\n]*/g, '').replace(/assembly: place[^]*$/, `assembly: grid 2 x 2 of ${e.defs[0].name}, joined as you go.\n`)).pattern!;
    // same pieces and stitches, but the sugar starts bottom-left and places by stitch widths
    expect(sugar.graph.nodes.length).toBe(general.graph.nodes.length);
    expect(piecesOf(sugar.graph).map((p) => p.place)).not.toEqual(piecesOf(general.graph).map((p) => p.place));
  });
  it('a ring closes on itself: the last motif joins the first', () => {
    const plan = planOf(specOf('ring', 5, 1, 'jayg'));
    const e = emitProject(plan);
    const p = compilePattern(e.text).pattern!;
    const ps = piecesOf(p.graph);
    const last = ps[ps.length - 1];
    expect(last.joins!.map((j) => ps[j.to].name)).toContain(e.names[e.order[0]]);
  });
  it('saved specs: easing survives migration, junk does not', () => {
    expect(migrateSpec({ ...DEFAULT_SPEC, join: { method: 'jayg', color: 'E', easing: true } }).join).toEqual({ method: 'jayg', color: 'E', easing: true });
    expect(migrateSpec({ ...DEFAULT_SPEC, join: { method: 'jayg', color: 'E', easing: 'yes' } }).join).toEqual({ method: 'jayg', color: 'E' });
    expect(migrateSpec({ ...DEFAULT_SPEC, join: { method: 'jayg', color: 'E' } }).join.easing).toBeUndefined();
  });
});

/**
 * Round 2 of the edging designer: the corpus vocabulary (chain arches, shell-and-V, fans on arches,
 * graduated fans, picot arches, trefoils, rings, the arch heading), "Surprise me" version 2,
 * mitred frames and crosswise edgings.
 */
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../notation';
import { paramSetById, stitchParam } from '../params';
import { stripSrc, type Pattern } from '../graph';
import {
  BODY_ORDER, BODY_ORDER_V1, BODY_ORDER_V2, EDGE_ORDER, EDGE_ORDER_V1, EDGE_ORDER_V2, LAYERS, RANDOM_LATEST, columnsOf, countText, fanItems, framePlan, generateEdging,
  measureRows, mergeRuns, randomEdging, solveRepeat, writeRow, type EdgingSpec, type Entry, type LayerKind,
} from './index';

const THREAD = paramSetById('thread-10_1.5mm')!;
const graphOf = (p: Pattern) => JSON.stringify(stripSrc(p).graph);
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
const sts = (n: number, st: 'sc' | 'dc' = 'sc'): Entry[] => Array.from({ length: n }, () => ({ kind: 'st', st }));
const NEW: LayerKind[] = ['arches', 'shell-v', 'arch-fans', 'graduated-fans', 'picot-arches', 'trefoil', 'rings'];

describe('new layers: repeat arithmetic', () => {
  it('the version-1 catalogue is a frozen prefix; the new kinds come after it', () => {
    expect(BODY_ORDER_V1).toEqual(['solid', 'mesh', 'filet', 'vstitch', 'shells', 'clusters', 'popcorn']);
    expect(EDGE_ORDER_V1).toEqual(['scallops', 'picot-scallops', 'shell-picot', 'points', 'fringe', 'crab']);
    expect(BODY_ORDER.slice(0, 7)).toEqual(BODY_ORDER_V1);
    expect(EDGE_ORDER.slice(0, 6)).toEqual(EDGE_ORDER_V1);
    for (const k of NEW) expect([...BODY_ORDER, ...EDGE_ORDER]).toContain(k);
  });
  // a body row (and every row of an edge but its last) keeps exactly N columns: what each block covers it leaves
  for (const k of NEW) {
    for (const p of LAYERS[k].options({})) {
      it(`${k} ${JSON.stringify(p)}: blocks cover their period${LAYERS[k].stage === 'body' ? ' and leave it' : ''}`, () => {
        const period = LAYERS[k].period(p);
        const N = period * 3 + 1;
        const rows = LAYERS[k].rows?.(p) ?? 1;
        let input = sts(N);
        for (let step = 0; step < rows; step++) {
          const ops = LAYERS[k].ops({ N, params: p, period, step, forward: step % 2 === 0 });
          const w = writeRow(input, ops, 'US', { uniform: LAYERS[k].uniform });
          const cols = columnsOf(w.out).length;
          const keeps = LAYERS[k].stage === 'body' || step < rows - 1;
          // rings: the ring's cover stands off the course; counted as stitches, not columns of the edge
          if (keeps) expect(cols, `${k} step ${step}`).toBe(N);
          else expect(cols).toBeGreaterThanOrEqual(N - 1);
          input = w.out.slice().reverse();
        }
      });
    }
  }
});

describe('the writer: picots part chains, rings are items', () => {
  it('a picot between two chains makes two spaces, as the compiler counts them', () => {
    const w = writeRow(sts(6), [{ kind: 'tch', st: 'sc', counts: false }, { kind: 'work', col: 0, items: [{ st: 'sc' }] },
      { kind: 'free', items: [{ ch: 2 }, { picot: 3 }, { ch: 2 }] }, { kind: 'work', col: 5, items: [{ st: 'sc' }] }], 'US');
    expect(w.body).toBe('ch 1, sc in next st, ch 2, ch-3 picot, ch 2, sk next 4 sts, sc in next st');
    expect(countText(w.out)).toBe('(2, 2 ch-2 sps)');
  });
  it('a ring on a stem: its text, its cover counted, its stems two spaces', () => {
    const ring = { ring: { stem: 1, size: 6, cover: [{ st: 'sc' as const, n: 10 }] } };
    const w = writeRow(sts(4), [{ kind: 'tch', st: 'sc', counts: false }, { kind: 'work', col: 0, items: [{ st: 'sc' }] },
      { kind: 'free', items: [ring] }, { kind: 'work', col: 3, items: [{ st: 'sc' }] }], 'US');
    expect(w.body).toBe('ch 1, sc in next st, ch 7, sl st in 6th ch from hook to form ring, 10 sc in ring, ch 1, sk next 2 sts, sc in next st');
    expect(countText(w.out)).toBe('(12, 2 ch-1 sps)');
    const uk = writeRow(sts(4), [{ kind: 'tch', st: 'sc', counts: false }, { kind: 'work', col: 0, items: [{ st: 'sc' }] },
      { kind: 'free', items: [ring] }, { kind: 'work', col: 3, items: [{ st: 'sc' }] }], 'UK');
    expect(uk.body).toContain('ch 7, ss in 6th ch from hook to form ring, 10 dc in ring, ch 1, miss next 2 sts');
  });
  it('runs meeting at a frame corner merge, groups do not', () => {
    expect(mergeRuns('ch 1, 2 sc in next st, sc in next 3 sts, sc in next st, (sc, ch 1, sc) in next st')).toBe('ch 1, 2 sc in next st, sc in next 4 sts, (sc, ch 1, sc) in next st');
    expect(mergeRuns('[rsc in next 7 sts, rsc in next st, (rsc, ch 1, rsc) in next ch-1 sp] x3')).toBe('[rsc in next 8 sts, (rsc, ch 1, rsc) in next ch-1 sp] x3');
  });
});

describe('the row check on the new elements', () => {
  it('a ring trim keeps the length: the ring and its stem are off the course, the stem feet bridge the skipped stitches', () => {
    for (const ring of ['sc', 'clover'] as const) {
      const r = generateEdging({ v: 1, kind: 'edging', heading: 'dc', body: [{ kind: 'vstitch' }, { kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'rings', params: { every: 8, ring } }, length: { mode: 'repeats', repeats: 4 } }, THREAD, { yarnPerRepeat: false });
      expect(r.diagnostics).toEqual([]);
      const last = r.rows[r.rows.length - 1];
      expect(Math.abs(last.e), ring).toBeLessThan(0.02);
      // the rings hang below the edge: deeper than an sc row
      expect(last.heightMm).toBeGreaterThan(3 * stitchParam(THREAD, 'sc').height);
    }
  });
  it('rings on a thin heading are flagged as too deep', () => {
    const r = generateEdging({ v: 1, kind: 'edging', heading: 'sc', body: [], edge: { kind: 'rings', params: { ring: 'clover', every: 6 } }, length: { mode: 'repeats', repeats: 4 } }, THREAD, { yarnPerRepeat: false });
    expect(r.warnings.some((w) => /deeper than 1.5/.test(w))).toBe(true);
  });
  it('fans on arches: the arch row keeps the length, the fan row scallops within the limit', () => {
    for (const size of [3, 5, 7]) {
      const r = generateEdging({ v: 1, kind: 'edging', heading: 'dc', body: [{ kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'arch-fans', params: { size } }, length: { mode: 'repeats', repeats: 4 } }, THREAD, { yarnPerRepeat: false });
      expect(r.warnings, `${size}`).toEqual([]);
      const [arch, fan] = r.rows.slice(-2);
      expect(arch.role).toBe('edge');
      expect(Math.abs(arch.e)).toBeLessThan(0.02);
      expect(fan.e).toBeGreaterThan(0.1);
      expect(fan.class).toBe('flat');
    }
  });
  it('the measure of a ring row on its own graph: cover stitches not on the course', () => {
    const text = 'title: t\nterms: US\nnotation: 2\nRow 1: ch 9, sc in 2nd ch from hook, sc in each ch across. (8)\nRow 2: ch 1, sc in next st, sc in next 2 sts, ch 7, sl st in 6th ch from hook to form ring, 10 sc in ring, ch 1, sk next 2 sts, sc in next 3 sts. (16, 2 ch-1 sps)\n';
    const c = compilePattern(text);
    expect(c.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
    const m = measureRows(c.pattern!.graph, THREAD);
    expect(m[1].course).toBeCloseTo(m[0].course, 5);
  });
});

describe('surprise me, version 2', () => {
  it('version 1 is the default and unchanged; version 2 stays available (round 3 added version 3)', () => {
    expect(RANDOM_LATEST).toBe(6);
    expect(randomEdging(7)).toEqual(randomEdging(7, 1));
    expect(randomEdging(7, 2).seedVersion).toBe(2);
    expect(randomEdging(7, 1).seedVersion).toBeUndefined();
    expect(randomEdging(42, 2)).toEqual(randomEdging(42, 2));
  });
  it('100 seeds compile clean, lie flat and round-trip; every layer and heading turns up (pinned)', () => {
    const hs: string[] = [];
    const kinds = new Set<string>();
    const heads = new Set<string>();
    for (let s = 0; s < 100; s++) {
      const spec = randomEdging(s, 2);
      const r = generateEdging(spec, THREAD, { yarnPerRepeat: false });
      expect(r.diagnostics, `seed ${s}`).toEqual([]);
      expect(r.warnings, `seed ${s}`).toEqual([]);
      for (const row of r.rows) expect(row.class, `seed ${s} ${row.label}`).toBe('flat');
      r.rows.forEach((row, i) => expect(r.pattern!.graph.rounds[i].stitchCount, `seed ${s} ${row.label}`).toBe(row.stitches));
      expect(r.text).toMatch(new RegExp(`seed ${s}, surprise v2`));
      if (s % 10 === 0) {
        const uk = generateEdging({ ...spec, terms: 'UK' }, THREAD, { yarnPerRepeat: false });
        expect(graphOf(uk.pattern!), `seed ${s}`).toBe(graphOf(r.pattern!));
        const back = compilePattern(print(parse(r.text).ast, { terms: 'UK' }));
        expect(graphOf(back.pattern!), `seed ${s}`).toBe(graphOf(r.pattern!));
      }
      for (const l of [...spec.body, ...(spec.edge ? [spec.edge] : [])]) kinds.add(l.kind);
      heads.add(spec.heading);
      hs.push(hash(r.text));
    }
    expect([...kinds].sort()).toEqual([...BODY_ORDER_V2, ...EDGE_ORDER_V2].sort());
    expect(heads.size).toBe(4);
    expect(hash(hs.join(','))).toBe('d36b02c0');
  });
});

describe('mitred frames', () => {
  const base: EdgingSpec = { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'scallops', params: { size: 7 } }, length: { mode: 'frame', widthCm: 20, heightCm: 15 } };
  it('whole repeats on every side; Row 1 runs round all four', () => {
    const r = generateEdging(base, THREAD, { yarnPerRepeat: false });
    const [kW, kH] = r.stats.sides!;
    expect(r.stats.repeats).toBe(2 * (kW + kH));
    expect(r.stats.foundation).toBe(r.stats.repeatWidth * r.stats.repeats + 1);
    const side = r.stats.repeatWidth * stitchParam(THREAD, 'sc').width;
    expect(Math.abs(kW * side - 200)).toBeLessThanOrEqual(side / 2 + 1e-9);
    expect(Math.abs(kH * side - 150)).toBeLessThanOrEqual(side / 2 + 1e-9);
    expect(r.notes.join(' ')).toMatch(/Mitred corners/);
    expect(r.text).toMatch(/Mitred round a rectangle/);
  });
  it('every row after Row 1 adds 8 × its corner arms; each row is as long as its distance from the inner edge needs', () => {
    const r = generateEdging(base, THREAD, { yarnPerRepeat: false });
    expect(r.diagnostics).toEqual([]);
    expect(r.warnings).toEqual([]);
    for (const row of r.rows) expect(row.class, row.label).toBe('flat');
    const g = r.pattern!.graph;
    const arms = r.rows.slice(1).map((x) => x.corner!.arms);
    expect(arms.every((a) => a >= 1)).toBe(true);
    // the body row (dc on a solid row) keeps its side stitches and adds 8·a columns at the corners and
    // ends: 2·a stitches round a ch-1 in each of three corners (that ch takes the corner stitch's place), a at each end
    expect(g.rounds[1].stitchCount + 3).toBe(g.rounds[0].stitchCount + 8 * arms[0]);
    expect(r.rows[1].text).toMatch(/\(dc, ch 1, dc\) in next st/);
  });
  it('a square writes its sides once: [side, corner] x3', () => {
    const r = generateEdging({ ...base, length: { mode: 'frame', widthCm: 10, heightCm: 10 } }, THREAD, { yarnPerRepeat: false });
    expect(r.rows[1].text).toMatch(/\[.*\] x3/);
    expect(r.diagnostics).toEqual([]);
  });
  it('a frame turns its corners with every layer and heading (small frames compile clean, round-trip, lie flat)', () => {
    const edges = EDGE_ORDER;
    const bodies = BODY_ORDER.filter((b) => b !== 'filet');
    for (const [i, kind] of [...bodies, 'filet' as const].entries()) {
      const edge = edges[i % edges.length];
      const heading = (['sc', 'dc', 'mesh', 'arches'] as const)[i % 4];
      const spec: EdgingSpec = { v: 1, kind: 'edging', heading, body: [{ kind: 'solid', params: { st: 'dc' } }, { kind }], edge: { kind: edge }, length: { mode: 'frame', widthCm: 6, heightCm: 4 } };
      const r = generateEdging(spec, THREAD, { yarnPerRepeat: false });
      const what = `${heading} ${kind} ${edge}`;
      expect(r.diagnostics, what).toEqual([]);
      r.rows.forEach((row, j) => expect(r.pattern!.graph.rounds[j].stitchCount, `${what} ${row.label}`).toBe(row.stitches));
      const uk = generateEdging({ ...spec, terms: 'UK' }, THREAD, { yarnPerRepeat: false });
      expect(graphOf(uk.pattern!), what).toBe(graphOf(r.pattern!));
    }
  });
  it('framePlan keeps big frames within the column cap', () => {
    const f = framePlan({ widthCm: 300, heightCm: 200 }, 6, 2.4);
    expect(f.capped).toBe(true);
    expect(f.repeats * 6 + 1).toBeLessThanOrEqual(480);
    expect(f.sides[0]).toBeGreaterThan(f.sides[1]);
  });
});

describe('crosswise edgings', () => {
  const cross = (c: EdgingSpec['crosswise'], repeats = 6): EdgingSpec => ({ v: 1, kind: 'edging', heading: 'sc', body: [], crosswise: c, length: { mode: 'repeats', repeats } });
  it('short rows: the fan is left by the next row; ranges repeat the pair; the heading goes into the row ends', () => {
    const r = generateEdging(cross({ band: 'solid', size: 5, fan: 7, loop: 5 }), THREAD);
    expect(r.diagnostics).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.text).toMatch(/^Rows 3-13 \(odd\): ch 1, 7 dc in next ch-5 sp, dc in next 5 sts\. \(12\)$/m);
    expect(r.text).toMatch(/^Rows 4-12 \(even\): ch 3 \(counts as dc\), dc in next 4 sts, ch 5, leave rem sts unworked\. \(5, 1 ch-5 sp\)$/m);
    expect(r.text).toMatch(/^Row 14: ch 1, 2 sc in each row end across\. \(26\)$/m);
    const g = r.pattern!.graph;
    expect(g.rounds.length).toBe(r.rows.length);
    r.rows.forEach((row, i) => expect(g.rounds[i].stitchCount, row.label).toBe(row.stitches));
    // the even rows are short rows
    expect(g.rounds.filter((x) => (x as { short?: boolean }).short).length).toBe(5);
    expect(r.stats.yarnPerRepeatM).toBeGreaterThan(0);
  });
  it('mesh and V-stitch bands, picot fans, UK terms: same graph', () => {
    for (const c of [{ band: 'mesh' as const, size: 2, fan: 7, loop: 5, picots: true }, { band: 'vstitch' as const, size: 1, fan: 7, loop: 4 }]) {
      const us = generateEdging(cross(c), THREAD, { yarnPerRepeat: false });
      expect(us.diagnostics, c.band).toEqual([]);
      const uk = generateEdging({ ...cross(c), terms: 'UK' }, THREAD, { yarnPerRepeat: false });
      expect(graphOf(uk.pattern!), c.band).toBe(graphOf(us.pattern!));
      const back = compilePattern(print(parse(us.text).ast, { terms: 'UK' }));
      expect(graphOf(back.pattern!), c.band).toBe(graphOf(us.pattern!));
    }
    expect(fanItems({ band: 'solid', size: 5, fan: 7, loop: 5, picots: true })).toEqual([{ st: 'dc', n: 2 }, { picot: 3 }, { st: 'dc', n: 3 }, { picot: 3 }, { st: 'dc', n: 2 }]);
  });
  it('the fan check: too many dc frill, too few pull flat', () => {
    const full = generateEdging(cross({ band: 'solid', size: 5, fan: 11, loop: 5 }, 2), THREAD, { yarnPerRepeat: false });
    expect(full.rows.find((x) => x.role === 'edge')!.class).toBe('ruffle');
    const thin = generateEdging(cross({ band: 'solid', size: 5, fan: 5, loop: 3 }, 2), THREAD, { yarnPerRepeat: false });
    expect(thin.rows.find((x) => x.role === 'edge')!.class).toBe('cup');
    expect(thin.warnings.length).toBeGreaterThan(0);
  });
  it('one fan: no ranges', () => {
    const r = generateEdging(cross({ band: 'solid', size: 4, fan: 7, loop: 5 }, 1), THREAD, { yarnPerRepeat: false });
    expect(r.diagnostics).toEqual([]);
    expect(r.text).not.toMatch(/^Rows /m);
  });
});

describe('the solver with the arch heading', () => {
  it('an arch heading has period 4: a V-stitch edge nests, shell-and-V lace does not (with the heading fixed)', () => {
    expect(solveRepeat('arches', [{ kind: 'vstitch' }]).clashes).toBe(0);
    expect(solveRepeat('arches', [{ kind: 'vstitch' }]).headPeriod).toBe(4);
    expect(solveRepeat('arches', [{ kind: 'shell-v' }], undefined, false, true).clashes).toBe(1);
  });
});

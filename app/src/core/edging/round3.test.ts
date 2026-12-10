/**
 * Round 3 of the edging designer: knot-stitch and roll-stitch edges, the arch heading fitted to the
 * layer above it, crosswise shapes (graduated and picot points, shells, a two-row fan), a crosswise
 * insertion and crosswise corners, "Surprise me" version 3, and the small frame the chart shows.
 */
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../notation';
import { paramSetById } from '../params';
import { stripSrc, type Pattern } from '../graph';
import {
  BODY_ORDER, BODY_ORDER_V2, CROSS_SHAPES, EDGE_ORDER, EDGE_ORDER_V2, EDGING_PRESETS, LAYERS, RANDOM_LATEST, RANDOM_VERSIONS, columnsOf, cornerPlan,
  generateEdging, randomEdging, shapeItems, solveRepeat, writeRow, type CrosswiseParams, type EdgingSpec, type Entry, type LayerKind,
} from './index';
import { withoutHeadingWarning, withoutHeadingWarningText } from './headingWarning';

const THREAD = paramSetById('thread-10_1.5mm')!;
const graphOf = (p: Pattern) => JSON.stringify(stripSrc(p).graph);
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
const sts = (n: number): Entry[] => Array.from({ length: n }, () => ({ kind: 'st', st: 'sc' }));
const NEW: LayerKind[] = ['knot-loops', 'roll-fans'];
const opts = { yarnPerRepeat: false };

/** compiles clean, counts as written, lies flat, same graph in UK terms and printed back in UK */
function expectClean(spec: EdgingSpec, what: string) {
  const r = generateEdging(spec, THREAD, opts);
  expect(withoutHeadingWarning(r.diagnostics), what).toEqual([]);
  expect(withoutHeadingWarningText(r.warnings), what).toEqual([]);
  r.rows.forEach((row, i) => {
    expect(r.pattern!.graph.rounds[i].stitchCount, `${what} ${row.label}`).toBe(row.stitches);
    expect(row.class, `${what} ${row.label} ${row.e}`).toBe('flat');
  });
  const uk = generateEdging({ ...spec, terms: 'UK' }, THREAD, opts);
  expect(graphOf(uk.pattern!), what).toBe(graphOf(r.pattern!));
  const back = compilePattern(print(parse(r.text).ast, { terms: 'UK' }));
  expect(graphOf(back.pattern!), what).toBe(graphOf(r.pattern!));
  return r;
}

describe('knot-stitch and roll-stitch edges', () => {
  it('come after the version-2 catalogue', () => {
    expect(EDGE_ORDER.slice(0, EDGE_ORDER_V2.length)).toEqual(EDGE_ORDER_V2);
    expect(BODY_ORDER.slice(0, BODY_ORDER_V2.length)).toEqual(BODY_ORDER_V2);
    for (const k of NEW) expect(EDGE_ORDER).toContain(k);
  });
  for (const k of NEW) {
    for (const p of LAYERS[k].options({})) {
      it(`${k} ${JSON.stringify(p)}: blocks cover their period`, () => {
        const period = LAYERS[k].period(p);
        const N = period * 3 + 1;
        const w = writeRow(sts(N), LAYERS[k].ops({ N, params: p, period, step: 0, forward: true, stitchMm: 2.3 }), 'US', { uniform: LAYERS[k].uniform });
        expect(columnsOf(w.out).length).toBeGreaterThanOrEqual(1);
        expect(w.body).toMatch(k === 'knot-loops' ? /2 knot sts \(\d+ mm\), sk next \d+ sts, sc in next st/ : /\d+ roll sts \(10 wraps\) in next st/);
      });
    }
  }
  it('knot loops: two knots drawn out longer than the gap, so they droop; the knots are not counted', () => {
    for (const every of [4, 6, 8]) {
      const r = expectClean({ v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'knot-loops', params: { every } }, length: { mode: 'repeats', repeats: 6 } }, `every ${every}`);
      const last = r.rows[r.rows.length - 1];
      // the count is the sc only: one more than the repeats
      expect(last.stitches).toBe(r.stats.foundation / every + 1 - 1 / every);
      expect(last.e).toBeGreaterThan(0.1);
      expect(r.pattern!.graph.nodes.some((n) => (n as { tag?: string }).tag === 'knot')).toBe(true);
    }
  });
  it('roll fans: more wraps, fewer rolls to the fan; each roll counts', () => {
    const roll = (wraps: number) => generateEdging({ v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'roll-fans', params: { every: 6, wraps } }, length: { mode: 'repeats', repeats: 4 } }, THREAD, opts);
    const r10 = roll(10), r15 = roll(15);
    expect(r10.diagnostics).toEqual([]);
    expect(r15.diagnostics).toEqual([]);
    expect(r10.text).toMatch(/3 roll sts \(10 wraps\) in next st/);
    expect(r15.text).toMatch(/2 roll sts \(15 wraps\) in next st/);
    expect(r10.rows[r10.rows.length - 1].class).toBe('flat');
    expectClean({ v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'vstitch' }], edge: { kind: 'roll-fans' }, length: { mode: 'repeats', repeats: 4 } }, 'v + roll');
  });
});

describe('the arch heading fitted to the rows above', () => {
  it('shell-and-V lace (repeat 5) gets ch-4 arches instead of a clash', () => {
    const s = solveRepeat('arches', [{ kind: 'shell-v' }]);
    expect(s.clashes).toBe(0);
    expect(s.headPeriod).toBe(5);
    // the frozen behaviour (surprise v1/v2): the ch-3 arch kept, the clash reported
    expect(solveRepeat('arches', [{ kind: 'shell-v' }], undefined, false, true).headPeriod).toBe(4);
    const r = expectClean({ v: 1, kind: 'edging', heading: 'arches', body: [{ kind: 'shell-v' }], edge: { kind: 'scallops' }, length: { mode: 'repeats', repeats: 3 } }, 'arches shell-v');
    expect(r.text).toMatch(/^Row 1: ch \d+, sc in 2nd ch from hook, \*ch 4, sk next 4 ch, sc in next ch\* x\d+/m);
    expect(r.notes.some((n) => /ch-4 arches/.test(n))).toBe(true);
    expect(r.stats.headingPeriod).toBe(5);
    expect(r.rows[0].stitches).toBe((r.stats.foundation - 1) / 5 + 1);
  });
  it('a layer that fits 4 keeps the ch-3 arch and no note', () => {
    const r = expectClean({ v: 1, kind: 'edging', heading: 'arches', body: [{ kind: 'vstitch' }], edge: { kind: 'scallops' }, length: { mode: 'repeats', repeats: 3 } }, 'arches v');
    expect(r.stats.headingPeriod).toBe(4);
    expect(r.notes.some((n) => /Arch heading/.test(n))).toBe(false);
  });
  it('an insertion closes with arches the size of its heading', () => {
    const r = expectClean({ v: 1, kind: 'insertion', heading: 'arches', body: [{ kind: 'shell-v' }, { kind: 'arches' }], length: { mode: 'repeats', repeats: 3 } }, 'insertion');
    expect(r.stats.headingPeriod).toBe(5);
    expect(r.rows[r.rows.length - 1].text).toMatch(/ch 4/);
  });
});

describe('crosswise shapes, the insertion and corners', () => {
  const cross = (c: CrosswiseParams, length: EdgingSpec['length'] = { mode: 'repeats', repeats: 4 }, kind: EdgingSpec['kind'] = 'edging'): EdgingSpec => ({ v: 1, kind, heading: 'sc', body: [], crosswise: c, length });
  it('every shape on every band compiles clean and lies flat', () => {
    for (const sh of CROSS_SHAPES) {
      for (const band of [{ band: 'solid' as const, size: 5 }, { band: 'mesh' as const, size: 2 }, { band: 'vstitch' as const, size: 2 }]) {
        expectClean(cross({ ...band, fan: 7, loop: 5, shape: sh.id }), `${sh.id} ${band.band}`);
      }
    }
  });
  it('the shapes\' stitches', () => {
    expect(shapeItems({ band: 'solid', size: 5, fan: 7, loop: 5, shape: 'graduated' })).toEqual([{ st: 'sc' }, { st: 'hdc' }, { st: 'dc', n: 3 }, { st: 'hdc' }, { st: 'sc' }]);
    expect(shapeItems({ band: 'solid', size: 5, fan: 8, loop: 5, shape: 'picot-point' })).toEqual([{ st: 'sc' }, { st: 'hdc' }, { st: 'dc' }, { st: 'tr' }, { picot: 3 }, { st: 'tr' }, { st: 'dc' }, { st: 'hdc' }, { st: 'sc' }]);
  });
  it('a shell needs no loop: worked into the band\'s end stitch', () => {
    const r = generateEdging(cross({ band: 'solid', size: 5, fan: 7, loop: 5, shape: 'shell' }), THREAD, opts);
    expect(r.text).not.toMatch(/ch-5 sp/);
    expect(r.text).toMatch(/ch 3, 7 dc in next st, dc in next 4 sts/);
  });
  it('the two-row fan: (dc, ch 1) round the fan, then slip stitches back over it and into the band\'s edge stitch (round 4); four rows a scallop', () => {
    const r = generateEdging(cross({ band: 'solid', size: 5, fan: 7, loop: 5, shape: 'fan2' }, { mode: 'repeats', repeats: 3 }), THREAD, opts);
    expect(r.diagnostics).toEqual([]);
    expect(r.text).toMatch(/\(dc, ch 1\) in each st across\. \(12, 8 ch-1 sps\)/);
    expect(r.text).toMatch(/sl st in next 8 sts, ch 3 \(counts as dc\), dc in next 4 sts\. \(5\)/);
    expect(r.rows.length).toBe(1 + 4 * 3 + 1);
  });
  it('an insertion worked crosswise: whole rows, both sides straight, no short rows', () => {
    for (const band of [{ band: 'solid' as const, size: 5 }, { band: 'mesh' as const, size: 2 }, { band: 'vstitch' as const, size: 2 }]) {
      const r = expectClean(cross({ ...band, fan: 7, loop: 5, shape: 'shell' }, { mode: 'repeats', repeats: 4 }, 'insertion'), band.band);
      expect(r.text).not.toMatch(/leave rem sts unworked/);
      const body = r.rows.slice(1, -1);
      expect(new Set(body.map((x) => x.stitches)).size).toBe(1);
      expect(r.pattern!.graph.rounds.filter((x) => (x as { short?: boolean }).short).length).toBe(0);
    }
  });
  it('a frame: whole shapes on each side, each corner a pair of short rows over the outer stitches, near a right angle', () => {
    const W = 5;
    const plan = cornerPlan(W, THREAD);
    expect(Math.abs(plan.angle / (Math.PI / 2) - 1)).toBeLessThanOrEqual(0.25);
    const r = expectClean(cross({ band: 'solid', size: W, fan: 7, loop: 5 }, { mode: 'frame', widthCm: 12, heightCm: 9 }), 'frame');
    expect(r.stats.sides).toBeDefined();
    const corners = r.rows.filter((x) => /corner/.test(x.summary));
    expect(corners.length).toBe(4 * plan.m);
    // the inner stitches of a corner are left: the wedge rows are short of the straight side
    expect(r.text).toMatch(new RegExp(`dc in next ${W - plan.s} sts, leave rem sts unworked`));
    // the heading passes the corner rows: four skips of 2 row ends
    const fin = r.text.trim().split('\n').filter((l) => /^Row \d+:/.test(l)).pop()!;
    expect(fin.match(/sk next 2 row ends/g)!.length).toBe(4);
    expect(r.notes.some((n) => /^Corners: /.test(n))).toBe(true);
  });
  it('the corner is checked: its angle is the one planned, within a quarter of a right angle for every dc band; shapes without a loop are not turned', () => {
    for (let size = 3; size <= 12; size++) {
      const plan = cornerPlan(size, THREAD);
      const r = generateEdging(cross({ band: 'solid', size, fan: 7, loop: 5 }, { mode: 'frame', widthCm: 8, heightCm: 6 }), THREAD, opts);
      expect(withoutHeadingWarning(r.diagnostics), `${size}`).toEqual([]);
      const corner = r.rows.find((x) => /corner/.test(x.summary))!;
      expect(corner.e, `${size}`).toBeCloseTo(plan.angle / (Math.PI / 2) - 1, 5);
      expect(corner.class, `${size}`).toBe('flat');
    }
    const shell = generateEdging(cross({ band: 'solid', size: 5, fan: 7, loop: 5, shape: 'shell' }, { mode: 'frame', widthCm: 12, heightCm: 9 }), THREAD, opts);
    expect(shell.diagnostics).toEqual([]);
    expect(shell.text).not.toMatch(/leave rem sts unworked.*\n.*leave rem sts unworked.*\n/);
    expect(shell.notes.some((n) => /Corners are turned only/.test(n))).toBe(true);
  });
});

describe('surprise me, version 3', () => {
  it('versions 1 and 2 are unchanged and still drawn by number; 3 stays available (round 4 added version 4)', () => {
    expect(RANDOM_VERSIONS).toEqual([1, 2, 3, 4, 5, 6]);
    expect(RANDOM_LATEST).toBe(6);
    expect(randomEdging(7, 3).seedVersion).toBe(3);
    expect(randomEdging(7)).toEqual(randomEdging(7, 1));
  });
  it('100 seeds compile clean, lie flat and round-trip; the new edges and the fitted arch turn up (pinned)', () => {
    const hs: string[] = [];
    const kinds = new Set<string>();
    let fitted = 0;
    for (let s = 0; s < 100; s++) {
      const spec = randomEdging(s, 3);
      const r = generateEdging(spec, THREAD, opts);
      expect(r.diagnostics, `seed ${s}`).toEqual([]);
      expect(r.warnings, `seed ${s}`).toEqual([]);
      for (const row of r.rows) expect(row.class, `seed ${s} ${row.label}`).toBe('flat');
      r.rows.forEach((row, i) => expect(r.pattern!.graph.rounds[i].stitchCount, `seed ${s} ${row.label}`).toBe(row.stitches));
      expect(r.text).toMatch(new RegExp(`seed ${s}, surprise v3`));
      if (s % 10 === 0) {
        const back = compilePattern(print(parse(r.text).ast, { terms: 'UK' }));
        expect(graphOf(back.pattern!), `seed ${s}`).toBe(graphOf(r.pattern!));
      }
      for (const l of [...spec.body, ...(spec.edge ? [spec.edge] : [])]) kinds.add(l.kind);
      if (r.stats.headingPeriod && r.stats.headingPeriod !== 4) fitted++;
      hs.push(hash(r.text));
    }
    for (const k of NEW) expect(kinds.has(k), k).toBe(true);
    expect(fitted).toBeGreaterThan(0);
    expect(hash(hs.join(','))).toBe('305ac7c2');
  });
});

describe('the chart\'s small frame', () => {
  it('three repeats by two a side, for every frame preset', () => {
    for (const p of EDGING_PRESETS.filter((x) => x.spec.length.mode === 'frame' && !x.spec.crosswise)) {
      const full = generateEdging(p.spec, THREAD, opts);
      const mm = full.stats.repeatMm;
      const r = generateEdging({ ...p.spec, length: { mode: 'frame', widthCm: (3 * mm) / 10, heightCm: (2 * mm) / 10 } }, THREAD, opts);
      expect(r.diagnostics, p.id).toEqual([]);
      expect(r.stats.sides, p.id).toEqual([3, 2]);
    }
  });
});

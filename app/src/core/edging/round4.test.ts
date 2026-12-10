/**
 * Round 4 of the edging designer: the two-row fan's travel row (no staircase), the ring band (rings made
 * mid-row in a body row, rows worked over them: notation 3.4) and "Surprise me" version 4.
 */
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../notation';
import { paramSetById } from '../params';
import { stripSrc, type Pattern } from '../graph';
import {
  BODY_ORDER, BODY_ORDER_V3, CROSS_BANDS, EDGE_ORDER, EDGE_ORDER_V3, EDGING_PRESETS, LAYERS, RANDOM_LATEST, columnsOf, countText, generateEdging,
  randomEdging, writeRow, type EdgingSpec, type Entry,
} from './index';

const THREAD = paramSetById('thread-10_1.5mm')!;
const graphOf = (p: Pattern) => JSON.stringify(stripSrc(p).graph);
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
const sts = (n: number): Entry[] => Array.from({ length: n }, () => ({ kind: 'st', st: 'sc' }));
const opts = { yarnPerRepeat: false };

function expectClean(spec: EdgingSpec, what: string) {
  const r = generateEdging(spec, THREAD, opts);
  expect(r.diagnostics, what).toEqual([]);
  expect(r.warnings, what).toEqual([]);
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

describe('the two-row fan: the band keeps its place', () => {
  it('the travel row slips over the fan and into the band\'s edge stitch, where the counting chain stands', () => {
    for (const b of CROSS_BANDS) {
      const size = b.id === 'solid' ? 5 : 2;
      const r = generateEdging({ v: 1, kind: 'edging', heading: 'sc', body: [], crosswise: { band: b.id, size, fan: 7, loop: 5, shape: 'fan2' }, length: { mode: 'repeats', repeats: 3 } }, THREAD, opts);
      expect(r.diagnostics, b.id).toEqual([]);
      expect(r.text).toMatch(/^Row 5: sl st in next 8 sts, ch 3 \(counts as dc\), /m);
      // in the graph: the last slip stitch of Row 5 is worked into one of the band's stitches of Row 4
      // (made before the round of (dc, ch 1) about the fan), not into the fan's last dc
      const g = r.pattern!.graph;
      const row4 = g.nodes.filter((n) => n.round === 3 && n.type !== 'ch');
      const band = row4.slice(0, row4.length - 7).map((n) => n.id);
      const slsts = g.nodes.filter((n) => n.round === 4 && n.type === 'slst');
      expect(slsts.length, b.id).toBe(8);
      const into = (slsts[slsts.length - 1].into as { node?: number }[])[0].node;
      expect(band, b.id).toContain(into);
    }
  });
});

describe('the ring band: rings made mid-row, rows worked over them', () => {
  it('a body layer after the version-3 catalogue', () => {
    expect(BODY_ORDER.slice(0, BODY_ORDER_V3.length)).toEqual(BODY_ORDER_V3);
    expect(BODY_ORDER).toContain('ring-band');
    expect(EDGE_ORDER).toEqual(EDGE_ORDER_V3);
    expect(LAYERS['ring-band'].stage).toBe('body');
  });
  for (const p of LAYERS['ring-band'].options({})) {
    it(`ring band ${JSON.stringify(p)}: covers its period and leaves it; the next row passes the ring stitches`, () => {
      const period = LAYERS['ring-band'].period(p);
      const N = period * 3 + 1;
      const w = writeRow(sts(N), LAYERS['ring-band'].ops({ N, params: p, period, step: 0, forward: true }), 'US');
      // the ring's stitches count in their row but are no columns of it
      expect(columnsOf(w.out).length).toBe(N);
      expect(w.out.filter((e) => e.kind === 'st' && e.ring).length).toBe(3 * (p.ring === 'clover' ? 9 : 10));
      expect(countText(w.out)).toMatch(/^\(\d+, 6 ch-1 sps\)$/);
      // the next row sees the line only: sc and the two stems of each ring
      const next = writeRow(w.out.slice().reverse(), LAYERS.solid.ops({ N, params: { st: 'dc' }, period: 1, step: 1, forward: false }), 'US');
      expect(columnsOf(next.out).length).toBe(N);
      expect(next.body).toMatch(/dc in next ch-1 sp, dc in next ch-1 sp/);
    });
  }
  it('edgings, insertions and frames with rows above the rings compile clean, lie flat and round-trip', () => {
    const specs: EdgingSpec[] = [
      { v: 1, kind: 'edging', heading: 'dc', body: [{ kind: 'ring-band', params: { every: 6, ring: 'sc' } }, { kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'scallops' }, length: { mode: 'repeats', repeats: 4 } },
      { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'ring-band', params: { every: 8, ring: 'clover' } }, { kind: 'vstitch' }, { kind: 'solid', params: { st: 'sc' } }], edge: { kind: 'picot-scallops' }, length: { mode: 'repeats', repeats: 3 } },
      { v: 1, kind: 'insertion', heading: 'dc', body: [{ kind: 'solid', params: { st: 'dc' } }, { kind: 'ring-band', params: { every: 8, ring: 'clover' } }], length: { mode: 'repeats', repeats: 3 } },
      { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'ring-band', params: { every: 4 } }, { kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'shell-picot' }, length: { mode: 'frame', widthCm: 6, heightCm: 4 } },
    ];
    for (const [i, s] of specs.entries()) {
      const r = expectClean(s, `spec ${i}`);
      const ringRow = r.rows.find((x) => x.layer === 'ring-band')!;
      // the row after the rings works the line: as many stitches as Row 1 (no ring stitches counted)
      const after = r.rows[ringRow.number];
      if (s.length.mode !== 'frame' && after.layer === 'solid') expect(after.stitches).toBe(r.stats.foundation);
      expect(Math.abs(ringRow.e)).toBeLessThan(0.02);
    }
  });
  it('the preset', () => {
    const p = EDGING_PRESETS.find((x) => x.id === 'ring-band')!;
    const r = expectClean(p.spec, p.id);
    expect(r.text).toMatch(/ch 7, sl st in 6th ch from hook to form ring, 10 sc in ring, ch 1, sk next 2 sts/);
    expect(r.text).toMatch(/^Row 3: ch 3 \(counts as dc\), .*dc in next ch-1 sp, dc in next ch-1 sp/m);
  });
});

describe('surprise me, version 4', () => {
  it('version 4 stays available (round 5 added version 5); versions 1-3 unchanged (their pins are in edging, round2 and round3 tests)', () => {
    expect(RANDOM_LATEST).toBe(6);
    expect(randomEdging(7, 4).seedVersion).toBe(4);
  });
  it('100 seeds compile clean, lie flat and round-trip; the ring band turns up with rows above it (pinned)', () => {
    const hs: string[] = [];
    let rings = 0;
    for (let s = 0; s < 100; s++) {
      const spec = randomEdging(s, 4);
      const r = generateEdging(spec, THREAD, opts);
      expect(r.diagnostics, `seed ${s}`).toEqual([]);
      expect(r.warnings, `seed ${s}`).toEqual([]);
      for (const row of r.rows) expect(row.class, `seed ${s} ${row.label}`).toBe('flat');
      r.rows.forEach((row, i) => expect(r.pattern!.graph.rounds[i].stitchCount, `seed ${s} ${row.label}`).toBe(row.stitches));
      expect(r.text).toMatch(new RegExp(`seed ${s}, surprise v4`));
      if (s % 10 === 0) {
        const back = compilePattern(print(parse(r.text).ast, { terms: 'UK' }));
        expect(graphOf(back.pattern!), `seed ${s}`).toBe(graphOf(r.pattern!));
      }
      const i = r.rows.findIndex((x) => x.layer === 'ring-band');
      if (i >= 0 && i < r.rows.length - 1) rings++;
      hs.push(hash(r.text));
    }
    expect(rings).toBeGreaterThan(0);
    expect(hash(hs.join(','))).toBe('ccfd168a');
  });
});

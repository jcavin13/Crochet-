import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../notation';
import { paramSetById } from '../params';
import { stripSrc, type Pattern } from '../graph';
import { BODY_ORDER, EDGE_ORDER, EDGING_PRESETS, GEN_LATEST, HEADINGS, RANDOM_LATEST, generateEdging, randomEdging, roundRuleSilent, type EdgingResult, type EdgingSpec } from './index';
import { withoutHeadingWarning, withoutHeadingWarningText } from './headingWarning';

const THREAD = paramSetById('thread-10_1.5mm')!;
const WORSTED = paramSetById('worsted-4_5.0mm')!;

/** FNV-1a, 32 bit, hex: a short pin of a generated text. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
const graphOf = (p: Pattern) => JSON.stringify(stripSrc(p).graph);

/** Everything a generated design must be: compiles clean, counts as the model says, every row keeps the strip's length. */
function expectValid(r: EdgingResult, what: string) {
  expect(withoutHeadingWarning(r.diagnostics), what).toEqual([]);
  expect(r.pattern, what).toBeDefined();
  expect(withoutHeadingWarningText(r.warnings), what).toEqual([]);
  const g = r.pattern!.graph;
  expect(g.rounds.length, what).toBe(r.rows.length);
  r.rows.forEach((row, i) => {
    expect(g.rounds[i].kind, `${what} ${row.label}`).toBe('row');
    expect(g.rounds[i].stitchCount, `${what} ${row.label} count`).toBe(row.stitches);
    expect(row.class, `${what} ${row.label} ${row.e}`).toBe('flat');
  });
  // the first row is Row 1's foundation length; the strip is a whole number of repeats + 1
  if (!r.spec.crosswise) {
    expect(r.stats.foundation, what).toBe(r.stats.repeatWidth * r.stats.repeats + 1);
    const h = r.spec.heading;
    expect(r.rows[0].stitches, what).toBe(h === 'mesh' ? (r.stats.foundation - 1) / 3 + 1 : h === 'arches' ? (r.stats.foundation - 1) / r.stats.headingPeriod! + 1 : r.stats.foundation);
  }
  // the round rule leaves rows alone (n/a), as docs/edging_designer.md says it must
  expect(roundRuleSilent(r.pattern!, THREAD), what).toBe(true);
  expect(r.stats.yarnM, what).toBeGreaterThan(0);
  expect(r.stats.yarnPerRepeatM, what).toBeGreaterThan(0);
}

/** US and UK texts make the same graph, and the printer's UK translation of the US text does too. */
function expectRoundTrip(spec: EdgingSpec, us: EdgingResult, what: string) {
  const uk = generateEdging({ ...spec, terms: 'UK' }, THREAD, { yarnPerRepeat: false });
  expect(withoutHeadingWarning(uk.diagnostics), what).toEqual([]);
  expect(uk.text).toMatch(/^terms: UK$/m);
  expect(graphOf(uk.pattern!), what).toBe(graphOf(us.pattern!));
  const printed = print(parse(us.text).ast, { terms: 'UK' });
  const back = compilePattern(printed);
  expect(withoutHeadingWarning(back.diagnostics.filter((d) => d.severity !== 'info')), what).toEqual([]);
  expect(graphOf(back.pattern!), what).toBe(graphOf(us.pattern!));
}

const PRESET_HASHES: Record<string, string> = {};
const PINNED: Record<string, string> = {
  'cluster-scallop': 'a4f9fd86', 'corded-shell': '75642ea5', 'filet-checks': '47e958a3', 'filet-diamond': '288e6e5a',
  fringe: '663f5e16', 'mesh-picot': '7296a2a0', points: '658ea2f3', 'popcorn-band': '39e72109',
  'puff-insertion': '788693da', scallop: 'e61bba9c', 'v-insertion': '8060d59c', 'v-shell': '9a52dfbf',
  // round 2 (the twelve above are unchanged)
  'arch-insertion': '63f6ebe2', 'clover-rings': '569bf088', 'crosswise-fan': '2ec14a11', 'crosswise-picot-mesh': 'dbc7fdf4',
  'fan-arches': 'ef59c654', 'frame-crab': 'c2857876', 'frame-fan-arches': '805ae95a', 'frame-filet': '355d366c',
  'frame-scallop': '4fb26ef3', 'graduated-fans': '55c1b796', 'picot-arch-lace': '19037fb7', 'ring-trim': '8b93de78',
  'shell-v-insertion': 'ae6042d0', 'trefoil-mesh': '48289650',
  // round 3 (the twenty-six above are unchanged)
  'crosswise-frame': '74baa8d6', 'crosswise-insertion': '5bb56e66', 'knot-shell-v': 'b7d9e5c0', 'roll-fans': 'c9d256e5',
  // round 4 (the thirty above are unchanged)
  'ring-band': '607c029d',
};

describe('edging presets', () => {
  it('has 8 to 31 presets with unique ids, showing every layer, heading and way of working', () => {
    expect(EDGING_PRESETS.length).toBeGreaterThanOrEqual(8);
    // a gallery-size bound (30 until round 4 added the ring band)
    expect(EDGING_PRESETS.length).toBeLessThanOrEqual(31);
    const used = new Set(EDGING_PRESETS.flatMap((p) => [...p.spec.body, ...(p.spec.edge ? [p.spec.edge] : [])].map((l) => l.kind)));
    for (const k of [...BODY_ORDER, ...EDGE_ORDER]) expect(used.has(k), k).toBe(true);
    for (const h of HEADINGS) expect(EDGING_PRESETS.some((p) => p.spec.heading === h.id && !p.spec.crosswise), h.id).toBe(true);
    expect(EDGING_PRESETS.filter((p) => p.spec.length.mode === 'frame').length).toBeGreaterThanOrEqual(4);
    expect(EDGING_PRESETS.filter((p) => p.spec.crosswise).length).toBeGreaterThanOrEqual(2);
    expect(new Set(EDGING_PRESETS.map((p) => p.id)).size).toBe(EDGING_PRESETS.length);
    expect(EDGING_PRESETS.some((p) => p.spec.kind === 'insertion')).toBe(true);
    expect(EDGING_PRESETS.some((p) => p.spec.kind === 'edging')).toBe(true);
  });
  for (const p of EDGING_PRESETS) {
    it(`${p.id}: compiles clean, lies flat, round-trips US/UK`, () => {
      const r = generateEdging(p.spec, THREAD);
      expectValid(r, p.id);
      expectRoundTrip(p.spec, r, p.id);
      const w = generateEdging(p.spec, WORSTED, { yarnPerRepeat: false });
      expect(withoutHeadingWarning(w.diagnostics), `${p.id} worsted`).toEqual([]);
      PRESET_HASHES[p.id] = hash(r.text);
    });
  }
  it('pinned texts', () => {
    expect(PRESET_HASHES).toEqual(PINNED);
  });
});

describe('surprise me', () => {
  it('is deterministic in the seed', () => {
    expect(randomEdging(42)).toEqual(randomEdging(42));
    expect(JSON.stringify(randomEdging(1))).not.toBe(JSON.stringify(randomEdging(2)));
  });
  // generators v7 removed the draws of versions 1-5 (and their pinned hashes); this keeps the
  // properties those tests protected, for the one draw left: clean, flat, counted, round-tripping,
  // the whole catalogue drawn, the arch heading fitted, rings with rows worked over them
  it('200 seeds compile clean, lie flat and round-trip; the whole catalogue turns up', () => {
    const kinds = new Set<string>();
    const heads = new Set<string>();
    let fitted = 0, rings = 0;
    for (let s = 0; s < 200; s++) {
      const spec = randomEdging(s);
      expect(spec.seedVersion, `seed ${s}`).toBe(RANDOM_LATEST);
      expect(spec.gen, `seed ${s}`).toBe(GEN_LATEST);
      const r = generateEdging(spec, THREAD, { yarnPerRepeat: s % 10 === 0 });
      expect(r.diagnostics, `seed ${s}`).toEqual([]);
      expect(r.warnings, `seed ${s}`).toEqual([]);
      for (const row of r.rows) expect(row.class, `seed ${s} ${row.label}`).toBe('flat');
      r.rows.forEach((row, i) => expect(r.pattern!.graph.rounds[i].stitchCount, `seed ${s} ${row.label}`).toBe(row.stitches));
      expect(r.text).toMatch(new RegExp(`seed ${s}, surprise v${RANDOM_LATEST}`));
      if (s % 10 === 0) expectRoundTrip(spec, r, `seed ${s}`);
      for (const l of [...spec.body, ...(spec.edge ? [spec.edge] : [])]) kinds.add(l.kind);
      heads.add(spec.heading);
      if (r.stats.headingPeriod && r.stats.headingPeriod !== 4) fitted++;
      const i = r.rows.findIndex((x) => x.layer === 'ring-band');
      if (i >= 0 && i < r.rows.length - 1) rings++;
    }
    expect([...kinds].sort()).toEqual([...BODY_ORDER, ...EDGE_ORDER].sort());
    expect(heads.size).toBe(4);
    expect(fitted).toBeGreaterThan(0);
    expect(rings).toBeGreaterThan(0);
  });
});

describe('row check and length', () => {
  it('a thin heading under tall points is flagged as too deep', () => {
    const r = generateEdging({ v: 1, kind: 'edging', heading: 'sc', body: [], edge: { kind: 'points', params: { size: 8 } }, length: { mode: 'repeats', repeats: 4 } }, THREAD, { yarnPerRepeat: false });
    expect(r.diagnostics).toEqual([]);
    expect(r.warnings.some((w) => /deeper than 1.5/.test(w))).toBe(true);
  });
  it('a puff row with one chain between puffs is 10 % long and is said to wave', () => {
    const r = generateEdging({ v: 1, kind: 'insertion', heading: 'sc', body: [{ kind: 'clusters', params: { cluster: 'puff', gap: 1 } }], length: { mode: 'repeats', repeats: 10 } }, THREAD, { yarnPerRepeat: false });
    expect(r.diagnostics).toEqual([]);
    const puff = r.rows.find((x) => x.layer === 'clusters')!;
    expect(puff.class).toBe('ruffle');
    expect(r.warnings.some((w) => /wave/.test(w))).toBe(true);
  });
  it('a popcorn row over a mesh gets a solid row first', () => {
    const r = generateEdging({ v: 1, kind: 'edging', heading: 'mesh', body: [{ kind: 'popcorn' }], edge: { kind: 'crab' }, length: { mode: 'repeats', repeats: 4 } }, THREAD, { yarnPerRepeat: false });
    expectValid({ ...r, stats: { ...r.stats, yarnPerRepeatM: 1 } }, 'popcorn over mesh');
    expect(r.rows[1].auto).toBe(true);
    expect(r.rows[2].layer).toBe('popcorn');
  });
  it('length in cm and round a square', () => {
    const base: EdgingSpec = { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'scallops', params: { size: 7 } }, length: { mode: 'cm', cm: 30 } };
    const r = generateEdging(base, THREAD, { yarnPerRepeat: false });
    expect(Math.abs(r.stats.lengthMm - 300)).toBeLessThanOrEqual(r.stats.repeatMm / 2 + 3);
    const sq = generateEdging({ ...base, length: { mode: 'square', sideCm: 10 } }, THREAD, { yarnPerRepeat: false });
    expect(sq.stats.repeats).toBe(4 * sq.stats.perSide! + 4);
    expect(sq.notes.join(' ')).toMatch(/Corners are not turned/);
    expectValid({ ...sq, stats: { ...sq.stats, yarnPerRepeatM: 1 } }, 'square');
  });
  it('insertions mirror their body and close like their heading', () => {
    const r = generateEdging({ v: 1, kind: 'insertion', heading: 'dc', body: [{ kind: 'mesh' }, { kind: 'vstitch' }], length: { mode: 'repeats', repeats: 6 } }, THREAD, { yarnPerRepeat: false });
    expect(r.rows.map((x) => x.layer)).toEqual(['heading', 'mesh', 'vstitch', 'mesh', 'solid']);
    expect(r.rows[r.rows.length - 1].role).toBe('closing');
  });
});

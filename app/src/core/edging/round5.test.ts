/**
 * Round 5 of the edging designer (generator 2): mitred frames whose Row 1 turns the corners and whose
 * increases are sized from the foundation, crosswise frames whose corners turn a right angle (or say
 * they cannot), the corrected presets shown under the old labels, "Surprise me" version 5 — and the
 * identity of everything that was live before it (decision 55: hashes taken from the tree before the
 * change, which equalled origin/main for core/edging).
 */
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../notation';
import { paramSetById } from '../params';
import { stripSrc } from '../graph';
import { layoutChart } from '../chart';
import {
  ALL_EDGING_PRESETS, CROSS_CORNER_TOL_DEG, EDGING_PRESETS, EDGING_PRESET_GALLERY, GEN_LATEST, RANDOM_LATEST, ROLL_WRAPS_PER_SC,
  cornerPlan, cornerPlan2, edgingPresetById, generateEdging, randomEdging, rollWidthSc, type EdgingSpec, type RandomVersion,
} from './index';
import { withoutHeadingWarning, withoutHeadingWarningText } from './headingWarning';

const THREAD = paramSetById('thread-10_1.5mm')!;
const WORSTED = paramSetById('worsted-4_5.0mm')!;
const opts = { yarnPerRepeat: false };
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

// ---- identity (recorded before round 5 from the live tree; thread-10, text of generateEdging) ----
const BEFORE: Record<string, string> = {
  scallop: 'e61bba9c', 'mesh-picot': '7296a2a0', 'v-shell': '9a52dfbf', points: '658ea2f3', fringe: '663f5e16', 'corded-shell': '75642ea5',
  'cluster-scallop': 'a4f9fd86', 'filet-diamond': '288e6e5a', 'filet-checks': '47e958a3', 'popcorn-band': '39e72109', 'puff-insertion': '788693da',
  'v-insertion': '8060d59c', 'fan-arches': 'ef59c654', 'graduated-fans': '55c1b796', 'picot-arch-lace': '19037fb7', 'trefoil-mesh': '48289650',
  'ring-trim': '8b93de78', 'clover-rings': '569bf088', 'arch-insertion': '63f6ebe2', 'shell-v-insertion': 'ae6042d0', 'crosswise-fan': '2ec14a11',
  'crosswise-picot-mesh': 'dbc7fdf4', 'frame-scallop': '4fb26ef3', 'frame-fan-arches': '805ae95a', 'frame-filet': '355d366c', 'frame-crab': 'c2857876',
  'knot-shell-v': 'b7d9e5c0', 'roll-fans': 'c9d256e5', 'ring-band': '607c029d', 'crosswise-insertion': '5bb56e66', 'crosswise-frame': '74baa8d6',
};
/** per version: the hash of the 100 text hashes of seeds 0-99, and single seeds */
const RANDOM_BEFORE: Record<number, string> = { 1: 'c3a7fc4a', 2: 'd36b02c0', 3: '305ac7c2', 4: 'ccfd168a' };
const SEEDS_BEFORE: [RandomVersion, number, string][] = [[1, 7, '87bbd0cd'], [2, 42, '64358538'], [3, 13, '6b5e5f31'], [4, 99, '442c1694']];
const REPLACED = ['frame-scallop', 'frame-fan-arches', 'frame-filet', 'frame-crab', 'crosswise-frame'];

describe('identity: everything live before round 5 writes the same text', () => {
  it('all 31 presets, by their ids (the replaced ones hidden, still loadable)', () => {
    expect(EDGING_PRESETS.length).toBe(31);
    for (const p of EDGING_PRESETS) expect(hash(generateEdging(p.spec, THREAD, opts).text), p.id).toBe(BEFORE[p.id]);
    for (const id of Object.keys(BEFORE)) expect(hash(generateEdging(edgingPresetById(id)!.spec, THREAD, opts).text), id).toBe(BEFORE[id]);
  });
  it('Surprise me versions 1-4, seeds 0-99', () => {
    for (const v of [1, 2, 3, 4] as RandomVersion[]) {
      const hs: string[] = [];
      for (let s = 0; s < 100; s++) hs.push(hash(generateEdging(randomEdging(s, v), THREAD, opts).text));
      expect(hash(hs.join(',')), `v${v}`).toBe(RANDOM_BEFORE[v]);
    }
    for (const [v, s, h] of SEEDS_BEFORE) expect(hash(generateEdging(randomEdging(s, v), THREAD, opts).text), `v${v} seed ${s}`).toBe(h);
  });
  it('generator 2 changes frames (and the two-row fan, no preset) only: every other preset writes the same text with gen 2', () => {
    for (const p of EDGING_PRESETS.filter((x) => x.spec.length.mode !== 'frame')) {
      expect(generateEdging({ ...p.spec, gen: 2 }, THREAD, opts).text, p.id).toBe(generateEdging(p.spec, THREAD, opts).text);
    }
  });
});

describe('presets: the corrected frames under the old labels', () => {
  it('the gallery keeps 31 entries, labels and order; the replaced ids are hidden and point to their successors', () => {
    expect(EDGING_PRESET_GALLERY.length).toBe(31);
    expect(EDGING_PRESET_GALLERY.map((p) => p.label)).toEqual(EDGING_PRESETS.map((p) => p.label));
    expect(EDGING_PRESET_GALLERY.some((p) => p.hidden)).toBe(false);
    expect(ALL_EDGING_PRESETS.length).toBe(36);
    expect(new Set(ALL_EDGING_PRESETS.map((p) => p.id)).size).toBe(36);
    for (const id of REPLACED) {
      const old = edgingPresetById(id)!;
      expect(old.hidden, id).toBe(true);
      expect(old.spec).toEqual(EDGING_PRESETS.find((p) => p.id === id)!.spec);
      expect(old.spec.gen, id).toBeUndefined();
      const n = edgingPresetById(old.replacedBy!)!;
      expect(n.id, id).toBe(`${id}-2`);
      expect(n.spec.gen, id).toBe(GEN_LATEST);
      expect(n.label).toBe(old.label);
      expect(EDGING_PRESET_GALLERY.indexOf(n)).toBe(EDGING_PRESETS.findIndex((p) => p.id === id));
    }
  });
  for (const id of REPLACED.map((x) => `${x}-2`)) {
    it(`${id}: compiles clean, lies flat, round-trips US/UK, also in worsted`, () => {
      const p = edgingPresetById(id)!;
      const r = generateEdging(p.spec, THREAD);
      expect(withoutHeadingWarning(r.diagnostics), id).toEqual([]);
      expect(withoutHeadingWarningText(r.warnings), id).toEqual([]);
      const g = r.pattern!.graph;
      expect(g.rounds.length).toBe(r.rows.length);
      r.rows.forEach((row, i) => {
        expect(g.rounds[i].stitchCount, `${id} ${row.label}`).toBe(row.stitches);
        expect(row.class, `${id} ${row.label} ${row.e}`).toBe('flat');
      });
      const uk = generateEdging({ ...p.spec, terms: 'UK' }, THREAD, opts);
      expect(withoutHeadingWarning(uk.diagnostics)).toEqual([]);
      expect(JSON.stringify(stripSrc(uk.pattern!).graph)).toBe(JSON.stringify(stripSrc(r.pattern!).graph));
      const back = compilePattern(print(parse(r.text).ast!, { terms: 'UK' })).pattern!;
      expect(JSON.stringify(stripSrc(back).graph)).toBe(JSON.stringify(stripSrc(r.pattern!).graph));
      const w = generateEdging(p.spec, WORSTED, opts);
      expect(withoutHeadingWarning(w.diagnostics), `${id} worsted`).toEqual([]);
      expect(withoutHeadingWarningText(w.warnings), `${id} worsted`).toEqual([]);
      expect(r.text).not.toBe(generateEdging(edgingPresetById(id.replace(/-2$/, ''))!.spec, THREAD, opts).text);
    });
  }
});

describe('mitred frames, generator 2', () => {
  const base: EdgingSpec = { v: 1, kind: 'edging', heading: 'sc', body: [{ kind: 'solid', params: { st: 'dc' } }], edge: { kind: 'scallops', params: { size: 7 } }, length: { mode: 'frame', widthCm: 20, heightCm: 15 }, gen: 2 };
  it('Row 1 turns the corners (3 sc in each corner chain, 2 in the first and last); Row 2 works (a dc, ch 1, a dc) in each corner\'s centre stitch', () => {
    const r = generateEdging(base, THREAD, opts);
    const [kW, kH] = r.stats.sides!;
    expect(r.rows[0].stitches).toBe(r.stats.foundation + 8);
    expect(r.text).toMatch(/^Row 1: ch \d+, 2 sc in 2nd ch from hook, sc in next \d+ ch, 3 sc in next ch, .*, 2 sc in next ch\. \(\d+\)$/m);
    expect(r.text.match(/^Row 1:.*$/m)![0].match(/3 sc in next ch/g)!.length).toBe(3);
    expect(r.rows[1].corner).toEqual({ st: 'dc', arms: 2 });
    expect(r.text).toMatch(/^Row 2: ch 3, 3 dc in next st, .*\(2 dc, ch 1, 2 dc\) in next st/m);
    // Row 2 gains 2a − 1 stitches at each corner and 2a at the split one: (2·2 − 1)·3 + 2·2 = 13
    expect(r.rows[1].stitches - r.rows[0].stitches).toBe(13);
    expect(kW).toBeGreaterThan(kH);
    expect(r.notes.join(' ')).toMatch(/Row 1 included/);
    expect(r.rows[0].explain).toMatch(/inner corners are sharp/);
  });
  it('each row\'s top is as long as its height above the foundation needs (corner chains a chain wide), within 3 %', () => {
    for (const p of REPLACED.slice(0, 4)) {
      const r = generateEdging(edgingPresetById(`${p}-2`)!.spec, THREAD, opts);
      for (const row of r.rows.filter((x) => x.role !== 'edge')) expect(Math.abs(row.e), `${p} ${row.label}`).toBeLessThan(0.03);
    }
  });
  it('every heading and layer still turns its corners on a small frame; the chart draws it mitred', () => {
    for (const heading of ['sc', 'dc', 'mesh', 'arches'] as const) {
      for (const kind of ['solid', 'mesh', 'vstitch', 'shells', 'arches'] as const) {
        const spec: EdgingSpec = { v: 1, kind: 'edging', heading, body: [{ kind: 'solid', params: { st: 'dc' } }, { kind }], edge: { kind: 'scallops' }, length: { mode: 'frame', widthCm: 6, heightCm: 4 }, gen: 2 };
        const r = generateEdging(spec, THREAD, opts);
        const what = `${heading} ${kind}`;
        expect(r.diagnostics, what).toEqual([]);
        r.rows.forEach((row, i) => expect(r.pattern!.graph.rounds[i].stitchCount, `${what} ${row.label}`).toBe(row.stitches));
        expect(r.rows.every((x) => x.class === 'flat'), `${what} ${r.rows.map((x) => x.e.toFixed(2))}`).toBe(true);
        expect(layoutChart(r.pattern!.graph, THREAD).mitre, what).toBeTruthy();
      }
    }
  });
  it('the chart draws the frame presets\' small frames mitred', () => {
    for (const id of REPLACED.slice(0, 4).map((x) => `${x}-2`)) {
      const spec = edgingPresetById(id)!.spec;
      const mm = generateEdging(spec, THREAD, opts).stats.repeatMm;
      const r = generateEdging({ ...spec, length: { mode: 'frame', widthCm: (3 * mm) / 10, heightCm: (2 * mm) / 10 } }, THREAD, opts);
      expect(r.stats.sides, id).toEqual([3, 2]);
      expect(layoutChart(r.pattern!.graph, THREAD).mitre, id).toBeTruthy();
    }
  });
});

describe('crosswise frames, generator 2', () => {
  const cross = (size: number): EdgingSpec => ({ v: 1, kind: 'edging', heading: 'sc', body: [], crosswise: { band: 'solid', size, fan: 7, loop: 5, shape: 'graduated' }, length: { mode: 'frame', widthCm: 12, heightCm: 9 }, gen: 2 });
  it('cornerPlan2: pairs of mixed widths, the sum nearest 90° (generator 1 kept to one width)', () => {
    const deg = (a: number) => (a * 180) / Math.PI;
    expect(deg(cornerPlan(5, THREAD).angle)).toBeCloseTo(72.6, 0);
    expect(cornerPlan2(5, THREAD).ks).toEqual([3]);
    expect(cornerPlan2(7, THREAD).ks).toEqual([6, 4]);
    expect(Math.abs(deg(cornerPlan2(7, THREAD).angle) - 90)).toBeLessThan(CROSS_CORNER_TOL_DEG);
    for (let W = 7; W <= 12; W++) expect(Math.abs(deg(cornerPlan2(W, THREAD).angle) - 90), `${W}`).toBeLessThan(CROSS_CORNER_TOL_DEG);
  });
  it('a 7-stitch band turns each corner with a pair over 6, a whole point, a pair over 4; the four corners add to 360° within the tolerance', () => {
    const r = generateEdging(cross(7), THREAD, opts);
    expect(withoutHeadingWarning(r.diagnostics)).toEqual([]);
    expect(withoutHeadingWarningText(r.warnings)).toEqual([]);
    expect(r.rows.every((x) => x.class === 'flat')).toBe(true);
    const corners = r.rows.filter((x) => /^corner/.test(x.summary));
    expect(corners.length).toBe(4);
    expect(Math.abs(4 * (1 + corners[0].e) * 90 - 360)).toBeLessThan(4 * CROSS_CORNER_TOL_DEG);
    expect(r.text).toMatch(/dc in next 6 sts, leave rem sts unworked/);
    expect(r.text).toMatch(/dc in next 4 sts, leave rem sts unworked/);
    expect(r.notes.join(' ')).toMatch(/over the outer 6, then 4 stitches/);
    // the heading passes each corner's two pairs of short rows
    expect((r.text.match(/sk next 2 row ends/g) ?? []).length).toBe(8);
  });
  it('a band that cannot turn a right angle says so and is worked straight, not as a frame that does not close', () => {
    for (const size of [4, 5, 6]) {
      const r = generateEdging(cross(size), THREAD, opts);
      expect(r.diagnostics, `${size}`).toEqual([]);
      expect(r.warnings.some((w) => /cannot turn a right angle.*frame would not close.*a band of 7 stitches turns its corners/.test(w)), `${size}`).toBe(true);
      expect(r.rows.some((x) => /^corner/.test(x.summary)), `${size}`).toBe(false);
      expect(r.stats.sides, `${size}`).toBeUndefined();
    }
  });
});

describe('surprise me, version 5', () => {
  it('the latest: version 4\'s draw, written by generator 2 (same rows; only the header names v5)', () => {
    expect(RANDOM_LATEST).toBe(5);
    for (let s = 0; s < 100; s++) {
      const a = randomEdging(s, 4), b = randomEdging(s, 5);
      expect(b.gen, `${s}`).toBe(2);
      expect({ ...b, gen: undefined, seedVersion: 4 }).toEqual({ ...a, gen: undefined });
      expect(generateEdging(b, THREAD, opts).text.replace('surprise v5', 'surprise v4'), `${s}`).toBe(generateEdging(a, THREAD, opts).text);
    }
  });
});

describe('roll width: a named nominal parameter', () => {
  it('a roll of w wraps is max(1, w / 5) sc wide (not measured); the preset is unchanged', () => {
    expect(ROLL_WRAPS_PER_SC).toBe(5);
    expect(rollWidthSc(10)).toBe(2);
    expect(rollWidthSc(3)).toBe(1);
  });
});

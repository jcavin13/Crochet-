/**
 * Round four of the motif vocabulary (docs/round_catalogue.md, docs/design_principles.md): spoke
 * wheels from the ring (#33, P11), circle to square in one round with bridged corners (#25), blocks
 * and bars with a deep fan border (#28) and lacy corners — five presets, random version 6 — and
 * generator 3's planner lookahead (issue M14: random octagons 6 and 9 of version 4).
 */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import { designMotif, MOTIF_PRESETS, partialMotif, partsFor, planMotif, randomMotif } from '.';
import type { MotifSpec } from './spec';

const W = paramSetById('worsted-4_5.0mm')!;
const DK = paramSetById('dk-3_4.0mm')!;
const ROUND4 = ['wheel-square', 'fan-border-square', 'spoke-hexagon', 'lacy-corner-square', 'lacy-mesh-square'];
const NEW_KINDS = ['wheel-start', 'bridge', 'block-bar', 'edge-fans'];
const clean = (text: string) => compilePattern(text).diagnostics.filter((x) => x.severity !== 'info').map((x) => x.message);
const preset = (id: string) => MOTIF_PRESETS.find((p) => p.id === id)!.spec;

describe('round-four elements', () => {
  it('the presets compile, lie flat and are seen as their polygon, in both yarns', () => {
    for (const P of [W, DK]) for (const id of ROUND4) {
      const d = designMotif(preset(id), P);
      expect(clean(d.text), id).toEqual([]);
      expect(d.flat, id).toBe(true);
      expect(d.extras.flatness!.polygon?.n, id).toBe(d.extras.plan.n);
      expect(d.warnings, id).toEqual([]);
    }
  }, 120_000);
  it('each element is written as the vintage pieces write it', () => {
    const wheel = designMotif(preset('wheel-square'), W).text;
    // 16 tall spokes in a chain ring; then three spaces filled per side and the fourth bridged
    expect(wheel).toMatch(/^Rnd 1[^\n]*ch \d+, join to form ring, ch \d+ \(counts as d?tr, ch \d\), \*d?tr in ring, ch \d\* x15/m);
    expect(wheel).toMatch(/^Rnd 2[^\n]*ch \d+, sk next ch-\d sp, \d dc in next ch-\d sp, \d dc in next ch-\d sp/m);
    const fans = designMotif(preset('fan-border-square'), W).text;
    expect(fans).toMatch(/^Rnd 4[^\n]*ch \d, sk next \d sts?, dc in next \d sts/m);
    expect(fans).toMatch(/^Rnd 5[^\n]*\d tr in next ch-\d sp, ch \d/m);
    const lacy = designMotif(preset('lacy-corner-square'), W).text;
    expect(lacy).toMatch(/\(sc, ch 2, sc, ch 3, sc, ch 2, sc\) in next ch-\d sp/);
  }, 60_000);
  it('half and quarter motifs keep the full edges', () => {
    for (const id of ROUND4) {
      const d = designMotif(preset(id), W);
      for (const part of partsFor(d.shape)) {
        const h = partialMotif(d, part, W)!;
        expect(clean(h.text), `${id} ${part}`).toEqual([]);
        for (const f of h.edge.parts!.filter((p) => p.kind === 'full')) expect(f.stitches, `${id} ${part}`).toBe(d.edge.stitchesPerSide);
      }
    }
  }, 120_000);
  it('lacy corners are generator 3 only: before it a pinned lacy corner is no choice', () => {
    const spec = preset('lacy-corner-square');
    const old = designMotif({ ...spec, gen: 2 }, W);
    expect(old.text).not.toMatch(/ch 3, sc, ch 2, sc\)/);
    expect(old.warnings.join(' ')).toMatch(/Lace arches: no way to work it/);
  });
});

describe('random version 6', () => {
  it('draws the new elements; every motif compiles, lies flat and is seen as its polygon', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const s = randomMotif(seed, { version: 6 });
      expect(s.gen).toBe(3);
      s.layers.forEach((l) => seen.add(l.kind));
      const d = designMotif(s, W);
      expect(clean(d.text), `${seed}`).toEqual([]);
      expect(d.flat, `${seed}`).toBe(true);
      if (s.shape !== 'circle') expect(d.extras.flatness!.polygon, `${seed}`).toBeTruthy();
    }
    expect(['wheel-start', 'bridge'].every((k) => seen.has(k))).toBe(true);
  }, 300_000);
  it('versions 1–5 never draw a round-four element and keep their generator', () => {
    for (const version of [1, 2, 3, 4, 5] as const) for (let seed = 1; seed <= 100; seed++) {
      const s = randomMotif(seed, { version });
      expect(s.layers.some((l) => NEW_KINDS.includes(l.kind) || String(l.params?.corner ?? '').startsWith('lp-')), `v${version}:${seed}`).toBe(false);
      expect(s.gen, `v${version}:${seed}`).toBe(version >= 4 ? 2 : undefined);
    }
  });
});

describe('generator 3: planner lookahead (M14)', () => {
  const oct = (seed: number, version: 4 | 6) => randomMotif(seed, { version, shape: 'octagon', rounds: [3, 8] });
  it('octagon 6 of version 4: generator 2 is judged a circle, generator 3 a flat octagon', () => {
    const s = oct(6, 4);
    const before = designMotif(s, W);
    expect(before.extras.flatness!.polygon).toBeFalsy();
    const after = designMotif({ ...s, gen: 3 } as MotifSpec, W);
    expect(after.flat).toBe(true);
    expect(after.extras.flatness!.polygon?.n).toBe(8);
  }, 60_000);
  it('octagon 9 of version 4 has no plan that lies flat (moss on a small start, then a loop fringe): it stays as it is; version 6 draws again', () => {
    const s = oct(9, 4);
    expect(designMotif(s, W).flat).toBe(false);
    expect(designMotif({ ...s, gen: 3 } as MotifSpec, W).flat).toBe(false);
    for (const seed of [6, 9]) {
      const d = designMotif(oct(seed, 6), W);
      expect(d.flat, `${seed}`).toBe(true);
      expect(d.extras.flatness!.polygon?.n, `${seed}`).toBe(8);
    }
  }, 120_000);
  it('a plan that already lies flat is not changed by the lookahead', () => {
    for (const id of ['classic-granny', 'granny-octagon', 'bobble-flower-octagon']) {
      const s = preset(id);
      const a = planMotif({ ...s, gen: 2 }, W), b = planMotif({ ...s, gen: 3 }, W);
      if (a.rounds.every((r) => r.pred.cls === 'flat' && !r.pred.loose)) expect(b.rounds.map((r) => r.params), id).toEqual(a.rounds.map((r) => r.params));
    }
  });
});

describe('joins at picots or loops only (spec/project.md 4), generator 3', () => {
  it('a gen-3 picot or loop edge joins as you go at its picots / loops; earlier designs as before', async () => {
    const { joinUnitOf } = await import('./layout/emit');
    const { blanketParams } = await import('../blanket');
    const { DEFAULT_SPEC, checkProject, planLayout } = await import('./layout');
    expect(joinUnitOf(designMotif(preset('picot-join-square'), W))).toBe('picots');
    expect(joinUnitOf(designMotif(preset('fan-border-square'), W))).toBe('loops');
    // the same edges made with generator 2 (every saved design before it) join stitch to stitch
    expect(joinUnitOf(designMotif({ ...preset('picot-join-square'), gen: 2 }, W))).toBeUndefined();
    expect(joinUnitOf(designMotif(preset('scallop-square'), W))).toBeUndefined();
    expect(joinUnitOf(designMotif(preset('classic-granny'), W))).toBeUndefined();
    const P = blanketParams('worsted-4_5.0mm');
    for (const [id, at] of [['picot-join-square', 'picots'], ['fan-border-square', 'loops']] as const) {
      const d = { ...designMotif(preset(id), P), id: 'x' };
      const spec = { ...DEFAULT_SPEC, tiling: 'square-grid' as const, region: { kind: 'rect' as const, cols: 2, rows: 2 }, kinds: { A: { designs: [{ id: 'x', weight: 1, colorways: [] }], blocks: 'checkerboard' as const } }, join: { method: 'jayg' as const, color: 'A' }, border: { enabled: false, rounds: [] } };
      const c = checkProject(planLayout(spec, [d], P), { params: P, mode: 'full', noFlatness: true });
      expect(c.status, id).toBe('ok');
      expect(c.emit.fallbacks, id).toEqual([]);
      expect(c.text, id).toContain(`joining side 4 to side 2 of Motif 1 at ${at}.`);
      expect(c.text, id).toMatch(new RegExp(`side \\d to side \\d of Motif \\d at ${at} and side \\d to side \\d of Motif \\d at ${at}`));
    }
  }, 120_000);
});

// The crab-stitch edge of the motif designer (notation 3.14): a last round of reverse sc worked
// backwards round circles and polygons, `ch 1, do not turn`, rsc into each corner (3 by default). It
// compiles with zero diagnostics, is reversed in the graph, keeps the corners, solves flat, and can
// only be the last round. "Surprise me" version 2 can finish with it; version 1 is unchanged.
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import { designMotif, randomMotif, type MotifSpec } from '.';
import { MOTIF_PRESETS } from './presets';

const W = paramSetById('worsted-4_5.0mm')!;
const T = paramSetById('thread-10_1.5mm')!;

const SPECS: Record<string, MotifSpec> = {
  'granny square': { v: 1, shape: 'square', layers: [{ kind: 'granny-start' }, { kind: 'granny' }, { kind: 'edge' }, { kind: 'edge-crab' }] },
  'granny square, straight onto the granny round': { v: 1, shape: 'square', layers: [{ kind: 'granny-start' }, { kind: 'granny' }, { kind: 'edge-crab' }] },
  'hexagon': { v: 1, shape: 'hexagon', layers: [{ kind: 'granny-start' }, { kind: 'granny' }, { kind: 'edge-crab' }] },
  'solid triangle': { v: 1, shape: 'triangle', layers: [{ kind: 'solid-start' }, { kind: 'solid' }, { kind: 'edge-crab' }] },
  'circle on loops': { v: 1, shape: 'circle', repeats: 8, layers: [{ kind: 'ring' }, { kind: 'band' }, { kind: 'loops' }, { kind: 'edge-crab' }] },
  'circle on a band': { v: 1, shape: 'circle', repeats: 8, layers: [{ kind: 'ring' }, { kind: 'band' }, { kind: 'edge-crab' }] },
};

describe('motif crab-stitch edge', () => {
  for (const [name, spec] of Object.entries(SPECS)) {
    for (const P of [W, T]) {
      it(`${name} (${P.id})`, () => {
        const d = designMotif(spec, P);
        const c = compilePattern(d.text);
        expect(c.diagnostics.filter((x) => x.severity !== 'info'), d.text).toEqual([]);
        expect(d.warnings.filter((w) => /Compiler|skipped/.test(w))).toEqual([]);
        const last = d.rounds![d.rounds!.length - 1];
        expect(last.kind).toBe('edge-crab');
        expect(last.text).toMatch(/ch 1, do not turn, /);
        expect(last.text).not.toMatch(/\b(sc|hdc|dc) in next/);
        const g = c.pattern!.graph;
        const lr = g.rounds[g.rounds.length - 1];
        expect(lr.reversed).toBe(true);
        expect(g.nodes.filter((nd) => nd.round === g.rounds.length - 1 && nd.type === 'rsc').length).toBe(lr.stitchCount);
        for (const r of d.rounds!) expect(r.class, `${name} ${r.kind}: ${r.message}`).toBe('flat');
        if (spec.shape !== 'circle') expect([1, 2, 3, 5]).toContain(Number(last.params.corner));
        expect(designMotif(spec, P).text).toBe(d.text);
      });
    }
  }
  it('only as the last round: a crab edge before another layer is skipped with a warning', () => {
    const d = designMotif({ v: 1, shape: 'square', layers: [{ kind: 'granny-start' }, { kind: 'edge-crab' }, { kind: 'granny' }, { kind: 'edge' }] }, W);
    expect(d.rounds!.some((r) => r.kind === 'edge-crab')).toBe(false);
    expect(d.warnings.join(' ')).toMatch(/Crab-stitch edge\) can only be the last round/);
  });
  it('the crab-edged granny preset is flat and compiles', () => {
    const p = MOTIF_PRESETS.find((x) => x.id === 'crab-square')!;
    const d = designMotif(p.spec, W);
    expect(compilePattern(d.text).diagnostics.filter((x) => x.severity !== 'info')).toEqual([]);
    for (const r of d.rounds!) expect(r.class, `${r.kind}: ${r.message}`).toBe('flat');
  });
  it('surprise me: version 1 (the default) unchanged and never crab; version 2 sometimes finishes with it', () => {
    let crab = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const a = randomMotif(seed);
      expect(randomMotif(seed, { version: 1 })).toEqual(a);
      expect(a.layers.some((l) => l.kind === 'edge-crab')).toBe(false);
      const b = randomMotif(seed, { version: 2 });
      if (b.layers[b.layers.length - 1].kind === 'edge-crab') crab++;
    }
    expect(crab).toBeGreaterThan(0);
  });
});

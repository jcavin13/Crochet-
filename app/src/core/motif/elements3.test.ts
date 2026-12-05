// Motif designer, design elements round three: a tall-stitch cross start, turned ridge rounds, mesh
// borders, popcorn rows, loop-fringe and picot-scallop edges. Each compiles with zero diagnostics,
// round-trips through the notation printer (US and UK), is solved flat, is deterministic, and the
// Kerzman cross square's signature shape is reproduced. "Surprise me" version 3 draws them; versions 1
// and 2 are unchanged.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../notation';
import { compile, stripSrc } from '../graph';
import { buildSequences } from '../symmetry';
import { roundSignature } from '../mine/signature';
import { paramSetById } from '../params';
import { designMotif, randomMotif, type MotifSpec } from '.';
import { LAYERS } from './layers';
import { MOTIF_PRESETS } from './presets';
import { partialMotif } from './family';

const W = paramSetById('worsted-4_5.0mm')!;
const T = paramSetById('thread-10_1.5mm')!;
const NEW = ['cross-start', 'turned', 'mesh-border', 'popcorn-row', 'edge-fringe', 'edge-scallop'] as const;

const SPECS: Record<string, { spec: MotifSpec; kind: (typeof NEW)[number] }> = {
  'cross start, square': { kind: 'cross-start', spec: { v: 1, shape: 'square', layers: [{ kind: 'cross-start' }, { kind: 'solid', params: { st: 'sc' } }, { kind: 'edge' }] } },
  'cross start, hexagon': { kind: 'cross-start', spec: { v: 1, shape: 'hexagon', layers: [{ kind: 'cross-start', params: { st: 'tr' } }, { kind: 'solid' }, { kind: 'edge' }] } },
  'turned back-loop ridges': { kind: 'turned', spec: { v: 1, shape: 'square', layers: [{ kind: 'solid-start', params: { st: 'sc' } }, { kind: 'turned' }, { kind: 'turned' }, { kind: 'edge' }] } },
  'turned solid hexagon (both loops)': { kind: 'turned', spec: { v: 1, shape: 'hexagon', layers: [{ kind: 'solid-start', params: { st: 'sc' } }, { kind: 'turned', params: { loop: 'both' } }, { kind: 'turned', params: { loop: 'both' } }] } },
  'mesh border, square': { kind: 'mesh-border', spec: { v: 1, shape: 'square', layers: [{ kind: 'granny-start' }, { kind: 'solid' }, { kind: 'mesh-border' }, { kind: 'edge' }] } },
  'mesh border, hexagon': { kind: 'mesh-border', spec: { v: 1, shape: 'hexagon', layers: [{ kind: 'solid-start' }, { kind: 'solid' }, { kind: 'mesh-border' }, { kind: 'edge' }] } },
  'popcorn row, square': { kind: 'popcorn-row', spec: { v: 1, shape: 'square', layers: [{ kind: 'granny-start' }, { kind: 'solid' }, { kind: 'popcorn-row' }, { kind: 'edge' }] } },
  'popcorn row, triangle': { kind: 'popcorn-row', spec: { v: 1, shape: 'triangle', layers: [{ kind: 'granny-start' }, { kind: 'granny' }, { kind: 'popcorn-row' }, { kind: 'edge' }] } },
  'loop fringe, square': { kind: 'edge-fringe', spec: { v: 1, shape: 'square', layers: [{ kind: 'granny-start' }, { kind: 'solid' }, { kind: 'edge-fringe' }] } },
  'loop fringe, circle': { kind: 'edge-fringe', spec: { v: 1, shape: 'circle', repeats: 8, layers: [{ kind: 'ring' }, { kind: 'band' }, { kind: 'band' }, { kind: 'edge-fringe' }] } },
  'picot scallops, square on lace': { kind: 'edge-scallop', spec: { v: 1, shape: 'square', layers: [{ kind: 'granny-start' }, { kind: 'granny' }, { kind: 'lace' }, { kind: 'edge-scallop' }] } },
  'picot scallops, circle on loops': { kind: 'edge-scallop', spec: { v: 1, shape: 'circle', repeats: 8, layers: [{ kind: 'ring' }, { kind: 'band' }, { kind: 'loops' }, { kind: 'edge-scallop' }] } },
};

function roundTrips(text: string) {
  const c = compilePattern(text);
  expect(c.diagnostics.filter((x) => x.severity !== 'info'), text).toEqual([]);
  const g = stripSrc(c.pattern!).graph;
  const ast = parse(text).ast;
  for (const terms of ['US', 'UK'] as const) {
    const out = print(ast, { terms });
    const again = parse(out);
    expect(again.diagnostics.filter((d) => d.severity === 'error'), out).toEqual([]);
    const cc = compile(again.ast);
    expect(cc.diagnostics.filter((d) => d.severity !== 'info'), out).toEqual([]);
    expect(stripSrc(cc.pattern!).graph).toEqual(g);
  }
  return c.pattern!.graph;
}

describe('motif round-three layers: compile, round-trip US/UK, flat, deterministic', () => {
  for (const [name, { spec, kind }] of Object.entries(SPECS)) {
    for (const P of [W, T]) {
      it(`${name} (${P.id})`, () => {
        const d = designMotif(spec, P);
        expect(d.warnings.filter((w) => /Compiler|skipped|no way/.test(w)), d.text).toEqual([]);
        const g = roundTrips(d.text);
        const own = d.rounds!.filter((r) => r.kind === kind);
        expect(own.length, d.text).toBe(spec.layers.filter((l) => l.kind === kind).length);
        for (const r of d.rounds!) expect(r.class, `${name} ${r.kind}: ${r.message}`).toBe('flat');
        // the compiled counts are the ones the text announces
        expect(g.rounds.length).toBe(d.rounds!.length);
        expect(designMotif(spec, P).text).toBe(d.text);
      });
    }
  }
});

describe('motif round-three layers: what each round says', () => {
  it('cross start: tall stitches into a chain ring with long chain arcs, the arcs are the corners', () => {
    const d = designMotif({ v: 1, shape: 'square', layers: [{ kind: 'cross-start', params: { st: 'dtr', size: 6, ch: 9, ringCh: 12 } }, { kind: 'solid', params: { st: 'sc' } }] }, T);
    expect(d.rounds![0].text).toMatch(/ch 12, join to form ring, ch 5 \(counts as dtr\), 5 dtr in ring, \*ch 9, 6 dtr in ring\* x3, ch 9, join/);
    expect(d.rounds![1].text).toMatch(/in next ch-9 sp/);
  });
  it('turned round: "turn" then the turning chain, worked in the back loop, the compiled round turned', () => {
    const d = designMotif(SPECS['turned back-loop ridges'].spec, W);
    const own = d.rounds!.filter((r) => r.kind === 'turned');
    for (const r of own) expect(r.text).toMatch(/: turn, ch \d.*blo/);
    const g = compilePattern(d.text).pattern!.graph;
    const i = d.rounds!.indexOf(own[0]);
    expect(g.rounds[i].turned).toBe(true);
  });
  it('turned round: needs stitches below (skipped with a warning after a lace round)', () => {
    const d = designMotif({ v: 1, shape: 'square', layers: [{ kind: 'granny-start' }, { kind: 'granny' }, { kind: 'turned' }, { kind: 'edge' }] }, W);
    expect(d.rounds!.some((r) => r.kind === 'turned')).toBe(false);
    expect(d.warnings.join(' ')).toMatch(/Turned ridges/);
  });
  it('popcorn row: pc along the sides', () => {
    const d = designMotif(SPECS['popcorn row, square'].spec, W);
    expect(d.rounds!.find((r) => r.kind === 'popcorn-row')!.text).toMatch(/pc in next st, ch 1/);
  });
  it('picot scallops: (sc, picot, …, sc) over every space; not offered on a solid round', () => {
    const d = designMotif(SPECS['picot scallops, square on lace'].spec, W);
    expect(d.rounds!.find((r) => r.kind === 'edge-scallop')!.text).toMatch(/\(sc(, \d sc)?, picot, /);
    const solid = designMotif({ v: 1, shape: 'square', layers: [{ kind: 'granny-start' }, { kind: 'solid' }, { kind: 'edge-scallop' }] }, W);
    expect(solid.rounds!.some((r) => r.kind === 'edge-scallop')).toBe(false);
  });
  it('every new layer has its metadata', () => {
    for (const k of NEW) {
      const info = LAYERS[k];
      expect(info.label.length, k).toBeGreaterThan(2);
      expect(info.blurb.length, k).toBeGreaterThan(10);
      for (const d of info.params) expect(d.values.length, `${k}.${d.key}`).toBeGreaterThan(0);
    }
  });
});

describe('the Kerzman cross square (1883): the signature shape of its rounds 1, 4 and 5', () => {
  it('cross, sc cover, two turned back-loop ridges, a tr mesh border', () => {
    const d = designMotif({ v: 1, shape: 'square', layers: [{ kind: 'cross-start', params: { st: 'dtr', size: 6, ch: 9 } }, { kind: 'solid', params: { st: 'sc' } }, { kind: 'turned' }, { kind: 'turned' }, { kind: 'mesh-border', params: { st: 'tr', ch: 2 } }] }, T);
    const sig = (text: string) => { const g = compilePattern(text).pattern!.graph; const s = buildSequences(g); return g.rounds.map((_, r) => roundSignature(g, r, s)!); };
    const a = sig(d.text);
    const b = sig(readFileSync(new URL('../../../../data/corpus/vintage-kerzman-ridged-square-4.cro', import.meta.url), 'utf8'));
    expect({ key: a[0].key, numbers: a[0].numbers, repeats: a[0].repeats }).toEqual({ key: b[0].key, numbers: b[0].numbers, repeats: b[0].repeats });
    expect(a[3].key).toBe(b[3].key);
    expect(a[4].key).toBe(b[4].key);
  });
});

describe('motif round-three presets', () => {
  for (const id of ['ridged-cross-square', 'turned-hexagon', 'popcorn-row-square', 'scallop-square']) {
    it(`${id} compiles and is flat`, () => {
      const p = MOTIF_PRESETS.find((x) => x.id === id)!;
      const d = designMotif(p.spec, W);
      expect(d.warnings, d.text).toEqual([]);
      expect(compilePattern(d.text).diagnostics.filter((x) => x.severity !== 'info')).toEqual([]);
      for (const r of d.rounds!) expect(r.class, `${r.kind}: ${r.message}`).toBe('flat');
      expect(d.rounds!.some((r) => (NEW as readonly string[]).includes(r.kind))).toBe(true);
    });
  }
  it('their half and quarter motifs compile and every full side has the whole motif\'s edge count', () => {
    for (const P of [W, T]) for (const id of ['ridged-cross-square', 'turned-hexagon', 'popcorn-row-square', 'scallop-square']) {
      const d = designMotif(MOTIF_PRESETS.find((x) => x.id === id)!.spec, P);
      let made = 0;
      for (const part of ['half', 'quarter'] as const) {
        const h = partialMotif(d, part, P);
        if (!h) continue;
        made++;
        expect(compilePattern(h.text).diagnostics.filter((x) => x.severity !== 'info'), `${id} ${part}`).toEqual([]);
        for (const f of h.edge.parts!.filter((x) => x.kind === 'full')) expect(f.stitches, `${id} ${part} ${P.id}: ${h.warnings.join(' | ')}`).toBe(d.edge.stitchesPerSide);
      }
      expect(made, id).toBeGreaterThan(0);
    }
  });
  it('the edge text never splits one run of stitches in two ("sc in next st, sc in next 4 sts")', () => {
    const split = /(?<![\w)] )\b(sc|hdc|dc|tr|rsc)( blo)? in next (st|\d+ sts), \1\2 in next (st|\d+ sts)/;
    for (const p of MOTIF_PRESETS) { const d = designMotif(p.spec, W); expect(d.text, p.id).not.toMatch(split); }
    for (const version of [1, 2, 3] as const) for (let seed = 1; seed <= 60; seed++) {
      const d = designMotif(randomMotif(seed, { version }), W);
      expect(d.text, `v${version} seed ${seed}`).not.toMatch(split);
    }
  }, 300_000);
  it('preset ids are unique', () => {
    expect(new Set(MOTIF_PRESETS.map((p) => p.id)).size).toBe(MOTIF_PRESETS.length);
  });
});

describe('motif "surprise me" version 3', () => {
  it('versions 1 and 2 never draw the new layers', () => {
    for (let seed = 1; seed <= 80; seed++) for (const version of [1, 2] as const) {
      const s = randomMotif(seed, { version });
      for (const l of s.layers) expect((NEW as readonly string[]).includes(l.kind), `${seed} v${version}`).toBe(false);
    }
  });
  it('version 3 draws them, and its motifs compile with zero errors', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = randomMotif(seed, { version: 3 });
      const d = designMotif(s, W);
      for (const r of d.rounds!) seen.add(r.kind);
      expect(compilePattern(d.text).diagnostics.filter((x) => x.severity !== 'info'), `seed ${seed}\n${d.text}`).toEqual([]);
    }
    expect(NEW.filter((k) => seen.has(k)).length).toBeGreaterThanOrEqual(4);
  }, 180_000);
});

describe('motif "surprise me": no sampler seed gives compiler diagnostics', () => {
  // every version, 200 seeds each, all shapes (the sampler draws the shape); includes the moss →
  // granny (every third space) travel that used to start one space early (seed 20 of version 3)
  for (const version of [1, 2, 3] as const) {
    it(`version ${version}, seeds 1–200`, () => {
      const bad: string[] = [];
      const shapes = new Set<string>();
      for (let seed = 1; seed <= 200; seed++) {
        const s = randomMotif(seed, { version });
        shapes.add(s.shape);
        const d = designMotif(s, W);
        const dg = compilePattern(d.text).diagnostics.filter((x) => x.severity !== 'info');
        if (dg.length) bad.push(`seed ${seed} (${s.shape}: ${s.layers.map((l) => l.kind).join(', ')}): ${dg[0].message}`);
      }
      expect(bad).toEqual([]);
      expect(shapes.size).toBe(6);
    }, 600_000);
  }
  it('the moss → granny travel: every entry before the first corner is slip-stitched over', () => {
    const d = designMotif({ v: 1, shape: 'pentagon', repeats: 5, layers: [{ kind: 'solid-start' }, { kind: 'ridge' }, { kind: 'moss' }, { kind: 'granny' }] }, W);
    expect(compilePattern(d.text).diagnostics.filter((x) => x.severity !== 'info'), d.text).toEqual([]);
    expect(d.rounds![3].text).toMatch(/^Rnd 4( \(D\))?: sl st in same st, sl st in next ch-1 sp, sl st in next st, sl st in next ch-1 sp, ch 3 \(counts as dc\)/);
  });
});

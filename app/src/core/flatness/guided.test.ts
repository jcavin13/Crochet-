// Declared shape (notation.md 3.11, spec/flatness.md "Declared shape" and "Windows"): guided corner
// detection when the pattern says how many corners it has; undeclared pieces are judged exactly as
// before (the 7 fixtures' golden files, the corpus and every generator's property test assert that).
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyzeFlatness, detectPolygon, shapeVerdict } from './index';
import { detectPolygonUnguided } from './corners';
import { paramsFor } from '../params';
import { compilePattern } from '../notation';
import { layoutChart } from '../chart';
import { stableJson } from '../graph/json';
import { sidesOf } from '../project';
import { CORNER_SHARES, guidedAccepts, guidedPolygon } from './corners';

const extra = fileURLToPath(new URL('../../../../spec/fixtures/extra/', import.meta.url));
const corpus = fileURLToPath(new URL('../../../../data/corpus/', import.meta.url));

const compile = (text: string) => {
  const r = compilePattern(text);
  if (!r.pattern) throw new Error(r.diagnostics.map((d) => d.message).join('\n'));
  return r;
};

const CASES: Record<string, string> = {
  'two-round square': `Rnd 1: mr, ch 1, 8 sc in ring, join. (8)
Rnd 2: ch 1, *sc in next st, 3 sc in next st* x4, join. (16)`,
  'three-round granny square': readFileSync(extra + 'granny_square_3.cro', 'utf8').replace(/^(?!notation:)[a-z-]+:.*\n/gm, ''), // headers off, notation version kept
  'mitred square with 2-sc corners last': `Rnd 1: mr, ch 1, 8 sc in ring, join. (8)
Rnd 2: ch 1, (sc in next st, 3 sc in next st) x4, join. (16)
Rnd 3: ch 1, sc in next 2 sts, (3 sc in next st, sc in next 3 sts) x3, 3 sc in next st, sc in next st, join. (24)
Rnd 4: ch 1, sc in next 3 sts, (2 sc in next st, sc in next 5 sts) x3, 2 sc in next st, sc in next 2 sts, join. (28)`,
  'V-stitch sides, V round last': `Rnd 1: mr, ch 3 (counts as dc), 15 dc in ring, join. (16)
Rnd 2: ch 3 (counts as dc), (dc, ch 2, 2 dc) in same st, *dc in next 3 sts, (2 dc, ch 2, 2 dc) in next st* x3, dc in next 3 sts, join. (28)
Rnd 3: sl st in next st, sl st in next ch-2 sp, ch 3 (counts as dc), (dc, ch 2, 2 dc) in same sp, *sk next st, (dc, ch 1, dc) in next st, sk next st, (dc, ch 1, dc) in next st, sk next st, (dc, ch 1, dc) in next st, sk next st, (2 dc, ch 2, 2 dc) in next ch-2 sp* x3, sk next st, (dc, ch 1, dc) in next st, sk next st, (dc, ch 1, dc) in next st, sk next st, join.`,
  'hexagon, counting turning chain at a corner': `Rnd 1: ch 6, join to form ring, ch 3 (counts as dc), dc in ring, ch 2, *2 dc in ring, ch 2* x5, join. (12)
Rnd 2: sl st in next st, sl st in next ch-2 sp, ch 5 (counts as dc, ch 2), dc in same sp, *ch 1, (dc, ch 2, dc) in next ch-2 sp* x5, ch 1, join. (12)
Rnd 3: sl st in next ch-2 sp, ch 5 (counts as dc, ch 2), dc in same sp, *2 dc in next ch-1 sp, (dc, ch 2, dc) in next ch-2 sp* x5, 2 dc in next ch-1 sp, join. (24)`,
};
const N: Record<string, [number, string, number[]]> = {
  'two-round square': [4, 'square', [1]],
  'three-round granny square': [4, 'square', [1, 2]],
  'mitred square with 2-sc corners last': [4, 'square', [1, 2, 3]],
  'V-stitch sides, V round last': [4, 'square', [1, 2]],
  'hexagon, counting turning chain at a corner': [6, 'hexagon', [1, 2]],
};

describe('guided detection (a declared shape)', () => {
  for (const [name, body] of Object.entries(CASES)) {
    const [n, word, rounds] = N[name];
    it(`${name}: undeclared the detector rejects it; declared "shape: ${word}" it is a ${n}-gon in every cornered round`, () => {
      const plain = compile(`title: t\n\n${body}\n`).pattern!;
      expect(detectPolygon(plain.graph)).toBeNull();
      const r = compile(`title: t\nshape: ${word}\n\n${body}\n`);
      const p = r.pattern!;
      expect(r.diagnostics.filter((d) => d.code === 'W_SHAPE')).toEqual([]);
      expect(p.graph.shape).toEqual({ n });
      const info = detectPolygon(p.graph)!;
      expect(info).toMatchObject({ n, from: 1, declared: true });
      expect([...info.groups.keys()]).toEqual(rounds);
      for (const ids of info.groups.values()) expect(ids.length).toBe(n);
      const f = analyzeFlatness(p.graph, paramsFor(p));
      expect(f.rule).toEqual({ shape: 'polygon', name: word, source: 'declared' });
      expect(f.rounds[f.rounds.length - 1].shape).toBe('polygon');
      expect(shapeVerdict(p.graph)).toMatchObject({ shape: 'polygon', n, source: 'declared' });
    });
  }

  it('a counting turning chain belongs to the corner group it starts', () => {
    const p = compile(`title: t\nshape: hexagon\n\n${CASES['hexagon, counting turning chain at a corner']}\n`).pattern!;
    const first = detectPolygon(p.graph)!.groups.get(1)![0];
    expect(p.graph.nodes[first[0]].countsAs).toBe('dc');
    expect(first.length).toBe(2);
  });

  it('V-stitches along a side are not corners when the corner groups are bigger', () => {
    const p = compile(`title: t\nshape: square\n\n${CASES['V-stitch sides, V round last']}\n`).pattern!;
    for (const ids of detectPolygon(p.graph)!.groups.get(2)!) expect(ids.length).toBe(4);
  });

  it('a wrong declaration is a clear diagnostic and the piece is judged as before', () => {
    const r = compilePattern(`title: t\nshape: square\n\nRnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnd 2: ch 1, *sc in next st, 2 sc in next st* x3, join. (9)\nRnd 3: ch 1, *sc in next 2 sts, 3 sc in next st* x3, join. (15)\nRnd 4: ch 1, sc in next 3 sts, *3 sc in next st, sc in next 4 sts* x2, 3 sc in next st, sc in next st, join. (21)\n`);
    const hex = compilePattern(`title: t\nshape: square\n\n${CASES['hexagon, counting turning chain at a corner']}\n`);
    const w = hex.diagnostics.find((d) => d.code === 'W_SHAPE')!;
    expect(w.message).toMatch(/^declared square but the rounds repeat 6 times/);
    expect(w.line).toBe(2);
    expect(shapeVerdict(hex.pattern!.graph)).toMatchObject({ problem: 'declared square but the rounds repeat 6 times', source: 'default' });
    expect(detectPolygon(hex.pattern!.graph)).toEqual(detectPolygonUnguided(hex.pattern!.graph));
    expect(r.diagnostics.filter((d) => d.code === 'W_SHAPE').map((d) => d.message)[0]).toMatch(/declared square but the rounds repeat 3 times/);
  });

  it('shape: circle forces the circle rule (the corpus granny square becomes a circle)', () => {
    const text = readFileSync(corpus + 'granny-square-motif.cro', 'utf8');
    expect(detectPolygon(compile(text).pattern!.graph)).not.toBeNull();
    const p = compile(text.replace(/^title:/m, 'shape: circle\ntitle:')).pattern!;
    expect(detectPolygon(p.graph)).toBeNull();
    const f = analyzeFlatness(p.graph, paramsFor(p));
    expect(f.rule).toEqual({ shape: 'circle', name: 'circle', source: 'declared' });
    expect(f.rounds.every((r) => r.shape === 'circle')).toBe(true);
  });

  it('shape-from names the first polygon round (circle to square)', () => {
    const body = `Rnd 1: mr, ch 3 (does not count as st), 12 dc in ring, join. (12)
Rnd 2: ch 3 (does not count as st), 2 dc in each of next 12 sts, join. (24)
Rnd 3: ch 3 (does not count as st), (dc in next st, 2 dc in next st) x12, join. (36)
Rnd 4: ch 4 (does not count as st), *(2 tr, ch 2, 2 tr) in next st, dc in next 2 sts, hdc in next st, sc in next 2 sts, hdc in next st, dc in next 2 sts* x4, join. (48)`;
    const p = compile(`title: t\nshape: square\nshape-from: Rnd 4\n\n${body}\n`).pattern!;
    expect(p.meta).toMatchObject({ shape: 'square', shapeFrom: 'Rnd 4' });
    expect(p.graph.shape).toEqual({ n: 4, from: 3 });
    expect(detectPolygon(p.graph)).toMatchObject({ n: 4, from: 3 });
    const bad = compilePattern(`title: t\nshape: square\nshape-from: Rnd 9\n\n${body}\n`);
    expect(bad.diagnostics.find((d) => d.code === 'W_SHAPE')?.message).toMatch(/no round "Rnd 9"/);
    expect(compilePattern(`title: t\nshape: blob\n\n${body}\n`).diagnostics.find((d) => d.code === 'E_SYNTAX')?.message).toMatch(/shape must be one of/);
  });

  it('an undeclared piece with corner-like structure gets a hint, a doily does not', () => {
    const p = compile(`title: t\n\n${CASES['three-round granny square']}\n`).pattern!;
    expect(shapeVerdict(p.graph)).toMatchObject({ shape: 'circle', source: 'default', suggest: { n: 4, name: 'square' } });
    for (const f of ['petal-doily-12', 'spiderweb-doily-10', 'wheel-mesh-centrepiece-8']) {
      const d = compile(readFileSync(corpus + f + '.cro', 'utf8')).pattern!;
      expect(shapeVerdict(d.graph).suggest, f).toBeUndefined();
    }
  });
});

describe('alternate-round corners on a declared octagon (the plain-round window)', () => {
  it('the reference octagon (generator 2) has its corners in every round', () => {
    const p = compile(readFileSync(extra + 'granny_octagon.cro', 'utf8')).pattern!;
    const info = detectPolygon(p.graph)!;
    expect(info.n).toBe(8);
    expect([...info.groups.keys()]).toEqual([1, 2, 3]);
    const f = analyzeFlatness(p.graph, paramsFor(p));
    expect(f.rounds.every((r) => r.class === 'flat')).toBe(true);
    expect(f.rounds.slice(1).every((r) => r.shape === 'polygon')).toBe(true);
    const lay = layoutChart(p.graph, paramsFor(p));
    expect(lay.shape).toMatchObject({ kind: 'polygon', n: 8, from: 1 });
  });
  it('corners in too few rounds do not bear out the declaration (the negative example)', () => {
    // the generator-1 granny octagon, the reference before 2026-12-07: (3 dc, ch 1, 3 dc) corners in
    // Rnd 2 only, Rnds 3-4 plain granny rounds, here with a plain dc Rnd 5 — 1 of 4 polygon rounds,
    // below a third and below half (issue M12: without Rnd 5 it is 1 of 3, which a third accepts)
    const text = `title: t\nshape: octagon\nshape-from: Rnd 2\nnotation: 2\n
Rnd 1: mr, ch 3 (counts as dc), 2 dc in ring, *ch 2, 3 dc in ring* x7, ch 2, join. (24 sts, 8 ch-2 sps)
Rnd 2: sl st in same st, sl st in next st, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 1, 3 dc) in same sp, *(3 dc, ch 1, 3 dc) in next ch-2 sp* x7, join. (48 sts, 8 ch-1 sps)
Rnd 3: ch 3 (does not count as st), 3 dc in same st, ch 1, sk next 2 sts, *3 dc in next ch-1 sp, ch 1, sk next 3 sts, 3 dc in next st, ch 1, sk next 2 sts* x7, 3 dc in next ch-1 sp, ch 1, sk next 3 sts, join. (48 sts, 16 ch-1 sps)
Rnd 4: ch 3 (does not count as st), 3 dc in next ch-1 sp, ch 1, *sk next st, dc in next st, (ch 1, 3 dc in next ch-1 sp) x2, ch 1* x7, sk next st, dc in next st, ch 1, 3 dc in next ch-1 sp, ch 1, join. (56 sts, 24 ch-1 sps)
Rnd 5: ch 3 (does not count as st), dc in each st around, join. (56)
`;
    const r = compile(text);
    const p = r.pattern!;
    const g = guidedPolygon(p.graph, 8, { from: 1 });
    expect([g.found, g.missing, g.info]).toEqual([[1], [2, 3, 4], null]);
    expect(g.problem).toMatch(/declared octagon but/);
    expect(r.diagnostics.map((d) => d.code)).toContain('W_SHAPE');
    expect(detectPolygon(p.graph)).toBeNull();
    expect(shapeVerdict(p.graph)).toMatchObject({ shape: 'circle', source: 'default' });
    // judged as a circle instead (Rnds 1-4 flat; the plain Rnd 5 cups as a circle round)
    const f = analyzeFlatness(p.graph, paramsFor(p)).rounds;
    expect(f.every((x) => x.shape === 'circle')).toBe(true);
    expect(f.slice(0, 4).map((x) => x.class)).toEqual(['flat', 'flat', 'flat', 'flat']);
  });
  it('a plain round that lags by one round of corner growth is flat; two in a row cup', () => {
    // dc octagon: corners every other round
    const r1 = 'Rnd 1: mr, ch 3 (does not count as st), 16 dc in ring, join. (16)';
    const r2 = 'Rnd 2: ch 3 (does not count as st), *(dc, ch 1, dc) in next st, dc in next st* x8, join. (24 sts, 8 ch-1 sps)';
    const plain = (k: number, side: number) => `Rnd ${k}: ch 3 (does not count as st), dc in next st, *dc in next ch-1 sp, dc in next ${side} sts* x7, dc in next ch-1 sp, dc in next ${side - 1} sts, join. (${8 * (side + 1)})`;
    const p = compile(`title: t\nshape: octagon\nshape-from: Rnd 2\n\n${r1}\n${r2}\n${plain(3, 2)}\n`).pattern!;
    const f = analyzeFlatness(p.graph, paramsFor(p));
    expect(f.rounds[2].class).toBe('flat');
    expect(f.rounds[2].polygon?.plain).toBe(true);
    expect(f.rounds[2].message).toMatch(/plain round/);
    const q = compile(`title: t\nshape: octagon\nshape-from: Rnd 2\n\n${r1}\n${r2}\n${plain(3, 2)}\n${plain(4, 3).replace(/dc in next ch-1 sp/g, 'dc in next st')}\n`.replace(/Rnd 4: ch 3 \(does not count as st\), dc in next st, \*dc in next st, dc in next 3 sts\* x7, dc in next st, dc in next 2 sts, join\. \(32\)/, 'Rnd 4: ch 3 (does not count as st), dc in each st around, join. (24)')).pattern!;
    expect(analyzeFlatness(q.graph, paramsFor(q)).rounds[3].class).toBe('cup');
  });
});

describe('guided detection on the extra references (the same table as lab/tests/test_outline.py GUIDED)', () => {
  // n, first polygon round, first node of each corner group per round — the lab's detect_polygon
  // asserts the identical values on the same graph files, so the two detectors cannot drift apart
  const GUIDED: Record<string, [number, number, Record<number, number[]>]> = {
    granny_square_3: [4, 1, { 1: [33, 42, 51, 60], 2: [75, 88, 101, 114] }],
    // generator 2: (dc, ch 2, dc) corners in every round (issue M12)
    granny_octagon: [8, 1, { 1: [48, 55, 62, 69, 76, 83, 90, 97], 2: [109, 118, 127, 136, 145, 154, 163, 172], 3: [185, 196, 207, 218, 229, 240, 251, 262] }],
    // arc corners (a bare chain arc is the corner; its group is its chains): Rnd 2's ch-5 arcs,
    // then Rnd 3's (dc, ch 1, dc) found by continuity from them (they tie with the side fans)
    'guided/arc_corner_square': [4, 1, { 1: [25, 33, 41, 49], 2: [62, 70, 78, 86] }],
    // Fig. 93's medallion: four ch-8 arcs among tying 5-dc groups
    'guided/arc_corner_medallion': [4, 3, { 3: [180, 202, 224, 246] }],
  };
  const load = (name: string) => JSON.parse(readFileSync(extra + `${name}.graph.json`, 'utf8'));
  for (const [name, [n, from, groups]] of Object.entries(GUIDED)) {
    it(name, () => {
      const p = load(name);
      const info = detectPolygon(p.graph)!;
      expect([info.n, info.from]).toEqual([n, from]);
      expect(Object.fromEntries([...info.groups].map(([k, v]) => [k, v.map((ids) => ids[0])]))).toEqual(groups);
      const { shape: _s, ...plain } = p.graph;
      expect(detectPolygonUnguided(plain)).toBeNull();
    });
  }
  it('the guided/ references are their .cro files compiled (no stale graph)', () => {
    for (const name of Object.keys(GUIDED).filter((x) => x.startsWith('guided/'))) {
      const p = compile(readFileSync(extra + `${name}.cro`, 'utf8')).pattern!;
      expect(readFileSync(extra + `${name}.graph.json`, 'utf8'), name).toBe(stableJson(p));
    }
  });
  it('mitred_square: the 2-sc corners of Rnd 6 are corners', () => {
    const info = detectPolygon(load('mitred_square').graph)!;
    expect([info.n, info.from, [...info.groups.keys()].sort()]).toEqual([4, 1, [1, 2, 3, 4, 5, 6]]);
    expect(info.groups.get(5)!.map((ids) => ids.length)).toEqual([2, 2, 2, 2]);
  });
});

describe('arc corners: a bare chain arc that turns a corner (vintage squares; guided mode only)', () => {
  const r1 = 'Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 11 dc in ring, join. (12)';
  const r2 = 'Rnd 2: ch 3 (counts as dc), dc in next 2 sts, ch 5, *dc in next 3 sts, ch 5* x3, join. (12 dc, 4 ch-5 sps)';
  it('declared, the four ch-5 arcs are the corners; the corner target is the arc; undeclared nothing changes', () => {
    const p = compile(`title: t\nshape: square\n\n${r1}\n${r2}\n`).pattern!;
    const info = detectPolygon(p.graph)!;
    expect(info).toMatchObject({ n: 4, from: 1, declared: true });
    const arcs = p.graph.spaces.filter((x) => x.round === 1 && x.kind === 'chsp');
    expect(info.groups.get(1)).toEqual(arcs.map((x) => x.chains));
    const S = sidesOf(p.graph, 0);
    expect(S).toMatchObject({ shape: 'polygon', n: 4 });
    for (const side of S.sides) {
      // corner, 3 dc, corner: the arcs are the corners, the stitches either side are side targets
      expect(side.entries.map((e) => e.kind)).toEqual(['space', 'stitch', 'stitch', 'stitch', 'space']);
      expect(arcs.map((x) => x.id)).toContain((side.entries[0] as { space: number }).space);
    }
    const plain = compile(`title: t\n\n${r1}\n${r2}\n`).pattern!;
    expect(detectPolygon(plain.graph)).toBeNull();
    expect(shapeVerdict(plain.graph).shape).toBe('circle');
  });
  it('the arcs must be the longest: a tie with another arc, or a heavier stitch group, is no corner', () => {
    const tie = compilePattern(`title: t\nshape: square\n\n${r1}\nRnd 2: ch 3 (counts as dc), ch 5, dc in next 2 sts, ch 5, *dc in next 2 sts, ch 5* x4, dc in next st, join. (12 dc, 6 ch-5 sps)\n`);
    expect(tie.pattern && detectPolygon(tie.pattern.graph)).toBeNull();
    expect(tie.diagnostics.find((d) => d.code === 'W_SHAPE')).toBeTruthy();
    const heavy = compile(`title: t\nshape: square\n\n${r1}\nRnd 2: ch 3 (counts as dc), dc in next st, 6 dc in next st, ch 5, *dc in next st, 6 dc in next st, dc in next st, ch 5* x3, join. (32 dc, 4 ch-5 sps)\n`).pattern!;
    // the 6-dc fans (mass 5) are the corners by increase mass; the arcs are never consulted
    expect(detectPolygon(heavy.graph)!.groups.get(1)!.map((ids) => ids.length)).toEqual([6, 6, 6, 6]);
  });
  it('corners carry through a round with arc corners: the 1888 tidy square with shape: square alone', () => {
    const text = readFileSync(corpus + 'projects/vintage-white-tidy-four-squares.cro', 'utf8');
    const rounds = text.split('\n').filter((l) => /^Rnd \d+:/.test(l));
    const r = compilePattern(`title: t\nshape: square\n\n${rounds.join('\n')}\n`);
    expect(r.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
    const g = r.pattern!.graph;
    const v = guidedPolygon(g, 4);
    expect(v.found).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const info = detectPolygon(g)!;
    expect(info.groups.get(7)!.map((ids) => ids.length)).toEqual([5, 5, 5, 5]); // Rnd 8: the ch-5 arcs
    expect(info.groups.get(8)!.map((ids) => ids.length)).toEqual([2, 2, 2, 2]); // Rnd 9: (dtr, ch 3, dtr)
    expect(sidesOf(g, 0)).toMatchObject({ shape: 'polygon', n: 4 });
    // shape-from naming a round whose corners do not stand out: a consistent warning, not
    // "declared square but … judged as a square (detected)"
    const from9 = compilePattern(`title: t\nshape: square\nshape-from: Rnd 9\n\n${rounds.join('\n')}\n`);
    const w = from9.diagnostics.filter((d) => d.code === 'W_SHAPE').map((d) => d.message);
    expect(w).toEqual(['declared square from Rnd 9 (shape-from:), but from there the rounds repeat 24 times; its corner groups make it a square from Rnd 2, so the flatness check, chart and 3D view judge it as a square from Rnd 2 — check the shape-from: header.']);
    expect(shapeVerdict(from9.pattern!.graph)).toMatchObject({ shape: 'polygon', n: 4, source: 'declared', fromMismatch: 1 });
  });
  it('a W_SHAPE warning never names the declared shape as what it falls back to', () => {
    for (const f of readdirSync(corpus).filter((x) => x.endsWith('.cro'))) {
      const r = compilePattern(readFileSync(corpus + f, 'utf8'));
      for (const d of r.diagnostics.filter((x) => x.code === 'W_SHAPE')) {
        const m = /^declared (\w+)/.exec(d.message);
        if (m) expect(d.message, f).not.toContain(`judge it as a ${m[1]} (detected)`);
      }
    }
  });
  it('inside a project: the arc square joins in a grid; a declared shape that does not fit is W_SHAPE, as alone', () => {
    const ok = compilePattern(`title: r\npiece Square:\nshape: square\n${r1}\n${r2}\nassembly: grid 2 x 1 of Square, joined as you go.\n`);
    expect(ok.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
    expect(sidesOf(ok.pattern!.graph, 0)).toMatchObject({ shape: 'polygon', n: 4 });
    const circle = 'Rnd 2: ch 3 (counts as dc), 2 dc in next st, *dc in next st, 2 dc in next st* x5, join. (18)';
    const alone = compilePattern(`title: r\nshape: square\n${r1}\n${circle}\n`).diagnostics.find((d) => d.code === 'W_SHAPE')!;
    const grid = compilePattern(`title: r\npiece Square:\nshape: square\n${r1}\n${circle}\nassembly: grid 2 x 1 of Square, joined as you go.\n`);
    const w = grid.diagnostics.find((d) => d.code === 'W_SHAPE')!;
    expect(w).toMatchObject({ severity: 'warning', message: alone.message, piece: 'Square', line: 3 });
    expect(grid.diagnostics.find((d) => d.severity === 'error')?.message).toMatch(/a grid needs squares/);
    // a definition that writes its own joins is checked on the piece made from it
    const explicit = compilePattern(`title: r\npiece A:\n${r1}\n${circle}\npiece B:\nshape: square\n${r1}\nRnd 2: ch 3 (counts as dc), 2 dc in next st, along side 1 of A, sl st in 3rd st of it, *dc in next st, 2 dc in next st* x5, join. (18)\n`);
    const we = explicit.diagnostics.filter((d) => d.code === 'W_SHAPE');
    expect(we.map((d) => [d.piece, d.line])).toEqual([['B', 6]]);
    expect(we[0].message).toMatch(/^declared square but .* judge it as a circle — check the corners or the shape: header\.$/);
  });
});

describe('the declared-shape threshold is a parameter (issue M12: a third, or half for motif generator 3)', () => {
  // the generator-1 granny octagon of the negative example above, without its plain Rnd 5: corners
  // in Rnd 2 only, 1 of 3 polygon rounds — a third accepts it, half does not
  const text = `title: t\nshape: octagon\nshape-from: Rnd 2\nnotation: 2\n
Rnd 1: mr, ch 3 (counts as dc), 2 dc in ring, *ch 2, 3 dc in ring* x7, ch 2, join. (24 sts, 8 ch-2 sps)
Rnd 2: sl st in same st, sl st in next st, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 1, 3 dc) in same sp, *(3 dc, ch 1, 3 dc) in next ch-2 sp* x7, join. (48 sts, 8 ch-1 sps)
Rnd 3: ch 3 (does not count as st), 3 dc in same st, ch 1, sk next 2 sts, *3 dc in next ch-1 sp, ch 1, sk next 3 sts, 3 dc in next st, ch 1, sk next 2 sts* x7, 3 dc in next ch-1 sp, ch 1, sk next 3 sts, join. (48 sts, 16 ch-1 sps)
Rnd 4: ch 3 (does not count as st), 3 dc in next ch-1 sp, ch 1, *sk next st, dc in next st, (ch 1, 3 dc in next ch-1 sp) x2, ch 1* x7, sk next st, dc in next st, ch 1, 3 dc in next ch-1 sp, ch 1, join. (56 sts, 24 ch-1 sps)
`;
  it('guidedAccepts: found · 3 ≥ rounds (default) or found · 2 ≥ rounds', () => {
    expect([guidedAccepts(1, 3), guidedAccepts(1, 3, 'third'), guidedAccepts(1, 3, 'half'), guidedAccepts(2, 4, 'half'), guidedAccepts(2, 5, 'half'), guidedAccepts(0, 0, 'half')]).toEqual([true, true, false, true, false, false]);
    expect(CORNER_SHARES).toEqual({ third: 3, half: 2 });
  });
  it('1 of 3 rounds: an octagon at a third (the default, what the editor, chart and sim read), a circle at half', () => {
    const p = compile(text).pattern!;
    expect(guidedPolygon(p.graph, 8, { from: 1 }).info?.n).toBe(8);
    expect(guidedPolygon(p.graph, 8, { from: 1, corners: 'half' }).info).toBeNull();
    expect(detectPolygon(p.graph)?.n).toBe(8);
    expect(detectPolygon(p.graph, { corners: 'third' })?.n).toBe(8);
    expect(detectPolygon(p.graph, { corners: 'half' })).toBeNull();
    expect(shapeVerdict(p.graph)).toMatchObject({ shape: 'polygon', source: 'declared' });
    expect(shapeVerdict(p.graph, { corners: 'half' })).toMatchObject({ shape: 'circle', source: 'default' });
    const P = paramsFor(p);
    expect(analyzeFlatness(p.graph, P).rule).toMatchObject({ shape: 'polygon', source: 'declared' });
    expect(analyzeFlatness(p.graph, P, { corners: 'half' }).rule).toMatchObject({ shape: 'circle', source: 'default' });
    // the default is a third: no caller that passes nothing sees a different verdict
    expect(stableJson(analyzeFlatness(p.graph, P, { corners: 'third' }).rounds)).toBe(stableJson(analyzeFlatness(p.graph, P).rounds));
  });
  it('every reference with a declared shape reads the same at either share (corners in at least half their rounds)', () => {
    for (const f of ['granny_square_3', 'granny_octagon', 'mitred_square', 'guided/arc_corner_square', 'guided/arc_corner_medallion']) {
      const p = JSON.parse(readFileSync(extra + `${f}.graph.json`, 'utf8'));
      const sig = (i: ReturnType<typeof detectPolygon>) => i && JSON.stringify({ ...i, groups: [...i.groups] });
      expect(detectPolygon(p.graph), f).not.toBeNull();
      expect(sig(detectPolygon(p.graph, { corners: 'half' })), f).toBe(sig(detectPolygon(p.graph)));
    }
  });
});

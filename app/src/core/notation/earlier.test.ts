/**
 * notation.md 3.13: earlier rounds (`of Rnd N`, spikes `N rnds below`), picots and single chains as
 * targets, and going back down a chain spine after a branch. The examples live in
 * spec/fixtures/extra/earlier/ (original designs, CC0); their graph files are pinned here.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compile, describeNode, stableJson, stripSrc, validateGraph } from '../graph/index';
import type { Anchor, Pattern } from '../graph/types';
import { compilePattern, parse, print } from './index';

const dir = resolve(__dirname, '../../../../spec/fixtures/extra/earlier');
const files = readdirSync(dir).filter((f) => f.endsWith('.cro')).sort();

const ok = (text: string): Pattern => {
  const r = compilePattern(text);
  expect(r.diagnostics.filter((d) => d.severity !== 'info'), text).toEqual([]);
  return r.pattern!;
};
const errs = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity === 'error');
const nodesOf = (p: Pattern, label: string) => {
  const R = p.graph.rounds.find((r) => r.label === label)!;
  return p.graph.nodes.slice(R.first, R.last + 1);
};
const roundOfAnchor = (p: Pattern, a: Anchor) => ('node' in a ? p.graph.nodes[a.node].round : p.graph.spaces[a.space].round);

describe('notation 3.13 examples (spec/fixtures/extra/earlier)', () => {
  it('has the examples', () => expect(files.length).toBeGreaterThanOrEqual(3));

  it.each(files)('%s compiles cleanly, validates and round-trips through the printer', (f) => {
    const text = readFileSync(join(dir, f), 'utf8');
    const p = ok(text);
    // anchors further back than the previous round are legal; the validator only warns
    expect(validateGraph(p.graph).filter((i) => i.code !== 'G_ANCHOR_ROUND')).toEqual([]);
    const g = stripSrc(p).graph;
    const ast = parse(text).ast;
    for (const terms of ['US', 'UK'] as const) {
      const out = print(ast, { terms });
      const again = parse(out);
      expect(again.diagnostics, out).toEqual([]);
      const c = compile(again.ast);
      expect(c.diagnostics.filter((d) => d.severity !== 'info'), out).toEqual([]);
      expect(stripSrc(c.pattern!).graph).toEqual(g);
      expect(print(again.ast, { terms })).toBe(out);
    }
    // the pinned graph file (UPDATE_EARLIER=1 rewrites it)
    const out = join(dir, f.replace(/\.cro$/, '.graph.json'));
    if (process.env.UPDATE_EARLIER) writeFileSync(out, stableJson(p));
    expect(readFileSync(out, 'utf8')).toBe(stableJson(p));
  });
});

describe('… of Rnd N (an earlier round, its own cursor)', () => {
  const flower = 'Rnd 1: mr, ch 1, 8 sc in ring, join. (8)\nRnd 2: *(sc, ch 2, dc, ch 2, sc) in flo of next st* x8, join. (24 sts, 16 ch-2 sps)\nRnd 3: *sc in blo of next st of Rnd 1, ch 4* x8, join. (8 sc, 8 ch-4 sps)';

  it('works into the free back loops of Rnd 1, in order, without a W_UNWORKED for Rnd 2', () => {
    const p = ok(flower);
    const r1 = nodesOf(p, 'Rnd 1').filter((n) => n.type === 'sc').map((n) => n.id);
    const sc3 = nodesOf(p, 'Rnd 3').filter((n) => n.type === 'sc');
    expect(sc3.map((n) => n.into)).toEqual(r1.map((id) => [{ node: id }]));
    expect(sc3.every((n) => n.loop === 'blo')).toBe(true);
    expect(describeNode(p.graph, sc3[0].id)).toBe('sc blo in sc of Rnd 1');
  });

  it('naming the round just finished is the ordinary cursor', () => {
    const a = ok('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: 2 sc in each st around. (12)\nRnd 3: *sc in next st of Rnd 2, inc* x4, sc in each st around. (16)');
    const b = ok('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: 2 sc in each st around. (12)\nRnd 3: *sc in next st, inc* x4, sc in each st around. (16)');
    expect(stripSrc(a).graph).toEqual(stripSrc(b).graph);
  });

  it('mixes with the ordinary cursor; same st means the place just used', () => {
    const p = ok('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: sc in each st around. (6)\nRnd 3: *sc in next st, dc in next st of Rnd 1, dc in same st* x6. (18)');
    const r1 = nodesOf(p, 'Rnd 1').map((n) => n.id);
    const r3 = nodesOf(p, 'Rnd 3');
    expect(r3[1].into).toEqual([{ node: r1[0] }]);
    expect(r3[2].into).toEqual([{ node: r1[0] }]);
    expect(r3[4].into).toEqual([{ node: r1[1] }]);
    expect(roundOfAnchor(p, r3[3].into[0])).toBe(1);
  });

  it('spaces of an earlier round and "each … around"', () => {
    const p = ok('Rnd 1: mr, ch 1, (sc, ch 3) in ring x6, join. (6 sc, 6 ch-3 sps)\nRnd 2: ch 1, sc in each st around, join. (6)\nRnd 3: *(sc, ch 2, sc) in next ch-3 sp of Rnd 1* around, join. (12 sc, 6 ch-2 sps)');
    const r3 = nodesOf(p, 'Rnd 3').filter((n) => n.type === 'sc');
    expect(r3.every((n) => 'space' in n.into[0] && p.graph.spaces[(n.into[0] as { space: number }).space].round === 0)).toBe(true);
  });

  it('rows: the earlier list is walked in this row\'s direction', () => {
    const p = ok('Foundation: ch 5.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (4)\nRow 2: ch 1, sc flo in each st across. (4)\nRow 3: ch 1, sc in blo of each st of Row 1 across. (4)');
    const r1 = nodesOf(p, 'Row 1').filter((n) => n.type === 'sc').map((n) => n.id);
    const r3 = nodesOf(p, 'Row 3').filter((n) => n.type === 'sc');
    // Row 3 runs the same way as Row 1 (two turns since)
    expect(r3.map((n) => (n.into[0] as { node: number }).node)).toEqual(r1);
  });

  it('first st / first picot / first ch of an earlier round', () => {
    const p = ok('Rnd 1: mr, ch 1, (sc, ch 3) in ring x4, join. (4 sc, 4 ch-3 sps)\nRnd 2: ch 1, *sc in next st, picot, 3 sc in next ch-3 sp* x4, join. (16 sc, 4 picot)\nRnd 3: sc in first st of Rnd 1, sc in first picot of Rnd 2, sc in first ch of Rnd 1, sc in each st around. (19)');
    const r3 = nodesOf(p, 'Rnd 3');
    const sc1 = nodesOf(p, 'Rnd 1').find((n) => n.type === 'sc')!;
    const pic = nodesOf(p, 'Rnd 2').find((n) => n.type === 'picot')!;
    const ch1 = nodesOf(p, 'Rnd 1').find((n) => n.type === 'ch' && !n.role)!;
    expect(r3.slice(0, 3).map((n) => n.into)).toEqual([[{ node: sc1.id }], [{ node: pic.id }], [{ node: ch1.id }]]);
  });

  it('diagnostics: this round, a later round, running out', () => {
    expect(errs('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: sc in next st of Rnd 2.')[0].message).toMatch(/that is this round/);
    expect(errs('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: sc in next st of Rnd 5.')[0].message).toMatch(/Rnd 5 has not been worked before Rnd 2/);
    const e = errs('Rnd 1: mr, 3 sc in ring. (3)\nRnd 2: sc in each st around. (3)\nRnd 3: sc in next 4 sts of Rnd 1.');
    expect(e[0].code).toBe('E_NO_TARGET');
    expect(e[0].message).toMatch(/Rnd 1 has none left/);
  });
});

describe('the other side of a chain made in this round (a leaf up both sides in one round)', () => {
  const ring = 'Rnd 1: ch 6, join to form ring, ch 1, 12 sc in ring, join. (12)';
  const leaf = 'sc in next st, ch 10, sc in 2nd ch from hook, hdc in next ch, dc in next 6 ch, sc in next ch, ch 1, sc in other side of next 8 ch';
  const chainRuns = (p: Pattern, label: string) => {
    const runs: number[][] = [];
    let prev = -2;
    for (const n of nodesOf(p, label)) {
      if (n.type !== 'ch' || n.role) { prev = -2; continue; }
      if (n.id !== prev + 1) runs.push([]);
      runs[runs.length - 1].push(n.id);
      prev = n.id;
    }
    return runs.filter((r) => r.length >= 10);
  };

  it('works the bottom loops of the leaf just worked back from the hook, base to tip; each leaf starts at its own base', () => {
    const p = ok(`${ring}\nRnd 2: ch 1, *${leaf}, (sc, ch 2, sc) in other side of next ch, ch 6, sk next st* x6, join. (120 sts, 18 sps)`);
    expect(validateGraph(p.graph)).toEqual([]);
    const runs = chainRuns(p, 'Rnd 2');
    expect(runs).toHaveLength(6);
    const base = nodesOf(p, 'Rnd 2').filter((n) => n.into.some((a) => 'node' in a && a.part === 'base'));
    expect(base).toHaveLength(6 * 10);
    for (let k = 0; k < 6; k++) {
      const legs = base.slice(10 * k, 10 * k + 10).map((n) => n.into[0]);
      // 8 sc up chains 1–8 of this leaf's own chain, then (sc, ch 2, sc) in its 9th
      expect(legs).toEqual([...runs[k].slice(0, 8), runs[k][8], runs[k][8]].map((id) => ({ node: id, part: 'base' })));
      for (const n of base.slice(10 * k, 10 * k + 10)) expect(n.id).toBeGreaterThan(runs[k][9]);
    }
  });

  it('each ch across = the rest of this chain; sk passes a chain; past the tip is E_NO_CHAIN; `of Rnd N` still names an earlier round', () => {
    const across = ok(`${ring}\nRnd 2: ch 1, *sc in next st, ch 10, sc in 2nd ch from hook, hdc in next ch, dc in next 6 ch, sc in next ch, ch 1, sk other side of next ch, sc in other side of each ch across, ch 4, sk next st* x6, join.`);
    const runs = chainRuns(across, 'Rnd 2');
    const legs = nodesOf(across, 'Rnd 2').filter((n) => n.into.some((a) => 'node' in a && a.part === 'base')).map((n) => (n.into[0] as { node: number }).node);
    expect(legs.slice(0, 9)).toEqual(runs[0].slice(1));
    expect(legs.slice(9, 18)).toEqual(runs[1].slice(1));
    expect(errs(`${ring}\nRnd 2: ch 1, *${leaf}, sc in other side of next 3 ch, ch 6, sk next st* x6, join.`)[0].code).toBe('E_NO_CHAIN');
    // explicitly an earlier round: Rnd 2's leaves from Rnd 3, which makes leaves of its own
    const two = `${ring}\nRnd 2: *sc in next st, ch 8, sc in 2nd ch from hook, hdc in next ch, dc in next 3 ch, hdc in next ch, sc in next ch, sc in next st* x6, join. (54)`;
    const q = ok(`${two}\nRnd 3: *sc in next st, ch 4, sc in 2nd ch from hook, sc in next 2 ch, sc in other side of next 3 ch, sc in other side of next 7 ch of Rnd 2, 3 sc in other side of next ch of Rnd 2, sc in next 7 sts, sl st in next st* x6, join.`);
    const r2 = nodesOf(q, 'Rnd 2').filter((n) => n.type === 'ch' && !n.role).map((n) => n.id);
    const into2 = nodesOf(q, 'Rnd 3').flatMap((n) => n.into).filter((a): a is { node: number; part: 'base' } => 'node' in a && a.part === 'base' && r2.includes(a.node));
    expect(into2).toHaveLength(6 * 10);
  });

  it('before the round works back from a chain of its own, `other side of` is the round just finished (as before)', () => {
    const two = `${ring}\nRnd 2: *sc in next st, ch 8, sc in 2nd ch from hook, hdc in next ch, dc in next 3 ch, hdc in next ch, sc in next ch, sc in next st* x6, join. (54)`;
    const p = ok(`${two}\nRnd 3: *sc in next st, sc in other side of next 7 ch, 3 sc in other side of next ch, sc in next 7 sts, sl st in next st* x6, join, fasten off. (108)`);
    const r2 = new Set(nodesOf(p, 'Rnd 2').map((n) => n.id));
    for (const n of nodesOf(p, 'Rnd 3')) for (const a of n.into) if ('node' in a && a.part === 'base') expect(r2.has(a.node)).toBe(true);
  });

  it('works under `*…* around` (the chain is made inside the repeat)', () => {
    const p = ok(`${ring}\nRnd 2: ch 1, *sc in next st, ch 6, sc in 2nd ch from hook, sc in next 4 ch, ch 1, sc in other side of next 5 ch, ch 3, sk next st* around, join.`);
    expect(nodesOf(p, 'Rnd 2').filter((n) => n.type === 'sc' && n.into.some((a) => 'node' in a && a.part === 'base'))).toHaveLength(6 * 5);
  });
});

describe('… N rnds below (spike stitches)', () => {
  it('uses up the next stitch and goes down into what it was worked into', () => {
    const p = ok('Foundation: ch 5.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (4)\nRow 2: ch 1, sc in each st across. (4)\nRow 3: ch 1, *sc in next st, sc in next st 2 rows below* x2. (4)');
    const r2 = nodesOf(p, 'Row 2').filter((n) => n.type === 'sc');
    const r3 = nodesOf(p, 'Row 3').filter((n) => n.type === 'sc');
    // Row 3 walks Row 2 backwards: its 2nd stitch goes into what Row 2's 3rd stitch was worked into
    expect(r3[1].into).toEqual(r2[2].into);
    expect(roundOfAnchor(p, r3[1].into[0])).toBe(1);
    expect(r3[2].into).toEqual([{ node: r2[1].id }]);
  });

  it('1 rnd below is the ordinary place; below a chain space is an error', () => {
    const a = ok('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: sc in next st 1 rnd below, sc in each st around. (6)');
    expect(nodesOf(a, 'Rnd 2')[0].into).toEqual([{ node: 0 }]);
    const e = errs('Rnd 1: mr, ch 1, (sc, ch 2) in ring x4, join. (4 sc, 4 ch-2 sps)\nRnd 2: ch 1, *sc in next st, 3 sc in next ch-2 sp* x4, join. (16)\nRnd 3: ch 1, sc in next st 4 rnds below.');
    expect(e[0].message).toMatch(/4 rounds below/);
  });
});

describe('picots as targets', () => {
  const base = 'Rnd 1: ch 6, join to form ring, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, *sc in next st, ch-4 picot, sc in next st, picot* x6, join. (12 sc, 6 ch-4 picots, 6 ch-3 picots)';

  it('next picot / next ch-4 picot / sk next picot, anchored on the picot node', () => {
    const p = ok(`${base}\nRnd 3: *sc in next ch-4 picot, ch 3, sk next picot* x6, join. (6 sc, 6 ch-3 sps)`);
    const pic = nodesOf(p, 'Rnd 2').filter((n) => n.type === 'picot' && n.chains === 4).map((n) => n.id);
    expect(nodesOf(p, 'Rnd 3').filter((n) => n.type === 'sc').map((n) => n.into)).toEqual(pic.map((id) => [{ node: id }]));
  });

  it('each picot around; join to next picot; counts by picot length', () => {
    const p = ok(`${base}\nRnd 3: sc in each picot around, join. (12)`);
    expect(nodesOf(p, 'Rnd 3').filter((n) => n.type === 'sc').every((n) => p.graph.nodes[(n.into[0] as { node: number }).node].type === 'picot')).toBe(true);
    const q = ok(`${base}\nRnd 3: *sc in next ch-4 picot, ch 5, join to next picot, ch 5* x6, join. (6 sc, 12 ch-5 sps)`);
    const sl = nodesOf(q, 'Rnd 3').filter((n) => n.type === 'slst').slice(0, -1);
    expect(sl.every((n) => q.graph.nodes[(n.into[0] as { node: number }).node].type === 'picot')).toBe(true);
    expect(errs(`${base.replace('(12 sc, 6 ch-4 picots, 6 ch-3 picots)', '(12 sc, 5 ch-4 picots, 6 ch-3 picots)')}`)[0].code).toBe('E_COUNT_MISMATCH');
  });

  it('rounds that do not mention picots see the lists as before; picots left over are warned', () => {
    const p = ok(`${base}\nRnd 3: sc in each st around, join. (12)`);
    expect(nodesOf(p, 'Rnd 3').filter((n) => n.type === 'sc').every((n) => p.graph.nodes[(n.into[0] as { node: number }).node].type === 'sc')).toBe(true);
    const w = compilePattern(`${base}\nRnd 3: sc in next 4 picots.`).diagnostics.filter((d) => d.code === 'W_UNWORKED');
    expect(w[0].message).toMatch(/picots/);
  });
});

describe('one chain of a space or ring', () => {
  it('3rd ch / middle ch of next sp, then next ch goes on along it', () => {
    const p = ok('Rnd 1: mr, ch 1, (sc, ch 5) in ring x4, join. (4 sc, 4 ch-5 sps)\nRnd 2: dc in 3rd ch of next ch-5 sp, dc in next ch, sc in middle ch of next ch-5 sp, sc in each ch-5 sp around, join. (5)');
    const sp = p.graph.spaces.filter((s) => s.round === 0 && s.kind === 'chsp');
    const r2 = nodesOf(p, 'Rnd 2');
    expect(r2[0].into).toEqual([{ node: sp[0].chains[2] }]);
    expect(r2[1].into).toEqual([{ node: sp[0].chains[3] }]);
    expect(r2[2].into).toEqual([{ node: sp[1].chains[2] }]);
  });

  it('each ch of a chain ring; a magic ring has no chains', () => {
    const p = ok('Rnd 1: ch 6, join to form ring, ch 1, 2 sc in each ch of ring, join. (12)');
    const ring = p.graph.spaces.find((s) => s.kind === 'ring')!;
    const sc = nodesOf(p, 'Rnd 1').filter((n) => n.type === 'sc');
    expect(sc.map((n) => (n.into[0] as { node: number }).node)).toEqual(ring.chains.flatMap((c) => [c, c]));
    expect(errs('Rnd 1: mr, sc in each ch of ring.')[0].code).toBe('E_NO_CHAIN');
    expect(errs('Rnd 1: mr, ch 1, (sc, ch 3) in ring x4, join. (4 sc, 4 ch-3 sps)\nRnd 2: sc in 5th ch of next ch-3 sp.')[0].message).toMatch(/only 3 chains/);
  });
});

describe('back to a chain spine after a branch', () => {
  it('the branch\'s chains first, then on down the spine', () => {
    const p = ok('Rnd 1: ch 6, join to form ring, ch 1, 6 sc in ring, join. (6)\nRnd 2: sc in next st, ch 6, sl st in 2nd ch from hook, sl st in next ch, ch 3, sc in 2nd ch from hook, sc in next ch, sl st in next 3 ch, sc in each st around, join. (8)');
    const r2 = nodesOf(p, 'Rnd 2');
    const spine = r2.slice(1, 7).map((n) => n.id); // the 6 chains
    const sl = r2.filter((n) => n.type === 'slst').map((n) => (n.into[0] as { node: number }).node);
    // 2nd ch from hook, next ch, then (after the branch) the next 3 chains of the spine
    expect(sl.slice(0, 5)).toEqual([spine[4], spine[3], spine[2], spine[1], spine[0]]);
    expect(p.graph.spaces.filter((s) => s.round === 1)).toEqual([]);
  });
});

describe('vintage batch 3 (NOTATION_FEEDBACK K1-K5)', () => {
  const ring12 = 'Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 11 dc in ring, join. (12)\nRnd 2: ch 1, sc in each st around, join. (12)';

  it('K1: sk next st of Rnd N skips on that round\'s own cursor', () => {
    const p = ok(`${ring12}\nRnd 3: ch 3 (counts as dc), sk next st of Rnd 1, *ch 2, dc in next st of Rnd 1* x10, ch 2, join. (11 dc)`);
    const r1 = nodesOf(p, 'Rnd 1').filter((n) => n.type === 'dc' || n.countsAs).map((n) => n.id);
    const dc3 = nodesOf(p, 'Rnd 3').filter((n) => n.type === 'dc');
    expect(dc3.map((n) => (n.into[0] as { node: number }).node)).toEqual(r1.slice(1, 11));
    // skipping an earlier stitch first: the counting chain stands over it
    const q = ok(`${ring12}\nRnd 3: sk next st of Rnd 1, ch 3 (counts as dc), *ch 2, sk next st of Rnd 1, dc in next st of Rnd 1* x5, ch 2, join. (6 dc)`);
    expect(nodesOf(q, 'Rnd 3').find((n) => n.countsAs)!.into).toEqual([{ node: r1[0] }]);
    expect(print(parse('Rnd 1: mr, 6 sc in ring.\nRnd 2: sc in each st around.\nRnd 3: sk next 2 sts of Rnd 1, sc in next st of Rnd 1.').ast, { terms: 'US' })).toMatch(/sk 2 sts of Rnd 1/);
    expect(errs(`${ring12}\nRnd 3: sk next st 2 rnds below.`)[0].code).toBe('E_SYNTAX');
  });

  it('K2: same sp after stitches into chains of that space is the space', () => {
    const p = ok('terms: UK\nRnd 1: ch 8, ss in first ch to form ring, *dc in ring, ch 9* x8, ss in first st.\nRnd 2: ss in 1st ch of next ch-9 sp, ss in next 2 ch, 5 tr in same ch-9 sp, *5 tr in next ch-9 sp* x7, ss in first st.');
    const sp = p.graph.spaces.filter((s) => s.round === 0 && s.kind === 'chsp');
    const r2 = nodesOf(p, 'Rnd 2');
    expect(r2.slice(0, 3).map((n) => n.into)).toEqual(sp[0].chains.slice(0, 3).map((c) => [{ node: c }]));
    expect(r2.slice(3, 8).every((n) => JSON.stringify(n.into) === JSON.stringify([{ space: sp[0].id }]))).toBe(true);
    // same st after a chain still means that chain
    const q = ok('Rnd 1: mr, ch 1, (sc, ch 5) in ring x4, join. (4 sc, 4 ch-5 sps)\nRnd 2: sc in 3rd ch of next ch-5 sp, sc in same st, sc in each ch-5 sp around, join. (5)');
    expect(nodesOf(q, 'Rnd 2')[1].into).toEqual(nodesOf(q, 'Rnd 2')[0].into);
  });

  it('K3: a round of slip stitches and chains makes chain loops, joined where it began', () => {
    const p = ok('Rnd 1: ch 4, join to form ring, ch 1, 12 sc in ring, join. (12)\nRnd 2: *sl st in next st, ch 5, sk next 2 sts* x4, join. (4 ch-5 sps)');
    const r2 = nodesOf(p, 'Rnd 2');
    expect(r2.some((n) => n.role === 'tch')).toBe(false);
    expect(p.graph.rounds[1].joined).toBe(true);
    expect(r2[r2.length - 1].into).toEqual([{ node: r2[0].id }]);
    // one chain run stays a turning chain (a finishing round of slip stitches)
    const q = ok('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: ch 1, sl st in each st around.');
    expect(nodesOf(q, 'Rnd 2')[0].role).toBe('tch');
  });

  it('K4: every petal worked back from the hook is plain to its tip, the first one too', () => {
    const p = ok('Rnd 1: ch 8, join to form ring, ch 1, 8 sc in ring, join. (8)\nRnd 2: *ch 4, sc in 2nd ch from hook, sc in next 2 ch, sc in next st* x8, join. (32)');
    expect(nodesOf(p, 'Rnd 2').some((n) => n.role === 'tch')).toBe(false);
    // a foundation chain keeps its skipped chain as the turning chain
    expect(ok('Row 1: ch 5, sc in 2nd ch from hook, sc in each ch across. (4)').graph.nodes[4].role).toBe('tch');
  });

  it('K5: the other side of chains made in an earlier round, base to tip', () => {
    const base = 'Rnd 1: ch 6, join to form ring, ch 1, 6 sc in ring, join. (6)\nRnd 2: *sc in next st, ch 5, sc in 2nd ch from hook, sc in next 3 ch, sc in next st* x3, join. (18)';
    const p = ok(`${base}\nRnd 3: *sc in next st, sc in other side of next 4 ch, 3 sc in other side of next ch, sc in next 4 sts, sc in next st* x3, join. (39)`);
    const leaf = nodesOf(p, 'Rnd 2').filter((n) => n.type === 'ch' && !n.role).map((n) => n.id);
    const r3 = nodesOf(p, 'Rnd 3');
    expect(r3.slice(1, 8).map((n) => n.into[0])).toEqual([0, 1, 2, 3, 4, 4, 4].map((k) => ({ node: leaf[k], part: 'base' })));
    // of an earlier round, with `sk other side of …` and `each ch across` (the rest of that chain)
    const q = ok(`${base}\nRnd 3: ch 1, sc in each st around, join. (18)\nRnd 4: *sc in other side of next 2 ch of Rnd 2, sk other side of next ch of Rnd 2, sc in other side of each ch of Rnd 2 across* x3, sl st in first st. (12)`);
    const r4 = nodesOf(q, 'Rnd 4').filter((n) => n.type === 'sc');
    const leafQ = nodesOf(q, 'Rnd 2').filter((n) => n.type === 'ch' && !n.role).map((n) => n.id);
    expect(r4.map((n) => (n.into[0] as { node: number }).node)).toEqual(leafQ.filter((_, k) => k % 5 !== 2));
    const out = print(parse(`${base}\nRnd 3: sc in other side of next 4 ch, sk other side of next ch, sc in other side of each ch of Rnd 2 across.`).ast, { terms: 'UK' });
    expect(out).toMatch(/dc in other side of next 4 chs, miss other side of 1 ch, dc in other side of each ch of Rnd 2 across/);
    expect(errs(`${base}\nRnd 3: sc in other side of next 20 ch.`)[0].code).toBe('E_NO_CHAIN');
    expect(errs(`${base}\nRnd 3: sc in other side of next st.`)[0].code).toBe('E_SYNTAX');
  });

  it('picots and chain loops made earlier in this round: last picot, 2nd last ch-N sp', () => {
    const p = ok('Rnd 1: ch 6, join to form ring, ch 1, 12 sc in ring, join. (12)\nRnd 2: *sc in next st, ch 3, picot, ch 3, sk next st* x2, sl st in last picot, sl st in 2nd last picot, sc in 2nd last ch-3 sp, sc in each st around. (11)');
    const pic = nodesOf(p, 'Rnd 2').filter((n) => n.type === 'picot').map((n) => n.id);
    const sl = nodesOf(p, 'Rnd 2').filter((n) => n.type === 'slst');
    expect(sl.map((n) => n.into)).toEqual([[{ node: pic[1] }], [{ node: pic[0] }]]);
    const sps = p.graph.spaces.filter((s) => s.round === 1);
    expect(nodesOf(p, 'Rnd 2').filter((n) => n.type === 'sc')[2].into).toEqual([{ space: sps[sps.length - 2].id }]);
    expect(errs('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: sc in next st, sl st in last picot.')[0].message).toMatch(/no picots/);
  });
});

describe('between two stitches (K6): {node: a, between: b}', () => {
  const ring = 'Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 15 dc in ring, join. (16)';
  const st = (p: Pattern, label: string) => nodesOf(p, label).filter((n) => n.type !== 'ch' && n.type !== 'slst' || n.countsAs).map((n) => n.id);

  it('between next 2 sts: uses up the first, the second stays next', () => {
    const p = ok(`${ring}\nRnd 2: sl st between next 2 sts, ch 3, sc in next st, sc in each st around. (15)`);
    const r1 = st(p, 'Rnd 1');
    const r2 = nodesOf(p, 'Rnd 2');
    expect(r2[0].into).toEqual([{ node: r1[0], between: r1[1] }]);
    expect(r2.find((n) => n.type === 'sc')!.into).toEqual([{ node: r1[1] }]);
    expect(describeNode(p.graph, r2[0].id)).toBe('sl st between top of tch and dc');
  });

  it('between Nth and N+1th <unit>: passes N - 1, wraps round the join, same st is the gap', () => {
    const p = ok(`${ring}\nRnd 2: *ch 5, sl st between 2nd and 3rd sts* x8. (8 ch-5 sps)`);
    const r1 = st(p, 'Rnd 1');
    const sl = nodesOf(p, 'Rnd 2').filter((n) => n.type === 'slst');
    expect(sl.map((n) => n.into[0])).toEqual([...[1, 3, 5, 7, 9, 11, 13].map((k) => ({ node: r1[k], between: r1[k + 1] })), { node: r1[15], between: r1[0] }]);
    const q = ok(`${ring}\nRnd 2: dc between 3rd and 4th dc, dc in same st, sc in each st around. (15)`);
    expect(nodesOf(q, 'Rnd 2')[1].into).toEqual(nodesOf(q, 'Rnd 2')[0].into);
    expect(nodesOf(q, 'Rnd 2')[0].into).toEqual([{ node: r1[2], between: r1[3] }]);
  });

  it('of Rnd N, and errors: a space between, a row end, a different stitch, not consecutive, slip stitches, borders', () => {
    const p = ok(`${ring}\nRnd 2: ch 1, sc in each st around, join. (16)\nRnd 3: *dc between 1st and 2nd sts of Rnd 1, ch 1, sk next st of Rnd 1* x8, join. (8 dc, 8 ch-1 sps)`);
    const r1 = st(p, 'Rnd 1');
    expect(nodesOf(p, 'Rnd 3').filter((n) => n.type === 'dc').map((n) => n.into[0])).toEqual([0, 2, 4, 6, 8, 10, 12, 14].map((k) => ({ node: r1[k], between: r1[k + 1] })));
    expect(errs('Rnd 1: mr, ch 1, (sc, ch 2) in ring x4, join. (4 sc, 4 ch-2 sps)\nRnd 2: sl st between next 2 sts.')[0].message).toMatch(/chain space between them/);
    expect(errs('Row 1: ch 4, sc in 2nd ch from hook, sc in each ch across. (3)\nRow 2: ch 1, sk 2 sts, sc between next 2 sts.')[0].code).toBe('E_NO_TARGET');
    expect(errs(`${ring.replace('15 dc in ring', '6 dc in ring, 9 tr in ring')}\nRnd 2: sc between 7th and 8th dc.`)[0].message).toMatch(/is a tr/);
    expect(errs(`${ring}\nRnd 2: sc between 2nd and 4th sts.`)[0].code).toBe('E_SYNTAX');
    expect(errs(`${ring}\nRnd 2: sc between next 3 sts.`)[0].code).toBe('E_SYNTAX');
    expect(errs(`${ring}\nRnd 2: sc between next 2 sl sts.`)[0].code).toBe('E_SYNTAX');
    expect(errs(`${ring}\nRnd 2: sc between next 2 sts 2 rnds below.`)[0].code).toBe('E_SYNTAX');
  });

  it('prints back (US and UK) and validates; a wrong between is G_ANCHOR_PART', () => {
    const text = `${ring}\nRnd 2: *ch 5, sl st between 2nd and 3rd dc* x7, ch 5, sl st between next 2 sts.`;
    expect(print(parse(text).ast, { terms: 'US' })).toMatch(/sl st between 2nd and 3rd dc\* x7, ch 5, sl st between next 2 sts/);
    expect(print(parse(text).ast, { terms: 'UK' })).toMatch(/ss between 2nd and 3rd tr\* x7, ch 5, ss between next 2 sts/);
    const p = ok(text);
    expect(validateGraph(p.graph).filter((i) => i.code !== 'G_ANCHOR_ROUND')).toEqual([]);
    const bad = structuredClone(p.graph);
    const sl = bad.nodes.find((n) => n.round === 1 && n.type === 'slst')!;
    (sl.into[0] as { between?: number }).between = (sl.into[0] as { node: number }).node + 2;
    expect(validateGraph(bad).some((i) => i.code === 'G_ANCHOR_PART' && i.severity === 'error')).toBe(true);
    (sl.into[0] as { part?: string }).part = 'base';
    expect(validateGraph(bad).some((i) => i.code === 'G_ANCHOR_PART')).toBe(true);
  });
});

describe('vintage batch 4 (NOTATION_FEEDBACK L1-L3)', () => {
  it('L1: next sl st of Rnd N — slip stitches that anchor outside their round, only where named', () => {
    const base = 'Rnd 1: ch 6, join to form ring, ch 1, 8 sc in ring, join. (8)\nRnd 2: *sc in next st, ch 6, sc in 2nd ch from hook, sc in next 4 ch, sc in next st* x4, join. (28)\nRnd 3: *sc in other side of next 5 ch, sl st in other side of next ch, sk next st, sc in next 5 sts, sc in next st* x4. (44)';
    const r = compilePattern(`${base}\nRnd 4: *ch 5, sc in next sl st of Rnd 3* x4, join.`);
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const tips = nodesOf(r.pattern!, 'Rnd 3').filter((n) => n.type === 'slst').map((n) => n.id);
    expect(nodesOf(r.pattern!, 'Rnd 4').filter((n) => n.type === 'sc').map((n) => n.into)).toEqual(tips.map((id) => [{ node: id }]));
    // a round that does not name the unit sees the list as before
    const q = ok(`${base}\nRnd 4: sc in each st around. (44)`);
    expect(nodesOf(q, 'Rnd 4').every((n) => q.graph.nodes[(n.into[0] as { node: number }).node].type === 'sc')).toBe(true);
    // a join is not a target
    expect(errs('Rnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: sc in next sl st.')[0].code).toBe('E_NO_TARGET');
    expect(print(parse(`${base}\nRnd 4: *ch 5, sc in next sl st of Rnd 3* x4, join.`).ast, { terms: 'UK' })).toMatch(/dc in next ss of Rnd 3/);
  });

  it('L2: last dc / top of last dc / 2nd last st, this round only', () => {
    const p = ok('Rnd 1: ch 6, join to form ring, ch 1, 8 sc in ring, join. (8)\nRnd 2: *dc in next st, ch-5 picot, ch-5 picot, ch-5 picot, sc in last dc, ch 3* x8, join. (8 dc, 8 sc)\nRnd 3: *dc in next ch-3 sp, ch 3, sl st in top of last dc, ch 2* x8, join.');
    const r2 = nodesOf(p, 'Rnd 2');
    const dc2 = r2.filter((n) => n.type === 'dc');
    expect(r2.filter((n) => n.type === 'sc').map((n) => n.into)).toEqual(dc2.map((n) => [{ node: n.id }]));
    const r3 = nodesOf(p, 'Rnd 3');
    const dc3 = r3.filter((n) => n.type === 'dc');
    expect(r3.filter((n) => n.type === 'slst').slice(0, -1).map((n) => n.into)).toEqual(dc3.map((n) => [{ node: n.id }]));
    expect(ok('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: sc in next st, dc in next st, sl st in 2nd last st, sc in next 4 sts. (6)').graph.nodes[8].into).toEqual([{ node: 6 }]);
    expect(errs('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: sc in next st, sl st in last dc.')[0].message).toMatch(/no dcs so far/);
    const out = print(parse('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: dc in next st, ch 3, sl st in top of last dc, sc in last dc.').ast, { terms: 'UK' });
    expect(out).toMatch(/ss in top of last tr, dc in last tr/);
  });

  it('L3: a counting chain on a round of only slip stitches and loops stands on its join', () => {
    const p = ok('Rnd 1: ch 6, join to form ring, ch 1, 12 sc in ring, join. (12)\nRnd 2: *sl st in next st, ch 6, sk next 2 sts* x4, join. (4 ch-6 sps)\nRnd 3: ch 4 (counts as dc, ch 1), dc in 3rd ch of next ch-6 sp, *ch 1, dc in 5th ch of same sp, ch 1, dc in 1st ch of next ch-6 sp, ch 1, dc in 3rd ch of same sp* x3, ch 1, dc in 5th ch of same sp, ch 1, join. (12 dc)');
    const join2 = nodesOf(p, 'Rnd 2').at(-1)!;
    expect(nodesOf(p, 'Rnd 3').find((n) => n.countsAs)!.into).toEqual([{ node: join2.id }]);
  });
});

describe('trtr and qtr (NOTATION_FEEDBACK item 5)', () => {
  it('US names, UK names, turning-chain heights, decreases and clusters', () => {
    const us = ok('Rnd 1: mr, ch 6 (counts as trtr), 11 trtr in ring, join. (12)\nRnd 2: ch 7 (counts as qtr), qtr in same st, 2 qtr in each st around, join. (24 qtr)\nRnd 3: *trtr2tog, 3-qtr cl in next st* x8, join.');
    expect(nodesOf(us, 'Rnd 1').filter((n) => n.role === 'tch').length).toBe(6);
    expect(nodesOf(us, 'Rnd 2').filter((n) => n.role === 'tch').length).toBe(7);
    const r3 = nodesOf(us, 'Rnd 3');
    expect(r3.filter((n) => n.type === 'trtr').every((n) => n.into.length === 2)).toBe(true);
    expect(r3.filter((n) => n.type === 'qtr').every((n) => n.tag === 'cluster' && n.into.length === 3)).toBe(true);
    const uk = ok('terms: UK\nRnd 1: mr, ch 6 (counts as qtr), 11 qtr in ring, join. (12)\nRnd 2: *quintr in next st, trtr in next st* x6, join.');
    expect(nodesOf(uk, 'Rnd 1').filter((n) => n.type === 'trtr').length).toBe(11);
    expect(nodesOf(uk, 'Rnd 2').map((n) => n.type).slice(0, 2)).toEqual(['qtr', 'dtr']);
    expect(print(parse('Rnd 1: mr, 6 trtr in ring, 6 qtr in ring.').ast, { terms: 'UK' })).toMatch(/6 qtr in ring, 6 quintr in ring/);
  });
});

describe('vintage batch 5 (NOTATION_FEEDBACK M3-M7)', () => {
  const CORPUS = resolve(__dirname, '../../../../data/corpus');
  const corpus = (slug: string) => ok(readFileSync(join(CORPUS, `${slug}.cro`), 'utf8'));

  /**
   * Column positions of a filet piece: every foundation chain is at x = the order it was made;
   * a stitch is at the x of what it is worked into; a stitch in a 2-chain space takes the space's
   * two inner positions in working order (the space lies between the columns either side of it).
   */
  const filetColumns = (p: Pattern) => {
    const g = p.graph;
    const x = new Map<number, number>();
    const R0 = g.rounds[0];
    let k = 0;
    for (let id = R0.first; id <= R0.last && g.nodes[id].type === 'ch'; id++) if (!g.nodes[id].role && !g.spaces.some((s) => s.chains.includes(id))) x.set(id, k++);
    // chains made after the base chains (turning chain, first mesh) stand at the end of the run
    const spaceX = new Map<number, number[]>();
    const rows: number[][] = [];
    for (const R of g.rounds) {
      const xs: number[] = [];
      const used = new Map<number, number>();
      for (let id = R.first; id <= R.last; id++) {
        const n = g.nodes[id];
        if (n.type === 'ch' && !n.countsAs) continue;
        const a = n.into[0];
        let v: number;
        if ('node' in a) v = x.get(a.node)!;
        else {
          // the space's two inner positions, taken in this row's direction of travel
          const last = xs[xs.length - 1];
          const sp = spaceX.get(a.space)!;
          const down = last !== undefined && last > Math.min(...sp);
          const pos = sp.slice().sort((p1, p2) => (down ? p2 - p1 : p1 - p2));
          const j = used.get(a.space) ?? 0;
          used.set(a.space, j + 1);
          v = pos[j];
        }
        expect(v, `${R.label}: node ${id} has no column`).toBeDefined();
        x.set(id, v);
        xs.push(v);
      }
      // a space's chains lie between the columns of the stitches either side of it
      for (const s of g.spaces.filter((q) => q.round === R.index)) {
        const before = x.get(s.chains[0] - 1)!, after = x.get(s.chains[s.chains.length - 1] + 1)!;
        const step = Math.sign(after - before);
        spaceX.set(s.id, [before + step, before + 2 * step]);
      }
      rows.push(xs);
    }
    return rows;
  };

  it('M3: the filet insertion stands every dc over a dc or a chain of the row below, column by column', () => {
    const p = corpus('vintage-kirchmaier-filet-insertion');
    const R1 = nodesOf(p, 'Row 1');
    // Row 1: 3 base chains, a 3-chain turning chain counting as dc, a 2-chain first mesh
    const tch = R1.filter((n) => n.role === 'tch');
    expect(tch.length).toBe(3);
    expect(tch[2].countsAs).toBe('dc');
    expect(p.graph.nodes[(tch[2].into[0] as { node: number }).node].role).toBeUndefined();
    expect(p.graph.spaces.filter((s) => s.round === 0).map((s) => s.chains.length)).toEqual([2, 2, 2, 2, 2, 2, 2]);
    const cols = filetColumns(p);
    const width = 3 * 9;
    for (const [r, xs] of cols.entries()) {
      // one stitch in each of the 28 column positions or on each mesh edge: no column twice, none
      // outside the band, every mesh edge (0, 3, …, 27) taken by a dc
      expect(new Set(xs).size, `row ${r + 1}`).toBe(xs.length);
      expect(Math.min(...xs), `row ${r + 1}`).toBe(0);
      expect(Math.max(...xs), `row ${r + 1}`).toBe(width);
      for (let e = 0; e <= width; e += 3) expect(xs, `row ${r + 1} edge ${e}`).toContain(e);
      // each row walks the band one way, the next the other way
      const dir = r % 2 === 0 ? -1 : 1;
      for (let i = 1; i < xs.length; i++) expect(Math.sign(xs[i] - xs[i - 1]), `row ${r + 1}`).toBe(dir);
    }
    // the printed meshes: Row 1 = 6 open, 2 solid, 1 open (from the hook end)
    const solid = (xs: number[]) => Array.from({ length: 9 }, (_, m) => (xs.includes(3 * m + 1) ? 's' : 'O')).join('');
    expect(solid(cols[0]).split('').reverse().join('')).toBe('OOOOOOssO');
  });

  it('M3: (skipped ch count as dc, ch 2) — errors, printing, and the old (…, sp) form unchanged', () => {
    expect(errs('Row 1: ch 10, dc in 5th ch from hook (skipped ch count as dc, ch 2).')[0].message).toMatch(/too few/);
    expect(errs('Row 1: ch 12, dc in 9th ch from hook (skipped ch count as dc, ch 2, sp).')[0].code).toBe('E_SYNTAX');
    const text = 'Row 1: ch 12, dc in 9th ch from hook (skipped ch count as dc, ch 2), dc in next 3 ch. (5 dc, 1 ch-2 sp)';
    expect(print(parse(text).ast, { terms: 'UK' })).toMatch(/tr in 9th ch from hook \(skipped ch count as tr, ch 2\)/);
    const c2c = ok('Row 1: ch 6, dc in 4th ch from hook (skipped ch count as dc, sp), dc in next 2 ch. (1 ch-3 sp)');
    expect(nodesOf(c2c, 'Row 1').filter((n) => n.role === 'tch').length).toBe(3);
    expect(c2c.graph.spaces[0].chains.length).toBe(3);
  });

  it('M3: a counting chain on the last chain of a foundation chain', () => {
    const p = ok('Foundation: ch 6.\nRow 1: ch 3 (counts as dc), dc in each ch across. (6)\nRow 2: ch 3 (counts as dc), dc in each st across. (6)');
    const top = nodesOf(p, 'Row 1').find((n) => n.countsAs)!;
    expect(top.into).toEqual([{ node: 5 }]);
    expect(nodesOf(p, 'Row 1').filter((n) => n.type === 'dc').map((n) => n.into)).toEqual([4, 3, 2, 1, 0].map((id) => [{ node: id }]));
    expect(corpus('vintage-clark-popcorn-belt').graph.rounds[1].stitchCount).toBe(39);
    // a ring foundation keeps its rule (3.4)
    expect(nodesOf(ok('Foundation: ch 8, join to form ring.\nRnd 1: ch 3 (counts as dc), 15 dc in ring, join. (16)'), 'Rnd 1').find((n) => n.countsAs)!.into).toEqual([{ space: 0 }]);
  });

  it('M4: hook-end chains that form a space and count nothing', () => {
    const p = corpus('vintage-kerzman-scallop-edging');
    const R1 = nodesOf(p, 'Row 1');
    expect(R1.some((n) => n.role === 'tch' || n.countsAs)).toBe(false);
    expect(p.graph.rounds[0].stitchCount).toBe(2);
    const loop = p.graph.spaces.find((s) => s.round === 0 && s.chains.length === 4)!;
    expect(nodesOf(p, 'Row 2').at(-1)!.into).toEqual([{ space: loop.id }]);
    expect(errs('Row 1: ch 9, dc in 5th ch from hook (skipped ch form a ch-3 sp).')[0].message).toMatch(/names a ch-3 sp/);
    expect(print(parse('Row 1: ch 9, dc in 5th ch from hook (skipped ch as sp), dc in next 4 ch.').ast, { terms: 'US' })).toMatch(/\(skipped ch form a sp\)/);
  });

  it('M5: turn, dc in same st as join — a turned round starts in the stitch the join went into', () => {
    const base = 'terms: UK\nRnd 1: ch 6, join to form ring, 12 dc in ring, join. (12)\n';
    const p = ok(`${base}Rnd 2: turn, dc in same st as join, 3 dc in next st, *dc in next st, 3 dc in next st* x5, join. (24)`);
    const r1 = nodesOf(p, 'Rnd 1').filter((n) => n.type === 'sc');
    const r2 = nodesOf(p, 'Rnd 2').filter((n) => n.type === 'sc');
    expect(r2[0].into).toEqual([{ node: r1[0].id }]); // the join stitch
    expect(r2[1].into).toEqual([{ node: r1[11].id }]); // then backwards from the last
    // without "as join": the last stitch of the round below, as before
    const q = ok(`${base}Rnd 2: turn, dc in same st, 3 dc in next st, *dc in next st, 3 dc in next st* x5, join. (24)`);
    expect(nodesOf(q, 'Rnd 2')[0].into).toEqual([{ node: r1[11].id }]);
    // an unturned round: the join stitch is first anyway
    const u = ok(`${base}Rnd 2: dc in same st as join, 3 dc in next st, *dc in next st, 3 dc in next st* x5, join. (24)`);
    expect(nodesOf(u, 'Rnd 2')[0].into).toEqual([{ node: r1[0].id }]);
    expect(corpus('vintage-dillmont-hexagon-6').graph.rounds.map((r) => r.stitchCount)).toEqual([12, 24, 36, 48, 60, 72, 84]);
    expect(print(parse(`${base}Rnd 2: turn, dc in same st as join, dc in next 11 sts, join.`).ast, { terms: 'US' })).toMatch(/turn, sc in same st as join/);
  });

  it('M6: leg lists — legs in two places, skips between legs, legs that must add up', () => {
    const p = ok('Rnd 1: mr, ch 3 (counts as dc), 11 dc in ring, join. (12)\nRnd 2: *dc3tog (2 legs in next st, 1 leg in next st), ch 2* x6, join.');
    const r1 = nodesOf(p, 'Rnd 1').filter((n) => n.countsAs || n.type === 'dc');
    const t = nodesOf(p, 'Rnd 2').filter((n) => n.type === 'dc');
    expect(t[0].into).toEqual([{ node: r1[0].id }, { node: r1[0].id }, { node: r1[1].id }]);
    expect(t[5].into).toEqual([{ node: r1[10].id }, { node: r1[10].id }, { node: r1[11].id }]);
    const q = ok('Row 1: ch 11, sc in 2nd ch from hook, sc in each ch across. (10)\nRow 2: ch 1, sc in next st, tr2tog (in next st, sk next 2 sts, in next st), sc in next st, tr2tog (in next st, sk next 2 sts, in next st). (4)');
    const r1q = nodesOf(q, 'Row 1').filter((n) => n.type === 'sc');
    const tr = nodesOf(q, 'Row 2').filter((n) => n.type === 'tr');
    expect(tr[0].into).toEqual([{ node: r1q[8].id }, { node: r1q[5].id }]);
    expect(tr[1].into).toEqual([{ node: r1q[3].id }, { node: r1q[0].id }]);
    // a cluster with legs in two places is a decrease node (the cluster tag means one place)
    const cl = ok('Rnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: *cl (2 legs in next st, in next st), ch 2* x6, join.');
    expect(nodesOf(cl, 'Rnd 2').filter((n) => n.type === 'dc').every((n) => n.tag === undefined && n.into.length === 3)).toBe(true);
    expect(nodesOf(ok('Rnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: *cl (3 legs in next st), ch 2, sk next st* x6, join.'), 'Rnd 2').filter((n) => n.tag === 'cluster').length).toBe(6);
    // per-leg earlier rounds (3.13)
    const e = ok('Rnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: sc in each st around, join. (6)\nRnd 3: sc2tog (in next st, in next st of Rnd 1), sc in next 4 sts, sk next st. (5)');
    expect(roundOfAnchor(e, nodesOf(e, 'Rnd 3')[0].into[1])).toBe(0);
    expect(errs('Rnd 1: mr, 6 sc in ring, join.\nRnd 2: dc3tog (in next st, in next st).')[0].message).toMatch(/add up to 3/);
    expect(errs('Rnd 1: mr, 6 sc in ring, join.\nRnd 2: dc2tog (sk next st, in next st, in next st).')[0].code).toBe('E_SYNTAX');
    expect(print(parse('Rnd 1: mr, 6 sc in ring.\nRnd 2: dc3tog (2 legs in next st, in next st).').ast, { terms: 'UK' })).toMatch(/tr3tog \(2 legs in next st, in next st\)/);
  });

  it('M7: rows worked without turning start again at the first stitch of the row below', () => {
    const p = ok('Row 1: ch 5, sc in 2nd ch from hook, sc in each ch across. (4)\nRow 2: do not turn, ch 1, sc in each st across. (4)\nRow 3: sc in each st across, do not turn. (4)\nRow 4: sc in each st across. (4)');
    const sc = (l: string) => nodesOf(p, l).filter((n) => n.type === 'sc');
    expect(p.graph.rounds.map((r) => r.turned)).toEqual([false, false, true, false]);
    expect(sc('Row 2').map((n) => n.into)).toEqual(sc('Row 1').map((n) => [{ node: n.id }]));
    expect(sc('Row 4')[0].into).toEqual([{ node: sc('Row 3')[0].id }]);
    // rounds keep the reverse-sc rule
    expect(errs('Rnd 1: mr, 6 sc in ring, join.\nRnd 2: turn, do not turn, sc in each st around.')[0].code).toBe('E_SYNTAX');
    // border row ends follow each row's direction: every row starts on the same side
    const b = ok(readFileSync(join(dir, 'unturned_rows.cro'), 'utf8'));
    const rnd = nodesOf(b, 'Rnd 1');
    const rowStarts = b.graph.rounds.filter((r) => r.kind === 'row').map((r) => b.graph.nodes.slice(r.first, r.last + 1).find((n) => n.countsAs || n.type === 'sc' || n.type === 'dc')!.id);
    const sideA = rnd.slice(13, 19).map((n) => (n.into[0] as { node: number }).node);
    expect([...new Set(sideA)]).toEqual(rowStarts.slice().reverse());
  });
});

// N1, N7, N8 (2026-12-05; notation.md 3.4, 3.5, 3.13; NOTATION_FEEDBACK batch 6)
describe('N1: rings and picots made earlier in the same round as targets', () => {
  const ringRound = () => ok(readFileSync(join(dir, 'ring_round.cro'), 'utf8'));

  it('sl st in Nth ch from hook to form ring: the stem stays a chain space, the ring is mid', () => {
    const p = ringRound();
    const R = p.graph.rounds[1];
    const rings = p.graph.spaces.filter((s) => s.round === 1 && s.kind === 'ring');
    expect(rings).toHaveLength(6);
    for (const s of rings) {
      expect(s.mid).toBe(true);
      expect(s.chains).toHaveLength(8);
      // closed by a slip stitch into the 8th ch from the hook (the ring's first chain)
      const close = p.graph.nodes[s.chains[7] + 1];
      expect(close).toMatchObject({ type: 'slst', into: [{ node: s.chains[0] }] });
      // the 4-chain stem before it is a chain space of the round
      const stem = p.graph.spaces.find((x) => x.round === 1 && x.chains.includes(s.chains[0] - 1))!;
      expect(stem).toMatchObject({ kind: 'chsp' });
      expect(stem.chains).toHaveLength(4);
      expect(stem.mid).toBeUndefined();
    }
    // the starting ring is not mid
    expect(p.graph.spaces[0]).toMatchObject({ kind: 'ring', round: 0 });
    expect(p.graph.spaces[0].mid).toBeUndefined();
    // "12 sc in ring just made" goes into that ring
    const sc = p.graph.nodes.slice(R.first, R.last + 1).filter((n) => n.type === 'sc' && 'space' in n.into[0]);
    expect(sc).toHaveLength(72);
    expect(new Set(sc.map((n) => (n.into[0] as { space: number }).space))).toEqual(new Set(rings.map((s) => s.id)));
  });

  it('2nd picot of next ring of Rnd 2: the middle picot of each ring, in order', () => {
    const p = ringRound();
    const rings = p.graph.spaces.filter((s) => s.round === 1 && s.kind === 'ring');
    const sc3 = nodesOf(p, 'Rnd 3').filter((n) => n.type === 'sc');
    expect(sc3).toHaveLength(6);
    sc3.forEach((n, k) => {
      const picot = p.graph.nodes[(n.into[0] as { node: number }).node];
      expect(picot.type).toBe('picot');
      // the picot sits on an sc worked into ring k; it is that ring's 2nd
      const onRing = p.graph.nodes.filter((m) => m.type === 'picot' && m.id > rings[k].chains[7] && (k === 5 || m.id < rings[k + 1].chains[0]));
      expect(onRing).toHaveLength(3);
      expect(picot.id).toBe(onRing[1].id);
    });
  });

  it('last / 2nd last ch-N sp and picots of them, in a row (covered_loops)', () => {
    const p = ok(readFileSync(join(dir, 'covered_loops.cro'), 'utf8'));
    const row = nodesOf(p, 'Row 2');
    const loops = p.graph.spaces.filter((s) => s.round === 1 && s.chains.length === 7);
    expect(loops).toHaveLength(3);
    const picotsOf = (s: number) => row.filter((n) => n.type === 'picot' && row.find((m) => m.id === n.id - 1)!.into.some((a) => 'space' in a && a.space === s));
    const tail = row.filter((n) => n.type === 'slst').slice(-3).map((n) => (n.into[0] as { node: number }).node);
    expect(tail).toEqual([picotsOf(loops[2].id)[1].id, picotsOf(loops[1].id)[1].id, picotsOf(loops[0].id)[2].id]);
    // "sl st in 4th last sc" closes each loop back over the row's own stitches
    for (const s of loops) {
      const close = p.graph.nodes[s.chains[6] + 1];
      expect(close.type).toBe('slst');
      expect(p.graph.nodes[(close.into[0] as { node: number }).node].type).toBe('sc');
    }
  });

  it('last ring, 2nd last ring, first ring, sk next ring; errors', () => {
    const base = 'notation: 2\nRnd 1: ch 4, join to form ring, ch 3 (counts as dc), 11 dc in ring, join. (12)\n';
    const p = ok(base + 'Rnd 2: ch 1, sc in same st, ch 6, join to form ring, 8 sc in last ring, sc in next st, ch 6, join to form ring, 4 sc in ring, sl st in last ring, 4 sc in 2nd last ring, sc in next 10 sts, sc in first ring, join. (29)');
    const rings = p.graph.spaces.filter((s) => s.round === 1 && s.kind === 'ring');
    expect(rings.map((s) => s.mid)).toEqual([true, true]);
    const into = nodesOf(p, 'Rnd 2').filter((n) => n.into.length && 'space' in n.into[0]).map((n) => (n.into[0] as { space: number }).space);
    expect(into).toEqual([...Array(8).fill(rings[0].id), ...Array(4).fill(rings[1].id), rings[1].id, ...Array(4).fill(rings[0].id), rings[0].id]);
    // sk next ring / next ring of Rnd 2
    // the 6 sc around the last ring and the join (7 sts) are left under the closing ch-4: an explicit sk
    // says so (without it, W_UNWORKED: more than a ch-4 arc spans; the graph is the same either way)
    const r2text = base + 'Rnd 2: ch 1, *sc in next 2 sts, ch 5, join to form ring, 6 sc in ring just made* x6, join. (48)\n';
    const q = ok(r2text + 'Rnd 3: ch 1, *sk next ring of Rnd 2, sc in next ring of Rnd 2, ch 4* x3, sk next 7 sts, join. (3 sc, 3 ch-4 sps)');
    const bare = compilePattern(r2text + 'Rnd 3: ch 1, *sk next ring of Rnd 2, sc in next ring of Rnd 2, ch 4* x3, join. (3 sc, 3 ch-4 sps)');
    expect(bare.diagnostics.filter((d) => d.severity !== 'info').map((d) => d.code)).toEqual(['W_UNWORKED']);
    expect(stripSrc(bare.pattern!).graph).toEqual(stripSrc(q).graph);
    const r2 = q.graph.spaces.filter((s) => s.round === 1 && s.kind === 'ring').map((s) => s.id);
    expect(nodesOf(q, 'Rnd 3').filter((n) => n.type === 'sc').map((n) => n.into)).toEqual([[{ space: r2[1] }], [{ space: r2[3] }], [{ space: r2[5] }]]);
    // too few rings, picots, chains
    expect(errs(base + 'Rnd 2: sc in last ring.')[0]).toMatchObject({ code: 'E_NO_RING' });
    expect(errs(base + 'Rnd 2: ch 1, sc in same st, ch 6, join to form ring, sc in 2nd last ring.')[0].message).toMatch(/only 1 ring so far/);
    expect(errs(base + 'Rnd 2: ch 1, sc in same st, ch 6, join to form ring, 6 sc in ring, picot, sl st in 2nd picot of last ring.')[0].message).toMatch(/only 1 picot has been made on it/);
    expect(errs(base + 'Rnd 2: ch 1, sc in same st, ch 6, sl st in 8th ch from hook to form ring.')[0]).toMatchObject({ code: 'E_NO_CHAIN' });
    expect(errs(base + 'Rnd 2: ch 1, sc in same st, sl st in 2nd picot of next st.')[0].code).toBe('E_SYNTAX');
  });

  it('prints and reparses US / UK', () => {
    const text = 'notation: 2\nRnd 1: ch 6, join to form ring, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, sc in same st, ch 9, sl st in 6th ch from hook to form ring, (3 dc, picot, 3 dc) in ring just made, sl st in last picot of ring just made, sl st in first picot of last ring, ch 3, sc in next 11 sts. (12 sc, 6 dc)';
    const g = stripSrc(ok(text)).graph;
    for (const terms of ['US', 'UK'] as const) {
      const out = print(parse(text).ast, { terms });
      expect(out).toMatch(terms === 'US' ? /sl st in 6th ch from hook to form ring/ : /ss in 6th ch from hook to form ring/);
      expect(out).toMatch(/in ring just made/);
      expect(out).toMatch(/last picot of ring just made/);
      expect(out).toMatch(/first picot of last ring/);
      expect(stripSrc(ok(out)).graph).toEqual(g);
    }
  });
});

describe('N7: a counting chain on a round that opened with a chain loop and was not joined', () => {
  const p = () => ok(readFileSync(join(dir, 'cluster_fans.cro'), 'utf8'));
  it('stands on the last sc and the first dc go into the opening loop', () => {
    const q = p();
    const r2 = nodesOf(q, 'Rnd 2');
    const lastSc = r2.filter((n) => n.type === 'sc').at(-1)!;
    const r3 = nodesOf(q, 'Rnd 3');
    expect(r3[2]).toMatchObject({ role: 'tch', countsAs: 'dc', into: [{ node: lastSc.id }] });
    const loops = q.graph.spaces.filter((s) => s.round === 1);
    expect(r3[3].into).toEqual([{ space: loops[0].id }]);
    // the loop rose from Rnd 1's join stitch: Rnd 2 reports nothing unworked
    expect(compilePattern(readFileSync(join(dir, 'cluster_fans.cro'), 'utf8')).diagnostics).toEqual([]);
  });
  it('notation 1 is unchanged: the chain stands on the first sc and the last repeat runs out', () => {
    const text = readFileSync(join(dir, 'cluster_fans.cro'), 'utf8').replace('notation: 2', 'notation: 1').replace(/^Rnd 4:.*$/m, '');
    expect(errs(text).map((d) => d.code)).toEqual(['E_NO_SPACE']);
  });
});

describe('N8: beginning cluster (ch 4 (counts as leg), tr5tog)', () => {
  it('the chain is the first leg: one node with the base first, counted once', () => {
    const q = ok(readFileSync(join(dir, 'cluster_fans.cro'), 'utf8'));
    const r3 = nodesOf(q, 'Rnd 3');
    const r4 = nodesOf(q, 'Rnd 4');
    expect(r4.slice(0, 3).map((n) => [n.type, n.role, n.countsAs])).toEqual([['ch', 'tch', undefined], ['ch', 'tch', undefined], ['ch', 'tch', undefined]]);
    // base: Rnd 3's counting chain (the join stitch the hook sits on), then the next 4 dc
    expect(r4[3].type).toBe('dc');
    expect(r4[3].into).toEqual([r3[2], ...r3.slice(3, 7)].map((n) => ({ node: n.id })));
    // like the other clusters (5 legs), and the round ends without passing the join stitch
    expect(r4.filter((n) => n.type === 'dc' && n.into.length === 5)).toHaveLength(8);
  });
  it('accepts the spellings, prints (counts as leg), rejects a chain with no cluster after it', () => {
    const base = 'notation: 2\nRnd 1: mr, ch 3 (counts as dc), 11 dc in ring, join. (12)\n';
    const g = stripSrc(ok(base + 'Rnd 2: ch 3 (counts as leg), dc2tog, *ch 3, dc3tog* x3, ch 3, join. (4)')).graph;
    for (const s of ['counts as 1 leg', 'counts as first leg', 'counts as one leg']) {
      expect(stripSrc(ok(base + `Rnd 2: ch 3 (${s}), dc2tog, *ch 3, dc3tog* x3, ch 3, join. (4)`)).graph).toEqual(g);
    }
    for (const terms of ['US', 'UK'] as const) {
      expect(print(parse(base + 'Rnd 2: ch 3 (counts as 1 leg), dc2tog, *ch 3, dc3tog* x3, ch 3, join. (4)').ast, { terms })).toMatch(/ch 3 \(counts as leg\), (dc|tr)2tog/);
    }
    expect(errs(base + 'Rnd 2: ch 3 (counts as leg), dc in next st.')[0].message).toMatch(/something else follows/);
    expect(errs(base + 'Rnd 2: ch 3 (counts as leg).')[0].message).toMatch(/none follows it/);
    expect(errs(base + 'Rnd 2: ch 3 (counts as leg), ch 2, dc3tog.')[0].code).toBe('E_SYNTAX');
  });
});

describe('the other side of a chain joined into a ring (a band from its middle, a tube closed on itself)', () => {
  const at = (p: Pattern, r: string) => nodesOf(p, r).map((n) => n.into.map((a) => ('node' in a ? `${a.node}${a.part === 'base' ? 'b' : ''}` : 's')).join('+'));
  it('runs the way the chains were made, right after the first side', () => {
    const p = ok('notation: 2\n\nFoundation: ch 5, join to form ring.\nRnd 1: sc in each ch of ring, sc in other side of each ch across. (10)\nRnd 2: sc in each st around. (10)');
    expect(at(p, 'Rnd 1')).toEqual(['0', '1', '2', '3', '4', '0b', '1b', '2b', '3b', '4b']);
    expect(at(ok('notation: 2\n\nFoundation: ch 5, join to form ring.\nRnd 1: sc in each ch of ring, sc in other side of next 5 ch. (10)'), 'Rnd 1')).toEqual(at(p, 'Rnd 1'));
  });
  it('closes a tube: a stitch with one leg in the last round and one in the first chain', () => {
    const p = ok('notation: 2\n\nRnd 1: ch 5, join to form ring, sc in each ch of ring. (5)\nRnds 2-3: sc in each st around. (5)\nRnd 4: *sc2tog (in next st, in other side of next ch of Rnd 1)* x5. (5)');
    expect(at(p, 'Rnd 4').map((a) => a.split('+')[1])).toEqual(['0b', '1b', '2b', '3b', '4b']); expect(validateGraph(p.graph).filter((i) => i.severity === 'error')).toEqual([]);
  });
  it('is not there when the ring itself was worked into, and runs out', () => {
    expect(errs('notation: 2\n\nRnd 1: ch 5, join to form ring, 8 sc in ring. (8)\nRnd 2: sc in other side of next 5 ch of Rnd 1.')[0].code).toBe('E_NO_CHAIN');
    expect(errs('notation: 2\n\nFoundation: ch 5, join to form ring.\nRnd 1: sc in each ch of ring, sc in other side of next 6 ch.')[0].code).toBe('E_NO_CHAIN');
  });
});

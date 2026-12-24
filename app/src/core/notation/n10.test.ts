/**
 * Notation round of 2026-12-08 (notation.md 3.4, 3.5, 3.6, 3.13; spec/project.md 3):
 *  - legs of a cluster or decrease between stitches (`dtr7tog (between same st and next st, …)`);
 *  - a foundation chain stays reachable as `next ch` after the row starts chains of its own;
 *  - `sl st in same st as first sl st`: close a round on the stitch of its first slip stitch;
 *  - `… of Rnd 11 of Body`: a round of another piece (a skirt in a body's free front loops).
 * The examples live in spec/fixtures/extra/n10/ (CC0); their graph files are pinned here
 * (UPDATE_N10=1 rewrites them).
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compile, stableJson, stripSrc, validateGraph } from '../graph/index';
import type { Pattern } from '../graph/types';
import { compilePattern, parse, print } from './index';

const dir = resolve(__dirname, '../../../../spec/fixtures/extra/n10');
const files = readdirSync(dir).filter((f) => f.endsWith('.cro')).sort();
const HEAD = 'title: t\nterms: US\nnotation: 2\n';
const ok = (text: string): Pattern => {
  const r = compilePattern(text);
  expect(r.diagnostics.filter((d) => d.severity !== 'info'), text).toEqual([]);
  return r.pattern!;
};
const errs = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity === 'error');
const roundNodes = (p: Pattern, label: string, piece?: string) => {
  const g = p.graph;
  const P = piece ? g.pieces!.find((x) => x.name === piece)! : undefined;
  const R = g.rounds.find((r, i) => r.label === label && (!P || (i >= P.firstRound && i <= P.lastRound)))!;
  return g.nodes.slice(R.first, R.last + 1);
};

describe('examples (spec/fixtures/extra/n10)', () => {
  it.each(files)('%s compiles cleanly, validates, round-trips and matches its graph', (f) => {
    const text = readFileSync(join(dir, f), 'utf8');
    const p = ok(text);
    expect(validateGraph(p.graph)).toEqual([]);
    for (const terms of ['US', 'UK'] as const) {
      const again = compilePattern(print(parse(text).ast, { terms }));
      expect(again.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
      expect(stripSrc(again.pattern!).graph).toEqual(stripSrc(p).graph);
    }
    const out = join(dir, f.replace(/\.cro$/, '.graph.json'));
    if (process.env.UPDATE_N10) writeFileSync(out, stableJson(p));
    expect(readFileSync(out, 'utf8')).toBe(stableJson(p));
  });
});

describe('legs between stitches (3.6)', () => {
  const RND1 = 'Rnd 1: mr, ch 4 (counts as tr), 6 tr in ring, join. (7)\n';
  it('a group treble puts one leg in each gap of the round below, the last across the start', () => {
    const p = ok(readFileSync(join(dir, 'group_treble.cro'), 'utf8'));
    const cl = roundNodes(p, 'Rnd 2').find((n) => n.type === 'dtr')!;
    expect(cl.into).toHaveLength(7);
    expect(cl.into.every((a) => 'between' in a)).toBe(true);
    // the 7th gap lies between the last treble and the first (where the 1st leg's gap starts)
    const last = cl.into[6] as { node: number; between: number };
    expect(last.between).toBe((cl.into[0] as { node: number }).node);
  });
  it('mixes with ordinary legs, and a malformed gap is a clear error', () => {
    const p = ok(`${HEAD}${RND1}Rnd 2: ch 1, sc in same st, tr2tog (in next st, between next 2 sts), sc in next 4 sts, join. (6)`);
    const t = roundNodes(p, 'Rnd 2').find((n) => n.type === 'tr')!;
    expect('between' in t.into[0]).toBe(false);
    expect('between' in t.into[1]).toBe(true);
    expect(errs(`${HEAD}${RND1}Rnd 2: ch 1, tr2tog (between next st, in next st), join.`)[0].message).toMatch(/"next 2 sts" or "3rd and 4th sts" after "between"/);
    expect(errs(`${HEAD}${RND1}Rnd 2: ch 1, tr3tog (between next 2 sts, between next 2 sts), join.`)[0].message).toMatch(/has 3 legs but the leg list places 2/);
  });
});

describe('a foundation chain stays the row below (3.4)', () => {
  it('"next ch" after the row\'s own chains goes on along the foundation chain', () => {
    const p = ok(`${HEAD}Foundation: ch 30.\nRow 1: *ch 5, sk next 2 ch, sl st in next ch* x10. (10 ch-5 sps)`);
    const found = p.graph.nodes.filter((n) => n.round === 0);
    const sl = roundNodes(p, 'Row 1').filter((n) => n.type === 'slst');
    // from the hook: chains 1-2 skipped, the 3rd from the hook taken, and so on along the chain
    expect(sl.map((n) => (n.into[0] as { node: number }).node)).toEqual([...Array(10)].map((_, k) => found[found.length - 3 - 3 * k].id));
  });
  it('a row with stitch targets below is unchanged: chains it makes are not the foundation', () => {
    expect(errs(`${HEAD}Foundation: ch 6.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (5)\nRow 2: ch 1, turn, ch 5, sl st in next ch. (0)`)[0].code).toBe('E_NO_CHAIN');
  });
  it('running past the end of the foundation chain is E_NO_CHAIN', () => {
    expect(errs(`${HEAD}Foundation: ch 6.\nRow 1: *ch 5, sk next 2 ch, sl st in next ch* x3.`)[0].code).toBe('E_NO_CHAIN');
  });
});

describe('closing on the stitch of the first slip stitch (3.5)', () => {
  it('the last slip stitch shares the stitch of the round\'s first one', () => {
    const p = ok(readFileSync(join(dir, 'first_slst_close.cro'), 'utf8'));
    const sl = roundNodes(p, 'Rnd 3').filter((n) => n.type === 'slst');
    expect(sl).toHaveLength(9);
    expect(sl[8].into).toEqual(sl[0].into);
  });
  it('needs a slip stitch into the round below earlier in the round', () => {
    expect(errs(`${HEAD}Rnd 1: mr, ch 1, 6 sc in ring. (6)\nRnd 2: sc in next 6 sts, sl st in same st as first sl st. (6)`)[0].message)
      .toMatch(/needs a slip stitch worked earlier in this round/);
    expect(errs(`${HEAD}Rnd 1: mr, ch 1, 6 sc in ring. (6)\nRnd 2: sl st in next st, sc in next 5 sts, sl st in same sp as first sl st. (5)`)[0].message)
      .toMatch(/write "st"/);
  });
});

describe('a round of another piece (3.13, spec/project.md 3)', () => {
  const text = () => readFileSync(join(dir, 'skirt_free_loops.cro'), 'utf8');
  it('the skirt\'s first round is one sc in the free front loop of each stitch of the body\'s Rnd 3', () => {
    const p = ok(text());
    const g = p.graph;
    const body = g.pieces!.find((x) => x.name === 'Body')!, skirt = g.pieces!.find((x) => x.name === 'Skirt')!;
    const r3 = g.rounds.findIndex((r, i) => r.label === 'Rnd 3' && i <= body.lastRound);
    expect(skirt.worksInto).toEqual([{ piece: body.id, round: r3 }]);
    const s1 = roundNodes(p, 'Rnd 1', 'Skirt');
    expect(s1).toHaveLength(12);
    expect(s1.every((n) => n.loop === 'flo' && n.into.length === 1 && g.nodes[(n.into[0] as { node: number }).node].round === r3)).toBe(true);
    // in the order the body round was worked, each stitch once
    expect(s1.map((n) => (n.into[0] as { node: number }).node)).toEqual(roundNodes(p, 'Rnd 3', 'Body').filter((n) => n.type === 'sc').map((n) => n.id));
  });
  it('reports unknown pieces, later pieces, missing rounds and use outside a project', () => {
    const base = text().replace(/make Body: Body\.\nmake Skirt: Skirt\.\n?/, '');
    expect(errs(`${base}make Body: Body.\nmake Skirt: Skirt.\n`.replace('Rnd 3 of Body.', 'Rnd 3 of Hat.'))[0].code).toBe('E_UNKNOWN_PIECE');
    expect(errs(`${base}make Skirt: Skirt.\nmake Body: Body.\n`)[0].code).toBe('E_JOIN_ORDER');
    expect(errs(`${base}make Body: Body.\nmake Skirt: Skirt.\n`.replace('Rnd 3 of Body.', 'Rnd 9 of Body.'))[0].message).toMatch(/Body has no Rnd 9/);
    expect(errs(`${HEAD}Rnd 1: mr, ch 1, 6 sc in ring. (6)\nRnd 2: sc in flo of each st of Rnd 1 of Body. (6)`)[0].message).toMatch(/needs a project/);
  });
  it('`sk next 6 sts of Rnd 3 of Body` moves along that round: two flaps on one edge', () => {
    const flap = (name: string, first: string) => `piece ${name}:\nRow 1: ${first}, turn. (3)\nRow 2: ch 1, sc in each st across, fasten off. (3)\n`;
    const body = `${HEAD}piece Body:\nRnd 1: mr, ch 1, 6 sc in ring. (6)\nRnd 2: 2 sc in each st around. (12)\nRnd 3: sc in each st around. (12)\n`;
    const make = 'make Body: Body.\nmake Left: Left.\nmake Right: Right.\n';
    const right = 'sk next 6 sts of Rnd 3 of Body, sc in next 3 sts of Rnd 3 of Body';
    const text = `${body}${flap('Left', 'sc in next 3 sts of Rnd 3 of Body')}${flap('Right', right)}${make}`;
    const p = ok(text), r3 = roundNodes(p, 'Rnd 3', 'Body').map((n) => n.id);
    const into = (q: Pattern, piece: string) => roundNodes(q, 'Row 1', piece).filter((n) => n.type === 'sc').map((n) => (n.into[0] as { node: number }).node);
    expect(into(p, 'Left')).toEqual(r3.slice(0, 3));
    expect(into(p, 'Right')).toEqual(r3.slice(6, 9));
    expect(p.graph.pieces![2].worksInto).toEqual(p.graph.pieces![1].worksInto);
    expect(validateGraph(p.graph)).toEqual([]);
    // the round just before in the project too: with no Left made, the Body's Rnd 3 is that round
    const one = ok(`${body}${flap('Right', right)}make Body: Body.\nmake Right: Right.\n`);
    expect(into(one, 'Right')).toEqual(roundNodes(one, 'Rnd 3', 'Body').map((n) => n.id).slice(6, 9));
    for (const terms of ['US', 'UK'] as const) {
      const again = compilePattern(print(parse(text).ast, { terms }));
      expect(again.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
      expect(stripSrc(again.pattern!).graph).toEqual(stripSrc(p).graph);
    }
    // the usual mistakes are named
    expect(errs(text.replace('sk next 6 sts of Rnd 3 of Body', 'sk next 6 sts of Rnd 9 of Body'))[0].message).toMatch(/Body has no Rnd 9/);
    expect(errs(text.replace('sk next 6 sts of Rnd 3 of Body', 'sk next 6 sts of Rnd 3 of Hat'))[0].code).toBe('E_UNKNOWN_PIECE');
    expect(errs(text.replace('sk next 6 sts of Rnd 3 of Body', 'sk next 11 sts of Rnd 3 of Body'))[0].code).toBe('E_NO_TARGET');
  });
  it('a piece joined only this way is not reported as unjoined', () => {
    const r = compilePattern(text());
    expect(r.diagnostics.some((d) => d.code === 'W_PIECE_UNJOINED')).toBe(false);
  });
});

describe('a loop modifier on a bracketed group (3.6)', () => {
  const text = `${HEAD}\nRnd 1: mr, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, *(sc, ch 2, dc) in flo of next st* x11, (sc, ch 2, dc) in blo of next st, join. (24 sts, 12 ch-2 sps)\n`;
  it('every stitch of the group goes into the named loop; the chains take no loop', () => {
    const ns = roundNodes(ok(text), 'Rnd 2').filter((n) => n.type !== 'ch' && n.type !== 'slst');
    expect(ns.length).toBe(24);
    expect(ns.slice(0, 22).every((n) => n.loop === 'flo')).toBe(true);
    expect(ns.slice(22).map((n) => n.loop)).toEqual(['blo', 'blo']);
    expect(roundNodes(ok(text), 'Rnd 2').filter((n) => n.type === 'ch').every((n) => n.loop === undefined)).toBe(true);
  });
  it('a stitch\'s own loop or own place wins over the group\'s loop', () => {
    const t = `${HEAD}\nRnd 1: mr, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, *(sc, dc blo) in flo of next st* x12, join. (24)\n`;
    const ns = roundNodes(ok(t), 'Rnd 2').filter((n) => n.type === 'sc' || n.type === 'dc');
    expect(ns.filter((n) => n.type === 'sc').every((n) => n.loop === 'flo')).toBe(true);
    expect(ns.filter((n) => n.type === 'dc').every((n) => n.loop === 'blo')).toBe(true);
  });
});

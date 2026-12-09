/**
 * The owner's answers to the notation open questions (docs/notation_open_questions.md, 2026-12-08;
 * the narrower variants of docs/notation_open_questions_cost.md for 5, 8, 10b and 10c). One block
 * per answer; each test failed on the code before the answer and passes after it. The names say
 * the answer; spec/notation.md says the rule.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Diagnostic, Graph, Node } from '../graph/types';
import { validateGraph } from '../graph/index';
import { edgingPresetById, generateEdging } from '../edging';
import { paramSetById } from '../params';
import { compilePattern, parse, print } from './index';

const HEAD = 'title: t\nterms: US\n';
const diags = (text: string) => compilePattern(text).diagnostics;
const errs = (text: string) => diags(text).filter((d) => d.severity === 'error');
const warns = (text: string, code?: string) => diags(text).filter((d) => d.severity === 'warning' && (!code || d.code === code));
const clean = (text: string): Graph => {
  const r = compilePattern(text);
  expect(r.diagnostics.filter((d) => d.severity !== 'info').map((d) => `${d.code}: ${d.message}`), text).toEqual([]);
  return r.pattern!.graph;
};
const roundNodes = (g: Graph, i: number): Node[] => (g.rounds[i].first < 0 ? [] : g.nodes.slice(g.rounds[i].first, g.rounds[i].last + 1));
const into = (n: Node) => n.into.map((a) => ('node' in a ? a.node : `s${a.space}`));
const noSrc = (g: Graph) => JSON.parse(JSON.stringify(g, (k, v) => (k === 'src' ? undefined : v)));
const msgs = (ds: Diagnostic[]) => ds.map((d) => `${d.code}: ${d.message}`).join('\n');

const RND1 = 'Rnd 1: mr, 6 sc in ring, join. (6)\n';

describe('1-C: a count with a counted place', () => {
  it('"2 sc in next 2 sts" compiles as before (2 in each place) with W_COUNT_PLACE naming both ways to write it', () => {
    const r = compilePattern(`${HEAD}${RND1}Rnd 2: ch 1, 2 sc in next 2 sts, sc in next 4 sts, join. (8)\n`);
    const ds = r.diagnostics.filter((d) => d.severity !== 'info');
    expect(ds.map((d) => `${d.severity} ${d.code}`)).toEqual(['warning W_COUNT_PLACE']);
    expect(ds[0].message).toContain('"2 sc in each of next 2 sts"');
    expect(ds[0].message).toContain('"sc in next 2 sts"');
    const each = clean(`${HEAD}${RND1}Rnd 2: ch 1, 2 sc in next st, 2 sc in next st, sc in next 4 sts, join. (8)\n`);
    expect(roundNodes(r.pattern!.graph, 1).map(into)).toEqual(roundNodes(each, 1).map(into));
  });

  it('the rewrite the message suggests compiles: 2 in each of the 2 stitches', () => {
    const g = clean(`${HEAD}${RND1}Rnd 2: ch 1, 2 sc in each of next 2 sts, sc in next 4 sts, join. (8)\n`);
    const each = clean(`${HEAD}${RND1}Rnd 2: ch 1, 2 sc in next st, 2 sc in next st, sc in next 4 sts, join. (8)\n`);
    expect(roundNodes(g, 1).map(into)).toEqual(roundNodes(each, 1).map(into));
  });

  it('"2 sc in each of next 8 row ends" takes row ends, and the printed text compiles to the same graph', () => {
    const rows = 'Row 1: ch 9, sc in 2nd ch from hook, sc in each ch across. (8)\n';
    const body = Array.from({ length: 7 }, (_, i) => `Row ${i + 2}: ch 1, sc in each st across. (8)\n`).join('');
    const text = `${HEAD}notation: 2\n${rows}${body}Row 9: ch 1, 2 sc in each of next 8 row ends. (16)\n`;
    const g = clean(text);
    const ends = roundNodes(g, 8).filter((n) => n.type === 'sc');
    expect(ends).toHaveLength(16);
    expect(ends.every((n) => n.into.length === 1 && 'part' in n.into[0] && n.into[0].part === 'side')).toBe(true);
    const printed = print(parse(text).ast);
    expect(printed).toMatch(/2 sc in each of next 8 row ends?\b/);
    expect(noSrc(compilePattern(printed).pattern!.graph)).toEqual(noSrc(g));
  });

  it('the edging designer\'s cornered frame keeps its text (pinned until the v7 generator) and its graph, and carries W_COUNT_PLACE', () => {
    const t = generateEdging(edgingPresetById('crosswise-frame')!.spec, paramSetById('worsted-4_5.0mm')!).text;
    expect(t).toMatch(/2 sc in next 8 row ends/);
    const fx = resolve(__dirname, '../../../../spec/fixtures/extra/blocking/edging_crosswise_frame');
    expect(readFileSync(`${fx}.cro`, 'utf8')).toBe(t);
    const r = compilePattern(t);
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(r.diagnostics.filter((d) => d.code === 'W_COUNT_PLACE').length).toBeGreaterThan(0);
    // the committed graph: unchanged nodes, spaces and rounds
    const ref = JSON.parse(readFileSync(`${fx}.graph.json`, 'utf8'));
    expect(noSrc(r.pattern!.graph)).toEqual(noSrc(ref.graph));
    // the form the warning suggests gives the same graph
    const rewritten = t.replace(/(\d+) sc in next (\d+) row ends/g, '$1 sc in each of next $2 row ends');
    expect(rewritten).not.toBe(t);
    expect(noSrc(clean(rewritten))).toEqual(noSrc(ref.graph));
  });
});

describe('2-B: a count after the stitch name, with a place', () => {
  for (const line of ['sc x3 in next st', 'sc ×3 in next st']) {
    it(`"${line}" compiles as before (3 in one stitch) with W_SUFFIX_COUNT saying to write "3 sc in next st"`, () => {
      const r = compilePattern(`${HEAD}${RND1}Rnd 2: ch 1, ${line}, sc in next 5 sts, join. (8)\n`);
      const ds = r.diagnostics.filter((d) => d.severity !== 'info');
      expect(ds.map((d) => `${d.severity} ${d.code}`)).toEqual(['warning W_SUFFIX_COUNT']);
      expect(ds[0].message).toContain('"3 sc in next st"');
      const plain = clean(`${HEAD}${RND1}Rnd 2: ch 1, 3 sc in next st, sc in next 5 sts, join. (8)\n`);
      expect(roundNodes(r.pattern!.graph, 1).map(into)).toEqual(roundNodes(plain, 1).map(into));
    });
  }
  it('the repeat "sc in next st x3", the counts "sc x3" / "sc 3" with no place, and "sc 3 in next st" still compile', () => {
    for (const line of ['sc in next st x3, sc in next 3 sts', 'sc x3, sc 3']) clean(`${HEAD}${RND1}Rnd 2: ch 1, ${line}, join. (6)\n`);
    clean(`${HEAD}${RND1}Rnd 2: ch 1, sc 3 in next st, sc in next 5 sts, join. (8)\n`);
  });
});

describe('3-A: a bracket at the end of a round is a count, and the message says how to write a group', () => {
  it('the round\'s only item', () => {
    const e = errs(`${HEAD}${RND1}Rnd 2: (2 sc).\n`);
    expect(e[0].message).toMatch(/no instructions/);
    expect(e[0].message).toContain('"(2 sc) in next st"');
  });
  it('a count naming a stitch the round never makes', () => {
    const e = errs(`${HEAD}${RND1}Rnd 2: ch 1, sc in next 2 sts, (2 sc, 2 dc).\n`);
    expect(e.map((d) => d.code)).toContain('E_COUNT_MISMATCH');
    expect(msgs(e)).toContain('"(2 sc, 2 dc) in next st"');
  });
});

describe('4-B: a group of counted stitches with no place, in mid-round', () => {
  it('is W_GROUP_NO_PLACE, once even inside a repeat, and compiles as without the brackets', () => {
    const text = `${HEAD}Rnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: ch 1, *sc in next st, (dc)* x6, join. (12)\n`;
    const w = warns(`${HEAD}Rnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: ch 1, *sc in next st, (1 dc)* x6, join. (12)\n`, 'W_GROUP_NO_PLACE');
    expect(w).toHaveLength(1);
    expect(w[0].message).toContain('in next st');
    expect(warns(text, 'W_GROUP_NO_PLACE')).toHaveLength(0); // a bare "(dc)" has no count: an ordinary group
    const w6 = warns(`${HEAD}Rnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: ch 1, sc in next 6 sts, (6 dc), join. (12)\n`, 'W_GROUP_NO_PLACE');
    expect(w6).toHaveLength(1);
  });
  it('a group with its place is not warned', () => {
    clean(`${HEAD}Rnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: ch 1, sc in next 6 sts, (6 dc) in next st, sc in next 5 sts, join. (17)\n`);
  });
});

describe('5 (variant): one typed "next" passing 5 or more stitches', () => {
  it('"6 sc in next dc" over 11 sc is W_UNWORKED and names the skip to write', () => {
    const w = warns(`${HEAD}Rnd 1: mr, 11 sc in ring, dc in ring, join. (12)\nRnd 2: ch 1, 6 sc in next dc, join.\n`, 'W_UNWORKED');
    expect(w).toHaveLength(1);
    expect(w[0].message).toContain('passes over 11 stitches of Rnd 1');
    expect(w[0].message).toContain('"sk next 11 sts"');
  });
  it('the "1 sc in next sc" idiom (passes of 1 to 4) stays silent', () => {
    clean(`${HEAD}Rnd 1: mr, ch 1, *4 dc in ring, sc in ring* x4, join. (20)\nRnd 2: ch 1, *sc in next sc, ch 5* x4, join. (4 sc, 4 ch-5 sps)\n`);
  });
  it('a pass on an earlier round\'s cursor is seen, in a round that works only into that round', () => {
    const r1 = 'Rnd 1: mr, ch 1, *5 sc in ring, dc in ring* x2, join. (12)\n';
    const r2 = 'Rnd 2: ch 1, 2 sc in each st around, join. (24)\n';
    const w = warns(`${HEAD}${r1}${r2}Rnd 3: ch 1, *sc in next dc of Rnd 1, ch 3* x2, join.\n`, 'W_UNWORKED');
    expect(w.map((d) => d.message)).toEqual([expect.stringContaining('"next dc" passes over 5 stitches of Rnd 1 without working them (2 times in this round)')]);
  });
  it('a sk that names the stitches silences it', () => {
    clean(`${HEAD}Rnd 1: mr, 11 sc in ring, dc in ring, join. (12)\nRnd 2: ch 1, sk next 11 sts, 6 sc in next dc, join. (6)\n`);
  });
});

describe('6-B: typed parts add up to the round\'s stitches', () => {
  it('"(6 sc)" for 6 sc and 6 dc compiles with W_COUNT_INCOMPLETE (not an error: decision 65)', () => {
    const r = compilePattern(`${HEAD}Rnd 1: mr, 6 sc in ring, 6 dc in ring, join. (6 sc)\n`);
    const ds = r.diagnostics.filter((d) => d.severity !== 'info');
    expect(ds.map((d) => `${d.severity} ${d.code}`)).toEqual(['warning W_COUNT_INCOMPLETE']);
    expect(ds[0].message).toContain('names 6 stitches but the round makes 12');
    expect(ds[0].message).toContain('"(12)"');
  });
  it('all the parts, a bare total, or spaces beside them pass', () => {
    for (const c of ['(6 sc, 6 dc)', '(12)', '(12 sts)']) clean(`${HEAD}Rnd 1: mr, 6 sc in ring, 6 dc in ring, join. ${c}\n`);
    clean(`${HEAD}Rnd 1: mr, *3 dc in ring, ch 2* x4, join. (12 dc, 4 ch-2 sps)\n`);
  });
});

describe('8 (variant): a stitch name beside a group kind counts either way', () => {
  const R = 'Rnd 1: mr, *v-st in ring, dc in ring, dc in ring* x2, join.';
  it('"(4 dc, 2 v-sts)" (the dc that stand alone) and "(8 dc, 2 v-sts)" (every dc) both pass', () => {
    clean(`${HEAD}${R} (4 dc, 2 v-sts)\n`);
    clean(`${HEAD}${R} (8 dc, 2 v-sts)\n`);
  });
  it('any other number fails, and the message gives both', () => {
    const e = errs(`${HEAD}${R} (5 dc, 2 v-sts)\n`);
    expect(e.map((d) => d.message)).toEqual([expect.stringContaining('makes 8 dc (4 outside the v-sts)')]);
  });
});

describe('9-C: a beginning cluster written as a decrease', () => {
  const R1 = 'Rnd 1: mr, ch 1, 12 sc in ring, join. (12)\n';
  it('"ch 4 (counts as leg), tr5tog in same st" with all legs in one place is a cluster, counted by "cl"', () => {
    const g = clean(`${HEAD}${R1}Rnd 2: sl st in next st, ch 4 (counts as leg), tr5tog in same st, ch 3, *6-tr cl in next st, ch 3* x11, join. (12 cl, 12 ch-3 sps)\n`);
    const first = roundNodes(g, 1).find((n) => n.type === 'tr')!;
    expect(first.tag).toBe('cluster');
    expect(first.into).toHaveLength(6);
    expect(validateGraph(g).filter((v) => v.code === 'G_CLUSTER')).toEqual([]);
  });
  it('the count may also name it as the stitch it was written as: "(1 tr, 11 cl, ...)" or "(1 dec, 11 cl, ...)" still pass (guard: both passed before)', () => {
    const body = 'Rnd 2: sl st in next st, ch 4 (counts as leg), tr5tog in same st, ch 3, *6-tr cl in next st, ch 3* x11, join.';
    for (const c of ['(1 tr, 11 cl, 12 ch-3 sps)', '(1 dec, 11 cl, 12 ch-3 sps)']) {
      expect(errs(`${HEAD}${R1}${body} ${c}\n`).map((d) => d.message)).toEqual([]);
    }
  });
  it('with its legs in different places it stays a decrease (a stitch, not a cl)', () => {
    const g = clean(`${HEAD}${R1}Rnd 2: ch 3 (counts as leg), dc2tog, ch 2, *dc3tog, ch 2* x3, join. (4 sts, 4 ch-2 sps)\n`);
    expect(roundNodes(g, 1).filter((n) => n.tag === 'cluster')).toEqual([]);
  });
});

describe('10: the W_UNWORKED family', () => {
  it('a: foundation chains left unworked are warned', () => {
    const w = warns(`${HEAD}Foundation: ch 20.\nRow 1: sc in 2nd ch from hook, sc in next 4 ch. (5)\n`, 'W_UNWORKED');
    expect(w.map((d) => d.message)).toEqual([expect.stringContaining('14 chains of the foundation chain are left unworked')]);
    clean(`${HEAD}Foundation: ch 6.\nRow 1: sc in 2nd ch from hook, sc in next 4 ch. (5)\n`);
  });
  it('b: a closing arc spans at most its chain count + 2', () => {
    const r1 = 'Rnd 1: mr, dc in ring, 4 sc in ring, dc in ring, 4 sc in ring, join. (10)\n';
    // the widest step inside the round is 5 (next dc to next dc), but "ch 1, join" over 4 sc is more than 1 + 2
    const w = warns(`${HEAD}${r1}Rnd 2: ch 1, sc in next dc, ch 1, sc in next dc, ch 1, join. (2 sc, 2 ch-1 sps)\n`, 'W_UNWORKED');
    expect(w.map((d) => d.message)).toEqual([expect.stringContaining('4 stitches of Rnd 1 are left unworked at the end of the round — more than the closing chain arc can span')]);
    clean(`${HEAD}${r1}Rnd 2: ch 1, sc in next dc, ch 2, sc in next dc, ch 2, join. (2 sc, 2 ch-2 sps)\n`);
  });
  it('c: work into an earlier round exempts the round below only when it goes all the way round', () => {
    const r12 = `${RND1}Rnd 2: ch 1, 2 sc in each st around, join. (12)\n`;
    const w = warns(`${HEAD}${r12}Rnd 3: ch 1, sc in next st of Rnd 1, ch 3, join.\n`, 'W_UNWORKED');
    expect(w.map((d) => d.message)).toEqual([expect.stringContaining('12 stitches of Rnd 2 are left unworked — the round works into Rnd 1 but not all the way round it')]);
    // behind the petals, every stitch of Rnd 1: no warning (3.13)
    clean(`${HEAD}${r12}Rnd 3: ch 1, *sc in blo of next st of Rnd 1, ch 4* x6, join. (6 sc, 6 ch-4 sps)\n`);
  });
  it('d: a short row exempts only the row that picks up the held stitches from G_ANCHOR_ROUND', () => {
    const wedge = `${HEAD}Row 1: ch 13, sc in 2nd ch from hook, sc in each ch across. (12)\nRow 2: ch 1, sc in next 8 sts, leave rem sts unworked. (8)\nRow 3: ch 1, sc in next 4 sts, leaving 4 sts unworked. (4)\nRow 4: ch 1, sc in each st across. (8)\nRow 5: ch 1, sc in each st across. (12)\nRow 6: ch 1, sc in each st across. (12)\n`;
    const g = clean(wedge);
    expect(validateGraph(g).filter((v) => v.code === 'G_ANCHOR_ROUND')).toEqual([]);
    // a stitch of Row 6 worked into Row 1 (Row 2 is short; Row 4, not Row 6, picks Row 1 up): warned
    const bad: Graph = JSON.parse(JSON.stringify(g));
    const n6 = bad.nodes.find((n) => n.round === 5 && n.type === 'sc')!;
    n6.into = [{ node: bad.nodes.find((n) => n.round === 0 && n.type === 'sc')!.id }];
    expect(validateGraph(bad).filter((v) => v.code === 'G_ANCHOR_ROUND').map((v) => v.node)).toEqual([n6.id]);
  });
});

describe('11-B: a stitch with no place goes on along this round\'s chain from the hook', () => {
  it('"ch 5, sc in 2nd ch from hook, 3 sc" in mid-round works the 3 sc into the chain', () => {
    const g = clean(`${HEAD}${RND1}Rnd 2: ch 1, sc in next st, ch 5, sc in 2nd ch from hook, 3 sc, sc in next 5 sts, join. (10)\n`);
    const r = roundNodes(g, 1);
    const chains = r.filter((n) => n.type === 'ch' && !n.role).map((n) => n.id);
    const along = r.filter((n) => n.type === 'sc').slice(1, 5);
    expect(along.map((n) => into(n)[0])).toEqual([chains[3], chains[2], chains[1], chains[0]]);
  });
});

describe('11-B: when this round\'s chain runs out, the stitches go on into the round below', () => {
  it('"ch 3, sc in 2nd ch from hook, 3 sc": 1 more into the chain, then 2 into the next stitches', () => {
    const g = clean(`${HEAD}${RND1}Rnd 2: ch 1, sc in next st, ch 3, sc in 2nd ch from hook, 3 sc, sc in next 3 sts, join. (8)\n`);
    const r = roundNodes(g, 1);
    const prev = new Set(roundNodes(g, 0).map((n) => n.id));
    const sc = r.filter((n) => n.type === 'sc');
    const chains = r.filter((n) => n.type === 'ch' && !n.role).map((n) => n.id);
    expect(into(sc[2])[0]).toBe(chains[0]);
    expect(sc.slice(3, 5).every((n) => prev.has(into(n)[0] as number))).toBe(true);
  });
});

describe('12-A: a counting chain with extra chains is N − m chains tall', () => {
  it('"ch 7 (counts as tr, ch 2)": 5 turning chains and a ch-2 sp; 3.4 says N − m', () => {
    const g = clean(`${HEAD}${RND1}Rnd 2: ch 7 (counts as tr, ch 2), *tr in next st, ch 2* x5, join. (6 tr, 6 ch-2 sps)\n`);
    expect(roundNodes(g, 1).filter((n) => n.role === 'tch')).toHaveLength(5);
    const spec = readFileSync(resolve(__dirname, '../../../../spec/notation.md'), 'utf8');
    expect(spec).not.toMatch(/the first h chains \(h = `tch` height/);
    expect(spec).toMatch(/the first N − m chains are the\s+turning chain/);
  });
});

describe('13-A: RS and WS are not colour keys', () => {
  it('a colors: key RS or WS is W_UNKNOWN_HEADER; "(RS)" after a label stays the right side', () => {
    const w = warns(`${HEAD}colors: A Cream; RS Blue; WS Red\nRnd 1 (RS): mr, 6 sc in ring, join. (6)\n`, 'W_UNKNOWN_HEADER');
    expect(w).toHaveLength(2);
    expect(w[0].message).toContain('another key');
    const g = compilePattern(`${HEAD}colors: A Cream; RS Blue\nRnd 1 (RS): mr, 6 sc in ring, join. (6)\n`).pattern!.graph;
    expect(g.nodes.every((n) => n.color === undefined)).toBe(true);
  });
});

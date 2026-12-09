/**
 * Independent audit 2 (docs/audit/2026-12-08-independent-audit-2.md, Section 1): one test per
 * item, written on the code as it was (each failed there unless marked "refuted"), kept after the
 * fix. The names say what the item was; the bodies say what the right graph is.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { revolve, presetProfile, SKIRT0 } from '../amigurumi';
import type { Graph, Node, Pattern } from '../graph/types';
import { paramSetById } from '../params';
import { pieceGraph } from '../project/pieces';
import { validateGraph } from '../graph/index';
import { compilePattern, parse, print } from './index';

const HEAD = 'title: t\nterms: US\n';
const N2 = `${HEAD}notation: 2\n`;
const diags = (text: string) => compilePattern(text).diagnostics;
const errs = (text: string) => diags(text).filter((d) => d.severity === 'error');
const ok = (text: string): Pattern => {
  const r = compilePattern(text);
  expect(r.diagnostics.filter((d) => d.severity !== 'info').map((d) => `${d.code}: ${d.message}`), text).toEqual([]);
  return r.pattern!;
};
const roundNodes = (g: Graph, i: number): Node[] => (g.rounds[i].first < 0 ? [] : g.nodes.slice(g.rounds[i].first, g.rounds[i].last + 1));
const into = (n: Node) => n.into.map((a) => ('node' in a ? a.node : `s${a.space}`));

const BODY = `piece Body:
Rnd 1: mr, ch 1, 6 sc in ring. (6)
Rnd 2: 2 sc in each st around. (12)
Rnd 3: sc in blo of each st around, fasten off. (12)
`;

describe('audit 2, first: a piece worked into a round of another piece', () => {
  it('markJoins: the skirt\'s stitches are not join slip stitches (no joinAt)', () => {
    const p = ok(`${N2}${BODY}piece Skirt:\nRnd 1: sc in flo of each st of Rnd 2 of Body. (12)\nRnd 2: sc in each st around, fasten off. (12)\nmake Body: Body.\nmake Skirt: Skirt.\n`);
    const g = p.graph;
    const sk = roundNodes(g, 3);
    expect(sk.map((n) => n.type)).toEqual(Array(12).fill('sc'));
    expect(sk.every((n) => n.joinAt === undefined)).toBe(true);
    // the piece view keeps them (they were dropped as "stitch" joins)
    const v = pieceGraph(g, 1);
    expect(v.rounds[0].stitchCount).toBe(12);
    expect(v.nodes.filter((n) => n.round === 0 && n.type === 'sc')).toHaveLength(12);
  });

  it('deriveJoins: working into the other piece\'s last round invents no side join', () => {
    const body = `piece Body:
shape: square
Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12 dc, 4 ch-2 sps)
Rnd 2: sl st in same st, sl st in next st, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, join, fasten off. (24 dc, 4 ch-2 sps, 4 ch-1 sps)
`;
    const skirt = 'piece Skirt:\nshape: square\nRnd 1: *sc in blo of next 3 sts of Rnd 2 of Body, ch 2, 3 sc in next ch-2 sp of Rnd 2 of Body, ch 2, sc in blo of next 3 sts of Rnd 2 of Body, ch 1, sc in next ch-1 sp of Rnd 2 of Body, ch 1* x4, join. (40 sc, 8 ch-2 sps, 8 ch-1 sps)\n';
    const r = compilePattern(`${N2}${body}${skirt}make Body: Body.\nmake Skirt: Skirt.\n`);
    const P = r.pattern!.graph.pieces![1];
    expect(P.worksInto).toEqual([{ piece: 0, round: 1 }]);
    expect(P.joins).toBeUndefined();
  });

  it('a worksInto piece made with "joining …" gets an error that names the real reason', () => {
    const e = errs(`${N2}${BODY}piece Skirt:\nRnd 1: sc in flo of each st of Rnd 2 of Body. (12)\nmake Body: Body.\nmake Skirt: Skirt, joining side 1 to side 1 of Body.\n`);
    expect(e.map((d) => d.message).join(' ')).toMatch(/worked into a round of another piece/);
  });

  it('reqRemaining: "*…* around" into the round just before in the project makes its stitches', () => {
    const p = ok(`${N2}piece Body:\nRnd 1: mr, ch 1, 6 sc in ring, fasten off. (6)\npiece Skirt:\nRnd 1: *sc in flo of next st of Rnd 1 of Body* around. (6)\nmake Body: Body.\nmake Skirt: Skirt.\n`);
    expect(roundNodes(p.graph, 1).map((n) => `${n.type}/${n.loop}`)).toEqual(Array(6).fill('sc/flo'));
  });

  it('readName: "of Body around" and "of Body x6" end the piece name', () => {
    const base = `${N2}piece Body:\nRnd 1: mr, ch 1, 6 sc in ring. (6)\nRnd 2: sc in each st around, fasten off. (6)\npiece Skirt:\n`;
    for (const line of ['Rnd 1: sc in flo of each st of Rnd 1 of Body around. (6)', 'Rnd 1: sc in next st of Rnd 1 of Body x6. (6)']) {
      const p = ok(`${base}${line}\nmake Body: Body.\nmake Skirt: Skirt.\n`);
      expect(roundNodes(p.graph, 2).map(into)).toEqual([[1], [2], [3], [4], [5], [6]]);
    }
  });

  it('a generated amigurumi skirt compiles, keeps its first round in the piece view and has no joins', () => {
    const r = revolve({ profile: presetProfile('cylinder'), params: paramSetById('worsted-4_5.0mm')!, loops: [{ at: { t: 0.6 }, loop: 'blo', use: 'ridge', for: 'skirt', part: SKIRT0 }] });
    const p = ok(r.text);
    const g = p.graph;
    const S = g.pieces![1];
    expect(S.joins).toBeUndefined();
    const nodes = g.nodes.slice(S.firstNode, S.lastNode + 1);
    expect(nodes.some((n) => n.joinAt)).toBe(false);
    const v = pieceGraph(g, 1);
    expect(v.rounds.map((x) => x.stitchCount)).toEqual(g.rounds.filter((x) => x.piece === 1).map((x) => x.stitchCount));
    expect(v.nodes).toHaveLength(nodes.length);
  });
});


describe('audit 2, second: joins, turns and the hook', () => {
  it('R.joined: a row ending in a written-out picot is not joined; Row 2 starts at the far end', () => {
    const p = ok(`${N2}Row 1: ch 5, dc in 4th ch from hook, dc in next ch, ch 3, sl st in top of last dc. (2)\nRow 2: ch 1, sc in each st across. (2)\n`);
    const g = p.graph;
    expect(g.rounds[0].joined).toBe(false);
    const dcs = roundNodes(g, 0).filter((n) => n.type === 'dc').map((n) => n.id);
    expect(roundNodes(g, 1).filter((n) => n.type === 'sc').map((n) => into(n)[0])).toEqual([dcs[1], dcs[0]]);
  });

  it('R.joined: a round ending in a written-out picot is not joined (a join into the first stitch still is)', () => {
    const g = compilePattern(`${HEAD}Rnd 1: mr, ch 1, 6 sc in ring, ch 3, sl st in top of last sc. (6)\n`).pattern!.graph;
    expect(g.rounds[0].joined).toBe(false);
    const j = compilePattern(`${HEAD}Rnd 1: mr, ch 1, 6 sc in ring, ch 3, sl st in first sc. (6)\n`).pattern!.graph;
    expect(j.rounds[0].joined).toBe(true);
  });

  for (const version of ['', 'notation: 2\n']) {
    it(`"ch 3 (counts as dc), turn" turns this round, like "turn, ch 3 (counts as dc)" ${version ? '(notation 2)' : '(notation 1)'}`, () => {
      const base = `${HEAD}${version}Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\n`;
      const a = ok(`${base}Rnd 2: ch 3 (counts as dc), turn, dc in next 5 sts, join. (6)\nRnd 3: ch 1, sc in each st around, join. (6)\n`).graph;
      const b = ok(`${base}Rnd 2: turn, ch 3 (counts as dc), dc in next 5 sts, join. (6)\nRnd 3: ch 1, sc in each st around, join. (6)\n`).graph;
      expect(a.rounds.map((r) => r.turned)).toEqual([false, true, false]);
      expect(a.nodes.map(into)).toEqual(b.nodes.map(into));
    });
  }

  it('N7 + "ch 1, turn": a turned round walks back from the last stitch made', () => {
    const g = compilePattern(`${N2}Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: ch 3 (loop), sc in each st around. (6)\nRnd 3: ch 1, turn, sc in next st, sc in next st.\n`).pattern!.graph;
    const r2 = roundNodes(g, 1).filter((n) => n.type === 'sc').map((n) => n.id);
    expect(roundNodes(g, 2).filter((n) => n.type === 'sc').map((n) => into(n)[0])).toEqual([r2[5], r2[4]]);
  });
});

describe('audit 2, 1.2: the cursor never lands silently on the wrong place', () => {
  it('"same sp" / "same dc" after a stitch of another kind is an error, not a re-anchoring', () => {
    const base = `${HEAD}Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\n`;
    expect(errs(`${base}Rnd 2: ch 1, sc in next st, dc in same sp, sc in next 5 sts, join. (7)\n`)[0].message).toMatch(/"same space" — the place last worked is a stitch \(sc\)/);
    expect(errs(`${base}Rnd 2: ch 1, sc in next st, dc in same dc, sc in next 5 sts, join. (7)\n`)[0].message).toMatch(/"same dc" — the place last worked is a stitch \(sc\)/);
    // the right kind still works
    ok(`${base}Rnd 2: ch 1, sc in next st, dc in same st, sc in next 5 sts, join. (7)\n`);
    ok(`${HEAD}Rnd 1: mr, ch 1, *sc in ring, ch 3* x4, join. (4 sc, 4 ch-3 sps)\nRnd 2: ch 1, *sc in next ch-3 sp, dc in same sp* x4, join. (8)\n`);
  });

  it('"between same st and next st" after a skip is an error (the stitches are not neighbours)', () => {
    const e = errs(`${HEAD}Rnd 1: mr, ch 1, 8 sc in ring, join. (8)\nRnd 2: ch 1, sc in next st, sk next st, dc between same st and next st, sc in next 5 sts, join. (7)\n`);
    expect(e[0].message).toMatch(/not next to the one just worked/);
  });

  it('"of Rnd 2" written in Rnd 2 is this round, not an earlier Row 2', () => {
    const e = errs(`${HEAD}Row 1: ch 5, sc in 2nd ch from hook, sc in each ch across. (4)\nRow 2: ch 1, sc in each st across. (4)\nRnd 1: ch 1, 3 sc in corner, sc in each st across to corner, 3 sc in corner, sc in each row end across to corner, 3 sc in corner, sc in each ch across to corner, 3 sc in corner, sc in each row end across, join.\nRnd 2: ch 1, sc in next st of Rnd 2.\n`);
    expect(e.map((d) => d.message).join(' ')).toMatch(/"of Rnd 2" — that is this round/);
  });

  it('compileLegs keeps the legs\' loop; mixed loops are an error', () => {
    const p = ok(`${HEAD}Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnd 2: ch 1, *dc2tog (in flo of next st, in flo of next st)* x3, join. (3)\n`);
    expect(roundNodes(p.graph, 1).filter((n) => n.type === 'dc').map((n) => n.loop)).toEqual(['flo', 'flo', 'flo']);
    expect(errs(`${HEAD}Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnd 2: ch 1, *dc2tog (in flo of next st, in blo of next st)* x3, join. (3)\n`)[0].message).toMatch(/different loops/);
  });

  it('compileJoin keeps the join\'s loop', () => {
    const p = ok(`${HEAD}Rnd 1: mr, ch 1, 6 sc in ring, join with sl st in blo of first st. (6)\n`);
    const j = roundNodes(p.graph, 0).at(-1)!;
    expect([j.type, j.loop]).toEqual(['slst', 'blo']);
  });

  it('"dc around post of next dc" asks for fpdc/bpdc; "fpdc in blo" is an error, not a silent drop', () => {
    const base = `${HEAD}Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 11 dc in ring, join. (12)\n`;
    expect(errs(`${base}Rnd 2: ch 2, dc around post of next dc, dc in next 11 sts, join. (12)\n`)[0].message).toMatch(/write "fpdc" or "bpdc"/);
    expect(errs(`${base}Rnd 2: ch 2, fpdc in blo of next st, dc in next 11 sts, join. (12)\n`)[0].message).toMatch(/takes no loop/);
    // a post stitch written with "post of" is fine, and prints back with it
    const text = `${base}Rnd 2: ch 2, fpdc around post of next dc, dc in next 11 sts, join. (12)\n`;
    const p = ok(text);
    expect(roundNodes(p.graph, 1).filter((n) => n.loop === 'fp')).toHaveLength(1);
    expect(print(parse(text).ast)).toMatch(/fpdc around post of next dc/);
  });

  it('a leg list into picots sees the picots (itemsUseUnit reads legs)', () => {
    const p = ok(`${HEAD}Rnd 1: mr, ch 1, *sc in ring, ch-3 picot* x6, join. (6 sc, 6 picots)\nRnd 2: ch 1, *dc2tog (in next picot, in next picot), ch 3* x3, join. (3 dc2tog, 3 ch-3 sps)\n`);
    const pic = roundNodes(p.graph, 0).filter((n) => n.type === 'picot').map((n) => n.id);
    expect(roundNodes(p.graph, 1).filter((n) => n.type === 'dc').map(into)).toEqual([[pic[0], pic[1]], [pic[2], pic[3]], [pic[4], pic[5]]]);
  });

  it('withCursor: working a picot of an earlier round does not mark this round\'s picots as worked', () => {
    const d = diags(`${HEAD}Rnd 1: mr, ch 1, *sc in ring, ch-3 picot* x6, join. (6 sc, 6 picots)\nRnd 2: ch 1, *sc in next st, ch-3 picot* x6, join. (6 sc, 6 picots)\nRnd 3: ch 1, *sc in next st, sc in next picot of Rnd 1* x6, join. (12)\n`);
    expect(d.filter((x) => x.code === 'W_UNWORKED')).toEqual([]);
  });
});

describe('audit 2, 1.3: count checking', () => {
  it('roll stitches are not hdc', () => {
    ok(`${HEAD}Rnd 1: mr, 4 hdc in ring, 4 roll st in ring, join. (4 hdc, 4 roll sts)\n`);
  });

  it('typed counts with decreases and post stitches', () => {
    ok(`${HEAD}Rnd 1: mr, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, sc in next 6 sts, *sc2tog* x3, join. (6 sc, 3 sc2tog)\n`);
    ok(`${HEAD}Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 11 dc in ring, join. (12)\nRnd 2: ch 2, *dc in next st, fpdc around next st* x6, join. (6 dc, 6 fpdc)\n`);
    // a wrong number is still caught, and "N sc" alone still counts every sc node
    expect(errs(`${HEAD}Rnd 1: mr, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, sc in next 6 sts, *sc2tog* x3, join. (6 sc, 2 sc2tog)\n`)[0].message).toMatch(/2 sc2tog but the round makes 3/);
    ok(`${HEAD}Rnd 1: mr, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, sc in next 6 sts, *sc2tog* x3, join. (9 sc)\n`);
  });
});

describe('audit 2, 1.1: parser, lexer and printer', () => {
  it('a lower-case colour key "a" and a piece named "A" are not dropped as articles', () => {
    ok(`${HEAD}colors: A Red #ff0000; B Blue #0000ff\nRnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnd 2: change to b, ch 1, sc in each st around, join. (6)\nRnd 3: change to a, ch 1, sc in each st around, join. (6)\n`);
    const r = compilePattern(`${N2}piece A:\nshape: square\nRnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join, fasten off. (12 dc, 4 ch-2 sps)\npiece B:\nRnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 1, along side 1 of A, sl st in next sp of it, ch 1, *3 dc in ring, ch 2* x3, join, fasten off. (12 dc)\nmake A: A.\nmake B: B.\n`);
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(r.pattern!.graph.pieces![1].joins).toHaveLength(1);
  });

  it('"first ch of next ch-5 sp" = "1st ch of next ch-5 sp"', () => {
    const t = (w: string) => `${HEAD}Rnd 1: mr, ch 1, *sc in ring, ch 5* x4, join. (4 sc, 4 ch-5 sps)\nRnd 2: ch 1, *sc in ${w} ch of next ch-5 sp, ch 3* x4, join. (4 sc, 4 ch-3 sps)\n`;
    expect(ok(t('first')).graph.nodes.map(into)).toEqual(ok(t('1st')).graph.nodes.map(into));
  });

  it('"sc in blo" ends at a star or a closing bracket', () => {
    const base = `${HEAD}Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\n`;
    expect(roundNodes(ok(`${base}Rnd 2: ch 1, *sc in blo* x6, join. (6)\n`).graph, 1).filter((n) => n.type === 'sc').map((n) => n.loop)).toEqual(Array(6).fill('blo'));
    expect(roundNodes(ok(`${base}Rnd 2: ch 1, *(sc in blo, dc in flo)* x3, join. (6)\n`).graph, 1).filter((n) => n.type !== 'ch' && n.type !== 'slst').map((n) => n.loop)).toEqual(['blo', 'flo', 'blo', 'flo', 'blo', 'flo']);
  });

  it('plural knots and a knot length with a decimal point', () => {
    const g = ok(`${HEAD}Row 1: ch 1, 2 knots, 2 solomon's knots, knot st (10.5 mm), ch 1.\n`).graph;
    const k = g.nodes.filter((n) => n.tag === 'knot');
    expect(k).toHaveLength(5);
    expect(k[4].length).toBe(10.5);
  });

  it('"fasten off and weave in ends" before a count', () => {
    const g = ok(`${HEAD}Rnd 1: mr, ch 1, 6 sc in ring, join, fasten off and weave in ends. (6)\n`).graph;
    expect(g.rounds[0].stitchCount).toBe(6);
  });

  it('"sk 0" and "ch-4 picot 5" are errors, not silent', () => {
    expect(errs(`${HEAD}Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnd 2: ch 1, sk 0 sts, sc in each st around, join. (6)\n`)[0].message).toMatch(/at least 1 after "sk"/);
    expect(errs(`${HEAD}Rnd 1: mr, ch 1, *sc in ring, ch-4 picot 5* x6, join. (6 sc, 6 picots)\n`)[0].message).toMatch(/one length for the picot/);
  });

  it('printer round trip: a range\'s "Fasten off." line and a leg list written with "around"', () => {
    const a = `${HEAD}Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnds 2-3: ch 1, sc in each st around, join. (6)\nFasten off.\nRnd 4: ch 1, sc in each st around, join. (6)\n`;
    expect(errs(a).map((d) => d.code)).toContain('E_AFTER_FASTEN_OFF');
    expect(errs(print(parse(a).ast)).map((d) => d.code)).toContain('E_AFTER_FASTEN_OFF');
    const b = `${HEAD}Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnd 2: ch 1, *dc2tog (around next st, around next st)* x3, join. (3)\n`;
    expect(ok(print(parse(b).ast)).graph.nodes.map(into)).toEqual(ok(b).graph.nodes.map(into));
    const c = `${HEAD}Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnd 2: ch 1, *dc2tog (1 leg in next st, 1 leg in next st)* x3, join. (3)\n`;
    expect(ok(print(parse(c).ast)).graph.nodes.map(into)).toEqual(ok(c).graph.nodes.map(into));
  });
});

describe('audit 2, 1.2 (more)', () => {
  it('a ring closed from the hook at the start of a row is a ring on the course (mid): the next row passes over its stitches', () => {
    const g = ok(`${HEAD}Row 1: ch 11, sc in 2nd ch from hook, sc in each ch across. (10)\nRow 2: ch 8, sl st in 8th ch from hook to form ring, 10 sc in ring just made, sc in each st across. (20)\nRow 3: ch 1, sc in each st across. (10)\n`).graph;
    expect(g.spaces.find((x) => x.kind === 'ring')!.mid).toBe(true);
    const row2 = roundNodes(g, 1).filter((n) => n.type === 'sc' && 'node' in n.into[0]).map((n) => n.id);
    expect(roundNodes(g, 2).filter((n) => n.type === 'sc').map((n) => into(n)[0])).toEqual(row2.slice().reverse());
  });

  it('"working along the other side of the chain" is the side of the chain just worked, not an earlier one', () => {
    const t = `${HEAD}Row 1: ch 5, sc in 2nd ch from hook, sc in next 3 ch, ch 5, sc in 2nd ch from hook, sc in next 3 ch, working along other side of ch, sc in next 3 ch.\n`;
    const g = ok(t).graph;
    const run2 = g.nodes.filter((n) => n.type === 'ch' && n.id >= 9 && n.id <= 13).map((n) => n.id);
    const last3 = roundNodes(g, 0).slice(-3);
    expect(last3.every((n) => 'node' in n.into[0] && run2.includes(n.into[0].node))).toBe(true);
    expect(errs(t.replace('sc in next 3 ch.', 'sc in next 6 ch.'))[0].code).toBe('E_NO_CHAIN');
  });

  it('validateGraph checks Piece.worksInto', () => {
    const p = ok(`${N2}${BODY}piece Skirt:\nRnd 1: sc in flo of each st of Rnd 2 of Body. (12)\nmake Body: Body.\nmake Skirt: Skirt.\n`);
    expect(validateGraph(p.graph)).toEqual([]);
    const bad = structuredClone(p.graph);
    bad.pieces![1].worksInto = [{ piece: 0, round: 3 }];
    expect(validateGraph(bad).map((d) => d.message).join(' ')).toMatch(/not a round of Body/);
  });
});

describe('audit 2 follow-up: the piece view of a piece worked into another', () => {
  it('validates cleanly: round-1 stitches hang on the other piece (external), not "worked into nothing"', () => {
    const text = readFileSync(resolve(__dirname, '../../../../spec/fixtures/extra/n10/skirt_free_loops.cro'), 'utf8');
    const g = ok(text).graph;
    const v = pieceGraph(g, 1);
    expect(validateGraph(v)).toEqual([]);
    const r1 = v.nodes.filter((n) => n.round === 0);
    expect(r1).toHaveLength(12);
    expect(r1.every((n) => n.into.length === 0 && n.external?.piece === 0 && n.external.round === g.pieces![1].worksInto![0].round)).toBe(true);
    // the validator accepts exactly that: an unanchored stitch without it is still an error, and
    // `external` on an anchored node is one too
    const bad = structuredClone(v);
    delete bad.nodes[r1[0].id].external;
    expect(validateGraph(bad).map((d) => d.code)).toContain('G_ANCHOR_COUNT');
    const bad2 = structuredClone(v);
    bad2.nodes[v.nodes.find((n) => n.round === 1)!.id].external = { piece: 0, round: 2 };
    expect(validateGraph(bad2).map((d) => d.code)).toContain('G_ANCHOR_COUNT');
  });
});

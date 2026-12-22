// Five phrases compiled to other stitches than they say (internal audit 2026-12-22, C3-C5, C7, C8);
// fixed as the owner's second exception to decision 65 (decision 104). And C2: only a warning.
import { describe, expect, it } from 'vitest';
import { compilePattern } from './index';

const HEAD = 'title: t\nterms: US\nhook: 5mm\nparams: worsted-4_5.0mm\nlicense: CC0-1.0\nnotation: 2\n\n';
const R12 = 'Rnd 1: mr, ch 1, 12 sc in ring, join. (12)\n';
const R6 = 'Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\n';
const go = (body: string) => {
  const c = compilePattern(HEAD + body);
  expect(c.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message)).toEqual([]);
  const g = c.pattern!.graph;
  const at = (id: number) => { const n = g.nodes[id]; return `R${n.round + 1}.${n.type}${id - g.rounds[n.round].first}`; };
  /** each stitch of round r (1-based), as type@places */
  const sts = (r: number) => g.nodes.filter((n) => n.round === r - 1 && n.type !== 'ch' && n.type !== 'picot').map((n) => `${n.type}@${n.into.map((a) => ('node' in a ? at(a.node) : 'sp')).join('+')}`);
  /** the graph without the places in the text */
  const shape = JSON.stringify([g.nodes.map(({ src: _s, ...n }) => n), g.spaces, g.rounds.map(({ src: _s, ...x }) => x)]);
  return { c, g, sts, shape, codes: c.diagnostics.map((d) => d.code) };
};
const same = (a: string, b: string) => expect(go(a).shape).toBe(go(b).shape);

describe('next ch: not back into a space already passed', () => {
  const mesh = `${R6}Rnd 2: ch 1, *sc in next st, ch 3* x6, join. (6)\n`;
  const M = mesh.replace('*sc in next st, ch 3* x6', 'sc in same st, ch 3, *sc in next st, ch 3* x5');
  it('the middle chain of every ch-3 space', () => {
    same(`${M}Rnd 3: ch 1, sc in same st, sk next ch, sc in next ch, *sc in next sc, sk next ch, sc in next ch* x5, join. (12)`,
      `${M}Rnd 3: ch 1, sc in same st, sc in 2nd ch of next ch-3 sp, *sc in next sc, sc in 2nd ch of next ch-3 sp* x5, join. (12)`);
  });
  it('the first chain of every space, and turned the last made', () => {
    for (const t of ['', 'turn, ']) {
      same(`${M}Rnd 3: ${t}ch 1, *sc in next ch, sc in next sc* x6, join. (12)`, `${M}Rnd 3: ${t}ch 1, *sc in 1st ch of next ch-3 sp, sc in next sc* x6, join. (12)`);
    }
  });
  it('all the chains of a space one by one, as before', () => {
    const { sts } = go(`${M}Rnd 3: ch 1, *sc in next 3 ch, sc in next sc* x6, join. (24)`);
    expect(new Set(sts(3).slice(0, -1)).size).toBe(24);
  });
  it('"in Nth ch of next sp, in next ch" goes on along the space until the round moves on', () => {
    const { sts } = go(`${M}Rnd 3: ch 1, *sc in 1st ch of next ch-3 sp, sc in next ch, sc in next sc* x6, join. (18)`);
    expect(new Set(sts(3).slice(0, -1)).size).toBe(18);
  });
});

describe('a stitch without a place after a written-out picot', () => {
  const pic = 'ch 5, sl st in 3rd ch from hook, ch 2';
  it('after a skip: the next stitch of the round below', () => {
    same(`${R12}Rnd 2: ch 1, sc in same st, *${pic}, sk next 3 sts, sc* x2, ${pic}, sk next 3 sts, join. (3)`,
      `${R12}Rnd 2: ch 1, sc in same st, *${pic}, sk next 3 sts, sc in next st* x2, ${pic}, sk next 3 sts, join. (3)`);
  });
  it('without a skip', () => {
    same(`${R12}Rnd 2: ch 1, sc in same st, *${pic}, sc* x11, ${pic}, join. (12)`, `${R12}Rnd 2: ch 1, sc in same st, *${pic}, sc in next st* x11, ${pic}, join. (12)`);
  });
  it('a chain worked back from the hook is still followed (3.2), also past a bump or a picot at its side', () => {
    expect(go(`${R12}Rnd 2: ch 1, sc in same st, ch 5, sc in 2nd ch from hook, 3 sc, sc in next st. (6)`).sts(2).slice(2, 5)).toEqual(['sc@R2.ch4', 'sc@R2.ch3', 'sc@R2.ch2']);
    const trefoil = go(`${R12}Rnd 2: ch 1, sc in same st, ch 10, sl st in 4th ch from hook, ch 3, sl st in same ch, 6 sc, sc in next st. (8)`);
    expect(trefoil.sts(2).slice(3, 9)).toEqual(['sc@R2.ch7', 'sc@R2.ch6', 'sc@R2.ch5', 'sc@R2.ch4', 'sc@R2.ch3', 'sc@R2.ch2']);
  });
});

describe('turn after a counting chain with chains after it turns that round', () => {
  const rest = '*dc in next st, ch 1* x5, join. (6)\nRnd 3: ch 1, sc in same st, sc in next 5 dc, join. (6)';
  it('ch 4 (counts as dc, ch 1), turn = turn, ch 4 (counts as dc, ch 1)', () => {
    same(`${R6}Rnd 2: ch 4 (counts as dc, ch 1), turn, ${rest}`, `${R6}Rnd 2: turn, ch 4 (counts as dc, ch 1), ${rest}`);
    same(`${R6}Rnd 2: ch 3 (counts as dc), ch 1, turn, ${rest}`, `${R6}Rnd 2: turn, ch 4 (counts as dc, ch 1), ${rest}`);
    const { g } = go(`${R6}Rnd 2: ch 4 (counts as dc, ch 1), turn, ${rest}`);
    expect(g.rounds.map((r) => r.turned)).toEqual([false, true, false]);
  });
  it('a turn at the end of a row still turns the next one', () => {
    const { g } = go('Foundation: ch 7.\nRow 1: sc in 2nd ch from hook, sc in each ch across, ch 4 (counts as dc, ch 1), turn.\nRow 2: sk 2 sts, dc in next st.');
    expect(g.rounds[1].turned).toBe(false);
  });
});

describe('cl over next 3 sts is one cluster', () => {
  for (const [cl, tog, n] of [['cl', 'dc3tog', 3], ['3-dc cl', 'dc3tog', 3], ['4-tr cl', 'tr4tog', 4]] as const) {
    it(`${cl} over next ${n} sts = ${tog} over next ${n} sts`, () => {
      const k = 12 / n;
      same(`${R12}Rnd 2: ch 1, *${cl} over next ${n} sts, ch 3* x${k}, join.`, `${R12}Rnd 2: ch 1, *${tog} over next ${n} sts, ch 3* x${k}, join.`);
      go(`${R12}Rnd 2: ch 1, *${cl} over next ${n} sts, ch 3* x${k}, join. (${k} cl)`);
    });
  }
  it('another number, "in", and "in each of" still make one in each stitch', () => {
    for (const w of ['cl over next 4 sts', 'cl in next 3 sts', 'cl in each of next 3 sts']) {
      const k = w.includes('4') ? 4 : 3;
      expect(go(`${R12}Rnd 2: ch 1, ${w}, join.`).sts(2).length).toBe(k + 1);
    }
  });
});

describe('join with sl st in first ch closes the round on its opening chain', () => {
  const body = `${R6}Rnd 2: ch 4 (counts as dc, ch 1), *dc in next st, ch 1* x5, join`;
  it('a counting chain: as a bare join, and the round is joined', () => {
    same(`${body} with sl st in first ch. (6)\nRnd 3: ch 1, sc in same st, sc in next 5 dc, join. (6)`, `${body}. (6)\nRnd 3: ch 1, sc in same st, sc in next 5 dc, join. (6)`);
    expect(go(`${body} with sl st in first ch. (6)`).g.rounds[1].joined).toBe(true);
  });
  it('a chain that does not count: the first chain of the round, not of the last loop', () => {
    expect(go(`${R6}Rnd 2: ch 1, *sc in next st, ch 3* x6, join with sl st in first ch.`).sts(2).at(-1)).toBe('slst@R2.ch0');
  });
  it('a ring closed in mid-round is still closed on its own chain', () => {
    const { g, sts } = go(`${R6}Rnd 2: ch 1, sc in next 2 sts, ch 6, join with sl st in first ch, sc in next 4 sts, join. (6)`);
    expect(sts(2)[2]).toBe('slst@R2.ch3');
    expect(g.rounds[1].joined).toBe(true);
  });
});

describe('in last st / in first st on the stitch just made (C2): the same stitches, with a warning', () => {
  const row = 'Foundation: ch 11.\nRow 1: sc in 2nd ch from hook, sc in each ch across, turn. (10)\n';
  it('warns when it is the stitch just made', () => {
    const r = go(`${row}Row 2: ch 3 (counts as dc), sk 1 st, dc in next 8 sts, dc in last st. (10)`);
    expect(r.codes).toContain('W_JUST_MADE');
    const last = r.g.nodes.at(-1)!;
    expect(last.into).toEqual([{ node: last.id - 1 }]);
  });
  it('not for a picot, a join or a stitch further back', () => {
    for (const t of ['*sc in next st, ch 3, sl st in last sc* x12, join', 'sc in next 12 sts, join with sl st in first st', 'sc in next 12 sts, ch 3, dc in first st']) expect(go(`${R12}Rnd 2: ch 1, ${t}.`).codes).not.toContain('W_JUST_MADE');
  });
});

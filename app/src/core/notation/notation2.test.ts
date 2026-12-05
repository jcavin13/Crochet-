// Notation 2 (spec/notation.md 3.3.1): the hook sits on the join stitch. Every rule case in both
// versions, the converter (identity over the notation-1 fixtures), the printer (US/UK, both
// versions) and the unworked / twice-worked join-stitch diagnostics.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { stripSrc, type Graph } from '../graph/index';
import { compilePattern, parse, print, toNotation2, isNotation2, CURRENT_NOTATION } from './index';

const v2 = (text: string) => `notation: 2\n${text}`;
const compiled = (text: string) => compilePattern(text);
const graphOf = (text: string): Graph => {
  const r = compiled(text);
  expect(r.diagnostics.filter((d) => d.severity === 'error'), text).toEqual([]);
  return stripSrc(r.pattern!).graph;
};
const problems = (text: string) => compiled(text).diagnostics.filter((d) => d.severity !== 'info').map((d) => `${d.code} ${d.message}`);

/** Stitch-counting nodes of graph round r, in working order. */
const stitchesOf = (g: Graph, r: number) => {
  const R = g.rounds[r];
  const out: number[] = [];
  for (let id = R.first; id <= R.last; id++) {
    const n = g.nodes[id];
    if ((n.type !== 'ch' && n.type !== 'slst') || n.countsAs) out.push(id);
  }
  return out;
};
/** For each node of round r of the given types: the position (among the stitches of round r−1) it is worked into. */
const into = (g: Graph, r: number, types?: string[]) => {
  const below = stitchesOf(g, r - 1);
  const R = g.rounds[r];
  const out: (number | string)[] = [];
  for (let id = R.first; id <= R.last; id++) {
    const n = g.nodes[id];
    if (types ? !types.includes(n.countsAs ?? n.type) : n.type === 'ch' && !n.countsAs) continue;
    if (!types && n.type === 'slst' && id === R.last) continue; // the closing join
    for (const a of n.into) if ('node' in a) { const k = below.indexOf(a.node); out.push(k >= 0 ? k : 'x'); }
  }
  return out;
};

const R1 = 'Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\n';

describe('notation 2: the header', () => {
  it('is read as the version; notation: 1 and no header are notation 1; other values are E_SYNTAX', () => {
    expect(parse(v2(R1)).ast.version).toBe(2);
    expect(parse(R1).ast.version).toBeUndefined();
    expect(parse(`notation: 1\n${R1}`).ast.version).toBeUndefined();
    expect(parse(`notation: 1\n${R1}`).diagnostics).toEqual([]);
    expect(parse(`notation: 2\n${R1}`).diagnostics).toEqual([]);
    expect(parse(`notation: 3\n${R1}`).diagnostics.map((d) => d.code)).toEqual(['E_SYNTAX']);
    expect(CURRENT_NOTATION).toBe(2);
    expect(isNotation2(v2(R1))).toBe(true);
    expect(isNotation2(R1)).toBe(false);
  });
  it('is not an unknown header and is not in meta (graphs differ only by the rule)', () => {
    const a = compiled(`title: x\nnotation: 2\n${R1}`);
    expect(a.diagnostics.map((d) => d.code)).not.toContain('W_UNKNOWN_HEADER');
    expect(JSON.stringify(a.pattern!.meta)).not.toContain('notation');
  });
});

describe('notation 2: the cursor after a join (3.3.1)', () => {
  // [round 2 text, stitches of Rnd 1 worked into in notation 1, in notation 2]
  const cases: [string, string, (number | string)[], (number | string)[]][] = [
    ['ch 1, same st first', 'Rnd 2: ch 1, sc in same st, sc in next 5 sts, join. (6)', [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5]],
    ['each st around ends on the join stitch', 'Rnd 2: ch 1, sc in each st around, join. (6)', [0, 1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 0]],
    ['*…* around ends on the join stitch', 'Rnd 2: ch 1, *sc in next st, 2 sc in next st* around, join. (9)', [0, 1, 1, 2, 3, 3, 4, 5, 5], [1, 2, 2, 3, 4, 4, 5, 0, 0]],
    ['next st is the stitch after the join', 'Rnd 2: ch 1, sc in next st, sc in next 5 sts, join. (6)', [0, 1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 0]],
    ['next N sts counts from the stitch after the join', 'Rnd 2: ch 1, sc in next 3 sts, sc in same st, sc in next 3 sts, join. (7)', [0, 1, 2, 2, 3, 4, 5], [1, 2, 3, 3, 4, 5, 0]],
    ['sk skips the stitch after the join', 'Rnd 2: ch 1, sk next st, sc in next 4 sts, sc in next st, join. (5)', [1, 2, 3, 4, 5], [2, 3, 4, 5, 0]],
    ['a counting chain stands on the join stitch; next st is the one after', 'Rnd 2: ch 3 (counts as dc), dc in next st, dc in next 4 sts, join. (6)', [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5]],
    ['counting chain, then same st: a second stitch in the join stitch', 'Rnd 2: ch 3 (counts as dc), dc in same st, 2 dc in each st around, join. (12)', [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5], [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]],
    ['ch 1, 2 sc in same st, 2 sc in each st around', 'Rnd 2: ch 1, 2 sc in same st, 2 sc in each st around, join. (12)', [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5], [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]],
    ['same st as join is a hook use too', 'Rnd 2: ch 1, sc in same st as join, sc in next 5 sts, join. (6)', [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5]],
    ['untargeted stitches go on from the stitch after the join', 'Rnd 2: ch 1, 6 sc, join. (6)', [0, 1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 0]],
    ['slip-stitch travel: sl st in next 2 sts', 'Rnd 2: sl st in next 2 sts, ch 1, sc in same st, sc in next 3 sts, join. (4)', [0, 1, 1, 2, 3, 4], [1, 2, 2, 3, 4, 5]],
  ];
  it.each(cases)('%s', (_name, rnd2, w1, w2) => {
    expect(into(graphOf(R1 + rnd2), 1)).toEqual(w1);
    expect(into(graphOf(v2(R1 + rnd2)), 1)).toEqual(w2);
  });

  it('a decrease first takes its legs from the stitch after the join', () => {
    const t = 'Rnd 2: ch 1, sc2tog, sc in next 4 sts, join. (5)';
    expect(into(graphOf(R1 + t), 1)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(into(graphOf(v2(R1 + t)), 1)).toEqual([1, 2, 3, 4, 5, 0]);
  });

  it('between same st and next st: the gap after the join stitch (the notation-1 "between next 2 sts")', () => {
    const a = graphOf(`${R1}Rnd 2: ch 1, sc between next 2 sts, sc in next 5 sts, join. (6)`);
    const b = graphOf(v2(`${R1}Rnd 2: ch 1, sc between same st and next st, sc in next 5 sts, join. (6)`));
    expect(b).toEqual({ ...a });
    const gap = b.nodes.find((n) => n.round === 1 && n.type === 'sc')!.into[0] as { node: number; between?: number };
    expect(stitchesOf(b, 0).indexOf(gap.node)).toBe(0);
    expect(stitchesOf(b, 0).indexOf(gap.between!)).toBe(1);
    // in notation 2 "between next 2 sts" first is the gap between the 1st and 2nd stitch after the join
    const c = graphOf(v2(`${R1}Rnd 2: ch 1, sc between next 2 sts, sc in next 4 sts, sc in next st, join. (6)`));
    const g2 = c.nodes.find((n) => n.round === 1 && n.type === 'sc')!.into[0] as { node: number; between?: number };
    expect([stitchesOf(c, 0).indexOf(g2.node), stitchesOf(c, 0).indexOf(g2.between!)]).toEqual([1, 2]);
  });

  it('spaces are reached as before (the join stitch is a stitch)', () => {
    const base = 'Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12 dc, 4 ch-2 sps)\n';
    for (const r2 of [
      'Rnd 2: *3 sc in next ch-2 sp* x4, join. (12)',
      'Rnd 2: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, *(3 dc, ch 2, 3 dc) in next ch-2 sp* x3, join. (24 dc, 4 ch-2 sps)',
    ]) {
      const a = compiled(base + r2), b = compiled(v2(base + r2));
      expect(b.diagnostics.filter((d) => d.severity !== 'info'), r2).toEqual([]);
      const sp = (g: Graph) => g.nodes.filter((n) => n.round === 1 && n.type !== 'slst' && n.type !== 'ch').map((n) => JSON.stringify(n.into));
      expect(sp(stripSrc(b.pattern!).graph)).toEqual(sp(stripSrc(a.pattern!).graph));
    }
    // the slip stitches travel over the two dc after the beginning chain (notation 1: chain and first dc)
    const t = 'Rnd 2: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, *(3 dc, ch 2, 3 dc) in next ch-2 sp* x3, join. (24 dc, 4 ch-2 sps)';
    expect(into(graphOf(base + t), 1, ['slst']).slice(0, 2)).toEqual([0, 1]);
    expect(into(graphOf(v2(base + t)), 1, ['slst']).slice(0, 2)).toEqual([1, 2]);
  });
});

describe('notation 2: unworked and twice-worked join stitch', () => {
  it('a round that does not work the join stitch leaves it unworked (W_UNWORKED, as notation 1 leaves its last stitch)', () => {
    const t = `${R1}Rnd 2: ch 1, sc in next 5 sts, join. (5)`;
    const w = 'W_UNWORKED Rnd 2: 1 stitch of Rnd 1 is left unworked at the end of the round — expected every stitch to be worked into or skipped with "sk".';
    expect(problems(t)).toEqual([w]);
    expect(problems(v2(t))).toEqual([w]);
    // …and which stitch: notation 1 the last, notation 2 the join stitch
    expect(into(graphOf(t), 1)).toEqual([0, 1, 2, 3, 4]);
    expect(into(graphOf(v2(t)), 1)).toEqual([1, 2, 3, 4, 5]);
    // skipping it is explicit
    expect(problems(v2(`${R1}Rnd 2: ch 1, sc in next 5 sts, sk next st, join. (5)`))).toEqual([]);
  });
  it('working the join stitch twice with next st is E_NO_TARGET in both versions', () => {
    for (const t of [`${R1}Rnd 2: ch 1, sc in same st, sc in next 6 sts, join. (7)`, `${R1}Rnd 2: ch 1, sc in each st around, sc in next st, join. (7)`]) {
      expect(problems(t).map((p) => p.split(' ')[0])).toContain('E_NO_TARGET');
      expect(problems(v2(t)).map((p) => p.split(' ')[0])).toContain('E_NO_TARGET');
    }
    // a second stitch in it is "same st" right after it
    expect(problems(v2(`${R1}Rnd 2: ch 1, sc in each st around, sc in same st, join. (7)`))).toEqual([]);
  });
  it('the join stitch after the last space worked is passed over (no warning); after a stitch it is not', () => {
    const base = 'Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12 dc, 4 ch-2 sps)\n';
    expect(problems(v2(`${base}Rnd 2: *3 sc in next ch-2 sp* x4, join. (12)`))).toEqual([]);
    expect(problems(v2(`${base}Rnd 2: sc in next 2 sts, *3 sc in next ch-2 sp, sc in next 3 sts* x3, 3 sc in next ch-2 sp, join. (23)`))).toEqual([]);
    // a space before it that the round did not work into does not pass it over
    const sps = 'Rnd 1: mr, ch 1, *sc in ring, ch 1* x6, join. (6 sc, 6 ch-1 sps)\n';
    expect(problems(v2(`${sps}Rnd 2: ch 1, sc in next 5 sts, join. (5)`)).map((p) => p.split(' ')[0])).toEqual(['W_UNWORKED']);
  });
});

describe('notation 2: turned rounds, rsc, spirals, rows, non-stitch joins', () => {
  it('turned: the join stitch stays last; same st first is the join stitch (notation 1: the stitch before it)', () => {
    const t = `${R1}Rnd 2: turn, ch 1, sc in same st, sc in next 5 sts, join. (6)`;
    expect(into(graphOf(t), 1)).toEqual([5, 4, 3, 2, 1, 0]);
    expect(into(graphOf(v2(t)), 1)).toEqual([0, 5, 4, 3, 2, 1]);
    const j = `${R1}Rnd 2: turn, ch 1, sc in same st as join, sc in next 5 sts, join. (6)`;
    expect(into(graphOf(j), 1)).toEqual([0, 5, 4, 3, 2, 1]);
    expect(into(graphOf(v2(j)), 1)).toEqual([0, 5, 4, 3, 2, 1]);
    const each = `${R1}Rnd 2: turn, ch 1, sc in each st around, join. (6)`;
    expect(into(graphOf(v2(each)), 1)).toEqual(into(graphOf(each), 1));
    expect(into(graphOf(v2(each)), 1)).toEqual([5, 4, 3, 2, 1, 0]);
  });
  it('turned: a counting chain stands on the join stitch (notation 1: the stitch before it)', () => {
    const t = `${R1}Rnd 2: turn, ch 3 (counts as dc), dc in next 5 sts, join. (6)`;
    expect(into(graphOf(t), 1)).toEqual([5, 4, 3, 2, 1, 0]);
    expect(into(graphOf(v2(t)), 1)).toEqual([0, 5, 4, 3, 2, 1]);
  });
  it('ch 1, turn: the turn after the starting chain keeps the join stitch last', () => {
    const t = `${R1}Rnd 2: ch 1, turn, sc in next st, sc in next 5 sts, join. (6)`;
    expect(into(graphOf(t), 1)).toEqual([5, 4, 3, 2, 1, 0]);
    expect(into(graphOf(v2(t)), 1)).toEqual([5, 4, 3, 2, 1, 0]);
    const s = `${R1}Rnd 2: ch 1, turn, sc in same st, sc in next 5 sts, join. (6)`;
    expect(into(graphOf(v2(s)), 1)).toEqual([0, 5, 4, 3, 2, 1]);
  });
  it('rsc rounds are worked backwards: the join stitch last, rsc in same st first is the join stitch', () => {
    const t = `${R1}Rnd 2: ch 1, rsc in each st around, join. (6)`;
    expect(into(graphOf(v2(t)), 1)).toEqual(into(graphOf(t), 1));
    const s = `${R1}Rnd 2: ch 1, rsc in same st, rsc in next 5 sts, join. (6)`;
    expect(into(graphOf(v2(s)), 1)[0]).toBe(0);
  });
  it('spirals, rows and a border after rows are unchanged', () => {
    for (const t of [
      'Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: 2 sc in each st around. (12)\nRnd 3: *sc in next st, 2 sc in next st* x6. (18)',
      'Foundation: ch 7.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (6)\nRow 2: ch 1, sc in next st, sc in each st across. (6)\nRow 3: ch 3 (counts as dc), dc in next st, dc in each st across. (6)',
      'Foundation: ch 6.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (5)\nRow 2: ch 1, sc in each st across. (5)\nRnd 1: ch 1, *3 sc in corner, sc in each st across to corner* x4, join.',
    ]) expect(graphOf(v2(t))).toEqual(graphOf(t));
  });
  it('joins into something that is not a stitch target leave the list as in notation 1', () => {
    // a round of slip stitches and chain loops closes at the base of its first loop: the round
    // after it is not rotated (Rnd 2 itself is worked after a join: its first sl st says "same st")
    const loops = (first: string) => `${R1}Rnd 2: ${first}, ch 5, sk next st, *sl st in next st, ch 5, sk next st* x2, join. (3 ch-5 sps)\nRnd 3: *5 sc in next ch-5 sp* x3, join. (15)`;
    expect(graphOf(v2(loops('sl st in same st')))).toEqual(graphOf(loops('sl st in next st')));
    // closed with another stitch into its first one: not a join
    const t = 'Rnd 1: mr, ch 1, 5 sc in ring, sc in first st. (6)\nRnd 2: sc in next st, sc in each st around. (6)';
    expect(graphOf(v2(t))).toEqual(graphOf(t));
  });
  it('border rounds: rotated like any joined round; a corner at the cursor ends the side', () => {
    const rows = 'Foundation: ch 6.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (5)\nRow 2: ch 1, sc in each st across. (5)\n';
    const b1 = 'Rnd 1: ch 1, *3 sc in corner, sc in each st across to corner* x4, join.\n';
    const a = graphOf(`${rows}${b1}Rnd 2: ch 1, *sc in each st across to corner, 3 sc in corner* x4, sc in each st across, join.`);
    const b = graphOf(v2(`${rows}${b1}Rnd 2: ch 1, sc in same st, *sc in each st across to corner, 3 sc in corner* x4, sc in each st across, join.`));
    expect(b).toEqual(a);
  });
});

describe('notation 2: printer round-trip (US and UK, both versions)', () => {
  const texts = [
    `${R1}Rnd 2: ch 1, sc in same st, sc in next st, sc between same st and next st, sc in each st around, join. (7)`,
    'Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12 dc, 4 ch-2 sps)\nRnd 2: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, *(3 dc, ch 2, 3 dc) in next ch-2 sp* x3, join. (24 dc, 4 ch-2 sps)',
    `${R1}Rnd 2: turn, ch 3 (counts as dc), dc in same st, dc in next 5 sts, join. (7)`,
  ];
  it.each(texts.flatMap((t) => [[1, t], [2, v2(t)]] as const))('notation %i', (ver, text) => {
    const g = graphOf(text);
    for (const terms of ['US', 'UK'] as const) {
      const out = print(parse(text).ast, { terms });
      expect(/^notation: 2$/m.test(out)).toBe(ver === 2);
      expect(parse(out).diagnostics).toEqual([]);
      expect(graphOf(out)).toEqual(g);
      // and back
      const back = print(parse(out).ast, { terms: 'US' });
      expect(graphOf(back)).toEqual(g);
    }
  });
});

describe('toNotation2: the converter', () => {
  const dir = fileURLToPath(new URL('../../../../spec/fixtures/extra/notation1/', import.meta.url));
  const files = readdirSync(dir).filter((f) => f.endsWith('.cro')).sort();
  const fp = (text: string) => {
    const r = compilePattern(text);
    return {
      graph: r.pattern ? JSON.stringify(stripSrc(r.pattern).graph) : 'none',
      diags: r.diagnostics.map((d) => `${d.severity} ${d.code} ${d.round ?? ''} ${d.message}`).sort(),
    };
  };
  it('keeps a few notation-1 fixtures (no header)', () => {
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const f of files) expect(/^\s*notation\s*:/m.test(readFileSync(dir + f, 'utf8')), f).toBe(false);
  });
  it.each(files)('%s: same graph and diagnostics, header added, minimal rewrites', (f) => {
    const text = readFileSync(dir + f, 'utf8');
    const r = toNotation2(text);
    expect(r.ok, r.problems.join('; ')).toBe(true);
    expect(isNotation2(r.text)).toBe(true);
    expect(fp(r.text)).toEqual(fp(text));
    // only round lines change (plus the header line)
    const a = text.split('\n'), b = r.text.split('\n');
    expect(b.length).toBe(a.length + 1);
    const changed = b.filter((l) => !a.includes(l));
    expect(changed.filter((l) => !/^(notation: 2|(Rnds?|Rows?) [\d-]+.*:)/.test(l))).toEqual([]);
    // idempotent
    expect(toNotation2(r.text)).toMatchObject({ ok: true, already: true, text: r.text });
  });
  it('rewrites each first use of the join stitch as notation.md 3.3.1 lists', () => {
    const cases: [string, string][] = [
      ['Rnd 2: ch 1, sc in next st, sc in next 5 sts, join. (6)', 'Rnd 2: ch 1, sc in same st, sc in next 5 sts, join. (6)'],
      ['Rnd 2: ch 1, sc in next 6 sts, join. (6)', 'Rnd 2: ch 1, sc in same st, sc in next 5 sts, join. (6)'],
      ['Rnd 2: ch 1, 2 sc in each st around, join. (12)', 'Rnd 2: ch 1, 2 sc in same st, 2 sc in each st around, join. (12)'],
      ['Rnd 2: ch 1, 6 sc, join. (6)', 'Rnd 2: ch 1, sc in same st, 5 sc, join. (6)'],
      ['Rnd 2: ch 1, *sc in next st, 2 sc in next st* x3, join. (9)', 'Rnd 2: ch 1, sc in same st, 2 sc in next st, *sc in next st, 2 sc in next st* x2, join. (9)'],
      ['Rnd 2: ch 1, sk next st, sc in next 5 sts, join. (5)', 'Rnd 2: ch 1, sc in next 5 sts, sk next st, join. (5)'],
      ['Rnd 2: ch 1, sk next 2 sts, sc in next 4 sts, join. (4)', 'Rnd 2: ch 1, sk next st, sc in next 4 sts, sk next st, join. (4)'],
      ['Rnd 2: ch 1, sc between next 2 sts, sc in next 5 sts, join. (6)', 'Rnd 2: ch 1, sc between same st and next st, sc in next 5 sts, join. (6)'],
      ['Rnd 2: ch 1, sc in same st, sc in next 5 sts, join. (6)', 'Rnd 2: ch 1, sc in same st, sc in next 5 sts, join. (6)'],
      ['Rnd 2: ch 3 (counts as dc), dc in next 5 sts, join. (6)', 'Rnd 2: ch 3 (counts as dc), dc in next 5 sts, join. (6)'],
      ['Rnd 2: turn, ch 1, sc in same st, sc in next 5 sts, join. (6)', 'Rnd 2: turn, ch 1, sc in next st, sc in next 5 sts, join. (6)'],
    ];
    for (const [a, b] of cases) {
      const r = toNotation2(R1 + a);
      expect(r.ok, a).toBe(true);
      expect(r.text, a).toBe(`notation: 2\n${R1}${b}`);
      expect(fp(r.text)).toEqual(fp(R1 + a));
    }
  });
  it('puts the header after the header lines, replaces notation: 1, and keeps comments', () => {
    expect(toNotation2(`# hi\ntitle: x\nterms: US\n\n${R1}`).text).toBe(`# hi\ntitle: x\nterms: US\nnotation: 2\n\n${R1}`);
    expect(toNotation2(`title: x\nnotation: 1\n${R1}`).text).toBe(`title: x\nnotation: 2\n${R1}`);
  });
  it('refuses (text unchanged) what it cannot reword', () => {
    // the round below joined into its second stitch: "same st" there has no notation-2 wording
    const t = `${R1.replace(', join.', ', sl st in next st.')}Rnd 2: ch 1, sc in same st, sc in next 5 sts. (6)`;
    const r = toNotation2(t);
    if (!r.ok) expect(r.text).toBe(t);
    else expect(fp(r.text)).toEqual(fp(t));
  });
  it('UK terms: the skip word is "miss" and the header goes in the same place', () => {
    const t = 'terms: UK\nRnd 1: mr, ch 1, 6 dc in ring, ss in first st. (6)\nRnd 2: ch 1, miss next st, dc in next 5 sts, ss in first st. (5)';
    const r = toNotation2(t);
    expect(r.ok).toBe(true);
    expect(r.text).toBe('terms: UK\nnotation: 2\nRnd 1: mr, ch 1, 6 dc in ring, ss in first st. (6)\nRnd 2: ch 1, dc in next 5 sts, miss next st, ss in first st. (5)');
    expect(fp(r.text)).toEqual(fp(t));
  });
});

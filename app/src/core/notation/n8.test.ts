/**
 * notation.md 3.15 (N8): drop-loop joins, knot stitches, roll stitches, padding rings, short rows
 * and a row worked into the row ends of one side. The examples live in spec/fixtures/extra/n8/
 * (original designs, CC0); their graph files are pinned here (UPDATE_N8=1 rewrites them).
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compile, describeNode, stableJson, stripSrc, validateGraph } from '../graph/index';
import type { Pattern } from '../graph/types';
import { compilePattern, parse, print } from './index';

const dir = resolve(__dirname, '../../../../spec/fixtures/extra/n8');
const files = readdirSync(dir).filter((f) => f.endsWith('.cro')).sort();

const ok = (text: string): Pattern => {
  const r = compilePattern(text);
  expect(r.diagnostics.filter((d) => d.severity !== 'info'), text).toEqual([]);
  return r.pattern!;
};
const errs = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity === 'error');
const warns = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity === 'warning');
const nodesOf = (p: Pattern, label: string) => {
  const R = p.graph.rounds.find((r) => r.label === label)!;
  return p.graph.nodes.slice(R.first, R.last + 1);
};
const roundTrips = (text: string) => {
  const g = stripSrc(ok(text)).graph;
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
};

const R1 = 'Rnd 1: ch 6, join to form ring, ch 1, 12 sc in ring, join. (12)';
const rows = (n: number, w = 6) =>
  [`Row 1: ch ${w + 1}, sc in 2nd ch from hook, sc in each ch across. (${w})`, ...Array.from({ length: n - 1 }, (_, i) => `Row ${i + 2}: ch 1, sc in each st across. (${w})`)].join('\n');

describe('notation 3.15 examples (spec/fixtures/extra/n8)', () => {
  it('has the examples', () => expect(files.length).toBeGreaterThanOrEqual(5));

  it.each(files)('%s compiles cleanly, validates and round-trips through the printer', (f) => {
    const text = readFileSync(join(dir, f), 'utf8');
    const p = ok(text);
    expect(validateGraph(p.graph)).toEqual([]);
    roundTrips(text);
    const out = join(dir, f.replace(/\.cro$/, '.graph.json'));
    if (process.env.UPDATE_N8) writeFileSync(out, stableJson(p));
    expect(readFileSync(out, 'utf8')).toBe(stableJson(p));
  });
});

describe('drop-loop join (tag drop on a sl st)', () => {
  const flower = `${R1}\nRnd 2: *sc in next st, ch 7, drop loop and pull through last sc, 9 sc in last ch-7 sp, sc in next st* x6, join with drop loop. (66 sc)`;

  it('is a sl st tagged drop into the place named, closing the chain loop', () => {
    const p = ok(flower);
    const r2 = nodesOf(p, 'Rnd 2');
    const drops = r2.filter((n) => n.tag === 'drop');
    expect(drops.length).toBe(7);
    expect(drops.every((n) => n.type === 'slst' && n.into.length === 1)).toBe(true);
    // the first drop goes into the sc made just before the chain
    expect(drops[0].into).toEqual([{ node: r2[0].id }]);
    expect(p.graph.spaces.filter((s) => s.round === 1 && s.kind === 'chsp').length).toBe(6);
    expect(describeNode(p.graph, drops[1].id)).toMatch(/^sl st \(drop loop\) in sc/);
  });

  it('the same text with sl st compiles to the same graph without the tags', () => {
    const a = stripSrc(ok(flower)).graph;
    const b = stripSrc(ok(flower.replace(/drop loop and pull through/g, 'sl st in').replace('join with drop loop', 'join'))).graph;
    expect(a.nodes.map((n) => ({ ...n, tag: n.tag === 'drop' ? undefined : n.tag }))).toEqual(b.nodes.map((n) => ({ ...n, tag: n.tag })));
    expect(a.spaces).toEqual(b.spaces);
  });

  it('accepts through / in / into / to and join with drop loop through first st', () => {
    for (const prep of ['through', 'in', 'into', 'to']) {
      const p = ok(`${R1}\nRnd 2: *sc in next st, ch 5, drop loop ${prep} last sc, sc in next st* x6, join with drop loop through first st. (12 sc)`);
      expect(nodesOf(p, 'Rnd 2').filter((n) => n.tag === 'drop').length).toBe(7);
    }
    roundTrips(flower);
  });
});

describe('knot stitch (tag knot on a ch)', () => {
  const mat = `${R1}\nRnd 2: *sc in next st, knot st (8 mm), knot st, sk next st* x6, join. (6 sc, 12 knots)\nRnd 3: *sc in next sc, sc in next knot, ch 2, sc in next knot* x6, join. (18 sc, 6 ch-2 sps)`;

  it('is a chain made in the air with its length, not part of any chain space', () => {
    const p = ok(mat);
    const knots = nodesOf(p, 'Rnd 2').filter((n) => n.tag === 'knot');
    expect(knots.length).toBe(12);
    expect(knots.every((n) => n.type === 'ch' && n.into.length === 0 && n.role === undefined)).toBe(true);
    expect(knots.filter((n) => n.length === 8).length).toBe(6);
    expect(p.graph.spaces.filter((s) => s.round === 1)).toEqual([]);
    expect(p.graph.rounds[1].stitchCount).toBe(6);
    expect(describeNode(p.graph, knots[0].id)).toBe('knot st (8 mm)');
  });

  it('a round that names knots works into them in order', () => {
    const p = ok(mat);
    const knots = nodesOf(p, 'Rnd 2').filter((n) => n.tag === 'knot').map((n) => n.id);
    const into = nodesOf(p, 'Rnd 3').filter((n) => n.type === 'sc').map((n) => n.into[0]);
    expect(into.filter((a) => 'node' in a && knots.includes(a.node)).map((a) => ('node' in a ? a.node : -1))).toEqual(knots);
    roundTrips(mat);
  });

  it('a round that does not name knots passes over them; unworked knots are warned only when knots were worked', () => {
    expect(warns(`${R1}\nRnd 2: *sc in next st, knot st, knot st, sk next st* x6, join. (6 sc, 12 knots)\nRnd 3: sc in each st around, join. (6)`)).toEqual([]);
    const w = warns(`${R1}\nRnd 2: *sc in next st, knot st, knot st, sk next st* x6, join. (6 sc, 12 knots)\nRnd 3: *sc in next sc, sc in next knot* x3. (6)`);
    expect(w.map((d) => d.code)).toEqual(['W_UNWORKED']);
    expect(w[0].message).toMatch(/knots/);
  });

  it('accepts knot stitch / knot / solomon\'s knot; a knot with a target is E_SYNTAX', () => {
    for (const name of ['knot stitch', 'knot', "solomon's knot", 'knot st (10 mm)']) {
      ok(`${R1}\nRnd 2: *sc in next st, ${name}, sk next st* x6, join. (6 sc, 6 knots)`);
    }
    expect(errs(`${R1}\nRnd 2: knot st in next st. (0)`).map((d) => d.code)).toContain('E_SYNTAX');
  });

  it('a wrong knot count is E_COUNT_MISMATCH', () => {
    expect(errs(`${R1}\nRnd 2: *sc in next st, knot st, sk next st* x6, join. (6 sc, 7 knots)`).map((d) => d.code)).toEqual(['E_COUNT_MISMATCH']);
  });
});

describe('roll stitch (tag roll on an hdc)', () => {
  it('is an hdc tagged roll with its wraps; next hdc does not match it', () => {
    const p = ok(`${R1}\nRnd 2: *8-wrap roll st in next st, ch 2, sk next st* x6, join. (6 roll sts, 6 ch-2 sps)`);
    const rolls = nodesOf(p, 'Rnd 2').filter((n) => n.tag === 'roll');
    expect(rolls.length).toBe(6);
    expect(rolls.every((n) => n.type === 'hdc' && n.wraps === 8)).toBe(true);
    expect(describeNode(p.graph, rolls[0].id)).toBe('roll st (8 wraps) in sc');
    expect(errs(`${R1}\nRnd 2: roll st in next st, sc in next hdc. (2)`).map((d) => d.code)).toEqual(['E_NO_TARGET']);
  });

  it('roll st (N wraps), bullion st and plain roll st round-trip', () => {
    for (const t of ['roll st (12 wraps)', 'bullion st', 'roll st', '10-wrap bullion st']) {
      roundTrips(`${R1}\nRnd 2: *${t} in next st, ch 2* x12, join. (12 roll sts, 12 ch-2 sps)`);
    }
  });
});

describe('padding ring', () => {
  it('is a ring space with padding and wraps', () => {
    const p = ok('Rnd 1: pr (12 wraps), ch 1, 16 sc in ring, join. (16)');
    expect(p.graph.spaces[0]).toMatchObject({ kind: 'ring', padding: true, wraps: 12, chains: [] });
    expect(describeNode(p.graph, 1)).toBe('sc in padding ring');
    const q = ok('Rnd 1: padding ring, ch 1, 16 sc in ring, join. (16)');
    expect(q.graph.spaces[0].wraps).toBeUndefined();
    roundTrips('Rnd 1: pr (12 wraps), ch 1, 16 sc in ring, join. (16)');
    roundTrips('Rnd 1: padding ring, ch 1, 16 sc in ring, join. (16)');
  });
});

describe('short rows (leave rem sts unworked)', () => {
  const wedge = 'Row 1: ch 13, sc in 2nd ch from hook, sc in each ch across. (12)\nRow 2: ch 1, sc in next 8 sts, leave rem sts unworked. (8)\nRow 3: ch 1, sc in next 4 sts, leaving 4 sts unworked. (4)\nRow 4: ch 1, sc in each st across. (8)\nRow 5: ch 1, sc in each st across. (12)';

  it('marks the row short and gives the stitches it left to the next row going the same way', () => {
    const p = ok(wedge);
    expect(p.graph.rounds.map((r) => r.short ?? false)).toEqual([false, true, true, false, false]);
    const row1 = nodesOf(p, 'Row 1').filter((n) => n.type === 'sc').map((n) => n.id);
    const row4 = nodesOf(p, 'Row 4').filter((n) => n.type === 'sc');
    // Row 4: back over Row 3, then on into the first 4 sc of Row 1 (left by Row 2), last made first
    expect(row4.slice(4).map((n) => n.into[0])).toEqual(row1.slice(0, 4).reverse().map((id) => ({ node: id })));
    const row2 = nodesOf(p, 'Row 2').filter((n) => n.type === 'sc').map((n) => n.id);
    const row5 = nodesOf(p, 'Row 5').filter((n) => n.type === 'sc');
    expect(row5.slice(8).map((n) => n.into[0])).toEqual(row2.slice(0, 4).reverse().map((id) => ({ node: id })));
    // anchors two rows down after a short row are legal; the validator does not warn
    expect(validateGraph(p.graph)).toEqual([]);
    expect(describeNode(p.graph, row4[4].id)).toBe('sc in sc of Row 1');
    roundTrips(wedge);
  });

  it('is only for rows; the number left is checked; nothing left is an error', () => {
    expect(errs('Rnd 1: mr, 6 sc in ring, leave rem sts unworked. (6)').map((d) => d.code)).toEqual(['E_SYNTAX']);
    expect(errs(`${rows(1)}\nRow 2: ch 1, sc in next 4 sts, leave 3 sts unworked. (4)`).map((d) => d.code)).toEqual(['E_COUNT_MISMATCH']);
    expect(errs(`${rows(1)}\nRow 2: ch 1, sc in each st across, leave rem sts unworked. (6)`).map((d) => d.code)).toEqual(['E_NO_TARGET']);
    ok(`${rows(1)}\nRow 2: ch 1, sc in next 4 sts, leave 2 sts unworked. (4)`);
  });

  it('a short row does not warn about the stitches it leaves; a row that just stops still does', () => {
    expect(warns(`${rows(1)}\nRow 2: ch 1, sc in next 4 sts, leave rem sts unworked. (4)`)).toEqual([]);
    expect(warns(`${rows(1)}\nRow 2: ch 1, sc in next 4 sts. (4)`).map((d) => d.code)).toEqual(['W_UNWORKED']);
  });
});

describe('row ends of one side', () => {
  it('a row after rows works down the side where the yarn is, last row first', () => {
    const p = ok(`${rows(4)}\nRow 5: ch 1, 2 sc in each row end across. (8)`);
    const sc = nodesOf(p, 'Row 5').filter((n) => n.type === 'sc');
    expect(sc.every((n) => n.into.length === 1 && 'node' in n.into[0] && n.into[0].part === 'side')).toBe(true);
    const rowsOf = sc.map((n) => ('node' in n.into[0] ? p.graph.nodes[n.into[0].node].round : -1));
    expect(rowsOf).toEqual([3, 3, 2, 2, 1, 1, 0, 0]);
    // the yarn ends Row 4 at the side where Row 3 began, Row 2 ended and Row 1 began
    const ids = sc.filter((_, i) => i % 2 === 0).map((n) => ('node' in n.into[0] ? n.into[0].node : -1));
    const first = (l: string) => nodesOf(p, l).filter((n) => n.type === 'sc')[0].id;
    const last = (l: string) => nodesOf(p, l).filter((n) => n.type === 'sc').at(-1)!.id;
    expect(ids).toEqual([last('Row 4'), first('Row 3'), last('Row 2'), first('Row 1')]);
    expect(describeNode(p.graph, sc[0].id)).toBe('sc in row end of Row 4');
  });

  it('too many row ends is E_NO_TARGET; fewer is W_UNWORKED', () => {
    expect(errs(`${rows(2)}\nRow 3: ch 1, sc in next 3 row ends. (3)`).map((d) => d.code)).toEqual(['E_NO_TARGET']);
    expect(warns(`${rows(4)}\nRow 5: ch 1, sc in next 2 row ends. (2)`).map((d) => d.code)).toEqual(['W_UNWORKED']);
  });
});

describe('validator: the tags of 3.15', () => {
  it('rejects a tag on the wrong node type and stray length / wraps', () => {
    const p = ok(`${R1}\nRnd 2: *sc in next st, knot st (8 mm), sk next st* x6, join. (6 sc, 6 knots)`);
    const g = structuredClone(p.graph);
    const sc = g.nodes.find((n) => n.round === 1 && n.type === 'sc')!;
    sc.tag = 'knot';
    sc.length = 3;
    const knot = g.nodes.find((n) => n.tag === 'knot' && n.id !== sc.id)!;
    knot.wraps = 2;
    const codes = validateGraph(g).filter((i) => i.code === 'G_TAG');
    expect(codes.length).toBe(2);
    const g2 = structuredClone(p.graph);
    g2.nodes.find((n) => n.type === 'slst')!.tag = 'roll';
    expect(validateGraph(g2).map((i) => i.code)).toContain('G_TAG');
  });
});

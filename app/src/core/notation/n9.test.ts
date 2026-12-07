/**
 * notation.md 3.4 (stitches covering a ring made mid-row, `space.mid`): a later round's `next st` /
 * `each st across` passes them over; `Nth st of next ring` works into them. The example lives in
 * spec/fixtures/extra/n9/ (CC0); its graph file is pinned here (UPDATE_N9=1 rewrites it).
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compile, stableJson, stripSrc, validateGraph } from '../graph/index';
import type { Pattern } from '../graph/types';
import { compilePattern, parse, print } from './index';

const dir = resolve(__dirname, '../../../../spec/fixtures/extra/n9');
const files = readdirSync(dir).filter((f) => f.endsWith('.cro')).sort();
const ok = (text: string): Pattern => {
  const r = compilePattern(text);
  expect(r.diagnostics.filter((d) => d.severity !== 'info'), text).toEqual([]);
  return r.pattern!;
};
const errs = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity === 'error');
const count = (p: Pattern, label: string) => p.graph.rounds.find((r) => r.label === label)!.stitchCount;

const HEAD = 'title: t\nterms: US\nnotation: 2\n';
const ROW1 = 'Row 1: ch 14, sc in 2nd ch from hook, sc in each ch across. (13)';
const ROW2 = 'Row 2: ch 1, sc in next 4 sts, ch 6, join to form ring, 10 sc in ring just made, sc in next 5 sts, ch 6, join to form ring, 10 sc in ring just made, sc in next 4 sts. (33)';

describe('ring-row example (spec/fixtures/extra/n9)', () => {
  it.each(files)('%s compiles cleanly, validates, round-trips and matches its graph', (f) => {
    const text = readFileSync(join(dir, f), 'utf8');
    const p = ok(text);
    expect(validateGraph(p.graph)).toEqual([]);
    for (const terms of ['US', 'UK'] as const) {
      const again = compile(parse(print(parse(text).ast, { terms })).ast);
      expect(stripSrc(again.pattern!).graph).toEqual(stripSrc(p).graph);
    }
    const out = join(dir, f.replace(/\.cro$/, '.graph.json'));
    if (process.env.UPDATE_N9) writeFileSync(out, stableJson(p));
    expect(readFileSync(out, 'utf8')).toBe(stableJson(p));
  });
});

describe('stitches covering a ring made mid-row', () => {
  it('"sc in each st across" after a ring row works the row\'s line only (13, not 33)', () => {
    const p = ok(`${HEAD}${ROW1}\n${ROW2}\nRow 3: ch 1, sc in each st across. (13)`);
    expect(count(p, 'Row 2')).toBe(33);
    expect(count(p, 'Row 3')).toBe(13);
    // every stitch of Row 3 sits on a stitch of Row 2's line, none on a ring's covering
    const g = p.graph;
    const r3 = g.rounds.find((r) => r.label === 'Row 3')!;
    for (let id = r3.first; id <= r3.last; id++) {
      const n = g.nodes[id];
      if (n.type !== 'sc') continue;
      const under = g.nodes[(n.into[0] as { node: number }).node];
      expect(under.into.some((a) => 'space' in a && g.spaces[a.space].kind === 'ring')).toBe(false);
    }
  });

  it('a counted row says so: 33 is wrong now', () => {
    expect(errs(`${HEAD}${ROW1}\n${ROW2}\nRow 3: ch 1, sc in each st across. (33)`).map((d) => d.code)).toEqual(['E_COUNT_MISMATCH']);
  });

  it('`Nth st of next ring` / `last st of last ring` work into the covering stitches', () => {
    const p = ok(`${HEAD}${ROW1}\n${ROW2}\nRow 3: ch 1, sc in next 4 sts, ch 3, sl st in 5th st of next ring, ch 3, sc in next 5 sts, sk next ring, sc in each st across. (13)`);
    const g = p.graph;
    const sl = g.nodes.find((n) => n.type === 'slst' && g.rounds[n.round].label === 'Row 3')!;
    const into = g.nodes[(sl.into[0] as { node: number }).node];
    expect(into.type).toBe('sc');
    expect(into.into.every((a) => 'space' in a && g.spaces[a.space].kind === 'ring' && g.spaces[a.space].mid)).toBe(true);
    // the same row: a picot-like loop back to the 3rd covering stitch of the ring just made
    const q = ok(`${HEAD}${ROW1}\nRow 2: ch 1, sc in next 6 sts, ch 6, join to form ring, 10 sc in ring just made, ch 2, sl st in 3rd st of last ring, ch 2, sc in next 7 sts. (23)`);
    expect(q.graph.nodes.filter((n) => n.type === 'slst').length).toBeGreaterThan(1);
  });

  it('reports a ring covered by too few stitches, and "st of" a chain space is not this form', () => {
    expect(errs(`${HEAD}${ROW1}\n${ROW2}\nRow 3: ch 1, sc in next 4 sts, sl st in 11th st of next ring, sc in next 5 sts, sk next ring, sc in each st across.`)[0].message)
      .toMatch(/covered by 10 stitches/);
  });

  it('a starting ring and stitches in a ring of an earlier row are unchanged (Beeton No. 252 reading)', () => {
    // rings made in Row 2 and covered in Row 3: those stitches are Row 3's line, not a covering of
    // a ring of their own row, and Row 4 works them as before
    const p = ok(`${HEAD}${ROW1}\nRow 2: ch 1, sc in next 6 sts, ch 6, join to form ring, sc in next 7 sts. (13)\nRow 3: ch 1, sc in next 7 sts, 10 sc in next ring, sc in next 6 sts. (23)\nRow 4: ch 1, sc in each st across. (23)`);
    expect(count(p, 'Row 4')).toBe(23);
  });
});

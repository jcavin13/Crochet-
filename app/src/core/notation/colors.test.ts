// Colour changes in the notation and the graph (notation.md 3.10), the M9 compiler clarifications
// (3.3, 3.4) and the legacy colour-comment migration.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compilePattern, migrateColorComments, parse, parsePalette, print } from '.';
import { colorOf, colorRuns, roundColors, stableJson, validatePattern } from '../graph';

const HEAD = 'title: t\ncolors: A Oatmeal #e9dfcc; B Sage #a3b18a; C Clay #c97b5a\n\n';
const compile = (text: string) => {
  const r = compilePattern(text);
  if (!r.pattern) throw new Error(r.diagnostics.map((d) => d.message).join('\n'));
  return r.pattern;
};
const strip = (g: unknown) => JSON.parse(JSON.stringify(g, (k, v) => (k === 'src' ? undefined : v)));

describe('the colors: header', () => {
  it.each([
    ['A Oatmeal #e9dfcc; B Sage #a3b18a', [{ key: 'A', name: 'Oatmeal', hex: '#e9dfcc' }, { key: 'B', name: 'Sage', hex: '#a3b18a' }]],
    ['A=Oatmeal #E8DCC8, B=Sage #9CAF88', [{ key: 'A', name: 'Oatmeal', hex: '#e8dcc8' }, { key: 'B', name: 'Sage', hex: '#9caf88' }]],
    ['MC: cream; CC1: dusty rose #fff', [{ key: 'MC', name: 'cream' }, { key: 'CC1', name: 'dusty rose', hex: '#ffffff' }]],
    ['A Butter #f6d98b; B Apricot #f3a96b; B Sage #a3b18a', [{ key: 'A', name: 'Butter', hex: '#f6d98b' }, { key: 'B', name: 'Apricot', hex: '#f3a96b' }]],
    ['white and pink', undefined],
  ])('%s', (v, want) => expect(parsePalette(v)).toEqual(want));

  it('keeps the hex colours of the blanket studio\'s header (a # there is not a comment) and lists the palette in meta', () => {
    const p = compile(`${HEAD}Rnd 1: mr, 6 sc in ring, join. (6)\n`);
    expect(p.meta.colors).toBe('A Oatmeal #e9dfcc; B Sage #a3b18a; C Clay #c97b5a');
    expect(p.meta.palette?.map((e) => e.key)).toEqual(['A', 'B', 'C']);
    // elsewhere # still starts a comment
    expect(compile('title: x # not part\nRnd 1: mr, 6 sc in ring. (6) # (7)\n').meta.title).toBe('x');
  });
});

describe('colour changes (3.10)', () => {
  const base = 'Rnd 1: mr, ch 1, 8 sc in ring, join. (8)\n';
  it.each([
    ['change to B', 'change'], ['with B', 'with'], ['join B', 'join'], ['colour B', 'colour'], ['color B', 'color'],
  ])('"%s" switches the working colour from the next stitch on', (phrase) => {
    const p = compile(`${HEAD}${base}Rnd 2: ch 1, sc in next 4 sts, ${phrase}, sc in next 4 sts, join. (8)\n`);
    const g = p.graph;
    const R = g.rounds[1];
    const sts = g.nodes.slice(R.first, R.last + 1).filter((n) => n.type === 'sc');
    expect(colorOf(g, sts[3].id)).toBeUndefined();
    expect(colorOf(g, sts[4].id)).toBe('B');
    expect(g.nodes.filter((n) => n.color).length).toBe(1);
    expect(validatePattern(p)).toEqual([]);
  });

  it('"Rnd 3 (B):" and "Rnd 3 in B:" start the round in B; a range starts each of its rounds in it', () => {
    const p = compile(`${HEAD}Rnd 1 (A): mr, ch 1, 8 sc in ring, join. (8)\nRnd 2 in B: ch 1, sc in each st around, join. (8)\nRnds 3-4 (C): ch 1, sc in next 4 sts, change to A, sc in next 4 sts, join. (8)\n`);
    const g = p.graph;
    expect(roundColors(g)).toEqual(['A', 'B', 'C', 'C']);
    expect(colorRuns(g).map((r) => r.color)).toEqual(['A', 'B', 'C', 'A', 'C', 'A']);
    expect(colorOf(g, g.nodes.length - 1)).toBe('A');
  });

  it('works inside repeats and groups', () => {
    const g = compile(`${HEAD}${base}Rnd 2: ch 1, *change to B, sc in next st, change to C, sc in next st* x4, join. (8)\n`).graph;
    const sc = g.nodes.filter((n) => n.round === 1 && n.type === 'sc');
    expect(sc.map((n) => colorOf(g, n.id))).toEqual(['B', 'C', 'B', 'C', 'B', 'C', 'B', 'C']);
  });

  it('an unknown key is a positioned error', () => {
    const r = compilePattern(`${HEAD}${base}Rnd 2 (Q): ch 1, sc in next 4 sts, change to Z, sc in next 4 sts, join. (8)\n`);
    const e = r.diagnostics.filter((d) => d.code === 'E_UNKNOWN_COLOR');
    expect(e.map((d) => [d.line, d.col])).toEqual([[5, 8], [5, 46]]);
    expect(e[0].message).toMatch(/unknown colour "Q" — the colors: header lists A \(Oatmeal\), B \(Sage\), C \(Clay\)/);
    expect(compilePattern(`title: t\n\nRnd 1 (A): mr, 6 sc in ring. (6)\n`).diagnostics[0].message).toMatch(/no colors: header/);
  });

  it('keeps old meanings: "join", "join with sl st", "a" as an article', () => {
    const p = compile(`${HEAD}${base}Rnd 2: ch 1, sc in a next st, sc in next 7 sts, join with sl st in first st. (8)\n`);
    expect(p.graph.nodes.some((n) => n.color)).toBe(false);
  });

  it('prints and round-trips (US and UK), and a graph without colours has none', () => {
    const t = `${HEAD}Rnd 1 (A): mr, ch 1, 8 sc in ring, join. (8)\nRnd 2 in B: ch 1, *sc in next st, with C, 2 sc in next st, colour B* x4, join. (12)\n`;
    const g0 = strip(compile(t).graph);
    for (const terms of ['US', 'UK'] as const) {
      const printed = print(parse(t).ast, { terms });
      expect(printed).toMatch(/^Rnd 1 \(A\): /m);
      expect(printed).toMatch(/^Rnd 2 in B: .*with C.*colour B/m);
      expect(strip(compile(printed).graph)).toEqual(g0);
    }
    const plain = compile('title: t\nRnd 1: mr, 6 sc in ring. (6)\n').graph;
    expect(colorRuns(plain)).toEqual([{ first: 0, last: 5 }]);
    expect(stableJson(plain)).not.toMatch(/"color"/);
  });

  it('validator checks keys against the palette', () => {
    const p = compile(`${HEAD}Rnd 1 (B): mr, 6 sc in ring. (6)\n`);
    p.graph.nodes[0].color = 'Z';
    expect(validatePattern(p).map((i) => i.code)).toContain('G_COLOR');
  });
});

describe('legacy colour comments → colour changes', () => {
  it('upgrades the studio comments and gives the same graph colours as the round plan', () => {
    const legacy = `${HEAD}# Rnds 1-2: colour A (Oatmeal)\nRnd 1: mr, ch 1, 8 sc in ring, join. (8)\nRnd 2: ch 1, sc in each st around, join. (8)\n# Rnd 3: colour B (Sage)\nRnds 3-6: ch 1, sc in each st around, join. (8)\n# Rnds 5-6: colour C (Clay)\n`;
    const m = migrateColorComments(legacy.replace('Rnds 3-6', 'Rnds 3-6').replace('# Rnds 5-6: colour C (Clay)\n', '').replace('Rnds 3-6: ch 1, sc in each st around, join. (8)\n', '# Rnds 3-4: colour B (Sage)\nRnds 3-6: ch 1, sc in each st around, join. (8)\n').replace('# Rnd 3: colour B (Sage)\n', ''));
    expect(m.migrated).toBe(2);
    const g = compile(m.text).graph;
    expect(roundColors(g)).toEqual(['A', 'A', 'B', 'B', 'B', 'B']);
    expect(m.text).not.toMatch(/^#/m);
    // a colour that starts inside a range splits it
    const split = migrateColorComments(`${HEAD}Rnd 1: mr, ch 1, 8 sc in ring, join. (8)\n# Rnds 3-4: colour C (Clay)\nRnds 2-4: ch 1, sc in each st around, join. (8)\n`);
    expect(split.text).toMatch(/^Rnd 2: ch 1/m);
    expect(split.text).toMatch(/^Rnds 3-4 \(C\): /m);
    expect(roundColors(compile(split.text).graph)).toEqual([undefined, undefined, 'C', 'C']);
    // the legacy text still compiles (comments are comments) to the uncoloured graph
    expect(compile(legacy).graph.nodes.some((n) => n.color)).toBe(false);
  });
});

describe('M9: turning chains and counted places (3.3, 3.4)', () => {
  const ring = 'Rnd 1: mr, ch 3 (counts as dc), ch 1, dc in ring, ch 3, dc in ring, ch 1, dc in ring, ch 3, join. (4)\n';
  it('a ch written after "ch 3 (counts as dc)" is an ordinary chain space, as in "ch 4 (counts as dc, ch 1)"', () => {
    const a = compile(`title: t\nRnd 1: mr, 8 sc in ring, join. (8)\nRnd 2: ch 3 (counts as dc), ch 1, dc in same st, ch 1, *(dc, ch 1, dc) in next st, ch 1* x7, join.\n`);
    const b = compile(`title: t\nRnd 1: mr, 8 sc in ring, join. (8)\nRnd 2: ch 4 (counts as dc, ch 1), dc in same st, ch 1, *(dc, ch 1, dc) in next st, ch 1* x7, join.\n`);
    expect(strip(a.graph)).toEqual(strip(b.graph));
    const R = a.graph.rounds[1];
    expect(a.graph.nodes[R.first + 3]).toMatchObject({ type: 'ch' });
    expect(a.graph.nodes[R.first + 3].role).toBeUndefined();
    expect(a.graph.spaces.filter((s) => s.round === 1).length).toBe(16);
  });
  it('"in each of next 2 ch-1 sps" takes the next two ch-1 sps in order, passing only spaces of other lengths', () => {
    const one = compile(`title: t\n${ring}Rnd 2: sc in next ch-1 sp, sc in next ch-1 sp, sk next ch-3 sp, join.\n`);
    const two = compile(`title: t\n${ring}Rnd 2: sc in each of next 2 ch-1 sps, sk next ch-3 sp, join.\n`);
    expect(strip(one.graph)).toEqual(strip(two.graph));
    const into = two.graph.nodes.filter((n) => n.round === 1 && n.type === 'sc').map((n) => n.into[0]);
    expect(into).toEqual([{ space: 1 }, { space: 3 }]);
    // a ch-1 sp passed over by a ch-3 sp search is not taken again
    const r = compilePattern(`title: t\n${ring}Rnd 2: sc in next ch-3 sp, sc in each of next 2 ch-1 sps, join.\n`);
    expect(r.diagnostics.find((d) => d.code === 'E_SPACE_LENGTH')).toBeTruthy();
  });
});

describe('generated patterns', () => {
  it('fixtures have no colours (golden graphs unchanged)', () => {
    const fx = new URL('../../../../spec/fixtures/', import.meta.url);
    for (const f of ['flat_sc_circle', 'simple_doily', 'chain_space_motif']) {
      const p = compile(readFileSync(new URL(`${f}.cro`, fx), 'utf8'));
      expect(p.graph.nodes.some((n) => n.color)).toBe(false);
      expect(p.graph.shape).toBeUndefined();
    }
  });
});

import { compilePattern as compileForSide } from './index';
describe('side markers on round labels', () => {
  it('reads (RS) / (WS) as side markers, not colours', () => {
    const text = 'Foundation: ch 5.\nRow 1 (RS): sc in 2nd ch from hook, sc in each ch across. (4)\nRow 2 (WS): ch 1, sc in each st across. (4)\n';
    const r = compileForSide(text);
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(r.pattern!.graph.nodes.some((n) => (n as { color?: string }).color)).toBe(false);
  });
});


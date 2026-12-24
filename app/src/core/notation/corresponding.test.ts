/** `corresponding … of Rnd N of <piece>` (notation.md 3.13): two pieces held back to back, joined as the second is worked. */
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from './index';
import type { Pattern } from '../graph/types';

const HEAD = 'title: T\nterms: US\nyarn: thread-10\nhook: 1.5mm\nparams: thread-10_1.5mm\nsource: test\nlicense: CC0-1.0\nnotation: 2\n';
/** a cup of `n` ch-7 loops, and a second piece whose Rnd 3 is `last` */
const two = (last: string, n = 8, terms = 'US', first = `Rnd 3: sl st in next ch-3 sp, ch 1, sc in same sp, ch 7, *sc in next ch-3 sp, ch 7* x${n - 1}, join, fasten off.`) => {
  const base = `Rnd 1: mr, ch 1, ${n} sc in ring, join.\nRnd 2: ch 1, sc in same st, ch 3, *sc in next st, ch 3* x${n - 1}, join.\n`;
  return `${HEAD.replace('terms: US', `terms: ${terms}`)}piece First half:\n${base}${first}\npiece Second half:\n${base}Rnd 3: ${last}\nmake First half: First half.\nmake Second half: Second half.\n`;
};
const joined = (place: string, n = 8) => two(`sl st in next ch-3 sp, ch 1, sc in same sp, ch 3, ${place}, ch 3, *sc in next ch-3 sp, ch 3, ${place}, ch 3* x${n - 1}, join, fasten off.`, n);

const compiled = (text: string): Pattern => {
  const c = compilePattern(text);
  expect(c.diagnostics.map((d) => `${d.code} ${d.message}`)).toEqual([]);
  return c.pattern!;
};
const errors = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity === 'error').map((d) => `${d.code} ${d.message}`);
/** Where the second piece works into the first: for each such stitch, the place's number in the first piece's round (spaces and stitches counted apart). */
function met(p: Pattern): string[] {
  const g = p.graph, [A, B] = g.pieces!, r = A.lastRound;
  const sps = g.spaces.filter((s) => s.round === r && s.kind === 'chsp').map((s) => s.id);
  const sts = g.nodes.filter((n) => n.round === r && n.type === 'sc').map((n) => n.id), pics = g.nodes.filter((n) => n.round === r && n.type === 'picot').map((n) => n.id);
  return g.nodes.slice(B.firstNode, B.lastNode + 1).flatMap((n) => n.into).flatMap((a) => ('space' in a ? (sps.includes(a.space) ? [`sp ${sps.indexOf(a.space) + 1}`] : [])
    : sts.includes(a.node) ? [`sc ${sts.indexOf(a.node) + 1}`] : pics.includes(a.node) ? [`picot ${pics.indexOf(a.node) + 1}`] : []));
}
const OF = 'of Rnd 3 of First half';

describe('corresponding … of Rnd N of a piece', () => {
  it('takes the first such place, then goes back round the other piece', () => {
    expect(met(compiled(joined(`sl st in corresponding ch-7 sp ${OF}`)))).toEqual([1, 8, 7, 6, 5, 4, 3, 2].map((k) => `sp ${k}`));
    // `next` goes forwards, as it always did
    expect(met(compiled(joined(`sl st in next ch-7 sp ${OF}`)))).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((k) => `sp ${k}`));
  });

  it('the first use says where the count starts, whatever the place is', () => {
    // the round is sc 1, loop 1, sc 2, loop 2 …: going back from loop 1 comes sc 1, then loop 8
    const t = two(`sl st in next ch-3 sp, ch 1, sc in same sp, *ch 3, sl st in corresponding ch-7 sp ${OF}, ch 3, sl st in corresponding sc ${OF}, sc in next ch-3 sp* x3, ch 3, sk next 4 ch-3 sps, join.`);
    expect(met(compiled(t))).toEqual(['sp 1', 'sc 1', 'sp 8', 'sc 8', 'sp 7', 'sc 7']);
    const s = t.replace('ch 3, sl st in corresponding ch-7 sp of Rnd 3 of First half, ch 3, sl st in corresponding sc', 'ch 3, sl st in corresponding st of Rnd 3 of First half, ch 3, sl st in corresponding ch-7 sp');
    expect(met(compiled(s))).toEqual(['sc 1', 'sp 8', 'sc 8', 'sp 7', 'sc 7', 'sp 6']);
  });

  it('has a cursor of its own beside `next … of Rnd N`', () => {
    const t = two(`sl st in next ch-3 sp, ch 1, sc in same sp, *ch 3, sl st in corresponding ch-7 sp ${OF}, ch 3, sl st in next ch-7 sp ${OF}, sc in next ch-3 sp* x3, ch 3, sk next 4 ch-3 sps, join.`);
    expect(met(compiled(t))).toEqual([1, 1, 8, 2, 7, 3].map((k) => `sp ${k}`));
  });

  it('works in picots, in `around` repeats, over chains and after a skip', () => {
    const picots = 'Rnd 3: sl st in next ch-3 sp, ch 1, sc in same sp, ch 2, picot, ch 2, *sc in next ch-3 sp, ch 2, picot, ch 2* x7, join, fasten off.';
    const p = two(`sl st in next ch-3 sp, ch 1, sc in same sp, ch 3, sl st in corresponding picot ${OF}, ch 3, *sc in next ch-3 sp, ch 3, sl st in corresponding picot ${OF}, ch 3* around, join.`, 8, 'US', picots);
    expect(met(compiled(p))).toEqual([1, 8, 7, 6, 5, 4, 3, 2].map((k) => `picot ${k}`));
    const every = two(`sl st in next ch-3 sp, ch 1, sc in same sp, ch 3, sl st in corresponding ch-7 sp ${OF}, ch 3, *sc in next ch-3 sp, ch 7, sk corresponding ch-7 sp ${OF}, sc in next ch-3 sp, ch 3, sl st in corresponding ch-7 sp ${OF}, ch 3* x3, sc in next ch-3 sp, ch 7, join.`);
    expect(met(compiled(every))).toEqual([1, 7, 5, 3].map((k) => `sp ${k}`));
    const over = compiled(joined(`sl st working over corresponding ch-7 sp ${OF}`));
    expect(met(over)).toEqual([1, 8, 7, 6, 5, 4, 3, 2].map((k) => `sp ${k}`));
    // a skip before the first stitch only says where to begin: what it passes comes last
    const round = two(`sk 2 corresponding ch-7 sps ${OF}, sl st in next ch-3 sp, ch 1, sc in same sp, ch 3, sl st in corresponding ch-7 sp ${OF}, ch 3, *sc in next ch-3 sp, ch 3, sl st in corresponding ch-7 sp ${OF}, ch 3* x7, join.`);
    expect(met(compiled(round))).toEqual([7, 6, 5, 4, 3, 2, 1, 8].map((k) => `sp ${k}`));
    // later ones are passed for good
    expect(errors(every.replace('sc in next ch-3 sp, ch 7, join', `sc in next ch-3 sp, *sl st in corresponding ch-7 sp ${OF}, ch 1* x2, ch 5, join`)).join()).toMatch(/^E_NO_SPACE .*has none left/);
    const skip = two(`sk corresponding ch-7 sp ${OF}, sl st in next ch-3 sp, ch 1, sc in same sp, ch 3, sl st in corresponding ch-7 sp ${OF}, ch 3, *sc in next ch-3 sp, ch 3* x7, join.`);
    expect(met(compiled(skip))).toEqual(['sp 8']);
    expect(met(compiled(skip.replace('sk corresponding ch-7 sp', 'sk 3 corresponding ch-7 sps')))).toEqual(['sp 6']);
  });

  it('records a stitch worked into the other piece, exactly as `next` does', () => {
    const a = compiled(joined(`sl st in corresponding ch-7 sp ${OF}`)).graph, b = compiled(joined(`sl st in next ch-7 sp ${OF}`)).graph;
    expect(a.pieces![1].worksInto).toEqual([{ piece: 0, round: 2 }]);
    const bare = (g: typeof a) => g.nodes.map(({ src: _, into, ...n }) => ({ ...n, legs: into.length }));
    expect(bare(a)).toEqual(bare(b));
  });

  it('runs out after one time round', () => {
    const more = two(`sl st in next ch-3 sp, ch 1, sc in same sp, ch 3, *sl st in corresponding ch-7 sp ${OF}, ch 1* x9, *sc in next ch-3 sp, ch 3* x7, join.`);
    expect(errors(more)).toEqual([expect.stringMatching(/^E_NO_SPACE .*needs a ch-7 sp to work into but Rnd 3 of First half has none left/)]);
    expect(errors(joined(`sl st in corresponding ch-5 sp ${OF}`))[0]).toMatch(/^E_SPACE_LENGTH|^E_NO_SPACE/);
  });

  it('says what is missing', () => {
    for (const place of ['corresponding ch-7 sp', 'corresponding ch-7 sp of Rnd 2', 'corresponding ch-7 sp 2 rnds below', 'corresponding sp of it', 'corresponding sp of First half']) {
      expect(errors(joined(`sl st in ${place}`)).join('\n'), place).toMatch(/^E_SYNTAX .*it needs the round and the piece/);
    }
    expect(errors(joined('sk corresponding ch-7 sp of Rnd 2')).join('\n')).toMatch(/^E_SYNTAX .*it needs the round and the piece/);
    for (const place of ['corresponding', 'corresponding 2 sts', 'corresponding ch', 'corresponding corner', 'corresponding sl st']) {
      expect(errors(joined(`sl st in ${place} ${OF}`)).join('\n'), place).toMatch(/^E_SYNTAX .*after "corresponding"/);
    }
    expect(errors(joined('sl st in corresponding st of Rnd 3 of Third half')).join('\n')).toMatch(/^E_UNKNOWN_PIECE/);
    const rows = `${HEAD}piece Front:\nFoundation: ch 10.\nRow 1: sc in 2nd ch from hook, sc in each ch across.\npiece Back:\nRnd 1: mr, ch 1, 9 sc in ring, join.\nRnd 2: *sl st in corresponding st of Row 1 of Front, sc in next st* x3.\nmake Front: Front.\nmake Back: Back.\n`;
    expect(errors(rows).join('\n')).toMatch(/^E_SYNTAX .*only a round goes all the way round/);
  });

  it('a mistake in the first piece is reported once, and the second piece does not stop the compiler', () => {
    for (const word of ['corresponding', 'next']) {
      const t = joined(`sl st in ${word} ch-7 sp ${OF}`).replace('ch 7, *sc in next ch-3 sp', 'ch 7, *sc in next ch-4 sp');
      expect(errors(t), word).toEqual([expect.stringMatching(/^E_SPACE_LENGTH First half, Rnd 3/)]);
    }
  });

  it('prints back as written, in both sets of terms', () => {
    const us = joined(`sl st in corresponding ch-7 sp ${OF}`), out = print(parse(us).ast);
    expect(out).toContain('sl st in corresponding ch-7 sp of Rnd 3 of First half');
    const uk = print(parse(us).ast, { terms: 'UK' });
    expect(uk).toContain('ss in corresponding ch-7 sp of Rnd 3 of First half');
    const bare = (t: string) => compiled(t).graph.nodes.map(({ src: _, ...n }) => n);
    expect(bare(out)).toEqual(bare(us));
    expect(bare(uk)).toEqual(bare(us));
    const sk = two(`sk corresponding dc ${OF}, sl st in next ch-3 sp, join.`);
    expect(print(parse(sk).ast)).toContain('sk corresponding dc of Rnd 3 of First half');
    expect(print(parse(sk).ast, { terms: 'UK' })).toContain('miss corresponding tr of Rnd 3 of First half');
    expect(print(parse(sk.replace('sk corresponding dc', 'sk 2 corresponding ch-7 sps')).ast)).toContain('sk 2 corresponding ch-7 sps of Rnd 3 of First half');
  });
});

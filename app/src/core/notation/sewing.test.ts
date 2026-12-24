/** Sewing lines (spec/project.md 3.y): what they mean, how they are written back, and what is said when one is wrong. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { animal, planAnimal } from '../animal';
import { stripSrc } from '../graph';
import { compilePattern, parse, print, rewrite, sewingText } from '.';
import type { DetailAst, HoldAst, SewAst } from './ast';

const PIECES = `title: T
colors: A Honey #d59a58; K Black #2a2624
notation: 2

piece Ball:
Rnd 1 (A): mr, 6 sc in ring. (6)
Rnd 2: inc x6. (12)
Rnd 3: *sc, inc* x6. (18)
Rnds 4-9: sc in each st around. (18)

make Body: Ball.
make Left ear: Ball.
`;
const lines = (text: string) => { const p = parse(PIECES + text); return { errors: p.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message), secs: p.ast.project!.sections.filter((s): s is SewAst | HoldAst | DetailAst => s.kind === 'sew' || s.kind === 'hold' || s.kind === 'detail') }; };
const one = (text: string) => { const r = lines(text); expect(r.errors, text).toEqual([]); expect(r.secs, text).toHaveLength(1); return r.secs[0]; };

/** Every form, as it is written back. */
const FORMS = [
  'sew Left ear to Body: over Rnds 5-9, centred on st 12 of Rnd 7.',
  'sew Left ear to Body: over Rnd 5, centred between sts 12 and 13 of Rnd 5, pointing down and forwards, st 3 of Rnd 2 at the top.',
  'sew Left ear to Body: flat, from st 1 of Rnd 4 to st 6 of Rnd 7, cupped, pointing up.',
  'sew Left ear to Body: edge shut, from st 1 of Rnd 4 to st 6 of Rnd 4, pointing out and backwards.',
  'sew Left ear to Body: edge to edge, between sts 18 and 1 of Rnd 5 at the front.',
  'sew Left ear to Body: all round Rnd 8.',
  'sew Left ear to Body: laid flat, centred on st 9 of Rnd 6.',
  'hold Body: Rnd 1 at the bottom.',
  'hold Body: Rnd 1 at the front, st 9 of Rnd 6 at the top.',
  'eyes on Body: 9 mm, between Rnds 5 and 6, either side of sts 4-9.',
  'eyes on Body: 8.5 mm, stitched in K, between Rnds 5 and 6, either side of sts 4.',
  'eye on Left ear: 9 mm, in the ring.',
  'eyes on Body: 9 mm, at st 4 of Rnd 5 and st 9 of Rnd 5.',
  'nose on Body: in K, filled, from st 1 of Rnd 5 to st 4 of Rnd 5 to st 2 of Rnd 6.',
  'whiskers on Body: in K, from st 1 of Rnd 5 to st 4 of Rnd 5 and from between sts 9 and 10 of Rnd 5 to st 12 of Rnd 5.',
];

describe('sewing lines', () => {
  it('are written back as they stand, in US and in UK terms', () => {
    for (const f of FORMS) expect(sewingText(one(f))).toBe(f);
    const text = PIECES + FORMS.join('\n'), ast = parse(text).ast;
    for (const terms of ['US', 'UK'] as const) {
      const out = print(ast, { terms });
      for (const f of FORMS) expect(out).toContain(`${f}\n`);
      const again = parse(out).ast.project!.sections.length;
      expect(again).toBe(ast.project!.sections.length);
    }
  });

  it('say what they say', () => {
    expect(one(FORMS[0])).toMatchObject({ how: 'open', piece: { name: 'Left ear' }, to: { name: 'Body' }, over: [5, 9], at: { round: 7, st: 12 } });
    expect(one(FORMS[1])).toMatchObject({ over: [5, 5], at: { st: 12.5 }, ways: ['down', 'forwards'], turn: { spot: { round: 2, st: 3 }, side: 'top' } });
    expect(one(FORMS[2])).toMatchObject({ how: 'flat', from: { round: 4, st: 1 }, until: { round: 7, st: 6 }, cupped: true, ways: ['up'] });
    // the gap where the round begins lies after its last stitch
    expect(one(FORMS[4])).toMatchObject({ how: 'round', turn: { spot: { round: 5, st: 18.5 } } });
    expect(one(FORMS[9])).toMatchObject({ look: 'eye', mm: 9, lines: [[{ round: 5, st: 3.5 }], [{ round: 5, st: 9.5 }]] });
    expect(one(FORMS[11])).toMatchObject({ what: 'eye', lines: [['ring']] });
  });

  it('are read however a person writes them', () => {
    const want = sewingText(one(FORMS[0]));
    for (const t of ['SEW Left ear to Body: over rounds 5 - 9, centered on stitch 12 of round 7', 'sew Left  ear  to Body : over Rnds 5–9 , centred on the st 12 of Rnd 7 .', 'sew Left ear to Body: over Rnds 9-5,\n  centred on st 12 of Rnd 7.']) expect(sewingText(one(t)).replace('the ', ''), t).toBe(want);
    expect(sewingText(one('hold Body: Rnd 1 at bottom, st 9 of Rnd 6 at front'))).toBe('hold Body: Rnd 1 at the bottom, st 9 of Rnd 6 at the front.');
    expect(sewingText(one('sew Left ear to Body: flat, from st 1 of Rnd 4 to st 6 of Rnd 7, pointing forward and forwards'))).toContain('pointing forwards.');
  });

  it('say what was expected, with an example, when they are wrong', () => {
    const wrong: [string, RegExp][] = [
      ['sew Left ear to Body: at the top.', /expected "over Rnds N-M, centred on …".*found "at"/],
      ['sew Left ear to Body: over Rnds 5-9.', /expected "centred on st N of Rnd M"/],
      ['sew Left ear to Body: flat, from st 1 of Rnd 4.', /expected "to st N of Rnd M"/],
      ['sew Left ear to Body: over Rnds 5-9, centred between sts 12 and 15 of Rnd 7.', /expected a stitch next to 12 but found "15"/],
      ['sew Left ear to Body: over Rnds 5-9, centred on st 12 of Rnd 7, cupped.', /found "cupped"/],
      ['sew Left ear to Body: over Rnds 5-9, centred on st 12 of Rnd 7, pointing left.', /expected "up", "down"/],
      ['hold Body: Rnd 2 at the bottom.', /expected "Rnd 1"/],
      ['eyes on Body: large.', /expected the size of the eyes in mm/],
      ['eyes on Body: 9 mm, between Rnds 5 and 7, either side of sts 4-9.', /expected Rnd 6, the round after 5/],
      ['nose on Body: in K, filled, from st 1 of Rnd 5 to st 4 of Rnd 5.', /at least three corners/],
      ['nose on Body: in Q, from st 1 of Rnd 5 to st 4 of Rnd 5.', /unknown colour "Q"/],
    ];
    for (const [t, m] of wrong) { const e = lines(t).errors; expect(e, t).toHaveLength(1); expect(e[0], t).toMatch(m); }
  });

  it('leave a header, a comment and a round alone', () => {
    // `sew:` and `eyes:` were unknown headers before, and still are
    for (const h of ['sew: Left ear to Body.', 'eyes: 9 mm']) expect(compilePattern(`${h}\n${PIECES}`).diagnostics.map((d) => d.code)).toContain('W_UNKNOWN_HEADER');
    expect(compilePattern(`${PIECES}# sew Left ear to Body: over Rnds 5-9.`).pattern!.graph.sewing).toBeUndefined();
  });
});

describe('the notation guide', () => {
  it('its example of a stuffed animal compiles without a word, and every line it quotes is read', () => {
    const tsx = readFileSync(resolve(__dirname, '../../features/about/NotationGuide.tsx'), 'utf8'), section = tsx.slice(tsx.indexOf('<h2 id="sewing">'), tsx.indexOf('<h2 id="lace">')), example = /<pre>\{`([\s\S]*?)`\}<\/pre>/.exec(section)![1], c = compilePattern(example);
    expect(c.diagnostics).toEqual([]); expect(c.pattern!.graph.sewing!.parts).toHaveLength(3);
    const quoted = [...section.matchAll(/<code>((?:sew|hold|eyes|mouth) [^<]*)<\/code>/g)].map((m) => m[1].replace(/&[lr]squo;/g, '’')); expect(quoted.length).toBeGreaterThanOrEqual(7);
    for (const q of quoted) expect(compilePattern(`${example}\n${q}`).diagnostics.filter((d) => d.severity === 'error' && !/already|twice|no piece|There is no|does not exist|itself sewn|sewn on/i.test(d.message)).map((d) => `${q}: ${d.message}`)).toEqual([]);
  });
});

describe('an animal switched between US and UK terms', () => {
  it('keeps every note above the line it speaks of, sewing lines included, and comes back word for word', () => {
    for (const s of ['bear', 'sheep'] as const) {
      const us = planAnimal(animal(s)).text, uk = rewrite(us, { terms: 'UK' }), notes = (t: string) => t.split('\n').filter((l) => l.startsWith('#'));
      expect(notes(uk)).toEqual(notes(us));
      // (a sewing line names no stitch, so it reads the same; the note before it is the one that stood there)
      const under = (t: string) => { const L = t.split('\n'); return L.flatMap((l, k) => (/^(sew|hold|eyes?|nose|mouth) /.test(l) ? [[L[k - 1], l]] : [])); };
      expect(under(uk).length).toBeGreaterThan(8);
      expect(under(uk)).toEqual(under(us));
      expect(uk).toContain('terms: UK'); expect(uk).toMatch(/Rnd 3: \*dc, inc\* x6\. \(18\)/);
      const back = rewrite(uk, { terms: 'US' });
      expect(rewrite(back, { terms: 'UK' })).toBe(uk);
      expect(stripSrc(compilePattern(back).pattern!).graph).toEqual(stripSrc(compilePattern(us).pattern!).graph);
      expect(stripSrc(compilePattern(uk).pattern!).graph.sewing).toEqual(stripSrc(compilePattern(us).pattern!).graph.sewing);
      // one block: no empty line between a sewing line and the next note
      const L = uk.split('\n'), first = L.findIndex((l) => l.startsWith('hold ')); expect(L.slice(first).filter((l) => l === '').length).toBeLessThanOrEqual(1);
    }
  });
});

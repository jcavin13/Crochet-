// The editor's "Written in" switch (US/UK) on every pattern of the project: the same stitches, and every note where it was.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BALL_STYLES, BALLOON_WARNING, planBall } from '@/core/ball';
import { compilePattern, parse, print } from '@/core/notation';
import { stripComment } from '@/core/notation/lexer';
import { stripSrc, type Terms } from '@/core/graph';
import { convertNotationTerms } from './convertTerms';

const FILES = import.meta.glob<string>(['../../../../data/**/*.cro', '../../../../spec/**/*.cro'], { query: '?raw', import: 'default', eager: true });
const convert = (t: string, terms: Terms) => { const r = convertNotationTerms(t, terms); if (!r.ok) throw new Error(r.reason); return r.text; };
/** Every comment, word for word, with the number of rounds and pieces begun before it, and whether it stands at the end of a line. */
const notesOf = (t: string): string[] => {
  const a = parse(t).ast, begun = [...a.rounds, ...(a.project?.sections ?? []).flatMap((s) => [s, ...('rounds' in s ? s.rounds : [])])].map((x) => x.span.line);
  return t.split(/\r?\n/).flatMap((l, k) => { const code = stripComment(l); return code.length < l.length ? [`${begun.filter((n) => n <= k + 1).length}${code.trim() ? ' end of line' : ''}: ${l.slice(code.trimEnd().length)}`] : []; });
};
const graphOf = (t: string) => { const p = compilePattern(t).pattern; return p ? JSON.stringify(stripSrc(p).graph) : null; };

describe('US/UK in the editor', () => {
  const names = Object.keys(FILES).sort(), third = Math.ceil(names.length / 3);
  for (const part of [0, 1, 2]) it(`library, fixtures and presets, part ${part + 1} of 3: there and back`, () => {
    let notes = 0;
    for (const f of names.slice(part * third, (part + 1) * third)) {
      const text = FILES[f], own: Terms = /^terms:\s*UK\b/im.test(text) ? 'UK' : 'US', other: Terms = own === 'US' ? 'UK' : 'US', there = convert(text, other), back = convert(there, own), had = notesOf(text);
      expect(notesOf(there), f).toEqual(had); expect(notesOf(back), f).toEqual(had);
      const g = graphOf(text); expect(g, f).not.toBeNull(); expect(graphOf(there) === g, `${f}: the same stitches in ${other} terms`).toBe(true); expect(graphOf(back) === g, `${f}: the same stitches again in ${own} terms`).toBe(true);
      if (!had.length) expect(there, f).toBe(print(parse(text).ast, { terms: other }));
      notes += had.length;
    }
    expect(names.length).toBeGreaterThan(450); expect(notes).toBeGreaterThan(40);
  });
  it('a lace ball keeps its starching steps and the balloon warning, in both directions', () => {
    for (const id of ['mistletoe', 'one-thread']) {
      const text = planBall(BALL_STYLES.find((s) => s.id === id)!.design).text, there = convert(text, 'UK'), back = convert(there, 'US');
      for (const t of [there, back]) { expect(t, id).toContain(`# ${BALLOON_WARNING}`); expect(t, id).toContain('# Stiffening: 1. Wet the lace'); expect(notesOf(t), id).toEqual(notesOf(text)); }
      expect(there.trimEnd().endsWith(BALLOON_WARNING), id).toBe(true); expect(there).toContain('terms: UK');
    }
  });
  it('refuses a text with an error, and says where', () => {
    expect(convertNotationTerms('# note\nRnd 1: 6 zz in ring.', 'UK')).toMatchObject({ ok: false, reason: expect.stringMatching(/Can't switch to UK terms while the notation has an error \(line 2: /) });
  });
  it('says nothing any more of comments that were removed', () => {
    expect(readFileSync(fileURLToPath(new URL('index.tsx', import.meta.url)), 'utf8')).not.toMatch(/comments? .*removed/i);
  });
});

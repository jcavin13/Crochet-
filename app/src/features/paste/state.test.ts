import { describe, expect, it } from 'vitest';
import { readPattern } from '@/core/paste';
import { compilePattern } from '@/core/notation';
import { PASTE_EXAMPLES } from './examples';
import { checked, cleanState, countWords, EMPTY, keepAnswers, ledger, placeWords, readLines, settled, summary } from './state';

describe('the paste page: words and rows', () => {
  it('the three examples are read completely, and one of them asks', () => {
    for (const e of PASTE_EXAMPLES) {
      const r = readPattern(e.text), s = summary(r);
      expect(r.ok, e.id).toBe(true);
      expect(s.read, e.id).toMatch(/^All \d+ (?:rounds|rows) read$/);
      expect(s.open, e.id).toBe(e.id === 'scarf' ? 1 : 0);
      expect(compilePattern(r.text).pattern, e.id).toBeTruthy();
    }
  });
  it('every line of the original is in the table once, and says something', () => {
    for (const e of PASTE_EXAMPLES) {
      const r = readPattern(e.text), rows = ledger(r), n = e.text.split('\n');
      expect(rows.flatMap((x) => x.lines.map((l) => l.line))).toEqual(n.map((_, i) => i + 1).filter((i) => n[i - 1].trim()));
      for (const x of rows) expect(x.status === 'read' ? x.to.length > 0 || x.why : x.why, `${e.id}: ${x.lines[0].text}`).toBeTruthy();
    }
  });
  it('how far the pattern confirms the reading', () => {
    const R = 'Rnd 1: 6 sc in MR (6)\nRnd 2: inc around (12)\n';
    expect(checked(readPattern(R))).toMatchObject({ kind: 'all', lead: 'The pattern gives the same number for both rounds.', text: '' });
    expect(checked(readPattern(`${R}Rnd 3: sc around`))).toMatchObject({ kind: 'some', lead: '1 round has no number to check against.' });
    expect(checked(readPattern(`${R}Rnd 3: sc around (14)`))).toMatchObject({ kind: 'all', text: 'In 1 round the pattern gives another number than its stitches make; that is marked below. A slip in the pattern or in the reading: look there first.' });
    expect(checked(readPattern(R.replace(/ \(\d+\)/g, '')))).toMatchObject({ kind: 'none', lead: 'This pattern gives no stitch counts.' });
    expect(checked(readPattern('Dear all, it rains today.'))).toBeUndefined();
  });
  it('what was taken without a question is told once for all its rounds, with the reason', () => {
    const r = readPattern('Rnd 1: 6 sc in MR\nRnd 2: inc around\nRnd 3: sc 1, inc around\nRnd 4: sc 2, inc around\nRnd 5: sc 3, inc around');
    expect(settled(r)).toEqual([{ by: 'reason', ask: 'What is repeated here?', taken: 'The whole list, not only its last stitch.', why: 'It comes out even and goes on as the rounds before did.', lines: [3, 4, 5] }]);
    const n = readPattern('Rnd 1: 6 sc in MR (6)\nRnd 2: inc around (12)\nRnd 3: sc 1, inc around (18)');
    expect(settled(n)).toMatchObject([{ by: 'number', lines: [3] }]);
  });
  it('a round that runs on in the next line is shown once', () => {
    const r = readPattern('No. 2.--Make a chain of 7 stitches, and unite it. Round 1: *, 7 chain, 1\ndouble crochet into the circle, repeat from * twice more.\n\nRound 2: 12 long into the 7 chain, repeat.');
    expect(r.read).toBe(2);
    const rows = ledger(r);
    expect(rows).toHaveLength(2);
    expect(rows[0].lines).toHaveLength(2);
  });
  it('says how much was read', () => {
    const r = readPattern('Rnd 1: 6 sc in magic ring (6)\nRnd 2: inc around (12)\nRnd 3: do the wibble in every st\n');
    expect(summary(r).read).toBe('2 of 3 rounds read');
    expect(summary(readPattern('Dear diary, it rains.')).read).toBe('No rounds found yet');
  });
  it('takes a line of the reading apart for showing', () => {
    const l = readLines('title: X\ncolors: A blue #3c6fa8; B off white\nnotation: 2\n\nRnd 1 (B): mr, 6 sc in ring. (6)\nRnds 2-4: sc in each st around. (6 sc, 2 ch-1 sps) Fasten off.\n# sew\nmake 2 Arm: Arm.\n');
    expect(l.get(5)).toMatchObject({ kind: 'round', label: 'Rnd 1 in off white', text: 'mr, 6 sc in ring.', count: '6' });
    expect(l.get(6)).toMatchObject({ label: 'Rnds 2-4', text: 'sc in each st around. Fasten off.', count: '6 sc, 2 ch-1 sps' });
    expect(l.get(7)).toMatchObject({ kind: 'note', text: 'sew' });
    expect(l.get(8)).toMatchObject({ kind: 'make', text: 'make 2' });
    expect([countWords('1'), countWords('12'), countWords('6 sc, 2 ch-1 sps')]).toEqual(['1 stitch', '12 stitches', '6 sc, 2 ch-1 spaces']);
    const r = readPattern('Rnd 1: 6 sc in magic ring\nRnd 2: inc around\n\nHello there.\n\nRnd 3: sc around');
    expect(placeWords(r, [6, 1, 1])).toBe('Rnd 1 and Rnd 3');
    expect(placeWords(r, [4])).toBe('line 4');
  });
  it('whatever was stored, the page opens; answers about places go when the words change', () => {
    for (const x of [null, 3, 'a', {}, { text: 5, answers: [1] }, { answers: { a: 1 } }]) expect(cleanState(x)).toMatchObject(EMPTY);
    expect(cleanState({ text: 'a', answers: { terms: 'UK', x: 2 }, from: 'id' })).toEqual({ text: 'a', answers: { terms: 'UK' }, from: 'id' });
    expect(keepAnswers({ terms: 'US', 'chain:dc:3': 'no', 'repeat:4:2': 'all' })).toEqual({ terms: 'US', 'chain:dc:3': 'no' });
  });
});

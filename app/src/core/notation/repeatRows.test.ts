/** Stops short of the end and rows that repeat earlier rows (spec/notation.md 3.18). */
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from './index';

const H = 'notation: 2\n', FLAT = `${H}Foundation: ch 11.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (10)\n`;
const run = (t: string) => compilePattern(t);
const counts = (t: string) => { const c = run(t); expect(c.diagnostics.filter((d) => d.severity === 'error')).toEqual([]); return c.pattern!.graph.rounds.map((r) => r.stitchCount); };
const wrong = (t: string) => run(t).diagnostics.filter((d) => d.severity === 'error').map((d) => `${d.code} ${d.message}`);
/** What each stitch is and is worked into, without where in the text it stands. */
const made = (t: string) => run(t).pattern!.graph.nodes.map((n) => [n.type, n.round, n.into, n.color ?? null]);

/** A triangle of clusters from the middle of its long edge, `rows` rows written out one by one. */
const row = (k: number) => `Row ${k}: ch 5 (counts as tr, ch 1), *3 dc in next sp, ch 1* to next ch-2 sp, (3 dc, ch 2, 3 dc) in next ch-2 sp, *ch 1, 3 dc in next sp* to end, ch 1, tr in top of tch.`;
const TRI = `${H}Row 1: mr, ch 5 (counts as tr, ch 1), (3 dc, ch 2, 3 dc) in ring, ch 1, tr in ring. (8)\n`;

describe('a repeat that stops before a named place', () => {
  it('to next ch-2 sp: the same number of groups on either side of the spine, row after row', () => {
    expect(counts(TRI + [2, 3, 4, 5].map(row).join('\n'))).toEqual([8, 14, 20, 26, 32]);
    const g = run(TRI + [2, 3, 4, 5].map(row).join('\n')).pattern!.graph, last = g.nodes.filter((n) => n.round === 4), two = g.spaces.filter((s) => s.round === 4 && s.chains.length === 2);
    expect(two).toHaveLength(1);
    const spine = last.findIndex((n) => n.id === two[0].chains[0]);
    const dc = (x: typeof last) => x.filter((n) => n.type === 'dc').length;
    expect(dc(last.slice(0, spine))).toBe(15);
    expect(dc(last.slice(spine))).toBe(15);
  });
  it('to last N sts leaves exactly those; to last st one', () => {
    expect(counts(`${FLAT}Row 2: ch 1, sc in each st to last 2 sts, dc in next 2 sts.`)).toEqual([0, 10, 10]);
    expect(counts(`${FLAT}Row 2: ch 1, 2 sc in next st, sc in each st across to last st, 2 sc in next st. (12)`)).toEqual([0, 10, 12]);
    expect(counts(`${FLAT}Row 2: ch 1, *sc in next 2 sts* to last 4 sts, hdc in next 4 sts. (10)`)).toEqual([0, 10, 10]);
    const g = run(`${FLAT}Row 2: ch 1, sc in each st to last 3 sts, dc in next 3 sts.`).pattern!.graph;
    expect(g.nodes.filter((n) => n.round === 2 && n.type !== 'ch').map((n) => n.type).join(' ')).toBe('sc sc sc sc sc sc sc dc dc dc');
  });
  it('a stitch by name, and nothing at all when the place is next', () => {
    const two = `${FLAT}Row 2: ch 1, sc in next 4 sts, dc in next st, sc in each st to end.\n`;
    expect(counts(`${two}Row 3: ch 1, sc in each st to next dc, 3 sc in next dc, sc in each st to end. (12)`)).toEqual([0, 10, 10, 12]);
    expect(counts(`${FLAT}Row 2: ch 1, sc in each st to last 10 sts, hdc in next 10 sts. (10)`)).toEqual([0, 10, 10]);
  });
  it('says what is missing, and never works into the stop', () => {
    expect(wrong(`${FLAT}Row 2: ch 1, sc in each st to next ch-2 sp.`)).toEqual([expect.stringMatching(/^E_NO_SPACE .*"to next ch-2 sp"/)]);
    expect(wrong(`${FLAT}Row 2: ch 1, sc in each st to last 14 sts.`)).toEqual([expect.stringMatching(/^E_NO_TARGET .*only 10 left/)]);
    expect(wrong(`${FLAT}Row 2: ch 1, *sc in next 3 sts* to last 2 sts, sc in next 2 sts.`)[0]).toMatch(/^E_REPEAT_UNEVEN .*after 2 full repeats 2 stitches are left before the last 2 sts/);
  });
  it('"to end" and "to next corner" mean what they did', () => {
    expect(counts(`${FLAT}Row 2: ch 1, *sc in next 2 sts* to end. (10)`)).toEqual([0, 10, 10]);
    expect(parse('Row 2: *sc in next st* to next corner.').ast.rounds[0].items[0]).toMatchObject({ kind: 'repeat', times: { kind: 'corner' } });
  });
});

describe('rows that repeat earlier rows', () => {
  it('are the very stitches of the rows written out', () => {
    const long = TRI + Array.from({ length: 9 }, (_, k) => row(k + 2)).join('\n');
    expect(made(`${TRI}${row(2)}\nRows 3-10: repeat Row 2. (62)`)).toEqual(made(long));
    expect(made(`${TRI}${row(2)}\n${row(3)}\nRows 4-9: repeat Rows 2-3 3 times.\nRow 10: repeat Row 9.`)).toEqual(made(long));
  });
  it('go through the block in order, and may stop part way through it', () => {
    const t = `${FLAT}Row 2: ch 1, sc in each st to last st, 2 sc in next st. (11)\nRow 3: ch 2, dc in each st to end. (11)\n`;
    expect(counts(`${t}Rows 4-7: repeat Rows 2-3 twice. (13)`)).toEqual([0, 10, 11, 11, 12, 12, 13, 13]);
    const g = run(`${t}Rows 4-6: repeat Rows 2 and 3.`).pattern!.graph;
    expect([3, 4, 5, 6].map((r) => g.nodes.find((n) => n.round === r && n.type !== 'ch')!.type)).toEqual(['dc', 'sc', 'dc', 'sc']);
  });
  it('the count is the last row\'s', () => {
    expect(wrong(`${TRI}${row(2)} (14)\nRows 3-5: repeat Row 2. (32)`)).toEqual([]);
    expect(wrong(`${TRI}${row(2)} (14)\nRows 3-5: repeat Row 2. (26)`)).toEqual([expect.stringMatching(/^E_COUNT_MISMATCH Row 5: .*\(26\).*32/)]);
  });
  it('take the colour of the label, or that of the rows they repeat', () => {
    const c = `colors: A Ink #334455; B Cream #eeddcc\n${TRI.replace('Row 1:', 'Row 1 (A):')}${row(2).replace('Row 2:', 'Row 2 (B):')}\n`;
    const colours = (t: string) => { const g = run(t).pattern!.graph; let now = ''; return g.rounds.map((r) => { for (let i = r.first; i <= r.last; i++) now = g.nodes[i].color ?? now; return now; }); };
    expect(colours(`${c}Rows 3-4: repeat Row 2.`)).toEqual(['A', 'B', 'B', 'B']);
    expect(colours(`${c}Rows 3-4 (A): repeat Row 2.\nRow 5: repeat Row 4.`)).toEqual(['A', 'B', 'A', 'A', 'A']);
  });
  it('in rounds too, with words for numbers and "fasten off"', () => {
    const r = `${H}Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnd 2: ch 1, 2 sc in each st around, join. (12)\n`;
    expect(counts(`${r}Rnds 3-4: repeat Rnd 2 two times. (48) Fasten off.`)).toEqual([6, 12, 24, 48]);
    expect(run(`${r}Rnds 3-4: repeat Rnd 2. Fasten off.\nRnd 5: ch 1, sc in each st around, join.`).diagnostics.map((d) => d.code)).toContain('E_AFTER_FASTEN_OFF');
  });
  it('refuses rows that are not there, run backwards, or do not come out', () => {
    expect(wrong(`${FLAT}Row 2: repeat Row 2.`)[0]).toMatch(/only rows worked before/);
    expect(wrong(`${FLAT}Row 2: repeat Row 5.`)[0]).toMatch(/^E_ROUND_NUMBER/);
    expect(wrong(`${FLAT}Row 2: ch 1, sc in each st across.\nRows 3-4: repeat Rows 2-1.`)[0]).toMatch(/backwards/);
    expect(wrong(`${FLAT}Row 2: ch 1, sc in each st across.\nRows 3-6: repeat Rows 1-2 3 times.`)[0]).toMatch(/3 times 2 rows makes 6, but the label covers 4/);
    expect(wrong(`${FLAT}Row 2: repeat Rnd 1.`)[0]).toMatch(/rounds repeat rounds/);
    expect(wrong(`${FLAT}Row 2: ch 1, sc in each st across.\nRow 3: repeat Row 2, then sc in next st.`)[0]).toMatch(/^E_SYNTAX expected nothing more/);
  });
  it('are printed and read again as they are, in US and UK terms', () => {
    const t = `${TRI}${row(2)}\nRows 3-10: repeat Row 2. (62)\nRows 11-14: repeat Rows 9-10 2 times. (86)`;
    for (const terms of ['US', 'UK'] as const) {
      const p = print(parse(t).ast, { terms });
      expect(p).toContain('Rows 3-10: repeat Row 2. (62)');
      expect(p).toContain('Rows 11-14: repeat Rows 9-10 2 times. (86)');
      expect(p).toContain(terms === 'US' ? '*3 dc in next sp, ch 1* to next ch-2 sp' : '*3 tr in next sp, ch 1* to next ch-2 sp');
      expect(made(terms === 'US' ? p : p.includes('terms:') ? p : `terms: UK\n${p}`)).toEqual(made(t));
    }
    expect(print(parse(`${FLAT}Row 2: ch 1, sc in each st to last 2 sts, 2 sc in next st, sc in next st.`).ast)).toContain('sc in each st to last 2 sts');
  });
});

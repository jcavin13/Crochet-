// The choice under the counter: "Row" for a piece worked in rows, "Round" for one worked in the round; what is stored is the same.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { compilePattern } from '@/core/notation';
import { planShawl, STYLES } from '@/core/shawl';
import { countBy, isRow, jumpTo } from './by';
import CounterPage from './index';

vi.stubGlobal('Path2D', class { constructor(public d?: string) {} });
const root = fileURLToPath(new URL('../../../../', import.meta.url)), read = (f: string) => compilePattern(readFileSync(`${root}${f}`, 'utf8')).pattern!.graph;
const word = (g: Parameters<typeof isRow>[0], r: number) => { const o = countBy(isRow(g, r)); expect(o.map((x) => x.value)).toEqual(['stitch', 'group', 'round']); return `${o[2].label}: ${o[2].title}`; };
const ROW = 'Row: One tap per row', ROUND = 'Round: One tap per round';

describe('what one tap counts', () => {
  it('a shawl: rows, its border too', () => { const g = planShawl({ ...STYLES.find((s) => s.id === 'night-train')!, cm: 90 }).pattern.graph; expect(g.rounds.length).toBeGreaterThan(12); for (const R of g.rounds) expect(word(g, R.index), R.label).toBe(ROW); });
  it('a doily: rounds', () => { const g = read('spec/fixtures/simple_doily.cro'); for (const R of g.rounds) expect(word(g, R.index), R.label).toBe(ROUND); });
  it('a blanket in rows with a border round it: rows, and rounds once the border is reached; its foundation goes with the rows', () => {
    const g = read('data/presets/blanket/granny-stripe-baby.cro'), said = g.rounds.map((R) => word(g, R.index)), turn = said.indexOf(ROUND);
    expect(turn).toBeGreaterThan(10); expect(said.slice(0, turn).every((w) => w === ROW)).toBe(true); expect(said.slice(turn).every((w) => w === ROUND)).toBe(true); expect(g.rounds[turn].kind).toBe('round');
    for (const R of g.rounds) if (R.kind === 'foundation') expect(word(g, R.index), R.label).toBe(ROW);
  });
  it('several pieces: each has its own word', () => {
    const kind = (k: string, piece: number) => ({ kind: k, piece }), g = { rounds: [kind('round', 0), kind('foundation', 1), kind('row', 1), kind('foundation', 2), kind('round', 2)] } as unknown as Parameters<typeof isRow>[0];
    expect(g.rounds.map((_, r) => isRow(g, r))).toEqual([false, true, true, false, false]);
  });
  it('the list of the whole pattern: rows, rounds, or both', () => {
    expect(jumpTo(read('spec/fixtures/simple_doily.cro'))).toBe('Jump to round'); expect(jumpTo(read('data/presets/blanket/granny-stripe-baby.cro'))).toBe('Jump to row or round');
    expect(jumpTo(planShawl({ ...STYLES.find((s) => s.id === 'night-train')!, cm: 90 }).pattern.graph)).toBe('Jump to row');
  });
  it('on the page', () => {
    const page = (id: string) => renderToStaticMarkup(<MemoryRouter initialEntries={[`/counter/${encodeURIComponent(id)}`]}><Routes><Route path="/counter/:id?" element={<CounterPage />} /></Routes></MemoryRouter>);
    const rows = page('corpus:vintage-kerzman-shell-stitch'), rounds = page('fixture:simple_doily');
    expect(rows).toContain('title="One tap per row"'); expect(rows).not.toContain('One tap per round'); expect(rounds).toContain('title="One tap per round"'); expect(rounds).not.toContain('One tap per row');
  });
});

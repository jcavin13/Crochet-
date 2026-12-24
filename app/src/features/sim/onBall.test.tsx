// The words and the wiring of the "On a ball" view.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Graph } from '@/core/graph';
import { compilePattern } from '@/core/notation';
import { paramsFor, simConfig } from '@/core/params';
import type { BallReport } from '@/core/sim';
import { createDriver } from './driver';
import { modeText, pieceKind } from './explain';
import { BallCard, ballNotes, ballOptions, balloonSize, noBallText, NotABall, roundNames } from './onBall';
import type { SimFrame } from './protocol';

const rounds = (n: number) => Array.from({ length: n }, (_, round) => ({ round, from: (180 * (round + 1)) / (n + 1), stretch: 0.02, share: 1 / n }));
const R: BallReport = { diameter: 77.4, from: 75.8, to: 81.9, thread: 0.8, kind: 'halves', pull: { net: 0.02, rounds: rounds(10), worst: { stretch: 0.08, node: 3 } }, narrow: [], full: [], insideOut: false, solves: 6, iterations: 900 };
const G = { rounds: Array.from({ length: 10 }, (_, k) => ({ label: `Rnd ${k + 1}` })) } as unknown as Graph;
/** the same ten rounds as two halves of five */
const H = { rounds: Array.from({ length: 10 }, (_, k) => ({ label: `Rnd ${(k % 5) + 1}` })), pieces: ['First half', 'Second half'].map((name, k) => ({ name, firstNode: 10 * k, firstRound: 5 * k, lastRound: 5 * k + 4 })) } as unknown as Graph;

describe('the On a ball view', () => {
  it('says which balloon, in words a person can measure', () => {
    expect(balloonSize(R)).toBe('Blow the balloon up to about 7.7 cm across (24 cm round).');
    expect(balloonSize({ ...R, diameter: 80 })).toContain('about 8 cm across (25 cm round)');
    expect(ballNotes(R, G)).toEqual(['It lies on a balloon of 7.6 to 8.2 cm: on a smaller one it hangs loose, on a bigger one some round is stretched by more than 10 %.']);
    const card = renderToStaticMarkup(<BallCard report={R} graph={G} shown onShown={() => {}} />);
    expect(card).toContain('Estimated: how your thread stretches is not measured.'); expect(card).toContain('Show the balloon');
    expect(card).toContain('Whether the ball keeps its shape without it depends on the stiffener');
  });
  it('names the rounds that do not fit, and a half that is inside out', () => {
    expect(roundNames(G, [4, 2, 3, 8])).toBe('Rnd 3 to Rnd 5 and Rnd 9'); expect(roundNames(G, [5])).toBe('Rnd 6'); expect(roundNames(G, [])).toBe('');
    expect(roundNames(H, [2, 3, 7, 8])).toBe('Rnd 3 to Rnd 4 of both halves'); expect(roundNames(H, [2, 8])).toBe('Rnd 3 of First half and Rnd 4 of Second half'); expect(roundNames(H, [9])).toBe('Rnd 5 of Second half');
    const tight = { ...R, narrow: [5], to: null, pull: { ...R.pull, rounds: R.pull.rounds.map((q) => (q.round === 5 ? { ...q, stretch: 0.29 } : q)) } };
    expect(ballNotes(tight, G)).toEqual(['Rnd 6 pulls tight (up to 29 %) while the rest is only just taut: too narrow for its place on a ball.']);
    expect(ballNotes({ ...R, full: [6, 7] }, G)).toEqual(['Rnd 7 to Rnd 8 are squeezed: too full for their place on a ball. In life they ripple or lie double.']);
    expect(ballNotes({ ...R, insideOut: true }, G)[1]).toMatch(/^One half shows its wrong side/);
  });
  it('says why a piece is not shown on a ball, one plain sentence for every reason', () => {
    const all = (['rows', 'start', 'solid', 'open', 'apart', 'pieces'] as const).map((r) => noBallText(r));
    expect(new Set(all).size).toBe(6); for (const t of all) { expect(t).toMatch(/\.$/); expect(t).not.toMatch(/—|undefined|NaN/); }
    expect(noBallText('open', 0.62)).toContain('62 % of the way round a flat circle'); expect(noBallText('open', 1.7)).toContain('100 %');
    expect(renderToStaticMarkup(<NotABall reason="solid" />)).toContain('the Stuffed view shows it');
  });
  it('the worker solves it and sends the report with the finished picture', async () => {
    const loops = [4, 6, 8, 9, 9, 8, 6, 4], text = ['yarn: thread-10', 'hook: 1.5mm', 'params: thread-10_1.5mm', 'notation: 2', '', 'Rnd 1: mr, ch 3 (counts as dc), 11 dc in ring, join. (12)', 'Rnd 2: ch 1, sc in same st, ch 4, *sc in next st, ch 4* x11, join.',
      ...loops.slice(1).map((k, i) => `Rnd ${i + 3}: sl st in next ch-${loops[i]} sp, ch 1, sc in same sp, ch ${k}, *sc in next ch-${loops[i]} sp, ch ${k}* x11, join.`), 'Rnd 10: sl st in next ch-4 sp, ch 3 (counts as dc), *dc in next ch-4 sp* x11, join. (12)', 'Rnd 11: ch 1, *sc2tog* x6, join. (6)'].join('\n');
    const p = compilePattern(text).pattern!, params = paramsFor(p);
    const last = await new Promise<SimFrame>((resolve, reject) => {
      const d = createDriver({ budget: 50, schedule: (fn) => setTimeout(fn, 0), emit: (f) => { if (f.step.done) resolve(f); }, error: (_j, m) => reject(new Error(m)) });
      d.handle({ type: 'init', job: 1, graph: p.graph, params, config: simConfig, uptoRound: p.graph.rounds.length - 1, blocked: false, start: 'form', ball: ballOptions(params) });
    });
    expect(last.ball!.diameter).toBeGreaterThan(20); expect(last.ball!.thread).toBeGreaterThan(0.3); expect(last.metric).toBeUndefined();
    expect(modeText('ball', pieceKind(p.graph, null))).toMatch(/^On a ball: /);
  });
  it('the mode is offered only for ball lace, and opens there', () => {
    for (const f of ['SimView.tsx', 'index.tsx']) {
      const src = readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
      expect(src, f).toMatch(/\.\.\.\((round\?\.ok|status\?\.isBall) \? \[\{ value: 'ball' as const, label: 'On a ball'/);
    }
  });
});

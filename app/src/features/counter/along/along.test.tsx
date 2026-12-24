// The crochet-along screen: the words, the camera, finding one's place, reading aloud, what is stored.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ALONG_IS_NEW } from '@/app/newFeatures';
import { compilePattern } from '@/core/notation';
import { buildSteps } from '@/core/counter';
import { placeAt, roundEnd, sayPlace, seatAt, whereToLook } from '@/core/along';
import { layoutChart } from '@/core/chart';
import { paramsFor } from '@/core/params';
import CounterPage from '../index';
import { CountHelp } from './CountHelp';
import { nodeAfter } from './Lost';
import { forTheEar } from './speak';
import { EndWords, NowWords, together, wordSize } from './Words';

// Path2D is a browser's: the drawing itself is looked at in pictures, its geometry is tested here
vi.stubGlobal('Path2D', class { constructor(public d?: string) {} });
const { between, follow, matrixOf, overall, toChart, intoSpots } = await import('./draw');

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const read = (f: string) => compilePattern(readFileSync(`${root}${f}`, 'utf8')).pattern!;
const doily = read('spec/fixtures/simple_doily.cro');
const list = buildSteps(doily, { granularity: 'group' });
const visible = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\u00a0/g, ' ').replace(/\u2011/g, '-').replace(/\s+/g, ' ').trim();

describe('the words', () => {
  const at = (n: number) => sayPlace(doily.graph, list, placeAt(list, doily.graph, n), 'US')!;
  it('now in a sentence, the abbreviation beside it, then what comes next', () => {
    const n = list.steps.find((s) => s.round === 2 && s.text === '2 dc in next ch-1 sp')!.first;
    const t = visible(renderToStaticMarkup(<NowWords text={at(n)} />));
    expect(t).toBe('2 double crochet in the next chain-1 space 2 dc in next ch-1 sp next Chain 1');
  });
  it('a number is never left at the end of a line, and long sentences are set smaller', () => {
    expect(together('3 double crochet, chain 2, all in the next chain-2 space')).toBe('3\u00a0double crochet, chain\u00a02, all in the next chain\u20112\u00a0space');
    expect(wordSize('Chain 3')).toBe('is-1');
    expect(wordSize('x'.repeat(200))).toBe('is-5');
  });
  it('the end of a round: how many, what counts, what to do', () => {
    const e = roundEnd(doily, 2, 'US');
    const t = visible(renderToStaticMarkup(<EndWords end={e} name="Round 3" onDifferent={() => {}} />));
    expect(t).toContain('Round 3 done 32 stitches 32 dc · 16 ch-1 spaces My count is different');
    expect(t).toContain('The chain 3 at the start counts as one of them');
  });
  it('for the ear brackets become pauses', () => {
    expect(forTheEar('Chain 3 (counts as a double crochet)')).toBe('Chain 3, counts as a double crochet');
  });
});

describe('the camera', () => {
  const L = layoutChart(doily.graph, paramsFor(doily)), g = doily.graph;
  const step = list.steps.find((s) => s.round === 3 && s.counts > 0)!;
  it('the place of work is always at the same spot of the picture, whichever stitch it is', () => {
    for (const s of list.steps.filter((x) => x.round >= 2)) {
      const seat = seatAt(L, g, s, 'right'), c = follow(seat, 366, 250), [a, b, cc, d, e, f] = matrixOf(c);
      expect(a * seat.x + cc * seat.y + e).toBeCloseTo(183, 6);
      expect(b * seat.x + d * seat.y + f).toBeCloseTo(110, 6);
      // the way the stitches stand is up
      expect(b * seat.ux + d * seat.uy).toBeLessThan(0);
      expect(Math.abs(a * seat.ux + cc * seat.uy)).toBeLessThan(1e-6);
    }
  });
  it('a tap finds the point of the chart again, mirrored or not', () => {
    for (const hand of ['right', 'left'] as const) {
      const c = follow(seatAt(L, g, step, hand), 366, 250), [a, b, cc, d, e, f] = matrixOf(c), n = L.nodes[step.first];
      const p = toChart(c, a * n.cx + cc * n.cy + e, b * n.cx + d * n.cy + f);
      expect(p.x).toBeCloseTo(n.cx, 6); expect(p.y).toBeCloseTo(n.cy, 6);
      expect(c.m).toBe(hand === 'right' ? 1 : -1);
    }
  });
  it('the whole piece fits, and the view glides the shorter way round', () => {
    const c = overall(L, seatAt(L, g, step, 'right'), 366, 250), M = matrixOf(c);
    for (const n of L.nodes) { const x = M[0] * n.cx + M[2] * n.cy + M[4], y = M[1] * n.cx + M[3] * n.cy + M[5]; expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(366); expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(250); }
    const half = between({ ...c, a: 3 }, { ...c, a: -3 }, 0.5);
    expect(Math.abs(Math.abs(half.a) - Math.PI)).toBeLessThan(0.01);
  });
  it('the hook is shown where the stitches stand', () => {
    const at = placeAt(list, g, step.first), spots = intoSpots(L, g, at.into, at.now!);
    expect(spots).toHaveLength(1);
    expect(spots[0].space).toBe(true);
    const n = L.nodes[step.first];
    expect(Math.min(...n.legs.map((l) => Math.hypot(l.x - spots[0].x, l.y - spots[0].y)))).toBeLessThan(0.6);
  });
});

describe('lost, and counting', () => {
  it('"I have made 14 of round 3" is the place after the 14th stitch', () => {
    const c = list.countPrefix, R = doily.graph.rounds[2];
    for (let n = 0; n <= R.stitchCount; n++) {
      const at = nodeAfter(doily.graph, list, 2, n);
      expect(c[at] - c[R.first]).toBe(n);
    }
    expect(nodeAfter(doily.graph, list, 2, 0)).toBe(R.first);
  });
  it('the dialog begins with the right number and says so', () => {
    const t = visible(renderToStaticMarkup(<CountHelp open onClose={() => {}} graph={doily.graph} round={2} terms="US" onShow={() => {}} canShow />));
    expect(t).toContain('Round 3 must have 32 . How many do you count?');
    expect(t).toContain('That is right.');
    expect(whereToLook(doily.graph, 2, 31)[0].nodes.length).toBe(3);
  });
});

describe('the counter page', () => {
  const page = (id?: string) => renderToStaticMarkup(
    <MemoryRouter initialEntries={[id ? `/counter/${encodeURIComponent(id)}` : '/counter']}><Routes><Route path="/counter/:id?" element={<CounterPage />} /></Routes></MemoryRouter>,
  );
  it('names crochet along on its first page, as new', () => {
    expect(ALONG_IS_NEW).toBe(true);
    expect(visible(page())).toMatch(/Crochet along New Beside the words/);
  });
  it('opens with the chart, one big "Done, next", "Back", and the three ways of counting', () => {
    const html = page('fixture:simple_doily'), t = visible(html);
    expect(html).toContain('aria-label="Back one step"');
    expect(html).toMatch(/class="al-done"/);
    for (const w of ['Chart', '3D', 'Words', 'Stitch', 'Group', 'Round', 'Lost?', 'Done, next', 'Chain 6']) expect(t).toContain(w);
  });
});

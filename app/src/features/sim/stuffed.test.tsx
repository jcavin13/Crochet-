// The Stuffed view (physics.md §7.5): the worker's frame, the words, the filling drawn inside the yarn.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { compilePattern } from '@/core/notation';
import { paramsFor, simConfig } from '@/core/params';
import { buildNetwork, closedSurface, STUFFED_STRETCH, type StuffReport } from '@/core/sim';
import { createDriver } from './driver';
import type { SimFrame, ToWorker } from './protocol';
import { pieceKind, turnedByRows } from './explain';
import { fillingColor, fillingMesh } from './Filling';
import { NotStuffable, openReasonText, STUFFED_LABEL, StuffedCard, STUFF0, stuffedNotes, stuffedSize, stuffOptions } from './stuffed';

const pattern = (n: string) => compilePattern(readFileSync(fileURLToPath(new URL(`../../../../data/presets/amigurumi/${n}.cro`, import.meta.url)), 'utf8')).pattern!;
const solve = (p: ReturnType<typeof pattern>, extra: Partial<Extract<ToWorker, { type: 'init' }>> = {}) => new Promise<SimFrame>((resolve, reject) => {
  const d = createDriver({ budget: 50, schedule: (fn) => setTimeout(fn, 0), emit: (f) => { if (f.step.done) resolve(f); }, error: (_j, m) => reject(new Error(m)) });
  d.handle({ type: 'init', job: 1, graph: p.graph, params: paramsFor(p), config: simConfig, uptoRound: p.graph.rounds.length - 1, blocked: false, start: 'form', ...extra });
});

describe('the Stuffed view', () => {
  it('the worker sends the shape and its numbers, without the free shape’s class', async () => {
    const f = await solve(pattern('bead'), { stuff: stuffOptions(STUFF0) });
    expect(f.converged).toBe(true);
    expect(f.stuffed!.stretch).toBeCloseTo(STUFFED_STRETCH.firm, 3);
    expect(f.metric).toBeUndefined();
    // the round drawn shut is gathered, not squeezed: no strain is shown for it
    expect(Array.from(f.strain!).some(Number.isNaN)).toBe(true);
  });
  it('a free or blocked frame carries no stuffed numbers', async () => {
    const f = await solve(pattern('bead'));
    expect(f.stuffed).toBeUndefined();
    expect(f.metric).toBeDefined();
  });
  it('an open piece says why, and only that one can be shown sewn on', () => {
    const open = renderToStaticMarkup(<NotStuffable reason="open" stitches={29} onSewn={() => {}} />);
    expect(open).toContain('open at the end (29 stitches');
    expect(open).toContain('Show it sewn onto something flat');
    for (const r of ['rows', 'start', 'lace', 'order'] as const) {
      expect(openReasonText(r)).toMatch(/\.$/);
      expect(renderToStaticMarkup(<NotStuffable reason={r} onSewn={() => {}} />)).not.toContain('<button');
    }
  });
  it('says it is an estimate, that both stretches are assumed, and what is left out', () => {
    expect(STUFFED_LABEL).toBe('Estimated stuffed shape. How much your fabric stretches has not been measured.');
    const r: StuffReport = { asked: 0.08, stretch: 0.08, width: 68.4, height: 69.2, volume: 1, crossings: 0, sewn: false, leftOut: [], hung: [], bunched: [], flaps: [], packed: false, bodies: 1, axis: [0, 0, 1] };
    const html = renderToStaticMarkup(<StuffedCard choice={STUFF0} onChange={() => {}} report={r} />);
    expect(html).toContain('About 6.8 cm across, 6.9 cm tall.');
    expect(html).toMatch(/Light \(3 %\) and firm \(8 %\)\s+are assumed until stuffed swatches are measured/);
    expect(stuffedNotes(r)).toEqual([]);
    expect(stuffedNotes({ ...r, sewn: true, leftOut: ['Skirt'], crossings: 1 })).toHaveLength(3);
    // a flat underside, a skirt that hangs, one that cannot
    expect(stuffedNotes({ ...r, packed: true })).toEqual([expect.stringMatching(/flat underside .* assumed, not measured/)]);
    expect(stuffedNotes({ ...r, hung: ['Skirt'] })).toEqual([expect.stringMatching(/^The skirt hangs .* weight of the fabric is not counted/)]);
    expect(stuffedNotes({ ...r, hung: ['Under', 'Cape'], bunched: ['Cape'] })).toEqual([expect.stringMatching(/^The under hangs/), expect.stringMatching(/^The cape is too narrow/)]);
    expect(stuffedSize({ ...r, bodies: 2 })).toMatch(/the 2 pieces side by side/);
  });
  it('says what it takes for granted about a flap on an open edge', () => {
    const r: StuffReport = { asked: 0.03, stretch: 0.03, width: 170, height: 210, volume: 1, crossings: 0, sewn: true, leftOut: ['Right tie'], hung: [], bunched: [], flaps: ['Right flap', 'Left flap'], packed: false, bodies: 1, axis: [0, 0, -1] };
    const t = stuffedNotes(r).join(' ');
    expect(t).toContain('The right flap and left flap go straight on from the edge'); expect(t).toContain('Weight, what is inside, and the curl of the fabric are not counted'); expect(t).toContain('Not shown: right tie');
    expect(stuffedNotes({ ...r, flaps: ['Flap'] }).join(' ')).toContain('The flap goes straight on');
  });
  it('a hat with long flaps has more rows than rounds, and still stands on its axis: its picture is not turned by its rows', () => {
    // (it was, after the camera had been set, so the hat hung low in its frame)
    const text = `yarn: medium-4\nhook: 5.0mm\nnotation: 2\n\npiece Hat:\nRnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: ch 1, 2 sc in each st around, join. (12)\nRnds 3-5: ch 1, sc in each st around, join. (12)\npiece Flap:\nRow 1: sc in next 5 sts of Rnd 5 of Hat, turn. (5)\nRows 2-6: ch 1, sc in each st across, turn. (5)\nmake Hat: Hat.\nmake Flap: Flap.\n`, g = compilePattern(text).pattern!.graph, k = pieceKind(g, null);
    expect(k.rows).toBe(true); expect(turnedByRows(k, false)).toBe(true); expect(turnedByRows(k, true)).toBe(false);
    expect(readFileSync(fileURLToPath(new URL('./SimView.tsx', import.meta.url)), 'utf8')).toContain('turnedByRows(kind, !!stuff)');
  });
  it('the gaps show cream stuffing unless a view asks for a dark inside', () => {
    expect(fillingColor('stuffing', false)).toBe(0xe9e5dc); expect(fillingColor('stuffing', true)).toBe(0xd8d4cc);
    expect(fillingColor('dark', false)).toBe(fillingColor('dark', true)); expect(fillingColor('dark', true)).toBeLessThan(0x303030);
  });
  it('the filling lies inside the fabric, closed, and stops at the round shown', () => {
    const p = pattern('cylinder'), net = buildNetwork(p, paramsFor(p)), s = closedSurface(net, { sewn: true });
    if (!s.ok) throw new Error(s.reason);
    // a tube of radius 30 on its axis, one row 6 mm high (right side out: worked clockwise seen from above)
    const X = new Float64Array(3 * net.nParticles);
    s.surface.rounds.forEach((ids, r) => ids.forEach((i, k) => { const a = (2 * Math.PI * k) / ids.length, R = Math.min(30, 6 * (r + 1)); X[3 * i] = R * Math.cos(a); X[3 * i + 1] = -R * Math.sin(a); X[3 * i + 2] = 6 * Math.max(0, r - 4); }));
    const I = [1, 0, 0, 0, 1, 0, 0, 0, 1], full = fillingMesh(s.surface, X, I, 1);
    const edges = (m: { index: number[] }) => { const e = new Set<string>(); for (let t = 0; t < m.index.length; t += 3) for (let k = 0; k < 3; k++) e.add(`${m.index[t + k]}>${m.index[t + ((k + 1) % 3)]}`); return e; };
    const closed = (m: { index: number[] }) => { const e = edges(m); return [...e].every((k) => e.has(k.split('>').reverse().join('>'))); };
    expect(closed(full)).toBe(true);
    const mid = s.surface.rounds[8], reach = Math.max(...full.position.filter((_, i) => i % 3 === 0));
    expect(mid.length).toBeGreaterThan(20);
    expect(reach).toBeLessThan(29.9);
    for (let p2 = 0; p2 < net.nParticles; p2++) if (net.particleRound[p2] > 6) X.fill(NaN, 3 * p2, 3 * p2 + 3);
    const cut = fillingMesh(s.surface, X, I, 1);
    expect(closed(cut)).toBe(true);
    expect(cut.index.length).toBeLessThan(full.index.length);
    expect(cut.position.every(Number.isFinite)).toBe(true);
  });
});

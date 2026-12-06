/**
 * Chart follow-up (round 3e): stitches travelling along a loop before the round starts, a shell's
 * picot on its edge, a long non-counting chain beside a tall cluster, and closed 3-D pieces (stuffed
 * balls, amigurumi) drawn with their closing half as a second disc.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramSetById, paramsFor } from '../params';
import type { Pattern } from '../graph';
import { presetProfile, revolve } from '../amigurumi';
import { chartToSvg, layoutChart, roundAt, symmetryWedge } from './index';
import { planClosing } from './closing';
import type { ChartLayout, Pt } from './types';
import { analyzeSymmetry } from '../symmetry';

const CORPUS = fileURLToPath(new URL('../../../../data/corpus/', import.meta.url));
const FIX = fileURLToPath(new URL('../../../../spec/fixtures/', import.meta.url));
const load = (path: string): Pattern => {
  const r = compilePattern(readFileSync(path, 'utf8'));
  expect(r.pattern, path).toBeTruthy();
  return r.pattern!;
};
const lay = (p: Pattern) => layoutChart(p.graph, paramsFor(p));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const ang = (q: Pt) => Math.atan2(-q.y, q.x);
const dAng = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

describe('stitches travelling along a loop before the round starts', () => {
  it('Rundall point medallion Rnd 5: the 4 sc lie along their ch-7 space, the closing loop ends at the 4th', () => {
    const p = load(CORPUS + 'vintage-rundall-point-medallion-8.cro');
    const g = p.graph;
    const L = lay(p);
    const R = g.rounds[4];
    const J = g.nodes[R.last];
    expect(J.type).toBe('slst');
    const a = J.into[0];
    if (!('node' in a)) throw new Error('the join goes into a stitch');
    const T = a.node;
    expect(T).toBe(R.first + 3);
    const trav = [R.first, R.first + 1, R.first + 2];
    // off the round's course, each on a chain of the space it is worked into, standing out from it
    for (const id of trav) {
      const m = L.nodes[id];
      expect(m.role).toBe('travel');
      expect(m.course).toBe(false);
      const sp = g.nodes[id].into[0];
      if (!('space' in sp)) throw new Error('space anchor expected');
      const ch = g.spaces[sp.space].chains.map((c) => L.nodes[c]);
      expect(Math.min(...ch.map((c) => dist(c, m.legs[0])))).toBeLessThan(1e-6);
      expect(Math.hypot(m.x, m.y)).toBeGreaterThan(Math.hypot(m.legs[0].x, m.legs[0].y));
    }
    // in working order towards the stitch the join goes into, none on another
    for (let i = 0; i < trav.length; i++) for (let j = i + 1; j < trav.length; j++) expect(dist(L.nodes[trav[i]], L.nodes[trav[j]])).toBeGreaterThan(0.3);
    const order = [...trav, T].map((id) => ang(L.nodes[id]));
    for (let i = 1; i < order.length; i++) expect(L.rounds[4].dir * dAng(order[i], order[i - 1])).toBeGreaterThan(0);
    // the last loop's chains keep clear of them
    const lastLoop: number[] = [];
    for (let id = R.last - 1; id >= R.first && g.nodes[id].type === 'ch'; id--) lastLoop.push(id);
    expect(lastLoop.length).toBe(9);
    for (const id of trav) for (const c of lastLoop) expect(dist(L.nodes[id], L.nodes[c])).toBeGreaterThan(0.35);
  });
});

describe('Rundall fan medallion', () => {
  const p = load(CORPUS + 'vintage-rundall-fan-medallion-4.cro');
  const g = p.graph;
  const L = lay(p);
  it('Rnd 5: each picot of "(4 sc, picot, 4 sc)" sits on the shell edge between the 4th and 5th sc', () => {
    const R = g.rounds[4];
    let n = 0;
    for (let id = R.first; id <= R.last; id++) {
      if (g.nodes[id].type !== 'picot') continue;
      n++;
      const m = L.nodes[id], a = L.nodes[id - 1], b = L.nodes[id + 1];
      expect(m.course).toBe(true);
      // between them on the course, level with their tops
      expect(dAng(ang(m), ang(a)) * dAng(ang(b), ang(m))).toBeGreaterThan(0);
      const r = Math.hypot(m.x, m.y), ra = Math.hypot(a.x, a.y), rb = Math.hypot(b.x, b.y);
      expect(r).toBeLessThanOrEqual(Math.max(ra, rb) + 1e-6);
      expect(r).toBeGreaterThan(Math.min(ra, rb) - 0.6);
    }
    expect(n).toBe(8);
  });
  it('Rnd 4: the beginning ch 4 (the cluster\'s first leg) reaches up beside the tr5tog', () => {
    const R = g.rounds[3];
    const ch = [R.first, R.first + 1, R.first + 2, R.first + 3];
    for (const id of ch) expect(g.nodes[id].type).toBe('ch');
    const tog = R.first + 4;
    // (the corpus reads it as a counting leg since batch 6, N8: the ch 4 and 5 tr, six legs)
    expect(g.nodes[tog].into.length).toBe(6);
    const top = Math.hypot(L.nodes[tog].x, L.nodes[tog].y);
    const rr = ch.map((id) => Math.hypot(L.nodes[id].x, L.nodes[id].y));
    for (let i = 1; i < 4; i++) expect(rr[i]).toBeGreaterThan(rr[i - 1]);
    expect(rr[3]).toBeGreaterThan(top - 1.2);
  });
});

/** Checks of a closed piece's closing disc. */
function checkDisc(L: ChartLayout, label: string) {
  const d = L.closed!.disc!;
  expect(d, label).toBeTruthy();
  const W = d.widest;
  // the opening disc stays where it was, left of the closing disc
  let reach = -Infinity;
  for (let k = 0; k <= W; k++) { expect(L.rounds[k].center).toBeUndefined(); reach = Math.max(reach, L.rounds[k].bounds.maxX); }
  expect(d.center.x - d.r).toBeGreaterThan(reach);
  let outer = d.r;
  for (let k = d.from; k < L.rounds.length; k++) {
    const R = L.rounds[k];
    expect(R.center).toEqual(d.center);
    // each closing round inside the one before
    expect(R.r, `${label} ${R.label}`).toBeLessThan(outer);
    expect(R.r0).toBeCloseTo(outer, 9);
    outer = R.r;
    for (let id = R.first; id <= R.last; id++) {
      const m = L.nodes[id];
      expect(dist(m, d.center)).toBeLessThanOrEqual(d.r + 1e-6);
      // stems point inwards: the top nearer the centre than the legs
      if (m.kind === 'stitch' && m.legs.length) for (const l of m.legs) expect(dist(m, d.center)).toBeLessThan(dist(l, d.center));
    }
  }
  // the first closing round is worked into the widest one: its legs on the reference ring
  const F = L.rounds[d.from];
  for (let id = F.first; id <= F.last; id++) for (const l of L.nodes[id].legs) expect(Math.abs(dist(l, d.center) - d.r)).toBeLessThan(0.5);
  // a point inside a closing round's band is found in that round
  for (let k = d.from; k < L.rounds.length; k++) {
    const R = L.rounds[k], mid = (R.r + R.r0) / 2;
    expect(roundAt(L, d.center.x + mid, d.center.y)).toBe(R.index);
  }
}

describe('closed 3-D pieces', () => {
  it('only the stuffed pieces of the corpus (and the sc sphere fixture) are taken for closed ones', () => {
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const q = dir + f; return statSync(q).isDirectory() ? walk(q + '/') : q.endsWith('.cro') ? [q] : []; });
    const found: string[] = [];
    for (const f of [...walk(CORPUS), ...walk(FIX)]) {
      const r = compilePattern(readFileSync(f, 'utf8'));
      if (r.pattern && planClosing(r.pattern.graph)) found.push(f.split('/').pop()!);
    }
    expect(found.sort()).toEqual(['sc_sphere.cro', 'vintage-priscilla-tatting-ball.cro', 'vintage-priscilla-tatting-butterfly-body.cro', 'vintage-priscilla-tatting-ornament.cro']);
  });

  it.each([
    ['vintage-priscilla-tatting-ball.cro', 4],
    ['vintage-priscilla-tatting-ornament.cro', 6],
    ['sc_sphere.cro', 9],
  ] as const)('%s: the closing rounds drawn as a second disc inside the widest round', (file, widest) => {
    const p = load((file.startsWith('sc_') ? FIX : CORPUS) + file);
    const L = lay(p);
    expect(L.closed!.disc!.widest).toBe(widest);
    checkDisc(L, file);
    expect(L.closed!.note).toMatch(/^Not flat: a closed 3-D piece\. Rnds \d+–\d+ close it/);
    const svg = chartToSvg(L);
    expect(svg).toContain('data-closed="1"');
    expect(svg).toContain(`data-closing-ring="${widest}"`);
    expect(svg).toContain('Not flat');
    expect(symmetryWedge(L, analyzeSymmetry(p.graph))).toBeNull();
  });

  it('a piece that closes and widens again (head and body): the note only, the rounds as they were', () => {
    const p = load(CORPUS + 'vintage-priscilla-tatting-butterfly-body.cro');
    const L = lay(p);
    expect(L.closed?.disc).toBeUndefined();
    expect(L.closed!.note).toContain('schematic');
    for (const R of L.rounds) expect(R.center).toBeUndefined();
    expect(L.closed!.noteAt.y).toBeLessThan(Math.min(...L.rounds.map((R) => R.bounds.minY)));
    expect(chartToSvg(L)).toContain('schematic');
  });

  it('the amigurumi generator\'s closed shapes chart the same way; flat pieces get no note', () => {
    const P = paramSetById('worsted-4_5.0mm')!;
    for (const id of ['sphere', 'egg']) {
      const r = revolve({ profile: presetProfile(id), params: P });
      const pat = compilePattern(r.text).pattern!;
      const L = layoutChart(pat.graph, paramsFor(pat));
      checkDisc(L, id);
    }
    for (const f of ['simple_doily.cro', 'flat_sc_circle.cro', 'sc_cone.cro']) expect(lay(load(FIX + f)).closed, f).toBeUndefined();
  });
});

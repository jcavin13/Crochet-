/**
 * Chart follow-up (round 3f): rings made in the middle of a round or row (notation.md 3.13, a graph
 * space with `mid`), chain loops slipped back and covered in the same round or row, and the charts
 * of the zone-grammar recipes (tatted-ring rounds, long loops covered with stitches, an accent band
 * in a light colour).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramSetById, paramsFor } from '../params';
import type { Graph, Pattern } from '../graph';
import { generateDoily } from '../generate';
import { generateMandala } from '../generate/mandala';
import { DOILY_RECIPES, MANDALA_RECIPES } from '../generate/mandala/recipes';
import { chartToSvg, haloEdge, layoutChart, yarnColorsOf } from './index';
import type { ChartLayout, Pt } from './types';

const CORPUS = fileURLToPath(new URL('../../../../data/corpus/', import.meta.url));
const EARLIER = fileURLToPath(new URL('../../../../spec/fixtures/extra/earlier/', import.meta.url));
const load = (path: string): Pattern => {
  const r = compilePattern(readFileSync(path, 'utf8'));
  expect(r.pattern, path).toBeTruthy();
  return r.pattern!;
};
const lay = (p: Pattern) => layoutChart(p.graph, paramsFor(p));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const mean = (ps: Pt[]): Pt => ({ x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length });
const angle = (c: Pt, p: Pt) => Math.atan2(p.y - c.y, p.x - c.x);
const dAng = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Rings made on the course: centre and radius of each, from its chains. */
function rings(g: Graph, L: ChartLayout, ids: number[]) {
  return ids.map((sp) => {
    const ch = g.spaces[sp].chains.map((c) => L.nodes[c]);
    const c = mean(ch);
    const rs = ch.map((m) => dist(m, c));
    return { sp, c, r: rs.reduce((a, b) => a + b, 0) / rs.length, spread: Math.max(...rs) - Math.min(...rs) };
  });
}

/** What is worked into space `sp`, in working order. */
const into = (g: Graph, sp: number) => g.nodes.filter((n) => n.into.some((a) => 'space' in a && a.space === sp)).map((n) => n.id);

/** Every stitch of the list stands round centre c: its leg on the ring, its top further out, in one turning direction. */
function standsRound(L: ChartLayout, ids: number[], c: Pt, r: number, label: string) {
  const sts = ids.filter((id) => L.nodes[id].kind === 'stitch');
  expect(sts.length, label).toBeGreaterThan(2);
  for (const id of sts) {
    const m = L.nodes[id];
    expect(m.course, `${label} ${id}`).toBe(false);
    expect(Math.abs(dist(m.legs[0], c) - r), `${label} ${id} leg on the ring`).toBeLessThan(0.05);
    expect(dist(m, c), `${label} ${id} top outside`).toBeGreaterThan(r + 0.3);
  }
  const turns = sts.slice(1).map((id, i) => dAng(angle(c, L.nodes[id]), angle(c, L.nodes[sts[i]])));
  const sign = Math.sign(turns[0]);
  for (const t of turns) expect(Math.sign(t), `${label} working order round the ring`).toBe(sign);
}

describe('rings made in the middle of a row: Beeton clover border', () => {
  const p = load(CORPUS + 'vintage-beeton-clover-border.cro');
  const g = p.graph, L = lay(p);
  const mids = g.spaces.filter((s) => s.mid).map((s) => s.id);
  const R4 = g.rounds[3];

  it('Row 4: each ring a small closed loop of its own, above the row at the end of its stem', () => {
    expect(mids.length).toBe(4);
    const rs = rings(g, L, mids);
    // (rows: up is −y)
    const rowTop = Math.min(...g.nodes.filter((n) => n.round === 3 && n.type === 'sc').map((n) => L.nodes[n.id].y));
    for (const q of rs) {
      expect(q.spread, 'a circle').toBeLessThan(0.02);
      expect(q.r).toBeGreaterThan(0.4);
      expect(q.c.y, 'above the row').toBeLessThan(rowTop - q.r);
    }
    for (let a = 0; a < rs.length; a++) for (let b = a + 1; b < rs.length; b++) expect(dist(rs[a].c, rs[b].c)).toBeGreaterThan(3);
    // the stem chains reach from the row up to the ring
    for (const sp of mids) {
      const c1 = g.spaces[sp].chains[0];
      const stem = [c1 - 4, c1 - 3, c1 - 2, c1 - 1];
      for (const id of stem) expect(g.nodes[id].type).toBe('ch');
      const ys = stem.map((id) => L.nodes[id].y);
      expect(ys[3]).toBeLessThan(ys[0]);
      expect(dist(L.nodes[stem[3]], L.nodes[c1])).toBeLessThan(1);
    }
    // the ring's closing sl st on the ring
    for (let id = R4.first; id <= R4.last; id++) if (L.nodes[id].role === 'ringjoin') expect(rs.some((q) => Math.abs(dist(L.nodes[id], q.c) - q.r) < 0.05)).toBe(true);
  });

  it('Row 5: the clover leaves stand round their ring, its stem side left open', () => {
    for (const q of rings(g, L, mids)) {
      const ids = into(g, q.sp).filter((id) => g.nodes[id].round === 4);
      standsRound(L, ids, q.c, q.r, `ring ${q.sp}`);
      // nothing below the ring's centre straight under it (the stem comes up there)
      for (const id of ids) {
        const m = L.nodes[id];
        const a = angle(q.c, m);
        expect(Math.abs(dAng(a, Math.PI / 2)), `${id} not over the stem`).toBeGreaterThan(0.6);
      }
    }
  });

  it('Rows 2–3: a row ending in chains ends there; the stitches of the next row stand over what they are worked into', () => {
    const R2 = g.rounds[1];
    const lastCh = L.nodes[R2.last], pic = L.nodes[R2.last - 1];
    expect(g.nodes[R2.last].type).toBe('ch');
    expect(g.nodes[R2.last - 1].type).toBe('picot');
    expect(dist(lastCh, pic)).toBeLessThan(1.2);
    const R3 = g.rounds[2];
    for (let id = R3.first; id <= R3.last; id++) {
      const m = L.nodes[id];
      if (m.kind !== 'stitch') continue;
      expect(Math.abs(m.x - m.legs[0].x), `Row 3 ${id}`).toBeLessThan(1.5);
    }
  });
});

describe('ring round (notation 3.13 example)', () => {
  const p = load(EARLIER + 'ring_round.cro');
  const g = p.graph, L = lay(p);
  const mids = g.spaces.filter((s) => s.mid).map((s) => s.id);
  const rad = (q: Pt) => Math.hypot(q.x, q.y);

  it('six rings on stems beyond Rnd 2, covered with sc and picots standing round them', () => {
    expect(mids.length).toBe(6);
    const rs = rings(g, L, mids);
    const R2 = g.rounds[1];
    const course = g.nodes.filter((n) => n.round === 1 && n.type === 'sc' && L.nodes[n.id].course).map((n) => rad(L.nodes[n.id]));
    expect(course.length).toBe(12);
    for (const q of rs) {
      expect(q.spread).toBeLessThan(0.02);
      expect(rad(q.c) - q.r, 'beyond the round').toBeGreaterThan(Math.max(...course));
      standsRound(L, into(g, q.sp), q.c, q.r, `ring ${q.sp}`);
    }
    for (let a = 0; a < rs.length; a++) for (let b = a + 1; b < rs.length; b++) expect(dist(rs[a].c, rs[b].c)).toBeGreaterThan(2 * rs[a].r + 1);
    // the round's band reaches out to its rings
    expect(L.rounds[1].r).toBeGreaterThan(Math.min(...rs.map((q) => rad(q.c))));
    expect(R2.first).toBeGreaterThan(0);
  });

  it('Rnd 3: each sc on the middle picot of its ring, beyond it', () => {
    const R3 = g.rounds[2];
    for (let id = R3.first; id <= R3.last; id++) {
      const n = g.nodes[id];
      if (n.type !== 'sc') continue;
      const a = n.into[0];
      if (!('node' in a)) throw new Error('into a picot');
      expect(g.nodes[a.node].type).toBe('picot');
      const pic = L.nodes[a.node], m = L.nodes[id];
      expect(dist(m.legs[0], pic)).toBeLessThan(0.8);
      expect(rad(m)).toBeGreaterThan(rad(pic));
    }
  });
});

describe('covered loops (notation 3.13 example): loops slipped back over the row and covered in it', () => {
  const p = load(EARLIER + 'covered_loops.cro');
  const g = p.graph, L = lay(p);
  const R1 = g.rounds[0], R2 = g.rounds[1];
  const loops = g.spaces.filter((s) => s.round === 1 && s.chains.length === 7).map((s) => s.id);

  it('the row keeps to the width of the row below; the covering stands on each loop, off the course', () => {
    const x1 = L.nodes.slice(R1.first, R1.last + 1).map((m) => m.x);
    const x2 = L.nodes.slice(R2.first, R2.last + 1).filter((m) => m.course && m.kind === 'stitch').map((m) => m.x);
    expect(Math.max(...x2)).toBeLessThan(Math.max(...x1) + 1.5);
    expect(Math.min(...x2)).toBeGreaterThan(Math.min(...x1) - 1.5);
    expect(loops.length).toBe(3);
    for (const sp of loops) {
      const ch = g.spaces[sp].chains.map((c) => L.nodes[c]);
      const cover = into(g, sp).filter((id) => g.nodes[id].round === 1 && L.nodes[id].kind === 'stitch');
      expect(cover.length).toBe(8);
      for (const id of cover) {
        const m = L.nodes[id];
        expect(m.course).toBe(false);
        expect(Math.min(...ch.map((c) => dist(c, m.legs[0])))).toBeLessThan(0.6);
        // standing up off the loop (rows: up is −y)
        expect(m.y).toBeLessThan(Math.max(...ch.map((c) => c.y)));
      }
      // the loop arches back over the stitches it is slipped into
      const J = g.nodes[g.spaces[sp].chains[6] + 1];
      expect(J.type).toBe('slst');
      const a = J.into[0];
      if (!('node' in a)) throw new Error('slipped into a stitch');
      expect(dist(L.nodes[J.id], L.nodes[a.node])).toBeLessThan(0.3);
    }
  });

  it('the ch-9 loops at the end run back to the picots they are slipped into', () => {
    for (let id = R2.first; id <= R2.last; id++) {
      const n = g.nodes[id];
      if (n.type !== 'slst') continue;
      const a = n.into[0];
      if (!('node' in a) || g.nodes[a.node].type !== 'picot') continue;
      expect(dist(L.nodes[id], L.nodes[a.node]), `${id}`).toBeLessThan(0.8);
    }
  });
});

describe('zone-grammar recipes', () => {
  const THREAD = paramSetById('thread-10_1.5mm')!;
  const doily = (id: string) => {
    const d = DOILY_RECIPES.find((q) => q.id === id)!;
    return compilePattern(generateDoily(d.spec, THREAD).text).pattern!;
  };

  it('tatted-ring rounds: each loop slipped into where its sc was worked stands on it as a ring, covered round', () => {
    for (const id of ['ten-fifteen', 'annulus']) {
      const p = doily(id);
      const g = p.graph, L = lay(p);
      // loops "sc in same st, ch 7, sl st in same st, (5 sc, picot, 4 sc) in last ch-7 sp"
      let n = 0;
      for (const sp of g.spaces) {
        if (sp.kind !== 'chsp' || sp.chains.length < 3) continue;
        const A = g.nodes[sp.chains[0] - 1], J = g.nodes[sp.chains[sp.chains.length - 1] + 1];
        if (!A || !J || J.type !== 'slst' || A.type !== 'sc' || JSON.stringify(J.into) !== JSON.stringify(A.into)) continue;
        const cover = into(g, sp.id).filter((q) => g.nodes[q].round === sp.round);
        if (!cover.length) continue;
        n++;
        const [q] = rings(g, L, [sp.id]);
        expect(q.spread, `${id} ring ${sp.id}`).toBeLessThan(0.02);
        // on its sc: the ring's foot by the sc's top
        expect(dist(q.c, L.nodes[A.id]) - q.r, `${id} ring ${sp.id} on its sc`).toBeLessThan(0.6);
        standsRound(L, cover, q.c, q.r, `${id} ring ${sp.id}`);
      }
      expect(n, id).toBeGreaterThanOrEqual(10);
      // the round of rings is no wider than its rings need (not strung out along the round, every
      // covering stitch a place on the course)
      for (const R of L.rounds) {
        const k = R.index;
        if (k === 0) continue;
        expect(R.r, `${id} ${R.label}`).toBeLessThan(L.rounds[k - 1].r * 2.2 + 3);
      }
    }
  }, 60_000);

  it('a long loop covered with fewer stitches than chains: the stitches along the loop, not fanned from its middle', () => {
    const p = doily('graded-rings');
    const g = p.graph, L = lay(p);
    let n = 0;
    for (const sp of g.spaces) {
      if (sp.chains.length < 8) continue;
      const sts = into(g, sp.id).filter((id) => g.nodes[id].type !== 'slst');
      if (sts.length < 3 || sts.length > sp.chains.length - 2) continue;
      n++;
      for (let i = 1; i < sts.length; i++) expect(dist(L.nodes[sts[i]].legs[0], L.nodes[sts[i - 1]].legs[0])).toBeGreaterThan(0.2);
    }
    expect(n).toBeGreaterThan(0);
  }, 60_000);

  it('an accent band in a light colour shows: its halo edged in a darker shade', () => {
    expect(haloEdge('#f2ead8')).toBeDefined();
    expect(haloEdge('#f7f5f0')).toBeDefined();
    expect(haloEdge('#1f2a4d')).toBeUndefined();
    expect(haloEdge('#c62f2f')).toBeUndefined();
    const m = MANDALA_RECIPES.find((q) => q.spec.rounds.some((r) => r.color === 'B'))!;
    const pat = compilePattern(generateMandala(m.spec, paramSetById(m.paramsId)!).text).pattern!;
    const yarn = yarnColorsOf(pat)!;
    expect(yarn).toBeTruthy();
    const light = yarn.palette.filter((e) => e.hex && haloEdge(e.hex));
    expect(light.length).toBeGreaterThan(0);
    const svg = chartToSvg(layoutChart(pat.graph, paramsFor(pat)), { yarn, legend: false });
    for (const e of light) expect(svg).toContain(`data-color-edge="${e.key}"`);
  }, 60_000);
});

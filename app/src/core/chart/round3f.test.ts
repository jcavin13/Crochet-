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

/** A small doily: Rnds 1–3 a disc of 18 sc, then the round(s) given. */
const disc = (...rounds: string[]): Pattern => {
  const text = [
    'title: Ring round test', 'terms: US', 'hook: 1.5mm', 'params: thread-10_1.5mm', 'notation: 2', '',
    'Rnd 1: mr, ch 1, 6 sc in ring, join. (6)',
    'Rnd 2: ch 1, 2 sc in same st, 2 sc in each st around, join. (12)',
    'Rnd 3: ch 1, sc in same st, 2 sc in next st, *sc in next st, 2 sc in next st* x5, join. (18)',
    ...rounds.map((r, i) => `Rnd ${4 + i}: ${r}`), '',
  ].join('\n');
  const r = compilePattern(text);
  expect(r.pattern, text).toBeTruthy();
  return r.pattern!;
};
const R8 = 'ch 8, sl st in 8th ch from hook to form ring';
// (the tatting ring round of the zone grammar, in its three written forms)
const SLIPPED = disc('ch 1, sc in same st, ch 7, sl st in same st, (4 sc, picot, 4 sc) in last ch-7 sp, ch 3, sk 2 sts, *sc in next st, ch 7, sl st in same st, (4 sc, picot, 4 sc) in last ch-7 sp, ch 3, sk 2 sts* x5, join.', 'sl st in next 5 sts, sl st in next ch-3 sp, ch 1, sc in same sp, ch 7, *sc in next ch-3 sp, ch 7* x5, join.');
const MID = disc(`ch 1, sc in same st, ${R8}, (4 sc, picot, 3 sc, picot, 3 sc) in ring just made, ch 5, sk 1 st, sc in next st, ${R8}, (4 sc, picot, 3 sc, picot, 3 sc) in ring just made, ch 5, *sc in next st, ${R8}, (4 sc, picot, 3 sc, picot, 3 sc) in ring just made, ch 5, sk 1 st, sc in next st, ${R8}, (4 sc, picot, 3 sc, picot, 3 sc) in ring just made, ch 5* x5, join.`);
const JOINED = disc(`ch 1, sc in same st, ${R8}, (4 sc, picot, 3 sc, picot, 3 sc) in ring just made, ch 5, sk 1 st, sc in next st, ${R8}, 4 sc in ring just made, sl st in last picot of 2nd last ring, (3 sc, picot, 3 sc) in ring just made, ch 5, *sc in next st, ${R8}, (4 sc, picot, 3 sc, picot, 3 sc) in ring just made, ch 5, sk 1 st, sc in next st, ${R8}, 4 sc in ring just made, sl st in last picot of 2nd last ring, (3 sc, picot, 3 sc) in ring just made, ch 5* x5, join.`);
// (crowded: a ring on every stitch, large and small by turns — more than the round can lie flat with)
const CROWDED = disc(`ch 1, sc in same st, ${R8}, (3 sc, picot, 2 sc, picot, 3 sc, picot, 2 sc) in ring just made, ch 4, sc in next st, ch 5, sl st in 5th ch from hook to form ring, (2 sc, picot, 2 sc, picot, 2 sc, picot, sc) in ring just made, ch 4, *sc in next st, ${R8}, (3 sc, picot, 2 sc, picot, 3 sc, picot, 2 sc) in ring just made, ch 4, sc in next st, ch 5, sl st in 5th ch from hook to form ring, (2 sc, picot, 2 sc, picot, 2 sc, picot, sc) in ring just made, ch 4* x8, join.`);
// (long loops covered with fewer stitches than chains)
const LONG = disc('ch 1, sc in same st, ch 10, sk 2 sts, *sc in next st, ch 10, sk 2 sts* x5, join.', 'sl st in next ch-10 sp, ch 1, 5 sc in same sp, *5 sc in next ch-10 sp* x5, join.');

/** The rings of round k standing on a stitch (no stem), each with the stitch it stands on and what covers it. */
function ringsOnStitches(g: Graph, k: number) {
  const out: { sp: number; on: number; cover: number[] }[] = [];
  for (const sp of g.spaces) {
    if (sp.round !== k || sp.chains.length < 3) continue;
    const A = g.nodes[sp.chains[0] - 1];
    if (!A || A.type === 'ch' || A.type === 'slst' || A.type === 'picot') continue;
    let ring = sp.kind === 'ring' && !!sp.mid;
    if (!ring && sp.kind === 'chsp') {
      const J = g.nodes[sp.chains[sp.chains.length - 1] + 1];
      ring = !!J && J.type === 'slst' && JSON.stringify(J.into) === JSON.stringify(A.into);
    }
    const cover = into(g, sp.id).filter((q) => g.nodes[q].round === k);
    if (ring && cover.length) out.push({ sp: sp.id, on: A.id, cover });
  }
  return out;
}
/** Nodes of round k (not sl sts) closer than d to one not next to it in working order. */
function crowding(g: Graph, L: ChartLayout, k: number, d: number) {
  const R = g.rounds[k], ids: number[] = [];
  for (let i = R.first; i <= R.last; i++) if (g.nodes[i].type !== 'slst') ids.push(i);
  const bad: string[] = [];
  for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
    if (ids[b] - ids[a] < 2) continue;
    if (dist(L.nodes[ids[a]], L.nodes[ids[b]]) < d) bad.push(`${ids[a]} ${g.nodes[ids[a]].type} / ${ids[b]} ${g.nodes[ids[b]].type}`);
  }
  return bad;
}

describe('tatting ring rounds: rings made on a stitch of the round and covered at once', () => {
  it('each ring a circle standing on its sc, covered round, in all three written forms', () => {
    for (const [name, p, n] of [['slipped back', SLIPPED, 6], ['made mid-round', MID, 12], ['joined', JOINED, 12], ['crowded', CROWDED, 18]] as const) {
      const g = p.graph, L = lay(p);
      const rs = ringsOnStitches(g, 3);
      expect(rs.length, name).toBe(n);
      for (const it of rs) {
        const [q] = rings(g, L, [it.sp]);
        expect(q.spread, `${name} ring ${it.sp} a circle`).toBeLessThan(0.02);
        // on its sc: the ring's foot by the sc's top, beyond the round below
        expect(dist(q.c, L.nodes[it.on]) - q.r, `${name} ring ${it.sp} on its sc`).toBeLessThan(0.9);
        expect(Math.hypot(q.c.x, q.c.y), `${name} ring ${it.sp} beyond its sc`).toBeGreaterThan(Math.hypot(L.nodes[it.on].x, L.nodes[it.on].y));
        standsRound(L, it.cover.filter((id) => g.nodes[id].type !== 'slst'), q.c, q.r, `${name} ring ${it.sp}`);
      }
      expect(crowding(g, L, 3, 0.15), name).toEqual([]);
    }
  });

  it('the round is no wider than its rings need: not strung out along the round', () => {
    for (const [name, p, f] of [['slipped back', SLIPPED, 2.2], ['made mid-round', MID, 2.2], ['joined', JOINED, 2.2], ['crowded', CROWDED, 3]] as const) {
      const L = lay(p);
      expect(L.rounds[3].r, name).toBeLessThan(L.rounds[2].r * f + 3);
    }
  });

  it('rings joined picot to picot lean together: the join on the picot, the ring turned to it', () => {
    const g = JOINED.graph, L = lay(JOINED);
    const joins = g.nodes.filter((n) => n.round === 3 && n.type === 'slst' && 'node' in n.into[0] && g.nodes[(n.into[0] as { node: number }).node].type === 'picot');
    expect(joins.length).toBe(6);
    const free = lay(MID);
    const rs = ringsOnStitches(g, 3), fa = ringsOnStitches(MID.graph, 3);
    expect(fa.length).toBe(rs.length);
    for (const j of joins) {
      const pic = (j.into[0] as { node: number }).node;
      expect(dist(L.nodes[j.id], L.nodes[pic])).toBeLessThan(0.05);
      // the stitches either side of the join, round the second ring, close by the picot
      expect(dist(L.nodes[j.id - 1], L.nodes[pic]), `${j.id} before`).toBeLessThan(1.2);
      expect(dist(L.nodes[j.id + 1], L.nodes[pic]), `${j.id} after`).toBeLessThan(1.2);
      // and the two rings nearer each other than the same rings unjoined
      const ib = rs.findIndex((r) => r.cover.includes(j.id - 1)), ia = rs.findIndex((r) => r.cover.includes(pic - 1));
      expect(ia >= 0 && ib >= 0 && ia !== ib).toBe(true);
      const [qa, qb] = rings(g, L, [rs[ia].sp, rs[ib].sp]);
      const [fqa, fqb] = rings(MID.graph, free, [fa[ia].sp, fa[ib].sp]);
      expect(dist(qa.c, qb.c), `${j.id} rings nearer`).toBeLessThan(dist(fqa.c, fqb.c) - 0.05);
    }
  });

  it('a long loop covered with fewer stitches than chains: the stitches along the loop, not fanned from its middle', () => {
    const g = LONG.graph, L = lay(LONG);
    let n = 0;
    for (const sp of g.spaces) {
      if (sp.chains.length < 8) continue;
      const sts = into(g, sp.id).filter((id) => g.nodes[id].type !== 'slst');
      if (sts.length < 3 || sts.length > sp.chains.length - 2) continue;
      n++;
      for (let i = 1; i < sts.length; i++) expect(dist(L.nodes[sts[i]].legs[0], L.nodes[sts[i - 1]].legs[0])).toBeGreaterThan(0.2);
    }
    expect(n).toBe(6);
  });
});

describe('zone-grammar recipes', () => {
  const THREAD = paramSetById('thread-10_1.5mm')!;
  const all = [
    ...MANDALA_RECIPES.map((m) => ({ id: m.id, p: compilePattern(generateMandala(m.spec, paramSetById(m.paramsId)!).text).pattern! })),
    ...DOILY_RECIPES.map((d) => ({ id: d.id, p: compilePattern(generateDoily(d.spec, THREAD).text).pattern! })),
  ];

  it('every recipe lays out without overlap; its rings, if any, circles standing round on their stitches', () => {
    expect(all.length).toBeGreaterThan(10);
    for (const { id, p } of all) {
      const g = p.graph, L = lay(p);
      for (let k = 0; k < g.rounds.length; k++) {
        expect(crowding(g, L, k, 0.15), `${id} round ${k + 1}`).toEqual([]);
        for (const it of ringsOnStitches(g, k)) {
          const [q] = rings(g, L, [it.sp]);
          expect(q.spread, `${id} ring ${it.sp}`).toBeLessThan(0.02);
          expect(dist(q.c, L.nodes[it.on]) - q.r, `${id} ring ${it.sp} on its sc`).toBeLessThan(0.9);
          for (const c of it.cover) expect(L.nodes[c].course, `${id} ${c} off the course`).toBe(false);
        }
      }
    }
  }, 120_000);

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

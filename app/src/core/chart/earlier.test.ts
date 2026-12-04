/**
 * Charts of notation 3.13 (earlier-round targets, picots and single chains as targets, spine return
 * after a branch): spec/fixtures/extra/earlier. Each must read like a hand-drawn chart — branches
 * on their arm's spine, a round worked behind at its own height and drawn as a layer behind, spikes
 * as elongated symbols reaching down to the round they are worked into, stitches in a picot on it.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { heightOf, paramsFor, stitchParam } from '../params';
import type { Graph, Pattern } from '../graph';
import { chartToSvg, glyph, layoutChart, legendEntries } from './index';
import type { ChartLayout, ChartNode } from './types';

const DIR = fileURLToPath(new URL('../../../../spec/fixtures/extra/earlier/', import.meta.url));
const load = (name: string): Pattern => {
  const r = compilePattern(readFileSync(`${DIR}${name}.cro`, 'utf8'));
  expect(r.pattern, name).toBeTruthy();
  return r.pattern!;
};
const lay = (p: Pattern) => layoutChart(p.graph, paramsFor(p));
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const rad = (a: { x: number; y: number }) => Math.hypot(a.x, a.y);
const roundNodes = (L: ChartLayout, k: number) => L.nodes.slice(L.rounds[k].first, L.rounds[k].last + 1);

describe('branched snowflake: arms with side branches', () => {
  const p = load('branched_snowflake');
  const g = p.graph;
  const L = lay(p);
  const R = L.rounds[1];

  it('the arm round is pointed, one arm per repeat, each arm taking its branches with it', () => {
    expect(R.pointed).toBe(true);
    expect(R.arms!.length).toBe(6);
    for (const a of R.arms!) {
      // the arm runs from its first chain to the last sl st back down the spine
      const kinds = new Set(L.nodes.slice(a.first, a.last + 1).map((m) => m.arm));
      expect([...kinds].sort()).toEqual(['back', 'branch', 'spine', 'tip']);
      expect(g.nodes[a.last].type).toBe('slst');
      expect(g.nodes[a.last + 1].type).toBe('sc'); // "sc in next st": back on the round
    }
    // no branch is laid out as an arm of its own
    expect(R.arms!.every((a) => a.kind === 'spine' && a.spine.length === 8)).toBe(true);
  });

  it('branches leave the spine where they are worked, not as detached clusters', () => {
    for (const a of R.arms!) {
      const spine = a.spine.map((c) => L.nodes[c]);
      const branchCh = L.nodes.slice(a.first, a.last + 1).filter((m) => m.arm === 'branch' && m.kind === 'chain');
      expect(branchCh.length).toBe(6); // two branches of 3 chains
      // every branch's first chain starts next to the spine
      for (const m of branchCh) {
        const prev = L.nodes[m.id - 1];
        if (prev.arm === 'branch' && prev.kind === 'chain') continue;
        expect(Math.min(...spine.map((c) => dist(c, m)))).toBeLessThan(0.7);
      }
      // and the branch stitches sit beside their chain
      for (let id = a.first; id <= a.last; id++) {
        const an = g.nodes[id].into[0];
        if (g.nodes[id].type !== 'sc' || !an || !('node' in an)) continue;
        expect(dist(L.nodes[id].legs[0], L.nodes[an.node])).toBeLessThan(1e-6);
      }
      // the tip: the spine's last chain, the chain skipped at the hook, the picot on its end
      const tip = L.nodes.slice(a.first, a.last + 1).filter((m) => m.arm === 'tip');
      const pic = tip.find((m) => m.kind === 'picot')!;
      expect(pic).toBeTruthy();
      expect(rad(pic)).toBeGreaterThan(Math.max(...spine.map(rad)));
    }
  });

  it('the round after the arms stands on the picots at their tips (not pulled inside)', () => {
    const R3 = L.rounds[2];
    expect(R3.r).toBeGreaterThan(Math.max(...R.arms!.map((a) => a.r1)) - 0.3);
    for (const m of roundNodes(L, 2)) {
      if (m.kind !== 'stitch') continue;
      const an = g.nodes[m.id].into[0];
      expect('node' in an && g.nodes[an.node].type).toBe('picot');
      const pic = L.nodes[(an as { node: number }).node];
      // on the picot's loop, beyond its base, and its own height above it
      expect(dist(m.legs[0], pic)).toBeLessThan(0.5);
      expect(rad(m.legs[0])).toBeGreaterThan(rad(pic));
      expect(rad(m) - rad(m.legs[0])).toBeLessThan(heightOf(paramsFor(p), g.nodes[m.id]) / stitchParam(paramsFor(p), 'sc').width + 0.05);
    }
    // judged by blocking with the arms: no flatness band of its own
    expect(R3.r0).toBe(R3.r);
  });
});

describe('layered flower: rounds worked behind the petals', () => {
  const p = load('layered_flower');
  const g = p.graph;
  const L = lay(p);
  const unit = stitchParam(paramsFor(p), 'sc').width;

  it('a round worked only into an earlier round is a layer behind, at its own height', () => {
    expect(L.rounds.map((r) => !!r.behind)).toEqual([false, false, true, false, true, false]);
    for (const k of [2, 4]) {
      const R = L.rounds[k];
      expect(R.r, R.label).toBeLessThan(L.rounds[k - 1].r);
      for (const m of roundNodes(L, k)) {
        expect(m.behind, `${R.label} node ${m.id}`).toBe(true);
        if (m.kind !== 'stitch') continue;
        // a short stem from what it is worked into, not stretched out to the round before
        const h = heightOf(paramsFor(p), g.nodes[m.id]) / unit;
        expect(dist(m, m.legs[0]), `${R.label} stem`).toBeLessThan(h * 1.2);
      }
      // no band of its own
      expect(R.r0).toBe(R.r);
    }
    // nothing else is behind
    for (const k of [0, 1, 3, 5]) expect(roundNodes(L, k).some((m) => m.behind)).toBe(false);
  });

  it('its loops pass out beyond the front layer, where the next petals are worked', () => {
    for (const [behindK, frontK] of [[2, 1], [4, 3]]) {
      const next = roundNodes(L, behindK + 1).filter((m) => m.kind === 'stitch');
      for (const m of next) expect(rad(m.legs[0])).toBeGreaterThan(L.rounds[frontK].r);
      // the next round's band starts at the front layer, not inside it
      expect(L.rounds[behindK + 1].r0).toBeGreaterThanOrEqual(L.rounds[frontK].r);
    }
  });

  it('is drawn behind: first, lighter, dashed stems, its loops traced', () => {
    const svg = chartToSvg(L);
    expect(svg).toContain('class="sym bh');
    expect(svg).toContain('data-behind="1"');
    const firstSym = svg.indexOf('data-node="');
    const id = Number(svg.slice(firstSym + 11, svg.indexOf('"', firstSym + 11)));
    expect(L.nodes[id].behind).toBe(true);
  });
});

describe('spike stripes: spikes reach down', () => {
  const p = load('spike_stripes');
  const g = p.graph;
  const L = lay(p);

  it('a spike stands as tall as its row and its leg reaches the row it is worked into', () => {
    let spikes = 0;
    for (const [k, below] of [[3, 2], [5, 3]] as const) {
      const ns = roundNodes(L, k).filter((m) => m.kind === 'stitch');
      const plain = ns.filter((m) => !m.spike);
      const sp = ns.filter((m) => m.spike);
      expect(sp.length).toBe(5);
      spikes += sp.length;
      const top = plain.reduce((a, m) => a + m.y, 0) / plain.length;
      for (const m of sp) {
        expect(Math.abs(m.y - top), `row ${k} spike ${m.id} top`).toBeLessThan(0.05);
        // its leg on a stitch of the row `below` rows down
        const an = g.nodes[m.id].into[0] as { node: number };
        expect(g.nodes[an.node].round).toBe(k - below);
        expect(m.legs[0].y).toBeCloseTo(L.nodes[an.node].y, 6);
        expect(m.symbol.key).toBe('sc:spike');
        expect(m.symbol.spike).toBe(true);
      }
    }
    expect(L.nodes.filter((m) => m.spike).length).toBe(spikes);
  });

  it('is drawn as an elongated symbol, with its own legend entry', () => {
    const m = L.nodes.find((n) => n.spike)!;
    const plain: ChartNode = { ...m, spike: undefined, symbol: { ...m.symbol, key: 'sc', spike: undefined } };
    const span = (d: string) => {
      const ys = [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((x) => +x[0]).filter((_, i) => i % 2 === 1);
      return Math.max(...ys) - Math.min(...ys);
    };
    // the spike's glyph reaches down past the row below; the plain sc's is only its cross
    expect(span(glyph(m).stroke)).toBeGreaterThan(dist(m, m.legs[0]));
    expect(span(glyph(plain).stroke)).toBeLessThan(0.5);
    const e = legendEntries(L).find((x) => x.key === 'sc:spike');
    expect(e?.abbr).toBe('spike sc');
  });
});

describe('picot wheel: stitches worked into picots sit on them', () => {
  const p = load('picot_wheel');
  const g = p.graph;
  const L = lay(p);
  const unit = stitchParam(paramsFor(p), 'sc').width;

  it('sc in a picot: its leg on the picot loop, its top its own height above', () => {
    const ns = roundNodes(L, 2).filter((m) => m.kind === 'stitch');
    expect(ns.length).toBe(6);
    for (const m of ns) {
      const an = g.nodes[m.id].into[0] as { node: number };
      const pic = L.nodes[an.node];
      expect(pic.kind).toBe('picot');
      expect(dist(m.legs[0], pic)).toBeLessThan(0.4);
      expect(rad(m.legs[0])).toBeGreaterThan(rad(pic));
      expect(dist(m, m.legs[0])).toBeCloseTo(heightOf(paramsFor(p), g.nodes[m.id]) / unit, 1);
    }
  });

  it('dc in one chain of a chain loop stands on that chain', () => {
    for (const m of roundNodes(L, 3)) {
      if (m.type !== 'dc') continue;
      const an = g.nodes[m.id].into[0] as { node: number };
      expect(g.nodes[an.node].type).toBe('ch');
      expect(dist(m.legs[0], L.nodes[an.node])).toBeLessThan(1e-6);
    }
  });
});

/** A pattern works into an earlier round than the last one (3.13; borders and row ends aside). */
function worksBehind(g: Graph): boolean {
  return g.nodes.some((n) => n.into.some((a) => {
    if ('node' in a) { const t = g.nodes[a.node]; return !a.part && !!t && t.round < n.round - 1; }
    const s = g.spaces[a.space];
    return !!s && s.kind !== 'ring' && s.round < n.round - 1;
  }));
}

describe('earlier-round layout: only where the pattern asks for it, fast and deterministic', () => {
  it('patterns that never work into an earlier round have no behind / spike symbols', () => {
    const dirs = ['../../../../spec/fixtures/', '../../../../spec/fixtures/extra/', '../../../../data/corpus/'].map((d) => fileURLToPath(new URL(d, import.meta.url)));
    let checked = 0;
    for (const d of dirs) {
      if (!existsSync(d)) continue;
      for (const f of readdirSync(d).filter((x) => x.endsWith('.cro')).sort()) {
        const r = compilePattern(readFileSync(d + f, 'utf8'));
        if (!r.pattern || r.pattern.graph.pieces?.length || worksBehind(r.pattern.graph)) continue;
        const L = lay(r.pattern);
        expect(L.nodes.some((m) => m.behind || m.spike), f).toBe(false);
        expect(L.rounds.some((x) => x.behind), f).toBe(false);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it.each(['layered_flower', 'picot_wheel', 'branched_snowflake', 'spike_stripes'])('%s: deterministic, best of 5 under 100 ms', (name) => {
    const p = load(name);
    let best = Infinity;
    let first = '';
    for (let i = 0; i < 5; i++) {
      const t = performance.now();
      const L = lay(p);
      best = Math.min(best, performance.now() - t);
      const s = JSON.stringify(L);
      if (i === 0) first = s;
      else expect(s === first).toBe(true);
      for (const m of L.nodes) for (const v of [m.x, m.y, m.cx, m.cy, m.rot]) expect(Number.isFinite(v)).toBe(true);
    }
    expect(best).toBeLessThan(100);
  });
});

// The time-lapse without a browser: its pace, the parts laid out beside each other, the film file, the growing yarn.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '@/core/notation';
import { apart, type Ball } from './apart';
import { atGrowLink } from './link';
import { mp4, type Frame } from './mp4';
import { growSeconds, paceOf, weights } from './pace';

const preset = (n: string) => compilePattern(readFileSync(new URL(`../../../../data/presets/${n}.cro`, import.meta.url), 'utf8')).pattern!.graph;

describe('pace', () => {
  it('films last 10 to 30 seconds, whatever the number of stitches', () => {
    for (const n of [20, 700, 8000, 25000, 200000]) { const s = growSeconds(n); expect(s).toBeGreaterThanOrEqual(8); expect(s).toBeLessThanOrEqual(24); }
    for (const n of ['doily/spiderweb', 'doily/coaster', 'blanket/giant-granny']) { const p = paceOf(preset(n)); expect(p.total).toBeGreaterThan(10); expect(p.total).toBeLessThan(30); }
  });
  it('makes every stitch once, never goes back, and begins slowly', () => {
    for (const name of ['doily/spiderweb', 'blanket/giant-granny', 'ball/candy-cane']) {
      const g = preset(name), p = paceOf(g);
      let last = 0;
      for (let t = 0; t <= p.total; t += 0.02) { const m = p.made(t); expect(m).toBeGreaterThanOrEqual(last - 1e-6); last = m; }
      expect(p.made(0)).toBe(0); expect(p.made(p.grow)).toBe(g.nodes.length);
      // single stitches can be seen at first; half way there is most of the work still to do
      expect(p.made(1)).toBeLessThan(22); expect(p.made(1)).toBeGreaterThan(1);
      expect(p.made(p.grow / 2)).toBeLessThan(0.45 * g.nodes.length);
    }
  });
  it('passes quickly over equal stitches', () => {
    const g = compilePattern('title: Row\n\nRow 1: ch 41.\nRow 2: sc in 2nd ch from hook, sc in next 39 ch. (40)\n').pattern!.graph, w = weights(g), r = g.rounds[g.rounds.length - 1];
    expect(w[r.last]).toBeLessThan(0.5 * w[r.first]);
  });
  it('parts are made one after the other, then there is time to put them together', () => {
    const g = preset('doily/spiderweb'), n = g.nodes.length, p = paceOf(g, [{ first: 0, last: 299 }, { first: 300, last: 499 }, { first: 500, last: n - 1, like: 1 }]);
    expect(p.join).toBeGreaterThan(1);
    expect(p.stretches).toHaveLength(3);
    p.stretches.forEach((s, k) => { expect(p.made(s.to)).toBe(s.last + 1); if (k) expect(s.from).toBeGreaterThan(p.stretches[k - 1].to); });
    expect(p.made(p.grow)).toBe(n);
  });
});

describe('apart', () => {
  // head, body, muzzle, two ears, two arms, two legs, tail
  const balls: Ball[] = [[0, 50, 0, 50], [0, -45, 0, 42], [0, 40, 45, 20], [30, 105, 0, 16], [-30, 105, 0, 16], [45, -30, 10, 18], [-45, -30, 10, 18], [22, -80, 35, 20], [-22, -80, 35, 20], [0, -70, -50, 25]].map(([x, y, z, r]) => ({ x, y, z, r }));
  const at = apart(balls, 5).map((s, k) => [balls[k].x + s[0], balls[k].y + s[1], balls[k].z + s[2]]);
  it('so does a real fox: long tail behind, legs in front of the body', () => {
    const fox: Ball[] = [[0, 147, 0, 59], [0, 49, 0, 57], [-1, 129, 57, 29], [32, 203, 2, 29], [-31, 205, 1, 29], [48, 63, 7, 33], [-48, 64, 4, 33], [31, 19, 53, 37], [-34, 19, 50, 37], [-1, 34, -80, 52]].map(([x, y, z, r]) => ({ x, y, z, r })), s = apart(fox, 7);
    for (const [a, b] of [[3, 4], [5, 6], [7, 8]]) { expect(fox[a].x + s[a][0]).toBeGreaterThan(0); expect(fox[b].x + s[b][0]).toBeCloseTo(-(fox[a].x + s[a][0]), 3); }
  });
  it('no part covers another, and the largest stays', () => {
    expect(at[0]).toEqual([0, 50, 0]);
    for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1])).toBeGreaterThan(balls[i].r + balls[j].r);
  });
  it('the two of a pair lie opposite each other', () => {
    for (const [a, b] of [[3, 4], [5, 6], [7, 8]]) { expect(at[a][0]).toBeCloseTo(-at[b][0], 3); expect(at[a][1]).toBeCloseTo(at[b][1], 3); expect(at[a][0]).toBeGreaterThan(0); }
  });
});

describe('mp4', () => {
  const frame = (k: number, size: number, at = k): Frame => ({ data: new Uint8Array(size).fill(k + 1), at: Math.round((at * 1e6) / 30), key: k % 4 === 0 });
  const file = (f: Frame[]) => { const parts = mp4({ codec: 'avc1', record: Uint8Array.from([1, 100, 0, 40]), text: 'avc1.640028', width: 1080, height: 1920, fps: 30 }, f), out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
  const u32 = (b: Uint8Array, o: number) => new DataView(b.buffer).getUint32(o), name = (b: Uint8Array, o: number) => String.fromCharCode(...b.subarray(o + 4, o + 8));
  const find = (b: Uint8Array, path: string[], from = 0, to = b.length): number => { for (let o = from; o < to; o += u32(b, o)) if (name(b, o) === path[0]) return path.length === 1 ? o : find(b, path.slice(1), o + 8, o + u32(b, o)); return -1; };
  const stbl = ['moov', 'trak', 'mdia', 'minf', 'stbl'];
  it('the boxes fill the file, the index says where the first picture lies and how long each is', () => {
    const f = [0, 1, 2, 3, 4].map((k) => frame(k, 10 + k)), b = file(f);
    let o = 0; const top: string[] = [];
    while (o < b.length) { top.push(name(b, o)); o += u32(b, o); }
    expect(o).toBe(b.length); expect(top).toEqual(['ftyp', 'moov', 'mdat']);
    const start = u32(b, find(b, [...stbl, 'stco']) + 16);
    expect(start).toBe(find(b, ['mdat']) + 8); expect(b[start]).toBe(1); expect(b[start + 10]).toBe(2);
    const sizes = find(b, [...stbl, 'stsz']);
    expect(u32(b, sizes + 16)).toBe(5); expect(u32(b, sizes + 20 + 4 * 4)).toBe(14);
    const keys = find(b, [...stbl, 'stss']);
    expect([u32(b, keys + 12), u32(b, keys + 16), u32(b, keys + 20)]).toEqual([2, 1, 5]);
    expect(find(b, [...stbl, 'ctts'])).toBe(-1);
  });
  it('pictures that are decoded in another order than they are shown say so', () => {
    const b = file([frame(0, 9, 0), frame(1, 9, 2), frame(2, 9, 1)]), c = find(b, [...stbl, 'ctts']);
    expect([0, 1, 2].map((k) => u32(b, c + 20 + 8 * k) | 0)).toEqual([0, 1000, -1000]);
  });
});

describe('the link to a time-lapse', () => {
  it('is taken out of the address only while the browser still stands there: whoever has gone elsewhere is not thrown back', () => {
    expect(atGrowLink('p-1', '#/sim/p-1?grow=1')).toBe(true);
    expect(atGrowLink('fixture:sc_cone', '#/sim/fixture%3Asc_cone?grow=1')).toBe(true);
    for (const there of ['#/library', '#/sim/p-1', '#/sim/p-2?grow=1', '#/shared?p=zabc', '#/chart/p-1?grow=1', '', '#/sim/%E0%A4%A?grow=1']) expect(atGrowLink('p-1', there), there).toBe(false);
  });
});

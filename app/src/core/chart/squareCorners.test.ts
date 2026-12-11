/**
 * Circle to square (issue C-square-corners, 2026-12-11): once the piece has turned square its
 * corners stay sharp. The corner arc was a fixed share of the round's inradius, so it grew with
 * every round — about 14 units at the blanket's last round, its outer corners drawn rounded, the
 * stitches near them on long curving stems.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { paramsFor } from '../params';
import { compilePattern } from '../notation';
import { layoutChart } from './index';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

describe('C-square-corners: a circle-to-square blanket keeps sharp corners', () => {
  it('the corner arc of every round after the squaring settles at a few units, not a share of the round', () => {
    const p = compilePattern(readFileSync(ROOT + 'data/presets/blanket/circle-to-square.cro', 'utf8')).pattern!;
    const L = layoutChart(p.graph, paramsFor(p));
    /** the corner arc of a round, from its tops: a square of half-side a with corners of radius rc reaches |x| + |y| = 2a − (2 − √2) rc */
    const corner = (k: number) => {
      const R = L.rounds[k];
      const t = L.nodes.slice(R.first, R.last + 1).filter((n) => n.kind === 'stitch');
      const a = Math.max(...t.map((n) => Math.max(Math.abs(n.x), Math.abs(n.y))));
      const m = Math.max(...t.map((n) => Math.abs(n.x) + Math.abs(n.y)));
      return (2 * a - m) / (2 - Math.SQRT2);
    };
    const last = L.rounds.length - 1;
    // (round 13 squares the circle; its corners blend in over the next rounds)
    for (let k = 20; k <= last; k++) expect(corner(k), L.rounds[k].label).toBeLessThan(4);
    // (and the corner arcs do not grow round by round)
    for (let k = 16; k <= last; k++) expect(corner(k), L.rounds[k].label).toBeLessThanOrEqual(corner(k - 1) + 0.5);
  });
});

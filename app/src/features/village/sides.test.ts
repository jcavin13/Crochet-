import { expect, it } from 'vitest';
import { house, tree } from '@/core/village';
import { buildYarnModel, placeFrames } from '@/features/sim/yarnFrames';
import { build } from './build';
import { bySide, seen } from './sides';

it('every stitch is in one group, the back of a piece is hidden from the front, and the front never is', () => {
  for (const d of [house('cottage', 'cream'), tree('frilled', 14)]) {
    const a = build(d); if (!a.ok) throw new Error(a.message);
    const f = placeFrames(buildYarnModel(a.built.network), a.built.positions, [1, 0, 0, 0, 0, 1, 0, -1, 0]), s = bySide(f, a.built.network.graph, (n) => n === 'Chimney', d.what === 'tree'), all = s.groups.flat();
    expect(new Set(all).size).toBe(all.length); expect(all.length).toBe(f.ok.reduce((x, y) => x + y, 0));
    // from the front, a little above: z is to the front
    const on = new Set(s.groups.flatMap((g, k) => (seen(s.ways[k], 0, 120, 600) ? g : []))); expect(on.size).toBeLessThan(0.88 * all.length);
    for (const i of all) if (f.pos[3 * i + 2] > 0.8 * 40 && f.N[3 * i + 2] > 0.9) expect(on.has(i)).toBe(true);
    // from straight above everything may be seen
    expect(s.ways.every((w) => seen(w, 0, 900, 1))).toBe(true);
  }
});

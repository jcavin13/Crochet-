/** What the 3D page says and shows for a stuffed animal. */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '@/core/notation';
import { analyzeFlatness } from '@/core/flatness';
import { paramsFor, simConfig } from '@/core/params';
import { buildNetwork, closedParts, setupToy } from '@/core/sim';
import { setupStuffing } from '@/core/sim/stuff';
import { animal, planAnimal } from '@/core/animal';
import { flatIntended, modeText, pieceKind } from './explain';
import { fillingMesh } from './Filling';
import { stuffedNotes, stuffedSize } from './stuffed';

const c = compilePattern(planAnimal(animal('bear', { sizeCm: 12 })).text), g = c.pattern!.graph, params = paramsFor(c.pattern), net = buildNetwork(g, params, simConfig);

describe('a stuffed animal in the 3D view', () => {
  it('is never taken for flat work, and its modes are worded for it', () => {
    const flat = analyzeFlatness(g, params, { rule: 'v0.4.4' });
    expect(flatIntended(g, flat, params.id)).toBe(false);
    const { sewing: _s, ...bare } = g, kind = pieceKind(g, flat, params.id);
    expect(kind).toMatchObject({ closed: true, sewn: true });
    expect(pieceKind(bare, flat, params.id)).not.toHaveProperty('sewn');
    expect(modeText('stuffed', kind)).toContain('sewn on where the pattern says');
    expect(modeText('stuffed', { ...kind, sewn: undefined })).toContain('Stuffed: the finished piece filled');
  });
  it('says how large it is, what is assumed, and fills only what is stuffed', () => {
    const j = setupToy(net, simConfig, { stretch: 0.08 }, setupStuffing);
    j.run(Infinity);
    const r = j.report();
    expect(stuffedSize(r)).toMatch(/^about \d+\.\d cm tall, \d+\.\d cm wide and \d+\.\d cm deep, everything counted$/);
    expect(stuffedNotes(r).join(' ')).toContain('How it bends at the seam is assumed');
    expect(stuffedNotes({ ...r, leftOut: ['Strap'] }).join(' ')).toContain('Not shown: strap.');
    const s = closedParts(net), names = s.ok ? s.surfaces.map((x) => g.pieces![x.piece].name) : [];
    expect(names).toContain('Left arm');
    expect(names).not.toContain('Left ear');
    // every corner of the filling knows its stitch, so that it can take the yarn's colour
    const m = fillingMesh(s.ok ? s.surfaces[0].surface : (null as never), j.positions(), [1, 0, 0, 0, 1, 0, 0, 0, 1], 1);
    expect(m.particle.length).toBe(m.position.length / 3);
    expect(Array.from(m.particle).filter((p) => p < 0).length).toBeLessThanOrEqual(2);
  });
});

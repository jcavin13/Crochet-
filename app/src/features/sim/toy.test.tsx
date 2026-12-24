/** What the 3D page says and shows for a stuffed animal. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '@/core/notation';
import { analyzeFlatness } from '@/core/flatness';
import { paramsFor, simConfig } from '@/core/params';
import { buildNetwork, closedParts, setupToy } from '@/core/sim';
import { setupStuffing } from '@/core/sim/stuff';
import { animal, planAnimal } from '@/core/animal';
import { flatIntended, modeText, pieceKind } from './explain';
import { marksOf, type Mark } from './Details';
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

describe('one animal after another in the same picture', () => {
  it('eyes, nose and mouth are where they are on that animal, whichever was there before', () => {
    const of = (id: 'penguin' | 'dragon' | 'whale' | 'bear') => {
      const c = compilePattern(planAnimal(animal(id)).text), g = c.pattern!.graph, net = buildNetwork(g, paramsFor(c.pattern!), simConfig), job = setupToy(net, simConfig, { stretch: 0.08 }, setupStuffing); job.run(Infinity);
      return marksOf(job.report().toy!.details, [1, 0, 0, 0, 1, 0, 0, 0, 1], 5, new Map());
    };
    // the way the renderer does it: an object with the same key is used again, and keeps what is not said anew
    const put = (pool: Map<string, THREE.Mesh>, marks: Mark[]) => {
      for (const k of [...pool.keys()]) if (!marks.some((m) => m.key === k)) pool.delete(k);
      return marks.map((m) => { const o = pool.get(m.key) ?? new THREE.Mesh(); pool.set(m.key, o); o.geometry = m.geo; const p: Partial<Mark> = m; if (p.at) o.position.copy(p.at); if (p.turn) o.quaternion.copy(p.turn); if (p.scale) o.scale.set(...p.scale); o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o, true); });
    };
    const all = (['penguin', 'dragon', 'whale', 'bear'] as const).map(of), pool = new Map<string, THREE.Mesh>();
    for (const marks of [...all, ...all.slice().reverse()]) {
      expect(marks.length).toBeGreaterThan(1);
      const here = put(pool, marks), fresh = put(new Map(), marks);
      here.forEach((b, k) => { expect(b.min.distanceTo(fresh[k].min), marks[k].key).toBeLessThan(1e-6); expect(b.max.distanceTo(fresh[k].max), marks[k].key).toBeLessThan(1e-6); });
    }
  }, 60000);
});

// The pictures of the time-lapse without a graphics card: what is drawn, and whether it is in the picture.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { animal, planAnimal } from '@/core/animal';
import type { Pattern } from '@/core/graph';
import { compilePattern } from '@/core/notation';
import { paramsFor, simConfig } from '@/core/params';
import { buildNetwork, setupToy, simulate } from '@/core/sim';
import { setupStuffing } from '@/core/sim/stuff';
import type { Shape } from '@/features/counter/along/shape';
import { GrowStage } from './stage';

const palette = { dark: false } as never;
/** Keeps the camera of the last picture and how much yarn there was. */
function stageOf(pattern: Pattern, shape: Shape) {
  const seen = { cam: new THREE.PerspectiveCamera(), segments: 0 };
  const gl = { render(scene: THREE.Scene, cam: THREE.PerspectiveCamera) { seen.cam = cam.clone(); seen.segments = 0; scene.traverse((o) => { const g = (o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry | undefined; if (o.visible && g?.isInstancedBufferGeometry) seen.segments += g.instanceCount; }); } } as unknown as THREE.WebGLRenderer;
  const stage = new GrowStage(gl, shape, pattern, paramsFor(pattern), 900_000);
  stage.paint(pattern, palette);
  return { stage, seen, spot: (i: number, t: number, v: THREE.Vector3) => (stage as unknown as { spot(i: number, t: number, v: THREE.Vector3): boolean }).spot(i, t, v) };
}
const doily = () => {
  const p = compilePattern(readFileSync(new URL('../../../../spec/fixtures/simple_doily.cro', import.meta.url), 'utf8')).pattern!, params = paramsFor(p);
  return stageOf(p, { network: buildNetwork(p.graph, params, simConfig), kind: 'flat', axis: [0, 0, 1], positions: Float32Array.from(simulate(p, params).positions) });
};
const fox = () => {
  const p = compilePattern(planAnimal(animal('fox')).text).pattern!, network = buildNetwork(p.graph, paramsFor(p), simConfig), job = setupToy(network, simConfig, { stretch: 0.08 }, setupStuffing);
  job.run(Infinity);
  const r = job as unknown as { positions: ArrayLike<number>; report(): { toy?: { details: Shape['details'] } } };
  return stageOf(p, { network, kind: 'stuffed', axis: [0, 0, 1], positions: Float32Array.from(r.positions), details: r.report().toy?.details });
};

function inPicture({ stage, seen, spot }: ReturnType<typeof stageOf>, w: number, h: number) {
  const v = new THREE.Vector3(), n = stage.yarn.model.n;
  let worst = 0;
  for (let t = 0.2; t <= stage.pace.total; t += 0.4) {
    stage.draw({ t }, w, h);
    const made = Math.min(n, Math.floor(stage.pace.made(Math.min(t, stage.pace.grow))));
    for (let i = 0; i < made; i += 7) if (spot(i, t, v)) { v.project(seen.cam); worst = Math.max(worst, Math.abs(v.x), Math.abs(v.y)); }
  }
  return worst;
}

describe('the pictures', () => {
  it('a doily: everything made is always in the picture, square and upright, and it fills the picture at the end', () => {
    const d = doily();
    for (const [w, h] of [[1080, 1080], [1080, 1920]]) { const worst = inPicture(d, w, h); expect(worst).toBeLessThan(1); expect(worst).toBeGreaterThan(0.6); }
  });
  it('an animal: the same for its parts, beside each other and on their way together', () => {
    const f = fox();
    expect(f.stage.parts!.length).toBe(10);
    for (const [w, h] of [[1080, 1080], [1080, 1920]]) expect(inPicture(f, w, h)).toBeLessThan(1);
  }, 120_000);
  it('the same moment gives the same picture, whatever was shown before; more and more yarn is drawn', () => {
    const d = doily(), at = (t: number) => { d.stage.draw({ t, whole: true }, 400, 400); return [d.seen.segments, ...d.seen.cam.position.toArray()]; };
    const once = at(5); at(11); at(1);
    expect(at(5)).toEqual(once);
    let last = -1;
    for (let t = 0; t < d.stage.pace.grow; t += 0.5) { d.stage.draw({ t }, 60, 60); const s = (d.stage.yarn as unknown as { groups: { simple: { segments: number } }[] }).groups.reduce((a, g) => a + g.simple.segments, 0); expect(s).toBeGreaterThanOrEqual(last); last = s; }
  });
});

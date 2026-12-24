// The camera of the 3D view, on the real orbit controls: a turn glides to rest, and a new view stands where it is put.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { describe, expect, it } from 'vitest';
import { aim, cameraAt, glideOf } from './Scene3D';

const UP24 = cameraAt([0, 0, 0], 300, (24 * Math.PI) / 180), high = (c: THREE.Camera) => (180 * Math.atan2(c.position.y, Math.hypot(c.position.x, c.position.z))) / Math.PI;
/** Controls as in the view, the camera 24 degrees up; `drag(deg)` is a drag that turns the ball by so much. */
function view() {
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 5000), controls = new OrbitControls(camera, null);
  controls.enableDamping = true; controls.dampingFactor = glideOf(1 / 60);
  aim(camera, controls, UP24, [0, 0, 0]);
  const drag = (deg: number) => (controls as unknown as { _rotateUp(a: number): void })._rotateUp((deg * Math.PI) / 180);
  const run = (seconds: number, fps: number) => { for (let k = 0; k < Math.round(seconds * fps); k++) { controls.dampingFactor = glideOf(1 / fps); controls.update(); } };
  return { camera, controls, drag, run };
}

describe('the camera of the 3D view', () => {
  it('Reset view while the piece still glides after a drag: it stays where it is put', () => {
    const { camera, controls, drag, run } = view();
    expect(high(camera)).toBeCloseTo(24, 3);
    drag(40); run(0.1, 60);
    expect(high(camera)).toBeGreaterThan(30); expect(high(camera)).toBeLessThan(60); // on its way
    aim(camera, controls, UP24, [0, 0, 0]);
    expect(high(camera)).toBeCloseTo(24, 3);
    run(3, 60);
    expect(high(camera)).toBeCloseTo(24, 3);
    // and the next drag glides as before
    drag(40); run(0.1, 60); expect(high(camera)).toBeLessThan(60); run(3, 60); expect(high(camera)).toBeCloseTo(64, 1);
  });
  it('a slow device: the glide takes as long as on a fast one, not as many frames', () => {
    const after = (fps: number) => { const v = view(); v.drag(40); v.run(1, fps); return high(v.camera); };
    expect(after(60)).toBeCloseTo(64, 1);
    for (const fps of [30, 10, 5, 3]) expect(Math.abs(after(fps) - after(60)), `${fps} frames a second`).toBeLessThan(0.2);
  });
  it('at 60 frames a second and more nothing is new, and after a pause it does not jump', () => {
    expect(glideOf(1 / 60)).toBeCloseTo(0.12, 12); expect(glideOf(1 / 144)).toBe(glideOf(1 / 60)); expect(glideOf(90)).toBe(glideOf(1 / 60));
    expect(glideOf(1 / 10)).toBeGreaterThan(0.5); expect(glideOf(1)).toBeLessThan(1);
  });
});

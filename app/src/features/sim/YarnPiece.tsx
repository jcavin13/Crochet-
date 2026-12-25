// The piece drawn as yarn (yarnScene.ts) inside the 3D view: its strands, lights and shadow.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Network } from '@/core/sim';
import type { ColorInputs } from './topology';
import { yarnColors } from './yarnColors';
import { TOUCH_BUDGET, TRIANGLE_BUDGET, YarnScene } from './yarnScene';

const KEY = new THREE.Vector3(-0.58, 0.7, 0.42).normalize();

/** Counts slow frames in a row (over 55 ms); a quick one takes the count back down. */
export const nextSlow = (n: number, gap: number) => (gap > 55 ? Math.min(6, n + 1) : gap < 30 ? Math.max(0, n - 0.25) : n);

export function YarnPiece({ network, positions, rotation, colors, highlightNode, settled, tip = 0 }: {
  network: Network; positions: Float32Array | null; rotation: number[]; colors: ColorInputs; highlightNode?: number; settled: boolean; /** of the form it lies on, from its middle to its edge */ tip?: number;
}) {
  const gl = useThree((s) => s.gl), invalidate = useThree((s) => s.invalidate), size = useThree((s) => s.size);
  const yarn = useMemo(() => new YarnScene(network, matchMedia('(pointer: coarse)').matches ? TOUCH_BUDGET : TRIANGLE_BUDGET), [network]);
  const key = useRef<THREE.DirectionalLight>(null), floor = useRef<THREE.Mesh>(null), eye = useRef<THREE.DirectionalLight>(null), mark = useRef<THREE.Group>(null);
  const dark = colors.palette.dark;
  useEffect(() => () => yarn.dispose(), [yarn]);

  useEffect(() => {
    // the light does not move, so the shadow is drawn once per shape, not once per frame
    gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.shadowMap.autoUpdate = false;
  }, [gl]);

  // colour alone does not mark a stitch in a many-coloured piece: a ring round it does, from any side
  const hl = highlightNode ?? -1;
  const ringRound = () => { if (mark.current) mark.current.visible = yarn.middle(hl, mark.current.position); };
  useLayoutEffect(() => { ringRound(); invalidate(); });

  // while the simulation runs, redraw no more often than leaves the page free to answer
  const pace = useRef<{ last: number; cost: number; timer?: ReturnType<typeof setTimeout> }>({ last: 0, cost: 0 });
  useLayoutEffect(() => {
    if (!positions) return;
    const p = pace.current;
    clearTimeout(p.timer);
    const run = () => {
      const t = performance.now();
      yarn.tip = tip;
      yarn.place(positions, rotation, settled);
      const L = key.current, F = floor.current;
      if (L && !yarn.box.isEmpty()) {
        const c = yarn.box.getCenter(new THREE.Vector3()), r = 0.55 * yarn.box.getSize(new THREE.Vector3()).length() + 1;
        L.position.copy(c).addScaledVector(KEY, 3 * r); L.target.position.copy(c);
        L.updateMatrixWorld(); L.target.updateMatrixWorld();
        const cam = L.shadow.camera;
        cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 1.5 * r; cam.far = 4.6 * r; cam.updateProjectionMatrix();
        L.shadow.normalBias = 0.35 * yarn.model.r; L.shadow.bias = -0.0004;
        L.shadow.radius = Math.max(1, Math.min(3, (0.9 * yarn.model.r * L.shadow.mapSize.x) / (2 * r)));
        L.shadow.intensity = settled ? 1 : 0;
        if (F) { F.position.set(c.x, yarn.box.min.y - 0.6 * yarn.model.r, c.z); F.scale.setScalar(4 * r); F.visible = settled; F.updateMatrixWorld(); }
      }
      if (settled) gl.shadowMap.needsUpdate = true;
      ringRound();
      p.last = performance.now(); p.cost = p.last - t;
      gl.domElement.dataset.yarn = JSON.stringify(yarn.stats);
      invalidate();
    };
    const wait = settled ? 0 : p.last + 3 * p.cost - performance.now();
    if (wait > 0) p.timer = setTimeout(run, wait); else run();
    return () => clearTimeout(p.timer);
  }, [yarn, positions, rotation, settled, tip, gl, invalidate]);

  useLayoutEffect(() => { yarn.paint(yarnColors(network.nNodes, colors, highlightNode)); invalidate(); }, [yarn, network, colors, highlightNode, invalidate]);

  // on a slow device the picture is drawn coarser while it is being turned, and sharp again at rest
  const ease = useRef<{ last: number; slow: number; coarse: boolean; glide?: boolean; timer?: ReturnType<typeof setTimeout> }>({ last: 0, slow: 0, coarse: false });
  const get = useThree((s) => s.get);
  const setCoarse = useRef((coarse: boolean, dpr: number) => {
    const turn = get().controls as { enableDamping?: boolean } | null, e = ease.current;
    // no glide after letting go when frames are slow: it would go on for many seconds
    if (turn && coarse) { e.glide = turn.enableDamping; turn.enableDamping = false; } else if (turn && e.glide) turn.enableDamping = true;
    e.coarse = coarse;
    gl.setPixelRatio(coarse ? (dpr > 1 ? 1 : 0.6) : dpr);
  });
  useEffect(() => { const e = ease.current, set = setCoarse.current; return () => { clearTimeout(e.timer); if (e.coarse) set(false, get().viewport.dpr); }; }, [get]);
  useFrame(({ camera, viewport }) => {
    const e = ease.current, now = performance.now(), gap = now - e.last;
    e.last = now;
    if (gap < 1500 && settled) e.slow = nextSlow(e.slow, gap);
    const coarse = e.slow >= 3;
    if (coarse !== e.coarse) setCoarse.current(coarse, viewport.dpr);
    clearTimeout(e.timer);
    if (coarse) e.timer = setTimeout(() => { e.slow = 0; e.last = 0; invalidate(); }, Math.max(350, Math.min(1500, 2.5 * gap)));   // longer than a frame, or it would flicker
    // a weak light from over the viewer's shoulder, stronger from below, so the back is not in the dark
    if (eye.current) { eye.current.position.copy(camera.position).sub(yarn.box.getCenter(eye.current.target.position)); eye.current.target.position.set(0, 0, 0); eye.current.intensity = 0.55 + 1.5 * Math.max(0, Math.min(1, -2 * eye.current.position.y / Math.max(1e-6, eye.current.position.length()))); }
    mark.current?.quaternion.copy(camera.quaternion);
    if (yarn.update(camera as THREE.PerspectiveCamera, size.height * gl.getPixelRatio())) invalidate();
    gl.domElement.dataset.yarn = JSON.stringify(yarn.stats);
  });

  return (
    <>
      <hemisphereLight args={[dark ? 0xf2f4ff : 0xffffff, dark ? 0x8a8078 : 0xddd3c8, dark ? 0.9 : 1.0]} />
      <directionalLight ref={key} castShadow intensity={dark ? 2.7 : 2.85} color={0xfff6ea} shadow-mapSize={[2048, 2048]} />
      <directionalLight ref={eye} />
      <primitive object={yarn.group} />
      {/* thin and drawn over everything: light rim and dark core show on any yarn */}
      <group ref={mark} visible={false} scale={hl >= 0 && hl < network.nNodes ? 0.62 * Math.max(network.height[hl], 1.2 * network.width[hl]) + yarn.model.r : 1}>
        <mesh renderOrder={5}><ringGeometry args={[1, 1.3, 40]} /><meshBasicMaterial color={new THREE.Color().setRGB(...colors.palette.bg, THREE.SRGBColorSpace)} transparent depthTest={false} /></mesh>
        <mesh renderOrder={6}><ringGeometry args={[1.06, 1.24, 40]} /><meshBasicMaterial color={new THREE.Color().setRGB(...colors.palette.highlight, THREE.SRGBColorSpace)} transparent depthTest={false} /></mesh>
      </group>
      <mesh ref={floor} rotation-x={-Math.PI / 2} receiveShadow visible={false}>
        <planeGeometry args={[1, 1]} />
        <shadowMaterial transparent opacity={dark ? 0.45 : 0.22} depthWrite={false} />
      </mesh>
    </>
  );
}

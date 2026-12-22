// The piece drawn as yarn (yarnScene.ts) inside the 3D view: its strands, lights and shadow.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Network } from '@/core/sim';
import type { ColorInputs } from './topology';
import { yarnColors } from './yarnColors';
import { YarnScene } from './yarnScene';

const KEY = new THREE.Vector3(-0.5, 0.8, 0.42).normalize();

export function YarnPiece({ network, positions, rotation, colors, highlightNode, settled }: {
  network: Network; positions: Float32Array | null; rotation: number[]; colors: ColorInputs; highlightNode?: number; settled: boolean;
}) {
  const gl = useThree((s) => s.gl), invalidate = useThree((s) => s.invalidate), size = useThree((s) => s.size);
  const yarn = useMemo(() => new YarnScene(network), [network]);
  const key = useRef<THREE.DirectionalLight>(null), floor = useRef<THREE.Mesh>(null);
  const dark = colors.palette.dark;
  useEffect(() => () => yarn.dispose(), [yarn]);

  useEffect(() => {
    // the light does not move, so the shadow is drawn once per shape, not once per frame
    gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.shadowMap.autoUpdate = false;
  }, [gl]);

  // while the simulation runs, redraw no more often than leaves the page free to answer
  const pace = useRef<{ last: number; cost: number; timer?: ReturnType<typeof setTimeout> }>({ last: 0, cost: 0 });
  useLayoutEffect(() => {
    if (!positions) return;
    const p = pace.current;
    clearTimeout(p.timer);
    const run = () => {
      const t = performance.now();
      yarn.place(positions, rotation, settled);
      const L = key.current, F = floor.current;
      if (L && !yarn.box.isEmpty()) {
        const c = yarn.box.getCenter(new THREE.Vector3()), r = 0.5 * yarn.box.getSize(new THREE.Vector3()).length() + 1;
        L.position.copy(c).addScaledVector(KEY, 3 * r); L.target.position.copy(c);
        L.updateMatrixWorld(); L.target.updateMatrixWorld();
        const cam = L.shadow.camera;
        cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 1.5 * r; cam.far = 4.6 * r; cam.updateProjectionMatrix();
        L.shadow.normalBias = 0.35 * yarn.model.r; L.shadow.bias = -0.0004;
        L.shadow.radius = Math.max(1, Math.min(3, (0.9 * yarn.model.r * L.shadow.mapSize.x) / (2 * r)));
        L.shadow.intensity = (window as any).noS ? 0 : settled ? 1 : 0;
        if (F) { F.position.set(c.x, yarn.box.min.y - 0.6 * yarn.model.r, c.z); F.scale.setScalar(4 * r); F.visible = settled; F.updateMatrixWorld(); }
      }
      if (settled) gl.shadowMap.needsUpdate = true;
      p.last = performance.now(); p.cost = p.last - t;
      gl.domElement.dataset.yarn = JSON.stringify(yarn.stats);
      invalidate();
    };
    const wait = settled ? 0 : p.last + 3 * p.cost - performance.now();
    if (wait > 0) p.timer = setTimeout(run, wait); else run();
    return () => clearTimeout(p.timer);
  }, [yarn, positions, rotation, settled, gl, invalidate]);

  useLayoutEffect(() => { yarn.paint(yarnColors(network.nNodes, colors, highlightNode)); invalidate(); }, [yarn, network, colors, highlightNode, invalidate]);

  useFrame(({ camera }) => {
    if (yarn.update(camera as THREE.PerspectiveCamera, size.height * gl.getPixelRatio())) invalidate();
    gl.domElement.dataset.yarn = JSON.stringify(yarn.stats);
  });

  return (
    <>
      <hemisphereLight args={[dark ? 0xf2f4ff : 0xffffff, dark ? 0x8a8078 : 0xb9aa98, dark ? 1.55 : 1.75]} />
      <directionalLight ref={key} castShadow intensity={dark ? 2.2 : 2.1} color={0xfff6ea} shadow-mapSize={[2048, 2048]} />
      <directionalLight position={[60, -80, -40]} intensity={0.9} />
      <primitive object={yarn.group} />
      <mesh ref={floor} rotation-x={-Math.PI / 2} receiveShadow visible={false}>
        <planeGeometry args={[1, 1]} />
        <shadowMaterial transparent opacity={dark ? 0.45 : 0.22} depthWrite={false} />
      </mesh>
    </>
  );
}

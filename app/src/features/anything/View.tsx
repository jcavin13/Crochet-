/** The crocheted piece in 3D, stitch by stitch, with the wish laid over it; and the model by itself. */
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { colorOf } from '@/core/graph';
import Scene3D from '@/features/sim/Scene3D';
import { SvgView } from '@/features/sim/SvgView';
import { usePalette, webglAvailable } from '@/features/sim/SimView';
import { buildTopology, hexRgb, type ColorInputs } from '@/features/sim/topology';
import { keyOfColour } from './useAnything';
import type { Made, Mesh } from './work';

/** Points of the piece in the picture's frame. */
const put = (R: readonly number[], X: Float32Array): Float32Array => { const out = new Float32Array(X.length); for (let i = 0; i < X.length; i += 3) for (let d = 0; d < 3; d++) out[i + d] = R[3 * d] * X[i] + R[3 * d + 1] * X[i + 1] + R[3 * d + 2] * X[i + 2]; return out; };

function useMesh(m: Mesh | undefined, R: readonly number[]) {
  const geo = useMemo(() => { if (!m) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(put(R, m.X), 3)); g.setIndex(new THREE.BufferAttribute(m.T, 1)); g.computeVertexNormals(); return g; }, [m, R]);
  useEffect(() => () => geo?.dispose(), [geo]);
  return geo;
}
/** The wish over the piece: a surface one can see through. */
function Over({ mesh, rotation }: { mesh: Mesh; rotation: readonly number[] }) {
  const geo = useMesh(mesh, rotation), invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => { invalidate(); return () => invalidate(); }, [geo, invalidate]);
  return geo && <mesh geometry={geo} renderOrder={3}><meshStandardMaterial color="#5b84c4" transparent opacity={0.34} depthWrite={false} roughness={0.6} /></mesh>;
}
/** The drawn line over the piece, in front of everything. */
function Line({ segs, rotation }: { segs: Float32Array; rotation: readonly number[] }) {
  const invalidate = useThree((s) => s.invalidate), geo = useMemo(() => {
    const P = put(rotation, segs), n = P.length / 6, r = Math.max(...P.map(Math.abs)) * 0.006, m = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r, 1, 6), new THREE.MeshBasicMaterial({ color: '#2f5fae', depthTest: false, transparent: true, opacity: 1 }), n), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let k = 0; k < n; k++) { a.fromArray(P, 6 * k); b.fromArray(P, 6 * k + 3); const l = a.distanceTo(b); q.setFromUnitVectors(up, b.clone().sub(a).normalize()); M.compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, l * 1.15, 1)); m.setMatrixAt(k, M); }
    m.frustumCulled = false; m.renderOrder = 5;
    return m;
  }, [segs, rotation]);
  useLayoutEffect(() => { invalidate(); return () => { geo.geometry.dispose(); (geo.material as THREE.Material).dispose(); invalidate(); }; }, [geo, invalidate]);
  return <primitive object={geo} />;
}

export default function View({ made, over, reset, spin, colours, onDrawn }: { made: Made; over: boolean; reset: number; spin: number; colours: readonly string[]; onDrawn?: (key: string) => void }) {
  const shape = made.shape!, palette = usePalette(), [failed, setFailed] = useState(false), graph = made.pattern.graph, topology = useMemo(() => buildTopology(shape.network), [shape.network]), inks = colours.join(' ');
  const colors = useMemo<ColorInputs>(() => {
    const rgb = new Map(inks.split(' ').map((h, k) => [keyOfColour(k), hexRgb(h)] as const)), first = hexRgb(inks.split(' ')[0]);
    return { by: 'yarn', palette, slack: shape.network.slack, roundClass: [], strainScale: 1, border: topology.border, piece: topology.piece, yarn: graph.nodes.map((n) => { const k = colorOf(graph, n.id); return (k && rgb.get(k)) || first; }) };
  }, [palette, shape.network, topology, graph, inks]);
  useEffect(() => { const t = requestAnimationFrame(() => onDrawn?.(made.key)); return () => cancelAnimationFrame(t); }, [made.key, shape, onDrawn]);
  const elevation = made.lines ? 0 : 8, turn = made.lines ? 0 : 20;
  if (failed || !webglAvailable()) return <SvgView topology={topology} positions={shape.positions} rotation={made.rotation} colors={colors} elevation={elevation} />;
  return (
    <Scene3D topology={topology} look="yarn" network={shape.network} settled positions={shape.positions} rotation={made.rotation} colors={colors} fitKey={`any ${made.key} ${reset}`} autoFit={false} spin={spin}
      elevation={elevation} turn={turn} distance={made.lines ? 1.05 : 1.14} filling={shape.surfaces} tight onContextLost={() => setFailed(true)}>
      {over && made.over && <Over mesh={made.over} rotation={made.rotation} />}
      {over && made.lines && <Line segs={made.lines} rotation={made.rotation} />}
    </Scene3D>
  );
}

/** x right, y away, z up → the picture. */
const STOOD = [1, 0, 0, 0, 0, 1, 0, -1, 0] as const;
function Turning() {
  const { camera, gl, invalidate } = useThree();
  useEffect(() => { const c = new OrbitControls(camera, gl.domElement); c.enablePan = false; c.rotateSpeed = 0.8; c.addEventListener('change', () => invalidate()); return () => c.dispose(); }, [camera, gl, invalidate]);
  return null;
}
function Body({ mesh }: { mesh: Mesh }) {
  const geo = useMesh(mesh, STOOD), camera = useThree((s) => s.camera) as THREE.PerspectiveCamera, size = useThree((s) => s.size), invalidate = useThree((s) => s.invalidate);
  const fit = useMemo(() => { if (!geo) return null; geo.computeBoundingSphere(); return geo.boundingSphere!; }, [geo]);
  useLayoutEffect(() => { if (!fit) return; const d = (fit.radius / Math.sin((camera.fov * Math.PI) / 360) / Math.min(1, size.width / size.height)) * 1.02; camera.position.set(d * Math.sin(0.35), d * 0.14, d * Math.cos(0.35)); camera.near = d / 100; camera.far = d * 10; camera.lookAt(0, 0, 0); camera.updateProjectionMatrix(); invalidate(); }, [fit, camera, size, invalidate]);
  return geo && fit && <mesh geometry={geo} position={fit.center.clone().negate()}><meshStandardMaterial color="#7f9fce" roughness={0.65} /></mesh>;
}
/** The model as it was understood: closed, in one piece. */
export function ModelView({ mesh }: { mesh: Mesh }) {
  if (!webglAvailable()) return <p className="cx-none">This browser shows no 3D pictures, but the pattern is worked out all the same.</p>;
  return (
    <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: 35 }} gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }} style={{ touchAction: 'none' }} onCreated={({ gl }) => { gl.domElement.setAttribute('role', 'img'); gl.domElement.setAttribute('aria-label', 'Your model. Drag to turn it.'); }}>
      <hemisphereLight args={[0xffffff, 0x8a8f9c, 1.6]} /><directionalLight position={[40, 80, 60]} intensity={1.7} />
      <Body mesh={mesh} /><Turning />
    </Canvas>
  );
}

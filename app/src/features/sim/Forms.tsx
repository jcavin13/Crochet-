// The forms stiffened lace is dried on: a card cone, a ball in it, an egg, a jar; each turned from its outline and put where its piece lies.
import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { outline, scaled, type FormSpec } from '@/core/form/shape';
import { placing, type FormReport } from '@/core/sim';

export interface ShownForms { report: FormReport; names: string[]; color: string }
const ROUND = 96;

/** A body of revolution in the view's frame: its outline turned round the axis, drawn in by a little so that the threads lie on it. */
export function turned(spec: FormSpec, put: (x: number, y: number, z: number) => [number, number, number], R: number[], inset: number): { position: Float32Array; index: number[] } {
  const line = outline(spec, spec.kind === 'jar' ? 2 : 90), P: number[] = [], index: number[] = [], add = (r: number, z: number, a: number) => { const [x, y, h] = put(r * Math.cos(a), r * Math.sin(a), z); P.push(R[0] * x + R[1] * y + R[2] * h, R[3] * x + R[4] * y + R[5] * h, R[6] * x + R[7] * y + R[8] * h); };
  for (const [r, z] of line) for (let k = 0; k < ROUND; k++) add(Math.max(0, r - inset), z - (spec.kind === 'jar' ? 0 : r < inset ? inset : 0), (2 * Math.PI * k) / ROUND);
  // (put may turn a body over; the rings then run the other way round, seen from outside: both sides are drawn)
  for (let i = 0; i + 1 < line.length; i++) for (let k = 0; k < ROUND; k++) { const a = i * ROUND + k, b = i * ROUND + ((k + 1) % ROUND); index.push(a, a + ROUND, b, b, a + ROUND, b + ROUND); }
  return { position: Float32Array.from(P), index };
}

export function Forms({ report, names, color, rotation }: ShownForms & { rotation: number[] }) {
  const invalidate = useThree((s) => s.invalidate);
  const all = useMemo(() => {
    const parts = report.parts.map((p) => ({ spec: p.fits, name: names[p.piece] ?? '' }));
    return parts.flatMap((p, k) => {
      if (p.spec.kind === 'flat') return [];
      const m = turned(p.spec, placing(parts, k), rotation, report.thread * 0.75), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(m.position, 3)); g.setIndex(m.index); g.computeVertexNormals();
      return [{ g, glass: p.spec.kind === 'jar' }];
    });
  }, [report, names, rotation]);
  useLayoutEffect(() => { invalidate(); return () => { all.forEach((x) => x.g.dispose()); invalidate(); }; }, [all, color, invalidate]);
  return <>{all.map(({ g, glass }, k) => (
    <mesh key={k} geometry={g} receiveShadow castShadow={!glass}>
      {glass ? <meshStandardMaterial color={color} roughness={0.15} metalness={0} side={THREE.DoubleSide} /> : <meshStandardMaterial color={color} roughness={0.75} metalness={0} side={THREE.DoubleSide} />}
    </mesh>
  ))}</>;
}
export { scaled };

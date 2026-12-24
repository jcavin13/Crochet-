// Eyes and embroidery on a stuffed animal, where the solver says they sit on the finished object (core/sim/toy.ts).
import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { ShownDetail } from '@/core/sim';

/** A thread's thickness, in stitch widths: a line, and the stitches of a filled shape. */
const LINE = 0.13, SATIN = 0.15;

export function Details({ details, rotation: R, wbar, colours }: { details: ShownDetail[]; rotation: number[]; wbar: number; colours: ReadonlyMap<string, string> }) {
  const invalidate = useThree((s) => s.invalidate);
  const turn = (v: readonly number[]) => new THREE.Vector3(R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]);
  const made = useMemo(() => details.flatMap((d, k) => d.lines.map((line, q) => {
    const color = (d.color && colours.get(d.color)) || '#1d1a19', key = `${k}-${q}`;
    if (d.kind === 'eye') {
      const r = (d.mm ?? 8) / 2, out = turn(line[0].out).normalize(), g = new THREE.SphereGeometry(r, 32, 20);
      // a bead stands half its size out of the fabric, an embroidered dot lies on it
      return { key, geo: g, color: d.stitched ? color : '#0f0e0e', shine: !d.stitched, at: turn(line[0].at).addScaledVector(out, d.stitched ? 0.35 * wbar : 0.3 * wbar + 0.1 * r), turn: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), out), flat: d.stitched ? 0.35 : 0.62 };
    }
    const t = (d.kind === 'filled' ? SATIN : LINE) * wbar, pts = line.map((p) => turn(p.at).addScaledVector(turn(p.out), (d.kind === 'filled' ? 0.4 * wbar : 0.3 * wbar) + 0.5 * t));
    return { key, geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(4, 3 * pts.length), t, 8), color, shine: false, at: undefined, turn: undefined, flat: 1 };
  })), [details, R, wbar, colours]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { invalidate(); return () => made.forEach((m) => m.geo.dispose()); }, [made, invalidate]);
  return <>{made.map((m) => (
    <mesh key={m.key} geometry={m.geo} castShadow receiveShadow={!m.shine} position={m.at} quaternion={m.turn} scale={[1, 1, m.flat]}>
      <meshStandardMaterial color={m.color} roughness={m.shine ? 0.18 : 0.95} metalness={0} />
    </mesh>
  ))}</>;
}

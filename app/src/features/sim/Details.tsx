// Eyes and embroidery on a stuffed animal, where the solver says they sit on the finished object (core/sim/toy.ts).
import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { ShownDetail } from '@/core/sim';

/** A thread's thickness, in stitch widths: a line, and the stitches of a filled shape. */
const LINE = 0.13, SATIN = 0.15;

export interface Mark { key: string; geo: THREE.BufferGeometry; color: string; shine: boolean; at: THREE.Vector3; turn: THREE.Quaternion; scale: [number, number, number] }

/**
 * What is drawn, one object for each eye and each thread. Every one says where it is, how it is turned and how large, even where that is
 * "as it is": when another animal comes into the same picture, an object keeps whatever is not said anew, and a mouth would hang where an eye was.
 */
export function marksOf(details: readonly ShownDetail[], R: readonly number[], wbar: number, colours: ReadonlyMap<string, string>): Mark[] {
  const turn = (v: readonly number[]) => new THREE.Vector3(R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]);
  return details.flatMap((d, k) => d.lines.map((line, q): Mark => {
    const color = (d.color && colours.get(d.color)) || '#1d1a19', key = `${d.kind}-${k}-${q}`;
    if (d.kind === 'eye') {
      const r = (d.mm ?? 8) / 2, out = turn(line[0].out).normalize(), g = new THREE.SphereGeometry(r, 32, 20);
      // a bead stands half its size out of the fabric (a small one lies on the yarn, or its rim would sink between the stitches), an embroidered dot lies on it
      return { key, geo: g, color: d.stitched ? color : '#0f0e0e', shine: !d.stitched, at: turn(line[0].at).addScaledVector(out, d.stitched ? 0.35 * wbar : Math.max(0.4 * wbar + 0.12 * r, 0.84 * wbar - 0.37 * r)), turn: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), out), scale: [1, 1, d.stitched ? 0.35 : 0.62] };
    }
    const t = (d.kind === 'filled' ? SATIN : LINE) * wbar, pts = line.map((p) => turn(p.at).addScaledVector(turn(p.out), 0.4 * wbar + 0.5 * t));
    return { key, geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(4, 3 * pts.length), t, 8), color, shine: false, at: new THREE.Vector3(), turn: new THREE.Quaternion(), scale: [1, 1, 1] };
  }));
}

export function Details({ details, rotation: R, wbar, colours }: { details: ShownDetail[]; rotation: number[]; wbar: number; colours: ReadonlyMap<string, string> }) {
  const invalidate = useThree((s) => s.invalidate);
  const made = useMemo(() => marksOf(details, R, wbar, colours), [details, R, wbar, colours]);
  useLayoutEffect(() => { invalidate(); return () => made.forEach((m) => m.geo.dispose()); }, [made, invalidate]);
  return <>{made.map((m) => (
    <mesh key={m.key} geometry={m.geo} castShadow receiveShadow={!m.shine} position={m.at} quaternion={m.turn} scale={m.scale}>
      <meshStandardMaterial color={m.color} roughness={m.shine ? 0.18 : 0.95} metalness={0} />
    </mesh>
  ))}</>;
}

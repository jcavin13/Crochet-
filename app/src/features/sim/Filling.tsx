// The stuffing inside a stuffed piece: a plain solid surface just inside the fabric, so the gaps
// between the stitches show filling and not the far wall.
import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { ClosedSurface } from '@/core/sim';

/**
 * The surface's triangles as far as the piece is shown, moved `inset` inward along its normals: flat
 * positions in the view's frame. A piece shown up to an earlier round gets a flat lid there.
 */
export function fillingMesh(s: ClosedSurface, X: ArrayLike<number>, R: number[], inset: number): { position: Float32Array; normal: Float32Array; index: number[]; /** the particle of every corner; −1: the middle of a lid */ particle: Int32Array } {
  const place = new Map<number, number>(), P: number[] = [], index: number[] = [];
  const here = (p: number) => Number.isFinite(X[3 * p]);
  const add = (x: number, y: number, z: number) => { P.push(R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z); return P.length / 3 - 1; };
  const at = (p: number) => { let k = place.get(p); if (k === undefined) { k = add(X[3 * p], X[3 * p + 1], X[3 * p + 2]); place.set(p, k); } return k; };
  const lid = (rim: number[], turn: 1 | -1) => {
    const m = [0, 1, 2].map((d) => rim.reduce((t, p) => t + X[3 * p + d], 0) / rim.length), c = add(m[0], m[1], m[2]);
    rim.forEach((a, k) => { const b = rim[(k + 1) % rim.length]; if (turn > 0) index.push(at(a), at(b), c); else index.push(at(b), at(a), c); });
  };
  for (let t = 0; t < s.tri.length; t += 3) if (here(s.tri[t]) && here(s.tri[t + 1]) && here(s.tri[t + 2])) index.push(at(s.tri[t]), at(s.tri[t + 1]), at(s.tri[t + 2]));
  for (const l of s.lids) if (l.turn > 0 && l.rim.every(here)) lid(l.rim, 1);
  const last = s.rounds.filter((r) => r.every(here)).pop();
  if (last) lid(last, -1);
  const position = Float32Array.from(P), normal = new Float32Array(P.length);
  for (let t = 0; t < index.length; t += 3) {
    const a = 3 * index[t], b = 3 * index[t + 1], c = 3 * index[t + 2];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const q of [a, b, c]) { normal[q] += nx; normal[q + 1] += ny; normal[q + 2] += nz; }
  }
  for (let q = 0; q < normal.length; q += 3) {
    const l = Math.hypot(normal[q], normal[q + 1], normal[q + 2]) || 1;
    for (let d = 0; d < 3; d++) { normal[q + d] /= l; position[q + d] -= inset * normal[q + d]; }
  }
  const particle = new Int32Array(P.length / 3).fill(-1);
  for (const [p, k] of place) particle[k] = p;
  return { position, normal, index, particle };
}

/** What the gaps between the stitches show: the stuffing, or the dark inside of a piece that is worn hollow. */
export type Inside = 'stuffing' | 'dark';
/** The colour of the filling, in the light and in the dark theme. */
export const fillingColor = (inside: Inside, dark: boolean) => (inside === 'dark' ? 0x2b2622 : dark ? 0xd8d4cc : 0xe9e5dc);

/** How dark the ground of a tightly worked fabric looks between its stitches, against the yarn. */
const GROUND = 0.5;

/** `yarn`: the yarn colour of every stitch. A stuffed animal is worked so tightly that no stuffing shows: the gaps are drawn in its own colour, in shade. */
export function Filling({ surfaces, positions, rotation, inset, dark, inside = 'stuffing', yarn }: { surfaces: ClosedSurface[]; positions: Float32Array; rotation: number[]; inset: number; dark: boolean; inside?: Inside; yarn?: ((readonly number[]) | null)[] }) {
  const invalidate = useThree((s) => s.invalidate);
  const geo = useMemo(() => surfaces.map((s) => {
    const m = fillingMesh(s, positions, rotation, inset), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3)); g.setIndex(m.index);
    if (yarn) {
      const col = new Float32Array(3 * m.particle.length), c = new THREE.Color();
      let last: readonly number[] = [0.6, 0.6, 0.6];
      m.particle.forEach((p, k) => { last = (p >= 0 && yarn[p]) || last; c.setRGB(last[0], last[1], last[2], THREE.SRGBColorSpace); col[3 * k] = GROUND * c.r; col[3 * k + 1] = GROUND * c.g; col[3 * k + 2] = GROUND * c.b; });
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    return g;
  }), [surfaces, positions, rotation, inset, yarn]);
  useLayoutEffect(() => { invalidate(); return () => geo.forEach((g) => g.dispose()); }, [geo, invalidate]);
  return <>{geo.map((g, k) => (
    <mesh key={k} geometry={g} receiveShadow>
      <meshStandardMaterial key={yarn ? 'yarn' : 'filling'} color={yarn ? 0xffffff : fillingColor(inside, dark)} vertexColors={!!yarn} roughness={1} metalness={0} />
    </mesh>
  ))}</>;
}

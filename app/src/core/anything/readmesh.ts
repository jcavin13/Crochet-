/**
 * A 3D model from a file on the device: STL (both kinds), OBJ, GLB without compression. Only the triangles are read; colours, materials
 * and movement are left aside. Nothing is sent anywhere. Pure.
 */
import { ShapeError } from './outline';

/** Triangles as they stand in the file: nine numbers each. */
export interface Soup { T: Float64Array; /** the way up in files of this kind */ up: 'y' | 'z' }
export const MAX_BYTES = 30e6, MAX_TRIANGLES = 700000;
const no = (why: string): never => { throw new ShapeError(why); };

export function readModel(name: string, data: ArrayBuffer): Soup {
  const kind = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? '';
  if (data.byteLength > MAX_BYTES) no(`This file is ${Math.round(data.byteLength / 1e6)} MB. Up to ${MAX_BYTES / 1e6} MB can be read here: save it with fewer triangles first.`);
  if (data.byteLength < 15) no('This file is empty.');
  const s = kind === 'stl' ? stl(data) : kind === 'obj' ? obj(data) : kind === 'glb' ? glb(data) : no(kind === 'gltf' ? 'A .gltf file keeps its shape in other files beside it. Save the model as .glb, .stl or .obj.' : 'Open a model saved as .stl, .obj or .glb.');
  if (s.T.length < 36) no('No triangles were found in this file.');
  for (let i = 0; i < s.T.length; i++) if (!Number.isFinite(s.T[i]) || Math.abs(s.T[i]) > 1e12) no('This file has places in it that are no numbers. It seems to be damaged.');
  return s;
}
const tooMany = (n: number) => { if (n > MAX_TRIANGLES) no(`This model has ${n.toLocaleString('en')} triangles. Up to ${MAX_TRIANGLES.toLocaleString('en')} can be read here: save it with fewer first.`); };

function stl(data: ArrayBuffer): Soup {
  const v = new DataView(data), n = data.byteLength >= 84 ? v.getUint32(80, true) : 0;
  // (a text file may begin with the same word as a binary one: the length tells them apart)
  if (n && data.byteLength >= 84 + 50 * n) {
    tooMany(n);
    const T = new Float64Array(9 * n);
    for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) T[9 * t + k] = v.getFloat32(84 + 50 * t + 12 + 4 * k, true);
    return { T, up: 'z' };
  }
  const text = new TextDecoder().decode(data), out: number[] = [], re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
  if (!/^\s*solid/.test(text)) no('This STL file ends too early or is damaged.');
  for (let m = re.exec(text); m; m = re.exec(text)) { out.push(Number(m[1]), Number(m[2]), Number(m[3])); if (out.length > 9 * MAX_TRIANGLES) tooMany(out.length / 9); }
  return { T: Float64Array.from(out.slice(0, out.length - (out.length % 9))), up: 'z' };
}
function obj(data: ArrayBuffer): Soup {
  const V: number[] = [], out: number[] = [];
  for (const line of new TextDecoder().decode(data).split('\n')) {
    if (line.startsWith('v ')) { const p = line.trim().split(/\s+/); V.push(Number(p[1]), Number(p[2]), Number(p[3])); }
    else if (line.startsWith('f ')) {
      const ids = line.trim().split(/\s+/).slice(1).map((x) => { const i = parseInt(x, 10); return i < 0 ? V.length / 3 + i : i - 1; });
      if (ids.some((i) => !(i >= 0 && 3 * i < V.length))) no('This OBJ file names points it does not have. It seems to be damaged.');
      for (let k = 1; k + 1 < ids.length; k++) for (const i of [ids[0], ids[k], ids[k + 1]]) out.push(V[3 * i], V[3 * i + 1], V[3 * i + 2]);
      if (out.length > 9 * MAX_TRIANGLES) tooMany(out.length / 9);
    }
  }
  return { T: Float64Array.from(out), up: 'y' };
}

interface Gltf { extensionsRequired?: string[]; scene?: number; scenes?: { nodes?: number[] }[]; nodes?: { mesh?: number; children?: number[]; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[]; meshes?: { primitives: { attributes: Record<string, number>; indices?: number; mode?: number }[] }[]; accessors?: { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean }[]; bufferViews?: { byteOffset?: number; byteStride?: number; byteLength: number }[] }
function glb(data: ArrayBuffer): Soup {
  const v = new DataView(data);
  if (v.getUint32(0, true) !== 0x46546c67 || v.getUint32(4, true) !== 2) no('This is not a GLB file of version 2.');
  let json: Gltf | null = null, bin = -1;
  for (let at = 12; at + 8 <= data.byteLength;) { const l = v.getUint32(at, true), kind = v.getUint32(at + 4, true); if (at + 8 + l > data.byteLength) no('This GLB file ends too early.'); if (kind === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(data, at + 8, l))) as Gltf; else if (kind === 0x004e4942 && bin < 0) bin = at + 8; at += 8 + l + ((4 - (l % 4)) % 4); }
  const g = json ?? no('This GLB file has no description of its model.');
  if (g.extensionsRequired?.some((x) => /draco|meshopt|quantization/i.test(x))) no('This GLB file is compressed. Save the model without compression, or as .stl.');
  const read = (i: number): { n: number; at: (k: number, c: number) => number } => {
    const a = g.accessors![i], b = a.bufferView === undefined ? undefined : g.bufferViews![a.bufferView], size = ({ 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 } as Record<number, number>)[a.componentType], wide = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as Record<string, number>)[a.type] ?? 1, step = b?.byteStride ?? size * wide, o = bin + (b?.byteOffset ?? 0) + (a.byteOffset ?? 0);
    if (!b || bin < 0 || o + step * (a.count - 1) + size * wide > data.byteLength) no('This GLB file is not complete.');
    return { n: a.count, at: (k, c) => { const q = o + k * step + c * size; return a.componentType === 5126 ? v.getFloat32(q, true) : a.componentType === 5125 ? v.getUint32(q, true) : a.componentType === 5123 ? v.getUint16(q, true) : a.componentType === 5122 ? v.getInt16(q, true) : a.componentType === 5120 ? v.getInt8(q) : v.getUint8(q); } };
  };
  const out: number[] = [], mul = (a: number[], b: number[]) => Array.from({ length: 16 }, (_, k) => { let s = 0; for (let j = 0; j < 4; j++) s += a[4 * j + (k % 4)] * b[4 * Math.floor(k / 4) + j]; return s; }), ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const visit = (i: number, M: number[], deep: number) => {
    const n = g.nodes?.[i]; if (!n || deep > 60) return;
    let L = n.matrix;
    if (!L) { const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], s = n.scale ?? [1, 1, 1], t = n.translation ?? [0, 0, 0]; L = [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1]; }
    const W = mul(M, L);
    for (const p of n.mesh === undefined ? [] : g.meshes![n.mesh].primitives) {
      if ((p.mode ?? 4) !== 4) continue;
      const P = read(p.attributes.POSITION), I = p.indices === undefined ? null : read(p.indices), m = I ? I.n : P.n; tooMany((out.length / 9) + m / 3);
      for (let k = 0; k < m - (m % 3); k++) { const q = I ? I.at(k, 0) : k; if (q >= P.n) no('This GLB file names points it does not have.'); const a = [P.at(q, 0), P.at(q, 1), P.at(q, 2)]; for (let d = 0; d < 3; d++) out.push(W[d] * a[0] + W[4 + d] * a[1] + W[8 + d] * a[2] + W[12 + d]); }
    }
    for (const c of n.children ?? []) visit(c, W, deep + 1);
  };
  const roots = g.scenes?.[g.scene ?? 0]?.nodes ?? g.nodes?.map((_, i) => i).filter((i) => !g.nodes!.some((n) => n.children?.includes(i))) ?? [];
  for (const r of roots) visit(r, ONE, 0);
  return { T: Float64Array.from(out), up: 'y' };
}

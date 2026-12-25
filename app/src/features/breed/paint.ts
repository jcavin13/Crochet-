/**
 * A quick picture of a stuffed animal on a flat canvas, for a litter of six on a phone: no WebGL, about as long as a blink. Every stitch is there, at the place
 * the Stuffed view puts it, as one small rounded tuft in the colour of its yarn, lit from the upper left; the ones behind are painted over by the
 * ones in front. The turning 3D view of the animal page draws the yarn itself; this does not try to.
 */
import type { Shape } from '@/features/animals/work';
import type { Pattern } from '@/core/graph';
import { colorOf } from '@/core/graph';

type V = [number, number, number];
/** What is used of a canvas, so that a test can write the same picture down. */
export type Pen = Pick<CanvasRenderingContext2D, 'fillStyle' | 'strokeStyle' | 'lineWidth' | 'lineCap' | 'lineJoin' | 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'fill' | 'stroke' | 'ellipse'>;

const TURN = (24 * Math.PI) / 180, TILT = (13 * Math.PI) / 180;
const unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const LIGHT = unit([-0.45, 0.62, 0.72]);
const inks = new Map<string, V>(), rgb = (hex: string): V => { let v = inks.get(hex); if (!v) inks.set(hex, v = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)) as V); return v; };
/** A colour in light (1: as it is), a little warmer in the sun and cooler in the shade. */
const lit = (hex: string, l: number): string => { const c = rgb(hex); return `rgb(${c.map((v, k) => Math.round(Math.max(0, Math.min(255, l <= 1 ? v * l + (1 - l) * [28, 24, 40][k] * 0.5 : v + (255 - v) * (l - 1))))).join(' ')})`; };

export function paintAnimal(pen: Pen, size: number, pattern: Pattern, shape: Shape, colours: ReadonlyMap<string, string>, o: { turn?: number } = {}): void {
  const g = pattern.graph, X = shape.positions, n = Math.min(g.nodes.length, X.length / 3), turn = TURN + (o.turn ?? 0), ct = Math.cos(turn), st = Math.sin(turn), ce = Math.cos(TILT), se = Math.sin(TILT);
  // seen from the front (−y), its own left side to the right of the picture; right, up, towards the eye
  const view = (x: number, y: number, z: number): V => { const f = -y, a = ct * x + -st * f, b = st * x + ct * f; return [a, z * ce - b * se, z * se + b * ce]; };
  const P: (V | null)[] = Array.from({ length: n }, (_, i) => (Number.isFinite(X[3 * i]) ? view(X[3 * i], X[3 * i + 1], X[3 * i + 2]) : null));
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const p of P) if (p) { lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])]; hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])]; }
  const k = (0.9 * size) / Math.max(hi[0] - lo[0], hi[1] - lo[1], 1), cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, at = (p: readonly number[]): [number, number] => [size / 2 + k * (p[0] - cx), size / 2 - k * (p[1] - cy)];
  const width = shape.network.width, hex = (i: number) => colours.get(colorOf(g, i) ?? '') ?? '#c8b8a0';

  /* which way each stitch faces: across to its neighbour in the round, and along to the round below */
  const N: (V | null)[] = Array(n).fill(null), mids: { d: number; go: () => void }[] = [], U: (V | null)[] = Array(n).fill(null);
  for (const piece of g.pieces ?? [{ firstRound: 0, lastRound: g.rounds.length - 1 }]) {
    const rounds: number[][] = [];
    for (let r = piece.firstRound; r <= piece.lastRound; r++) { const l: number[] = []; for (let i = g.rounds[r].first; i <= g.rounds[r].last; i++) if (P[i]) l.push(i); if (l.length) rounds.push(l); }
    const flat: V[] = []; let turnOut = 0;
    const centre: V = [0, 0, 0]; let c = 0; for (const l of rounds) for (const i of l) { for (let q = 0; q < 3; q++) centre[q] += P[i]![q]; c++; } for (let q = 0; q < 3; q++) centre[q] /= c || 1;
    rounds.forEach((l, r) => {
      const below = rounds[r - 1], above = rounds[r + 1];
      l.forEach((i, j) => {
        const a = P[l[(j + l.length - 1) % l.length]]!, b = P[l[(j + 1) % l.length]]!, near = (m?: number[]) => (m ? P[m[Math.min(m.length - 1, Math.floor(((j + 0.5) / l.length) * m.length))]]! : P[i]!), u = near(above), v = near(below);
        const along: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], up: V = [u[0] - v[0], u[1] - v[1], u[2] - v[2]], m = unit(cross(along, up));
        N[i] = m; U[i] = up; flat.push(m); const p = P[i]!; turnOut += m[0] * (p[0] - centre[0]) + m[1] * (p[1] - centre[1]) + m[2] * (p[2] - centre[2]);
      });
    });
    // a part laid on has no inside: it is seen
    const spread = Math.abs(flat.reduce((s, m) => s + m[0] * flat[0][0] + m[1] * flat[0][1] + m[2] * flat[0][2], 0) / (flat.length || 1)), laid = (spread > 0.9);
    const sign = laid ? (flat.reduce((s, m) => s + m[2], 0) >= 0 ? 1 : -1) : turnOut >= 0 ? 1 : -1;
    for (const l of rounds) for (const i of l) { const m = N[i]!; N[i] = [sign * m[0], sign * m[1], sign * m[2]]; }
    // the first ring, drawn shut
    if (rounds[0]) {
      const l = rounds[0], c0 = [0, 1, 2].map((q) => l.reduce((t, i) => t + P[i]![q], 0) / l.length) as V, out = laid ? 1 : unit([c0[0] - centre[0], c0[1] - centre[1], c0[2] - centre[2]])[2];
      if (out > -0.2) { const w0 = 0.75 * width[l[0]] * k, face = N[l[0]]!, light = Math.max(0, face[0] * LIGHT[0] + face[1] * LIGHT[1] + face[2] * LIGHT[2]), col = hex(l[0]); mids.push({ d: c0[2] - 0.1 * width[l[0]], go: () => { const [x, y] = at(c0); pen.fillStyle = lit(col, 0.6 + 0.4 * light); pen.beginPath(); pen.ellipse(x, y, w0, w0, 0, 0, 2 * Math.PI); pen.fill(); } }); }
    }
  }

  /* the skin under the stitches, so that nothing shines through */
  for (const s of shape.surfaces) for (let t = 0; t < s.tri.length; t += 3) {
    const i = s.tri[t], a = P[i], b = P[s.tri[t + 1]], c = P[s.tri[t + 2]];
    if (!a || !b || !c) continue;
    const face = N[i]; if (face && face[2] < -0.35) continue;
    const l = face ? Math.max(0, face[0] * LIGHT[0] + face[1] * LIGHT[1] + face[2] * LIGHT[2]) : 0.5;
    mids.push({ d: (a[2] + b[2] + c[2]) / 3 - 0.5 * width[i], go: () => { pen.fillStyle = pen.strokeStyle = lit(hex(i), 0.42 + 0.3 * l); pen.lineWidth = 1; pen.beginPath(); pen.moveTo(...at(a)); pen.lineTo(...at(b)); pen.lineTo(...at(c)); pen.closePath(); pen.fill(); pen.stroke(); } });
  }
  /* one tuft for every stitch */
  for (let i = 0; i < n; i++) {
    const p = P[i], m = N[i]; if (!p || !m || m[2] < -0.25) continue;
    const u = U[i]!, l = Math.max(0, m[0] * LIGHT[0] + m[1] * LIGHT[1] + m[2] * LIGHT[2]), big = /bobble|popcorn|puff|cl/.test(String(g.nodes[i].type)) || (g.nodes[i] as { cluster?: unknown }).cluster ? 1.5 : 1, w = 0.6 * width[i] * k * big;
    const a = Math.atan2(-u[1], u[0]), short = Math.max(0.34, Math.sqrt(Math.max(0, 1 - (unit(u)[2]) ** 2))), wide = Math.max(0.4, Math.abs(m[2]) ** 0.4), col = hex(i);
    mids.push({ d: p[2] + (big - 1) * width[i], go: () => {
      const [x, y] = at(p);
      pen.fillStyle = lit(col, 0.5 + 0.34 * l); pen.beginPath(); pen.ellipse(x, y, w * short, w * wide, a, 0, 2 * Math.PI); pen.fill();
      pen.fillStyle = lit(col, 0.72 + 0.42 * l); pen.beginPath(); pen.ellipse(x - 0.12 * w, y - 0.16 * w, 0.74 * w * short, 0.7 * w * wide, a, 0, 2 * Math.PI); pen.fill();
    } });
  }
  /* eyes, nose, mouth, whiskers */
  for (const d of shape.report.toy?.details ?? []) for (const line of d.lines) {
    if (!line.length) continue;
    const pts = line.map((q) => view(q.at[0], q.at[1], q.at[2])), out = view(line[0].out[0], line[0].out[1], line[0].out[2]);
    if (out[2] < -0.1) continue;
    const near = Math.max(...pts.map((q) => q[2])) + 1.4 * width[0];
    if (d.kind === 'eye') mids.push({ d: near, go: () => {
      const [x, y] = at(pts[0]), r = ((d.mm ?? 8) / 2) * k;
      pen.fillStyle = '#211d1c'; pen.beginPath(); pen.ellipse(x, y, r * Math.max(0.55, Math.abs(out[2]) ** 0.5), r, 0, 0, 2 * Math.PI); pen.fill();
      if (!d.stitched) { pen.fillStyle = '#ffffffd0'; pen.beginPath(); pen.ellipse(x - 0.3 * r, y - 0.34 * r, 0.26 * r, 0.26 * r, 0, 0, 2 * Math.PI); pen.fill(); }
    } });
    else mids.push({ d: near, go: () => {
      const c = colours.get(d.color ?? 'K') ?? '#2a2624', path = () => { pen.beginPath(); pts.forEach((q, j) => (j ? pen.lineTo(...at(q)) : pen.moveTo(...at(q)))); };
      pen.strokeStyle = c; pen.lineCap = pen.lineJoin = 'round'; pen.lineWidth = Math.max(1.2, 0.26 * width[0] * k); path();
      if (d.kind === ('nose' as string) || d.what === 'nose') { pen.closePath(); pen.fillStyle = c; pen.fill(); }
      pen.stroke();
    } });
  }
  mids.sort((a, b) => a.d - b.d); for (const m of mids) m.go();
}

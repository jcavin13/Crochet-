/**
 * The quick drawing of lace on its form: every stitch as a line from its foot to its top, every chain loop as a hanging line, laid on the form
 * where the pencil puts them (core/form) and seen from the front, a little from above. No springs, so it is there at once. Pure.
 */
import { inksAt } from '@/core/ball/ink';
import { outline, Profile, type FormPlan, type FormSpec } from '@/core/form';
import type { BallRound } from '@/core/ball/types';
import { placing } from '@/core/sim/onForm';
import type { Lines } from '@/features/balls/drawing';

export interface Drawing {
  /** The form's outline, one closed path for each of its rounded parts; a jar has an opening as well. */
  form: string[]; mouth?: string;
  /** Width of the thread. */
  w: number;
  threads: { mark: 'A' | 'B'; lines: Lines }[];
}
type P3 = [number, number, number];
const TILT = (14 * Math.PI) / 180, CT = Math.cos(TILT), ST = Math.sin(TILT), BULKY = new Set(['puff', 'popcorn', 'cl', 'cluster']), BOX = 100;
const f = (v: number) => (Math.round(v * 10) / 10).toString();
/** To the eye: x to the right, y down, z towards it. (The view's z is up and its front looks to -y.) */
const see = ([x, y, z]: P3): P3 => [x, -(z * CT + y * ST), -y * CT + z * ST];

/** The outer line round points in the plane. */
export function hull(ps: readonly (readonly [number, number])[]): [number, number][] {
  const s = [...ps].map(([x, y]) => [x, y] as [number, number]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (q: [number, number][]) => { const out: [number, number][] = []; for (const p of q) { while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop(); out.push(p); } out.pop(); return out; };
  return [...half(s), ...half(s.reverse())];
}

export function drawForm(p: FormPlan): Drawing {
  const angel = p.design.shape === 'angel', all = [...p.pieces.map((x) => ({ spec: x.spec, name: x.name ?? '' })), ...(angel ? ['Left wing', 'Right wing', 'Halo'].map((name) => ({ spec: { kind: 'flat' } as FormSpec, name })) : [])];
  const empty = () => ({ near: [] as P3[][], rim: [] as P3[][], thick: [] as P3[][], thickRim: [] as P3[][] }), got = { A: empty(), B: empty() }, bodies: P3[][] = []; let mouth: P3[] | undefined;
  p.pieces.forEach((piece, k) => {
    const { spec } = piece, put = placing(all, k), on = new Profile(spec, 900, { edge: ((piece.flare ?? 35) * Math.PI) / 180 }), o = new Float64Array(4), foot = piece.rounds[(spec.to ?? piece.rounds.length) - 1]?.tier?.s ?? on.foot;
    const along = (s: number) => on.from + (s * (on.foot - on.from)) / foot, at = (s: number, u: number): P3 => { on.read(Math.max(0, along(s)), o); const a = 2 * Math.PI * u; return see(put(o[0] * Math.sin(a), -o[0] * Math.cos(a), o[1])); };
    // how much a place looks towards the eye
    const faces = (s: number, u: number): number => { const h = 0.4, a = at(s + h, u), b = at(s - h, u), c = at(s, u + 0.002), d = at(s, u - 0.002), v = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], w = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], n = [v[1] * w[2] - v[2] * w[1], v[2] * w[0] - v[0] * w[2], v[0] * w[1] - v[1] * w[0]]; return (sense * n[2]) / (Math.hypot(n[0], n[1], n[2]) || 1); };
    let sense = 1; { const q = at(0.5 * foot, 0), r = at(0.5 * foot, 0.5); if (q[2] > r[2] ? faces(0.5 * foot, 0) < 0 : faces(0.5 * foot, 0.5) < 0) sense = -1; }
    const order = p.design.order;
    const line = (mark: 'A' | 'B', look: number, thick: boolean, ps: P3[]) => { if (look < 0.03) return; const g = got[mark]; (look > 0.34 ? (thick ? g.thick : g.near) : thick ? g.thickRim : g.rim).push(ps); };
    for (const r of piece.rounds) {
      const t = r.tier; if (!t) continue;
      const n = t.spots.length, ink = inksAt(r as unknown as BallRound);
      for (let rep = 0; rep < order; rep++) t.spots.forEach((q, i) => {
        const x = (v: number) => (rep + v) / order, mark = ink[i];
        if (q.e.kind === 'st') {
          const from = q.foot ?? { x: q.x, s: Math.max(0, q.s - 2) }, dx = from.x - q.x, a = q.x + dx - Math.round(dx), look = faces(Math.max(0.5, (from.s + q.s) / 2), x((a + q.x) / 2));
          line(mark, look, BULKY.has(q.e.type), [at(from.s, x(a)), at(q.s, x(q.x))]);
        } else {
          const A = t.spots[(i + n - 1) % n], B = t.spots[(i + 1) % n], xa = A.x - (i === 0 ? 1 : 0), xb = B.x + (i === n - 1 ? 1 : 0), room = Math.max(0.01, (xb - xa) * t.arc), sag = Math.sqrt(Math.max(0, q.w * q.w - room * room)) / 2, low = (A.s + B.s) / 2 + 0.7 * sag;
          line(mark, faces(Math.max(0.5, low), x((xa + xb) / 2)), false, [at(A.s, x(xa)), at(low, x(xa + 0.28 * (xb - xa))), at(low, x(xa + 0.72 * (xb - xa))), at(B.s, x(xb))]);
        }
      });
    }
    // flounces: shells that stand away from the round they are worked into, two lines to each and a bow along its edge
    piece.rounds.forEach((r, q) => {
      if (!r.flounce) return;
      const base = Number(/ of Rnd (\d+)/.exec(r.text)?.[1] ?? 0), s = piece.rounds[base - 1]?.tier?.s; if (s === undefined) return;
      on.read(along(s), o); const r0 = o[0], z0 = o[1], m = r.count / 2, len = 13, mark = piece.rounds[q + 2]?.ink === 'B' ? 'B' : 'A', off = (d: number, u: number): P3 => { const a = 2 * Math.PI * u, R = r0 + 0.8 * d; return see(put(R * Math.sin(a), -R * Math.cos(a), z0 - 0.6 * d)); };
      for (let i = 0; i < m; i++) for (const [u, v] of [[0, 0], [0.22, 0.3], [-0.22, -0.3]]) { const a = (i + u) / m, b = (i + v) / m, look = Math.cos(2 * Math.PI * a) * CT + 0.3; line('A', look, false, [off(0, a), off(len, b)]); if (!u) line(mark, look, false, [off(len * 0.88, (i - 0.5) / m), off(len * 1.12, (i - 0.2) / m), off(len * 1.12, (i + 0.2) / m), off(len * 0.88, (i + 0.5) / m)]); }
    });
    // the form behind it
    const line2 = outline(spec, 40), ring = ([r, z]: [number, number]): P3[] => Array.from({ length: 24 }, (_, i) => { const a = (2 * Math.PI * i) / 24; return see(put(r * Math.sin(a), r * Math.cos(a), z)); });
    if (spec.kind === 'doll') { let neck = 0, low = Infinity; line2.forEach(([r], i) => { if (i > 5 && r < low && i < 30) { low = r; neck = i; } }); bodies.push(line2.slice(neck).flatMap(ring), line2.slice(0, neck + 1).flatMap(ring)); } else bodies.push(line2.flatMap(ring));
    if (spec.kind === 'jar') mouth = ring(line2[0]);
  });
  // two wings and a halo, as they are sewn on: enough to know them by
  const wings: P3[][] = [], halo: P3[] = [];
  if (angel) {
    const { high, ball } = p.pieces[0].spec, z0 = high! - ball! - 2;
    for (const side of [-1, 1]) for (let ray = 0; ray <= 8; ray++) { const a = -0.75 + (1.75 * ray) / 8, to = (l: number, b: number): P3 => see([side * (2 + l * Math.cos(b)), 0.3 * ball! + 0.2 * l, z0 + l * Math.sin(b)]); wings.push([to(3, a), to(30, a)]); if (ray < 8) for (const l of [9, 16, 23, 30]) wings.push([to(l, a), to(l * 1.02, a + 0.11), to(l, a + 0.22)]); }
    for (let i = 0; i <= 24; i++) { const a = (2 * Math.PI * i) / 24; halo.push(see([0.36 * ball! * Math.cos(a), 0.36 * ball! * Math.sin(a), high! + 0.14 * ball!])); }
    got.A.near.push(...wings); (got[p.design.second ? 'B' : 'A']).thick.push(halo);
  }
  // all of it in a box of 100, its middle at 0, 0
  const every = [...bodies.flat(), ...(['A', 'B'] as const).flatMap((m) => Object.values(got[m]).flatMap((x) => x.flat()))], xs = every.map((q) => q[0]), ys = every.map((q) => q[1]), min = (v: number[]) => v.reduce((a, b) => Math.min(a, b), Infinity), max = (v: number[]) => v.reduce((a, b) => Math.max(a, b), -Infinity);
  const x0 = min(xs), x1 = max(xs), y0 = min(ys), y1 = max(ys), k = BOX / Math.max(x1 - x0, y1 - y0, 1), X = (q: P3) => f((q[0] - (x0 + x1) / 2) * k), Y = (q: P3) => f((q[1] - (y0 + y1) / 2) * k), dot = (q: P3) => `${X(q)} ${Y(q)}`;
  const path = (ps: P3[]) => (ps.length === 4 ? `M${dot(ps[0])}C${dot(ps[1])} ${dot(ps[2])} ${dot(ps[3])}` : `M${ps.map(dot).join('L')}`), join = (ps: P3[][]) => ps.map(path).join(''), around = (ps: P3[]) => `M${hull(ps.map((q) => [Number(X(q)), Number(Y(q))] as const)).map(([a, b]) => `${f(a)} ${f(b)}`).join('L')}Z`;
  return {
    form: bodies.map(around), ...(mouth ? { mouth: around(mouth) } : {}), w: Math.max(0.35, 0.5 * k),
    threads: (['A', 'B'] as const).filter((m) => m === 'A' || Object.values(got[m]).some((x) => x.length)).map((mark) => ({ mark, lines: { near: join(got[mark].near), rim: join(got[mark].rim), thick: join(got[mark].thick), thickRim: join(got[mark].thickRim) } })),
  };
}

/**
 * Does it stay up? The middle of its weight has to lie over what it stands on. Read off the animal as the Stuffed view puts it together: the stuffed parts
 * weigh by what they hold. An estimate: real stuffing is never quite even, and a soft leg gives way. For the tests and the audits.
 */
import type { Graph } from '../graph';

type P2 = readonly [number, number];
function hull(p: P2[]): P2[] {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (l: P2[]) => { const h: P2[] = []; for (const q of l) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } return h.slice(0, -1); };
  return s.length < 3 ? s : [...half(s), ...half([...s].reverse())];
}
export interface Stand { /** how far the weight lies inside the edge of what it stands on (mm); below zero: it falls over */ inside: number; /** height of the middle of the weight (mm) */ high: number; /** how far it can be tipped before it falls (degrees) */ tips: number }
/** `reach`: what is this near to the table carries, for a stuffed toy settles a little (mm). */
export function standOf(g: Graph, X: ArrayLike<number>, reach = 9): Stand {
  let V = 0; const M = [0, 0, 0], foot: P2[] = []; let low = Infinity;
  for (let i = 0; i < X.length / 3; i++) if (!Number.isNaN(X[3 * i + 2])) low = Math.min(low, X[3 * i + 2]);
  const how = new Map(g.sewing?.parts.map((p) => [p.piece, p.how]) ?? []);
  (g.pieces ?? []).forEach((P, id) => {
    const rings: { c: number[]; r: number }[] = [];
    for (let r = P.firstRound; r <= P.lastRound; r++) {
      const c = [0, 0, 0], l: number[] = []; for (let i = g.rounds[r].first; i <= g.rounds[r].last; i++) if (!Number.isNaN(X[3 * i])) l.push(i);
      if (!l.length) continue;
      for (const i of l) { for (let k = 0; k < 3; k++) c[k] += X[3 * i + k] / l.length; if (X[3 * i + 2] < low + reach) foot.push([X[3 * i], X[3 * i + 1]]); }
      rings.push({ c, r: Math.sqrt(l.reduce((s, i) => s + (X[3 * i] - c[0]) ** 2 + (X[3 * i + 1] - c[1]) ** 2 + (X[3 * i + 2] - c[2]) ** 2, 0) / l.length) });
    }
    if (how.get(id) === 'flat' || how.get(id) === 'laid') return;
    rings.slice(1).forEach((q, k) => { const p = rings[k], h = Math.hypot(q.c[0] - p.c[0], q.c[1] - p.c[1], q.c[2] - p.c[2]), v = ((h * Math.PI) / 3) * (p.r * p.r + p.r * q.r + q.r * q.r); V += v; for (let j = 0; j < 3; j++) M[j] += (v * (p.c[j] + q.c[j])) / 2; });
  });
  const c = M.map((v) => v / (V || 1)), H = hull(foot); let inside = Infinity;
  H.forEach((a, k) => { const b = H[(k + 1) % H.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; inside = Math.min(inside, ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / l); });
  const high = c[2] - low; return { inside: H.length < 3 ? -Infinity : inside, high, tips: (Math.atan2(inside, high) * 180) / Math.PI };
}

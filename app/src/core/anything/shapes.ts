/** Simple outlines to start from, drawn here from circles and curves. y up; any size. */
import type { P2 } from './outline';

/** A smooth closed line through places. */
export function curve(P: readonly P2[], steps = 10): P2[] {
  return P.flatMap((b, k) => {
    const n = P.length, a = P[(k - 1 + n) % n], c = P[(k + 1) % n], e = P[(k + 2) % n];
    return Array.from({ length: steps }, (_, i): P2 => { const t = i / steps, f = (d: 0 | 1) => 0.5 * (2 * b[d] + (c[d] - a[d]) * t + (2 * a[d] - 5 * b[d] + 4 * c[d] - e[d]) * t * t + (3 * b[d] - a[d] - 3 * c[d] + e[d]) * t * t * t); return [Math.round(f(0) * 1000) / 1000, Math.round(f(1) * 1000) / 1000]; });
  });
}
const sides = (right: P2[]): P2[] => [...right, ...[...right].reverse().filter((p) => p[0] !== 0).map((p): P2 => [-p[0], p[1]])];
const star = (n: number, out: number, inn: number): P2[] => Array.from({ length: 2 * n }, (_, k) => { const a = Math.PI / 2 + (k * Math.PI) / n, r = k % 2 ? inn : out; return [Math.round(1000 * r * Math.cos(a)) / 1000, Math.round(1000 * r * Math.sin(a)) / 1000]; });

export interface StartShape { id: string; label: string; /** a size that suits it (cm) */ size: number; line: P2[] }
export const SHAPES: readonly StartShape[] = [
  { id: 'gingerbread', label: 'Gingerbread man', size: 18, line: curve(sides([[0, 0.2], [0.6, -1.0], [1.5, -3.0], [2.7, -3.2], [3.0, -2.2], [2.2, 0], [1.9, 1.6], [2.4, 2.1], [4.2, 1.9], [4.9, 2.7], [4.3, 3.6], [2.2, 3.9], [1.2, 4.3], [1.9, 5.3], [1.7, 6.9], [0, 7.8]])) },
  { id: 'star', label: 'Star', size: 18, line: star(5, 5, 2.3) },
  { id: 'mushroom', label: 'Mushroom', size: 12, line: curve(sides([[0, 0], [1.0, 0.05], [1.35, 0.6], [1.0, 2.6], [1.1, 3.5], [3.2, 3.4], [3.9, 4.0], [3.3, 6.0], [1.8, 7.4], [0, 7.8]])) },
  { id: 'fish', label: 'Fish', size: 18, line: curve([[0, 0], [1.6, 1.5], [4, 2.1], [6.6, 1.4], [8.2, 0.6], [9.8, 1.9], [11.2, 2.3], [10.6, 0.9], [10.3, 0], [10.6, -0.9], [11.2, -2.3], [9.8, -1.9], [8.2, -0.6], [6.6, -1.4], [4, -2.1], [1.6, -1.5]]) },
  { id: 'hand', label: 'Hand', size: 18, line: curve([[-2.0, -3.4], [0, -3.6], [2.0, -3.4], [2.3, -1.0], [3.4, 0.2], [5.0, 1.9], [4.7, 2.9], [3.7, 2.7], [2.4, 1.5], [2.45, 3.0], [2.6, 5.6], [2.0, 6.3], [1.4, 5.6], [1.15, 3.2], [0.95, 3.3], [0.8, 6.6], [0.2, 7.2], [-0.4, 6.6], [-0.5, 3.3], [-0.7, 3.2], [-1.1, 6.0], [-1.7, 6.5], [-2.2, 5.9], [-1.9, 2.8], [-2.1, 2.6], [-2.9, 4.5], [-3.5, 4.8], [-3.9, 4.2], [-3.1, 1.6], [-2.8, -1.0]]) },
  { id: 'tree', label: 'Christmas tree', size: 15, line: [[-0.7, 0], [0.7, 0], [0.7, 1.4], [3.6, 1.4], [2.0, 3.8], [2.8, 3.8], [1.4, 6.0], [2.0, 6.0], [0, 9.2], [-2.0, 6.0], [-1.4, 6.0], [-2.8, 3.8], [-2.0, 3.8], [-3.6, 1.4], [-0.7, 1.4]] },
];
export const shapeOf = (id: string) => SHAPES.find((s) => s.id === id);

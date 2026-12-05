/**
 * Timing budgets for the chart tests, robust to a busy machine.
 *
 * A wall-clock sample fails whenever the machine is loaded (parallel suites, CI neighbours), so
 * each sample is paired with a fixed reference workload timed just before it, and the budget
 * grows by how much slower that reference ran than on a quiet machine — capped at 4×, so a real
 * regression of the algorithm still fails. Best of several pairs: the claim is about the
 * algorithm, not one noisy sample. (Test support only.)
 */

/** The reference workload's time on a quiet machine (ms). */
export const REF_QUIET_MS = 8;

/** A fixed reference workload: seeded points, a sort by angle, a Map walk. */
export function refWork(): number {
  let s = 1, acc = 0;
  const pts: { x: number; y: number; a: number }[] = [];
  for (let i = 0; i < 20000; i++) {
    s = (s * 16807) % 2147483647; const x = (s / 2147483647) * 2 - 1;
    s = (s * 16807) % 2147483647; const y = (s / 2147483647) * 2 - 1;
    pts.push({ x, y, a: Math.atan2(y, x) });
  }
  pts.sort((p, q) => p.a - q.a);
  const m = new Map<number, number>();
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; acc += Math.hypot(p.x - q.x, p.y - q.y); m.set(i, acc); }
  return acc + m.size;
}

/** How much slower than a quiet machine this process runs right now: best of three reference runs, from 1 to 4. */
export function slowdown(): number {
  let b = Infinity;
  for (let i = 0; i < 3; i++) { const t0 = performance.now(); refWork(); b = Math.min(b, performance.now() - t0); }
  return Math.min(4, Math.max(1, b / REF_QUIET_MS));
}

/**
 * Runs `work` up to `tries` times, each right after a reference run, until one run is within
 * `budgetMs` scaled by the slowdown measured then. `check` (optional) sees every run's result.
 */
export function withinBudget<T>(work: () => T, budgetMs: number, tries = 7, check?: (r: T, i: number) => void): { ok: boolean; seen: string } {
  refWork(); // warm up
  const seen: string[] = [];
  for (let i = 0; i < tries; i++) {
    const slow = slowdown();
    const t0 = performance.now();
    const r = work();
    const t = performance.now() - t0;
    check?.(r, i);
    seen.push(`${t.toFixed(1)} ms / ${(budgetMs * slow).toFixed(1)}`);
    if (t < budgetMs * slow) return { ok: true, seen: seen.join(', ') };
  }
  return { ok: false, seen: seen.join(', ') };
}

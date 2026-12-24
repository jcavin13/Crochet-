/** Rows as text: a run of like steps as a repeat, rows that say the same as the ones before them as "repeat Rows 3-6". */

/** One row: what it says after its label, and the colour it is worked in. */
export interface RowText { text: string; color?: string; /** what it is for, as a note above it */ note?: string }

/** Like steps one after another, as `(…) x3`, or as they are. A step that already is a bracket or repeat is left alone. */
export function runs(steps: readonly string[], star = false): string {
  const out: string[] = [];
  for (let i = 0; i < steps.length;) {
    // the shortest group of steps that comes again at once
    let best = 1, times = 1;
    for (let q = 1; q <= 4 && i + 2 * q <= steps.length; q++) {
      let t = 1;
      while (i + (t + 1) * q <= steps.length && steps.slice(i + t * q, i + (t + 1) * q).every((s, k) => s === steps[i + k])) t++;
      if (t > 1 && t * q > times * best) { best = q; times = t; }
    }
    const one = steps.slice(i, i + best).join(', ');
    // one plain step a second time is as short written out
    out.push(times === 1 ? one : star ? `*${one}* x${times}` : `(${one}) x${times}`);
    i += best * times;
  }
  return out.join(', ');
}

/**
 * Steps as `the first ones, *the rest, over and over* to …`: the shortest repeat (up to `period` steps) that carries right to the
 * end, begun as soon as it can be, so that a longer row of the same kind reads the same. `end`: `to end`, `to next ch-3 sp`.
 * Without two full repeats the steps are written out.
 */
export function carried(steps: readonly string[], period: number, end: string): string {
  const n = steps.length;
  let best: [number, number] | null = null;
  for (let q = 1; q <= period; q++) for (let lead = n % q; lead + 2 * q <= n && (!best || lead + q < best[0] + best[1]); lead += q) {
    let same = true;
    for (let i = lead + q; same && i < n; i++) same = steps[i] === steps[i - q];
    if (same) best = [lead, q];
  }
  if (!best) return runs(steps, true);
  const [lead, q] = best;
  return [...(lead ? [runs(steps.slice(0, lead), true)] : []), `*${runs(steps.slice(lead, lead + q))}* ${end}`].join(', ');
}

/** The lines of the pattern: rows that say what an earlier block of rows says become `Rows 9-24: repeat Rows 5-8 four times`. */
export function foldRows(rows: readonly RowText[], most = 12): string[] {
  const out: string[] = [], same = (a: number, b: number) => rows[a].text === rows[b].text && rows[a].color === rows[b].color && !rows[a].note;
  const label = (from: number, to: number, c?: string) => `${to > from ? `Rows ${from + 1}-${to + 1}` : `Row ${from + 1}`}${c ? ` (${c})` : ''}`;
  for (let i = 0; i < rows.length;) {
    let per = 0, n = 0;
    for (let q = 1; q <= Math.min(most, i); q++) {
      let t = 0;
      while (i + (t + 1) * q <= rows.length && Array.from({ length: q }, (_, k) => same(i + t * q + k, i - q + k)).every(Boolean)) t++;
      if (t * q > n * per) { per = q; n = t; }
    }
    // a single row told a second time by its number is shorter; two or more always
    if (per && (n * per > 1 || rows[i].text.length > 60)) {
      const first = i - per, last = i - 1, all = n * per;
      out.push(`${label(i, i + all - 1)}: repeat ${per > 1 ? `Rows ${first + 1}-${last + 1}` : `Row ${first + 1}`}${n > 1 && per > 1 ? ` ${n} times` : ''}.`);
      i += all;
      continue;
    }
    if (rows[i].note) out.push(`# ${rows[i].note}`);
    out.push(`${label(i, i, rows[i].color)}: ${rows[i].text}.`);
    i++;
  }
  return out;
}

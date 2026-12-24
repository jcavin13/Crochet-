/** Rows as text: a run of like steps as a repeat, rows that say the same as the ones before them as "repeat Rows 3-6". */

/** One row: what it says after its label, and the colour it is worked in. */
export interface RowText { text: string; color?: string; /** what it is for, as a note above it */ note?: string }

/**
 * Like steps one after another, as `(…) x3`, or as they are. `star`: as `*…* x3`, and then a repeat may have such brackets inside it, so that
 * long rows with an increase now and then stay short.
 */
export function runs(steps: readonly string[], star = false): string {
  const out: string[] = [];
  for (let i = 0; i < steps.length;) {
    // the shortest group of steps that comes again at once
    let best = 1, times = 1;
    for (let q = 1; q <= (star ? 40 : 4) && i + 2 * q <= steps.length; q++) {
      let t = 1;
      while (i + (t + 1) * q <= steps.length && steps.slice(i + t * q, i + (t + 1) * q).every((s, k) => s === steps[i + k])) t++;
      if (t > 1 && t * q > times * best) { best = q; times = t; }
    }
    const group = steps.slice(i, i + best), one = star && best > 1 ? runs(group) : group.join(', ');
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

/**
 * The lines of the pattern: rows that say what an earlier block of rows says become `Rows 9-24: repeat Rows 5-8 4 times`. A row or
 * a stretch of like rows in another colour than the row it repeats says so: `Rows 5-6 (B): repeat Row 3`.
 */
export function foldRows(rows: readonly RowText[], most = 14): string[] {
  const out: string[] = [], n = rows.length, plain = (k: number) => !rows[k].note;
  const label = (from: number, to: number, c?: string) => `${to > from ? `Rows ${from + 1}-${to + 1}` : `Row ${from + 1}`}${c ? ` (${c})` : ''}`;
  for (let i = 0; i < n;) {
    // the same rows in the same colours, over again
    let per = 0, times = 0;
    for (let q = 1; q <= Math.min(most, i); q++) {
      let t = 0;
      while (i + (t + 1) * q <= n && Array.from({ length: q }, (_, k) => i + t * q + k).every((k) => rows[k].text === rows[k - (t + 1) * q].text && rows[k].color === rows[k - (t + 1) * q].color && plain(k))) t++;
      if (t * q > times * per) { per = q; times = t; }
    }
    // one row told before, in this colour or another
    let from = -1, run = 0;
    if (plain(i) && rows[i].text.length > 60) for (let k = i - 1; k >= 0 && from < 0; k--) if (rows[k].text === rows[i].text) from = k;
    if (from >= 0) while (i + run < n && rows[i + run].text === rows[i].text && rows[i + run].color === rows[i].color && plain(i + run)) run++;
    if (per * times > 1 && per * times >= run) {
      out.push(`${label(i, i + per * times - 1)}: repeat ${per > 1 ? `Rows ${i - per + 1}-${i}` : `Row ${i}`}${times > 1 && per > 1 ? ` ${times} times` : ''}.`);
      i += per * times;
    } else if (run) {
      // (the first row that said it, so that nobody has to look up a row that sends them on)
      const first = rows.findIndex((r) => r.text === rows[i].text);
      out.push(`${label(i, i + run - 1, rows[i].color !== rows[first].color || rows[i].color !== rows[i - 1].color ? rows[i].color : undefined)}: repeat Row ${first + 1}.`);
      i += run;
    } else {
      if (rows[i].note) out.push(`# ${rows[i].note}`);
      out.push(`${label(i, i, rows[i].color)}: ${rows[i].text}.`);
      i++;
    }
  }
  return out;
}

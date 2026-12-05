/**
 * Shorter assembly lists (issue M6; used on screen and by "copy as text"): runs of rows (or strips, rounds, columns) whose instructions
 * are the same apart from their numbers are folded into one line —
 *
 *   Row 1: join the 6 motifs left to right — motifs 1–6.
 *   Row 2: join the 6 motifs left to right — motifs 7–12.          →  Row 1: join the 6 motifs … — motifs 1–6.
 *   Row 3: join the 6 motifs left to right — motifs 13–18.             Rows 2–3: as row 1 — motifs 7–18.
 *
 * and alternating rows (brick, octagon-and-square, honeycomb strips of 7 and 8) into
 * "Rows 3–13: repeat rows 1–2 in turn — motifs 12–72." Lines that do not look like a numbered row
 * step are left as they are, so any list can be passed through.
 */

const STEP = /^(Row|Strip|Round|Rnd|Column) (\d+): (.*?)(?: — motifs (\d+)–(\d+))?\.?$/;

interface Parsed { word: string; n: number; body: string; from?: number; to?: number }

function parse(line: string): Parsed | null {
  const m = STEP.exec(line.trim());
  if (!m) return null;
  return { word: m[1], n: Number(m[2]), body: m[3], from: m[4] ? Number(m[4]) : undefined, to: m[5] ? Number(m[5]) : undefined };
}

const plural = (w: string) => (w === 'Rnd' ? 'Rnds' : `${w}s`);
const lower = (w: string) => (w === 'Rnd' ? 'rnd' : w.toLowerCase());

function motifs(run: Parsed[]): string {
  const a = run[0].from, b = run[run.length - 1].to;
  return a !== undefined && b !== undefined ? ` — motifs ${a}–${b}` : '';
}

/** Fold repeated numbered steps; at least `min` repeated lines are needed before a run is folded. */
export function compressSteps(lines: string[], min = 2): string[] {
  const p = lines.map(parse);
  const out: string[] = [];
  let i = 0;
  // does line j continue a run that started at s, with period k? (same word, consecutive numbers, same body as j − k)
  const cont = (s: number, j: number, k: number) => {
    const a = p[j], b = p[j - k], prev = p[j - 1];
    return !!a && !!b && !!prev && j - k >= s && a.word === b.word && a.body === b.body && a.n === prev.n + 1;
  };
  while (i < lines.length) {
    const here = p[i];
    if (!here) { out.push(lines[i]); i++; continue; }
    let best: { k: number; end: number } | null = null;
    for (const k of [1, 2]) {
      let j = i + k;
      // the first period must itself be consecutive rows of the same kind
      let ok = true;
      for (let q = i + 1; q < i + k; q++) if (!p[q] || p[q]!.word !== here.word || p[q]!.n !== p[q - 1]!.n + 1) ok = false;
      if (!ok) continue;
      while (j < lines.length && cont(i, j, k)) j++;
      const repeated = j - (i + k);
      // a period-2 run needs a full extra pair, and must not merely be a period-1 run in disguise
      if (repeated >= Math.max(min, k) && (!best || repeated > best.end - (i + best.k))) best = { k, end: j };
    }
    if (!best) { out.push(lines[i]); i++; continue; }
    const head = p.slice(i, i + best.k) as Parsed[];
    const rest = p.slice(i + best.k, best.end) as Parsed[];
    for (let q = 0; q < best.k; q++) out.push(lines[i + q]);
    const w = here.word;
    const a = rest[0].n, b = rest[rest.length - 1].n;
    out.push(best.k === 1
      ? `${plural(w)} ${a}–${b}: as ${lower(w)} ${head[0].n}${motifs(rest)}.`
      : `${plural(w)} ${a}–${b}: repeat ${plural(w).toLowerCase()} ${head[0].n}–${head[head.length - 1].n} in turn${motifs(rest)}.`);
    i = best.end;
  }
  return out;
}

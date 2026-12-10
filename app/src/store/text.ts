// Cheap, compiler-independent reads of .cro text (header values, declared counts). These are for
// labels and thumbnails only; the compiler in src/core is the authority.

const ROUND_RE = /^\s*(rnds?|rounds?|rows?|r|foundation|start|setup)\b[^:\n]*:/i;

/** Header `key: value` lines before the first round line. Keys lower-cased. */
export function readHeaders(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split('\n')) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    if (ROUND_RE.test(line)) break;
    const m = /^([A-Za-z][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (m) out[m[1].toLowerCase()] = m[2].trim();
  }
  return out;
}

export function extractTitle(text: string, fallback = 'Untitled pattern'): string {
  return readHeaders(text).title || fallback;
}

/**
 * Title of the copy made when the user types or pastes into a read-only built-in (review R14):
 * the new text's `title:` header; without one, "Untitled pattern" — unless the built-in never had
 * a title header either (its title came from the file name), then that name.
 */
export function forkTitle(newText: string, builtin: { text: string; title: string }): string {
  const t = readHeaders(newText).title;
  if (t) return t;
  return readHeaders(builtin.text).title ? 'Untitled pattern' : builtin.title;
}

/** Replace (or insert) the `title:` header. */
export function setTitleInText(text: string, title: string): string {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (ROUND_RE.test(lines[i])) break;
    if (/^\s*title\s*:/i.test(lines[i])) {
      lines[i] = `title: ${title}`;
      return lines.join('\n');
    }
  }
  // insert after leading comment lines
  let at = 0;
  while (at < lines.length && /^\s*#/.test(lines[at])) at++;
  lines.splice(at, 0, `title: ${title}`);
  return lines.join('\n');
}

/**
 * Per-round declared stitch counts read from trailing `(N …)` annotations; range labels
 * (`Rnds 6-10:`) expand, and a colour after the label (`Rnd 1 (A):`) is allowed. Rounds without an
 * annotation give null.
 */
export function declaredCounts(text: string): (number | null)[] {
  const out: (number | null)[] = [];
  const chunks: { mult: number; body: string }[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/#.*$/, '');
    const m = /^\s*(?:rnds?|rounds?|rows?|r)\s*(\d+)(?:\s*-\s*(\d+))?\s*(?:\([^()]*\))?\s*:(.*)$/i.exec(line);
    const f = /^\s*(?:foundation|start|setup)\s*:(.*)$/i.exec(line);
    if (m) {
      const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
      chunks.push({ mult: Math.max(1, b - a + 1), body: m[3] });
    } else if (f) {
      chunks.push({ mult: 1, body: f[1] });
    } else if (chunks.length && line.trim() && !/^\s*[A-Za-z][\w-]*\s*:/.test(line)) {
      chunks[chunks.length - 1].body += ' ' + line;
    }
  }
  for (const c of chunks) {
    const ann = /\(\s*(\d+)[^()]*\)\s*\.?\s*$/.exec(c.body.trim());
    let n: number | null = null;
    if (ann) {
      // "(16 dc, 16 ch-1 sps)" → first number that is not a space count
      const parts = ann[0].slice(1, -1).split(',').map((s) => s.trim());
      const st = parts.find((p) => !/sp|loop/i.test(p)) ?? parts[0];
      n = parseInt(st, 10);
      if (Number.isNaN(n)) n = null;
    }
    for (let i = 0; i < c.mult; i++) out.push(n);
  }
  return out;
}

/** "rounds", "rows", or "rows and rounds": what the steps of a piece are called (issue A4). */
export type StepWord = 'rounds' | 'rows';

export interface PieceSummary {
  /** the piece definition's name (`piece Circle:`) */
  name: string;
  /** how many of it the project makes (`make …: Circle`, `assembly: grid 2 x 3 of Square`) */
  count: number;
  rows: number;
  rounds: number;
  /** declared stitch count of its last row or round */
  last: number | null;
  /** its body text, for a thumbnail */
  text: string;
}

export interface TextSummary {
  rows: number;
  rounds: number;
  last: number | null;
  /** present for a multi-piece pattern (spec/project.md) */
  pieces?: PieceSummary[];
}

function countSteps(text: string): { rows: number; rounds: number } {
  let rows = 0, rounds = 0;
  for (const raw of text.split('\n')) {
    const m = /^\s*(rnds?|rounds?|rows?|r)\s*(\d+)(?:\s*-\s*(\d+))?\s*(?:\([^()]*\))?\s*:/i.exec(raw.replace(/#.*$/, ''));
    if (!m) continue;
    const n = Math.max(1, (m[3] ? Number(m[3]) : Number(m[2])) - Number(m[2]) + 1);
    if (/^row/i.test(m[1])) rows += n; else rounds += n;
  }
  return { rows, rounds };
}

/**
 * A plain summary of a pattern from its text alone (Home and Library cards): rows and rounds
 * counted apart, the last declared count, and for a project its pieces and how many of each.
 */
export function textSummary(text: string): TextSummary {
  const counts = declaredCounts(text);
  const last = [...counts].reverse().find((n) => n != null) ?? null;
  const lines = text.split('\n');
  const defs: { name: string; start: number }[] = [];
  lines.forEach((l, i) => { const m = /^\s*piece\s+(.+?)\s*:\s*$/i.exec(l); if (m) defs.push({ name: m[1], start: i }); });
  if (!defs.length) return { ...countSteps(text), last };
  const endOf = (i: number) => {
    const next = defs[i + 1]?.start ?? lines.length;
    let e = defs[i].start + 1;
    while (e < next && !/^\s*(make|assembly|border|seam)\b/i.test(lines[e])) e++;
    return e;
  };
  const uses = new Map<string, number>();
  for (const l of lines) {
    const mk = /^\s*make\s+.+?:\s*([^,.]+)/i.exec(l);
    if (mk) uses.set(mk[1].trim(), (uses.get(mk[1].trim()) ?? 0) + 1);
    const grid = /^\s*assembly\s*:\s*(?:grid|honeycomb)\s+(\d+)\s*x\s*(\d+)\s+of\s+([^;,.]+)/i.exec(l);
    if (grid) uses.set(grid[3].trim(), (uses.get(grid[3].trim()) ?? 0) + Number(grid[1]) * Number(grid[2]));
  }
  const pieces = defs.map((d, i) => {
    const body = lines.slice(d.start + 1, endOf(i)).join('\n');
    const c = declaredCounts(body);
    return { name: d.name, count: uses.get(d.name) ?? 1, ...countSteps(body), last: [...c].reverse().find((n) => n != null) ?? null, text: body };
  });
  const rr = pieces.reduce((a, p) => ({ rows: a.rows + p.rows * p.count, rounds: a.rounds + p.rounds * p.count }), { rows: 0, rounds: 0 });
  return { ...rr, last, pieces };
}

/** "6 rounds", "4 rows", "250 rows and 4 rounds" (none: "no rounds yet"). */
export function stepsText(rows: number, rounds: number): string {
  const r = (n: number, w: string) => `${n} ${n === 1 ? w.slice(0, -1) : w}`;
  if (rows && rounds) return `${r(rows, 'rows')} and ${r(rounds, 'rounds')}`;
  if (rows) return r(rows, 'rows');
  if (rounds) return r(rounds, 'rounds');
  return 'no rounds yet';
}

/** The card line: "6 rounds · 32 sts", "4 rows · 11 sts", "3 × Circle (5 rounds, 30 sts)". */
export function summaryLine(s: TextSummary): string {
  if (s.pieces) {
    const total = s.pieces.reduce((a, p) => a + p.count, 0);
    const one = (p: PieceSummary) => `${p.count > 1 ? `${p.count} × ` : ''}${p.name} (${stepsText(p.rows, p.rounds)}${p.last != null ? `, ${p.last} sts` : ''})`;
    if (s.pieces.length <= 2) return s.pieces.map(one).join(' + ');
    const steps = s.pieces.map((p) => p.rows + p.rounds);
    const lo = Math.min(...steps), hi = Math.max(...steps);
    const word = s.pieces.every((p) => p.rows && !p.rounds) ? 'rows' : 'rounds';
    return `${total} pieces, ${lo === hi ? lo : `${lo}–${hi}`} ${word} each`;
  }
  return `${stepsText(s.rows, s.rounds)}${s.last != null ? ` · ${s.last} sts` : ''}`;
}

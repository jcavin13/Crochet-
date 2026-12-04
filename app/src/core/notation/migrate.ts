/**
 * Upgrade legacy colour comments to real colour changes (notation.md 3.10).
 *
 * Before colour changes were part of the notation, the blanket studio and the motif designer wrote
 * them as comments: `# Rnd 3: colour B (Sage)`, `# Rnds 3-5: colour B`, `# Rows 13-18: colour A
 * (Oatmeal)`. `migrateColorComments` turns each into a label colour on the round where the colour
 * starts (`Rnd 3 (B): …`), splitting a range label when the colour starts inside it, and drops the
 * comment. A comment it cannot place (its round is inside an odd/even pair, or it names no round
 * of the pattern) is kept and listed in `left`. Only the first round of a comment's range matters:
 * the colour holds until the next change.
 */
import { matchLabel } from './lexer';

const COMMENT_RE = /^\s*#\s*(?:rnds?|rounds?|rows?|r)\s*(\d+)(?:\s*[-–]\s*\d+)?\s*:\s*colou?r\s+([A-Z][A-Z0-9]{0,3})\b.*$/i;

export interface ColorMigration { text: string; migrated: number; left: string[] }

export function migrateColorComments(text: string): ColorMigration {
  const lines = text.split('\n');
  const left: string[] = [];
  let migrated = 0;
  // pending colour by round number, collected from the comments (in file order)
  const want: { n: number; key: string; line: number }[] = [];
  lines.forEach((l, i) => {
    const m = COMMENT_RE.exec(l);
    if (m) want.push({ n: parseInt(m[1], 10), key: m[2], line: i });
  });
  if (!want.length) return { text, migrated, left };
  const drop = new Set<number>();
  for (const w of want) {
    // the round line (after the comment) whose label covers round n
    let placed = false;
    for (let i = w.line + 1; i < lines.length && !placed; i++) {
      const L = matchLabel(lines[i]);
      if (!L || L.kind === 'foundation') continue;
      if (w.n < L.from || w.n > L.to) continue;
      if (L.parity && w.n !== L.from) break;
      if (L.color) { placed = true; break; } // already has a colour: keep the label's
      const label = lines[i].slice(0, L.labelEnd);
      const rest = lines[i].slice(L.end);
      if (w.n === L.from) {
        lines[i] = `${label} (${w.key}):${rest}`;
      } else {
        // split "Rnds 3-8: …" at 5 into "Rnds 3-4: …" and "Rnds 5-8 (B): …"
        const word = /^(\s*)(\S+)/.exec(label)!;
        const single = word[2].replace(/s$/i, '');
        const plural = /s$/i.test(word[2]) ? word[2] : `${word[2]}s`;
        const lab = (a: number, b: number) => (a === b ? `${word[1]}${single} ${a}` : `${word[1]}${plural} ${a}-${b}`);
        lines[i] = `${lab(L.from, w.n - 1)}:${rest}\n${lab(w.n, L.to)} (${w.key}):${rest}`;
      }
      placed = true;
    }
    if (placed) { drop.add(w.line); migrated++; } else left.push(lines[w.line].trim());
  }
  const out = lines.filter((_l, i) => !drop.has(i)).join('\n');
  return { text: out, migrated, left };
}

/**
 * `text` with header `key: value` set: an existing `key:` line (before the first round) is
 * replaced, else the line is added after the last header line before the first round (or at the
 * top). Used by the editor's "mark it as a square" hint.
 */
export function setHeader(text: string, key: string, value: string): string {
  const lines = text.split('\n');
  let lastHeader = -1;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (matchLabel(l)) break;
    const m = /^\s*([A-Za-z][\w-]*)\s*:/.exec(l);
    if (!m) continue;
    if (m[1].toLowerCase() === key) { lines[i] = `${key}: ${value}`; return lines.join('\n'); }
    lastHeader = i;
  }
  lines.splice(lastHeader + 1, 0, `${key}: ${value}`);
  return lines.join('\n');
}

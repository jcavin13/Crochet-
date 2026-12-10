// The notation-1 note in the editor (spec/notation.md 3.3, docs/decisions.md): a pattern without
// `notation: 2` is read as before — `next st` right after a join is the join stitch itself. The
// note says so once, small, and offers "Update to notation 2" (an explicit action, never automatic:
// same stitches, the rounds that start on the join stitch reworded). Dismissed per pattern.
import { Button } from '@/ui';
import { compilePattern, toNotation2 } from '@/core/notation';

const ROUND_LINE = /^\s*(Rnds?|Rounds?|R|Rows?|Foundation|Start|Setup)\b[^:\n]*:/im;

/** The notation version a text declares: 2 with a `notation: 2` header line, else 1 (none or `notation: 1`). */
export function notationVersion(text: string): 1 | 2 {
  const m = ROUND_LINE.exec(text);
  const head = m ? text.slice(0, m.index) : text;
  return /^\s*notation\s*:\s*2\s*(#.*)?$/im.test(head) ? 2 : 1;
}

/**
 * Does the text really use an older form — a round that starts on the stitch it joined into
 * ("next st" straight after a join, a counting chain on the join stitch)? That is what the note
 * is for (issue A6): a notation-1 text is read differently from notation 2 only there. Answered by
 * the converter: a round it would reword, or one it cannot reword (no notation-2 wording for it). A
 * text that does not compile is not judged (its errors come first).
 */
export function usesOlderWording(text: string): boolean {
  const r = toNotation2(text, { verify: false });
  if (r.ok) return !r.already && r.changed.length > 0;
  return !!compilePattern(text).pattern;
}

/** Show the note? A notation-1 text with rounds (a graph-only import has none) that uses an older form. */
export function showsNotation1Note(text: string): boolean {
  return notationVersion(text) === 1 && ROUND_LINE.test(text) && usesOlderWording(text);
}

/**
 * The editor action: the text in notation 2 and the label for the undoable fix, or why it cannot
 * be converted (the text is then left as it is).
 */
export function updateToNotation2(text: string): { ok: true; text: string; label: string } | { ok: false; reason: string } {
  const r = toNotation2(text);
  if (!r.ok) return { ok: false, reason: `Can't update to notation 2: ${r.problems[0] ?? 'the pattern does not convert'}. The notation is unchanged.` };
  if (r.already) return { ok: true, text, label: 'already notation 2' };
  const what = r.changed.length ? `${r.changed.join(', ')} reworded` : 'header added';
  return { ok: true, text: r.text, label: `updated to notation 2 — ${what}, same stitches` };
}

export function NotationVersionNote({ onUpdate, onDismiss }: { onUpdate: () => void; onDismiss: () => void }) {
  return (
    <div className="ed-v1" role="note" aria-label="Notation version">
      <p className="ed-v1__text">
        <strong>Older wording.</strong> In this pattern, “next st” straight after a join means the stitch you joined into.
        Most crocheters mean the stitch after it; updating rewords those rounds and keeps the same stitches.
      </p>
      <div className="ed-v1__actions">
        <Button size="sm" onClick={onUpdate}>Update the wording</Button>
        <Button size="sm" variant="ghost" icon="close" aria-label="Hide this note" title="Hide this note" onClick={onDismiss} />
      </div>
    </div>
  );
}

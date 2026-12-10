// The editor's notation-1 note and its "Update to notation 2" action (spec/notation.md 3.3.1).
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { compilePattern } from '@/core/notation';
import { stripSrc } from '@/core/graph';
import { templates } from '@/app/templates';
import { MOTIF_BLANKET_TEMPLATE } from './projectTemplate';
import { NotationVersionNote, notationVersion, showsNotation1Note, updateToNotation2, usesOlderWording } from './NotationVersionNote';

const V1 = 'title: Granny\nRnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12 dc, 4 ch-2 sps)\nRnd 2: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, join. (24 dc, 4 ch-2 sps, 4 ch-1 sps)\n';
const graph = (t: string) => JSON.stringify(stripSrc(compilePattern(t).pattern!).graph);

describe('notation-1 note', () => {
  it('shows for a notation-1 pattern with rounds, not for notation 2 or a graph-only import', () => {
    expect(notationVersion(V1)).toBe(1);
    expect(showsNotation1Note(V1)).toBe(true);
    expect(showsNotation1Note(`notation: 1\n${V1}`)).toBe(true);
    expect(showsNotation1Note(`notation: 2\n${V1}`)).toBe(false);
    expect(showsNotation1Note('# Imported from x.json (graph only, no notation).\ntitle: x\n')).toBe(false);
    // a "notation:" line inside a round's text does not count
    expect(notationVersion(`${V1}notation: 2\n`)).toBe(1);
  });
  it('does not show for a pasted pattern that reads the same either way (issue A6)', () => {
    // no `notation: 2` line, but no round starts on the stitch it joined into: nothing to reword
    const modern = 'title: Coaster\nRnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: ch 1, 2 sc in same st, 2 sc in each st around, join. (12)\nRnd 3: ch 1, sc in same st, 2 sc in next st, *sc in next st, 2 sc in next st* x5, join. (18)\n';
    // (written `Rnd 3: ch 1, *sc in next st, …` it would start on the join stitch in the older reading: the note is right there)
    expect(showsNotation1Note(modern.replace('sc in same st, 2 sc in next st, *sc in next st, 2 sc in next st* x5', '*sc in next st, 2 sc in next st* x6'))).toBe(true);
    expect(notationVersion(modern)).toBe(1);
    expect(compilePattern(modern).pattern).toBeDefined();
    expect(usesOlderWording(modern)).toBe(false);
    expect(showsNotation1Note(modern)).toBe(false);
    const rows = 'Row 1: ch 11, sc in 2nd ch from hook, sc in each ch across, turn. (10)\nRow 2: ch 1, sc in each st across, turn. (10)\n';
    expect(showsNotation1Note(rows)).toBe(false);
    // the granny above does use it (Rnd 2 starts with sl st in next 2 sts after the join)
    expect(usesOlderWording(V1)).toBe(true);
    // a round notation 2 cannot reword still uses the older reading: the note stays
    const turned = 'Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnd 2: turn, ch 3 (counts as dc), dc in next 5 sts, join. (6)\n';
    expect(showsNotation1Note(turned)).toBe(true);
    // a text with errors is not judged
    expect(showsNotation1Note('Rnd 1: mr, 6 zz in ring. (6)\n')).toBe(false);
  });
  it('renders a small note with the offer and a way to hide it', () => {
    const html = renderToStaticMarkup(<NotationVersionNote onUpdate={() => {}} onDismiss={() => {}} />);
    expect(html).toContain('role="note"');
    // plain wording since 2026-12-08 (was "Notation 1." / "Update to notation 2")
    expect(html).toContain('Older wording.');
    expect(html).toContain('Update the wording');
    expect(html).toContain('aria-label="Hide this note"');
  });
  it('the action converts to notation 2 with the same stitches, and says which rounds were reworded', () => {
    const r = updateToNotation2(V1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(notationVersion(r.text)).toBe(2);
    expect(r.text).toContain('Rnd 2: sl st in same st, sl st in next st, sl st in next ch-2 sp');
    expect(r.label).toBe('updated to notation 2 — Rnd 2 reworded, same stitches');
    expect(graph(r.text)).toBe(graph(V1));
    expect(showsNotation1Note(r.text)).toBe(false);
  });
  it('the action refuses, leaving the text, what it cannot convert', () => {
    // a counting chain opening a turned round stands on the stitch before the join in notation 1:
    // notation 2 has no wording for that base
    const t = 'Rnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnd 2: turn, ch 3 (counts as dc), dc in next 5 sts, join. (6)\n';
    expect(compilePattern(t).pattern).toBeDefined();
    const r = updateToNotation2(t);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/^Can't update to notation 2: Rnd 2: .*The notation is unchanged\.$/);
  });
  it('editor templates are written in notation 2', () => {
    for (const t of [...templates, MOTIF_BLANKET_TEMPLATE]) {
      expect(notationVersion(t.text), t.id).toBe(2);
      expect(compilePattern(t.text).diagnostics.filter((d) => d.severity === 'error'), t.id).toEqual([]);
    }
  });
});

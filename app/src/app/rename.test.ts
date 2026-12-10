// H5 (app pass 2026-12-10): renaming a saved pattern writes the name into its `title:` line and
// leaves the compiled stitch graph identical (seed contract, decision 65); it is refused otherwise.
// H4: my patterns that share a title are marked (2), (3)… for display only.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '@/core/notation';
import { renamePatternText, sameStitches } from './renamePattern';
import { sameTitleMarks } from '@/features/library/titles';
import { extractTitle } from '@/store/text';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
function walk(dir: string, acc: string[] = []): string[] {
  for (const f of readdirSync(dir).sort()) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (f.endsWith('.cro')) acc.push(p);
  }
  return acc;
}
const ALL = [...walk(join(ROOT, 'data/corpus')), ...walk(join(ROOT, 'spec')), ...walk(join(ROOT, 'data/presets'))];

describe('H5: rename through the title line, stitches untouched', () => {
  it('every built-in, corpus and preset text renames to an identical stitch graph, or is refused', () => {
    let renamed = 0, refused = 0;
    for (const f of ALL) {
      const text = readFileSync(f, 'utf8');
      const r = renamePatternText(text, 'A new name: with “quotes” & co.');
      if (!r.ok) { refused++; continue; }
      renamed++;
      expect(extractTitle(r.text), f).toBe('A new name: with “quotes” & co.');
      expect(r.text.split('\n').length).toBe(text.split('\n').length);
      // only the one line changed
      const a = text.split('\n'), b = r.text.split('\n');
      expect(a.filter((l, i) => l !== b[i]).length, f).toBe(1);
      const before = compilePattern(text), after = compilePattern(r.text);
      if (before.pattern) expect(JSON.stringify(after.pattern!.graph), f).toBe(JSON.stringify(before.pattern.graph));
      else expect(after.pattern).toBeUndefined();
    }
    // 442 texts on 2026-12-10: all but one rename; the one refused (spec/fixtures/extra/waves/
    // tidy_square.cro) has no title line and no blank line above its first round to put one on
    expect(renamed + refused).toBe(ALL.length);
    expect(refused).toBeLessThanOrEqual(1);
  }, 120_000);

  it('a title line is rewritten in place; a text without one gets it on a blank header line', () => {
    const t = '# my note\ntitle: Old name\nnotation: 2\n\nRnd 1: mr, 6 sc in ring, join. (6)\n';
    const r = renamePatternText(t, '  New   name ');
    expect(r).toEqual({ ok: true, title: 'New name', text: t.replace('title: Old name', 'title: New name') });
    const u = 'notation: 2\n\nRnd 1: mr, 6 sc in ring, join. (6)\n';
    const s = renamePatternText(u, 'Coaster');
    expect(s).toEqual({ ok: true, title: 'Coaster', text: 'notation: 2\ntitle: Coaster\nRnd 1: mr, 6 sc in ring, join. (6)\n' });
    expect(JSON.stringify(compilePattern(s.ok ? s.text : '').pattern!.graph)).toBe(JSON.stringify(compilePattern(u).pattern!.graph));
  });

  it('refuses what it cannot do without moving a line or changing a stitch', () => {
    expect(renamePatternText('Rnd 1: mr, 6 sc in ring, join. (6)\n', 'X')).toMatchObject({ ok: false });
    expect(renamePatternText('title: A\nRnd 1: mr, 6 sc in ring.', 'A # B')).toMatchObject({ ok: false });
    expect(renamePatternText('title: A\nRnd 1: mr, 6 sc in ring.', '   ')).toMatchObject({ ok: false });
    expect(renamePatternText('title: A\ntitle: B\nRnd 1: mr, 6 sc in ring.', 'C')).toMatchObject({ ok: false });
    // the check itself: a changed stitch is caught
    expect(sameStitches('title: A\nRnd 1: mr, 6 sc in ring.', 'title: B\nRnd 1: mr, 7 sc in ring.', 'B')).toBe(false);
    expect(sameStitches('title: A\nRnd 1: mr, 6 sc in ring.', 'title: B\nRnd 1: mr, 6 sc in ring.', 'B')).toBe(true);
  });
});

describe('H4: copies that share a title are marked', () => {
  it('(2), (3) by when they were added; titles compared without case or extra spaces', () => {
    const m = sameTitleMarks([
      { id: 'c', title: 'Fern snowflake', createdAt: 30 },
      { id: 'a', title: 'Fern snowflake', createdAt: 10 },
      { id: 'b', title: 'fern  snowflake ', createdAt: 20 },
      { id: 'd', title: 'Other', createdAt: 5 },
    ]);
    expect([...m.entries()].sort()).toEqual([['b', '(2)'], ['c', '(3)']]);
  });
});

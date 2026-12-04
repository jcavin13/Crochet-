import { describe, expect, it } from 'vitest';
import { compressSteps } from './compressSteps';

describe('compressSteps (M6)', () => {
  it('folds identical rows into "as row 1"', () => {
    const rows = [1, 2, 3, 4, 5, 6].map((n) => `Row ${n}: join the 6 motifs left to right — motifs ${6 * n - 5}–${6 * n}.`);
    expect(compressSteps([...rows, 'Then join the rows.'])).toEqual([
      rows[0],
      'Rows 2–6: as row 1 — motifs 7–36.',
      'Then join the rows.',
    ]);
  });

  it('folds alternating rows into "repeat rows 1–2 in turn"', () => {
    const rows: string[] = [];
    let m = 1;
    for (let n = 1; n <= 13; n++) {
      const k = n % 2 ? 6 : 5;
      rows.push(`Row ${n}: join the ${k} motifs left to right${k === 5 ? ' (4 seams)' : ''} — motifs ${m}–${m + k - 1}.`);
      m += k;
    }
    const out = compressSteps(rows);
    expect(out).toEqual([rows[0], rows[1], 'Rows 3–13: repeat rows 1–2 in turn — motifs 12–72.']);
  });

  it('leaves short runs, other lines and different rows alone', () => {
    const lines = [
      'Row 1: join the 2 motifs left to right — motifs 1–2.',
      'Row 2: join the 3 motifs left to right — motifs 3–5.',
      'Row 3: join the 6 motifs left to right — motifs 6–11.',
      'Join row 2 to row 1 along one long seam (4 motif sides).',
    ];
    expect(compressSteps(lines)).toEqual(lines);
    expect(compressSteps(['Motif 1, the corner motif: work it completely.'])).toEqual(['Motif 1, the corner motif: work it completely.']);
  });

  it('handles strips and a run that starts mid-list', () => {
    const lines = [
      'Strip 1: join the 7 motifs end to end (6 seams) — motifs 1–7.',
      'Strip 2: join the 8 motifs end to end (7 seams) — motifs 8–15.',
      'Strip 3: join the 7 motifs end to end (6 seams) — motifs 16–22.',
      'Strip 4: join the 8 motifs end to end (7 seams) — motifs 23–30.',
      'Strip 5: join the 7 motifs end to end (6 seams) — motifs 31–37.',
      'Then join strip 2 to strip 1.',
    ];
    expect(compressSteps(lines)).toEqual([lines[0], lines[1], 'Strips 3–5: repeat strips 1–2 in turn — motifs 16–37.', lines[5]]);
  });
});

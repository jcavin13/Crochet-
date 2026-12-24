import { describe, expect, it } from 'vitest';
import { BALL_STYLES, liesWell, planOfText } from '@/core/ball';
import { compilePattern } from '@/core/notation';
import { frozenTextOf } from '@/features/balls/frozen';
import { tripwire } from './tripwire';

describe('frozen presets: ball', () => {
  tripwire('ball');
  // the page shows a design from its frozen text: whatever becomes of the designer, that text has to stay a ball that lies well
  it('ball: the page opens every design from its text: clean, within 3 % of its size, no round too tight or too full, and drawn as it is written', () => {
    for (const { id, design } of BALL_STYLES) {
      const text = frozenTextOf(design)!, p = planOfText(design, text), rounds = text.split('piece Second half:')[0].split('\n').filter((l) => l.startsWith('Rnd ')).map((l) => l.replace(/^(Rnd \d+) \([AB]\)/, '$1'));
      expect(text, id).toBeDefined(); expect(compilePattern(text).diagnostics.filter((x) => x.severity !== 'info'), id).toEqual([]);
      expect(p.text, id).toBe(text); expect(liesWell(p), id).toBe(true); expect(Math.abs(p.offPct), id).toBeLessThan(3); expect(p.warnings, id).toEqual([]); expect(!!p.secondM, id).toBe(!!design.second);
      // the quick drawing has the rounds of this text, not of another draft (the last one ends in "fasten off")
      expect(p.rounds.length, id).toBe(rounds.length); p.rounds.slice(0, -1).forEach((r, k) => expect(`Rnd ${r.n}: ${r.text}. ${r.counted}`, `${id} ${r.n}`).toBe(rounds[k]));
    }
  }, 600_000);
});

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BALL_STYLES, planBall, planOfText } from '@/core/ball';
import { compilePattern } from '@/core/notation';
import { presetCatalog, waiting } from './catalog';
import { frozenManifest } from './frozen';
import { runGenerator } from './generators';
import { presetKey } from './key';
import { tripwire } from './tripwire';

describe('frozen presets: ball', () => {
  // before the first freeze (npm run presets:freeze -- --only ball): everything is ready for it, and nothing is half done
  if (waiting('ball', frozenManifest.presets)) {
    const entries = presetCatalog('ball');
    it('ball: not frozen yet, and no snapshot lies about', () => {
      expect(existsSync(fileURLToPath(new URL('../../../../data/presets/ball', import.meta.url)))).toBe(false);
      expect(entries.map((e) => e.id)).toEqual(BALL_STYLES.map((s) => s.id));
      for (const of of [entries.map((e) => e.file), entries.map((e) => presetKey(e.call))]) expect(new Set(of).size).toBe(entries.length);
    });
    it('ball: every design can be frozen: a clean pattern, the same every time, and the plan read off it is the designer\'s own', () => {
      for (const e of entries) {
        const text = runGenerator(e.call), d = BALL_STYLES.find((s) => s.id === e.id)!.design, c = compilePattern(text);
        expect(c.diagnostics.filter((x) => x.severity !== 'info'), e.id).toEqual([]); expect(text.endsWith('\n') && !text.includes('\r'), e.id).toBe(true);
        const live = planBall(d); expect(live.text, e.id).toBe(text); expect(planOfText(d, text), e.id).toEqual(live);
      }
    });
  } else tripwire('ball');
});

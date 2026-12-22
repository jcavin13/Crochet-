// Mitred frames: the increases at a corner ("2 sc in next st" at the open one) were drawn one on the
// other where the corner is short of room (2026-12-22, mitre.ts INC_GAP).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { chartFaults, layoutChart } from './index';

const chart = (text: string) => {
  const p = compilePattern(text).pattern!;
  return { g: p.graph, L: layoutChart(p.graph, paramsFor(p)) };
};

describe('mitred frames: the increases at a corner stand apart', () => {
  const root = (f: string) => readFileSync(new URL(`../../../../${f}`, import.meta.url), 'utf8');
  for (const f of ['frame-crab', 'frame-crab-2', 'frame-fan-arches-2', 'frame-scallop-2'].map((n) => `data/presets/edging/${n}.cro`).concat('spec/fixtures/extra/blocking/edging_frame_filet_2.cro')) {
    it(f, () => {
      const { g, L } = chart(root(f));
      expect(L.mitre).toBeDefined();
      expect(chartFaults(L, g)).toEqual([]);
      // the first and last stitches of each row, two or three into one stitch at the open corner
      for (const R of g.rounds) {
        for (const at of [R.first, R.last]) {
          const step = at === R.first ? 1 : -1;
          let i = at;
          while (L.nodes[i].kind !== 'stitch') i += step;
          const a = L.nodes[i], b = L.nodes[i + step];
          if (a.type !== 'sc' || b.type !== 'sc' || JSON.stringify(g.nodes[a.id].into) !== JSON.stringify(g.nodes[b.id].into)) continue;
          expect(Math.hypot(a.x - b.x, a.y - b.y), `row ${R.index + 1}`).toBeGreaterThan(0.35);
        }
      }
    });
  }
});

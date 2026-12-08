// Rule v0.4.4, second outside audit (docs/audit/2026-12-08-independent-audit-2.md §7, problems 1–2,
// §7.1): each finding pinned as found and as fixed. v0.4.3 (the library default) is not touched.
import { describe, expect, it } from 'vitest';
import { analyzeFlatness, shapeVerdict, verdictLabel, groupSpans, type FlatnessOptions } from './index';
import { spansHold } from './corners';
import { paramsFor, stitchParam } from '../params';
import { compilePattern } from '../notation';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const H = 'title: t\nparams: worsted-4_5.0mm\n';
function pat(text: string) {
  const r = compilePattern(text);
  expect(r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message)).toEqual([]);
  return r.pattern!;
}
const judge = (text: string, rule?: FlatnessOptions['rule']) => { const p = pat(text); return analyzeFlatness(p.graph, paramsFor(p), rule ? { rule } : {}); };
const ringRound = (ch: number, st: string, n: number) => `${H}\nRnd 1: ch ${ch}, join to form ring, ch ${st === 'sc' ? 1 : st === 'dc' ? 3 : 4} (does not count as st), ${n} ${st} in ring, join. (${n})\n`;
const rank = (c: string, after: boolean) => (c === 'cup' ? -1 : c === 'ruffle' ? 2 : after ? 1 : 0);

describe('audit 2 §7 problem 1 — the crowded ring is continuous and monotone in stitch count (v0.4.4)', () => {
  it('as found: one more sc in a ch-8 ring dropped e_min by about 40 points (v0.4.3 gate)', () => {
    const a = judge(ringRound(8, 'sc', 21)).rounds[0], b = judge(ringRound(8, 'sc', 22)).rounds[0];
    expect(a.eMin - b.eMin).toBeGreaterThan(0.3);
  });
  for (const st of ['sc', 'dc', 'tr']) {
    for (const ch of [4, 6, 8, 12]) {
      it(`${st} in a ch-${ch} ring: e_min and the class never fall as stitches are added`, () => {
        let prev = -Infinity, prevRank = -2;
        for (let n = 2; n <= 20 * ch; n += 1) {
          const r = judge(ringRound(ch, st, n), 'v0.4.4').rounds[0];
          expect(r.eMin, `${n} ${st}`).toBeGreaterThanOrEqual(prev - 1e-12);
          expect(rank(r.class, r.afterBlocking), `${n} ${st}`).toBeGreaterThanOrEqual(prevRank);
          prev = r.eMin; prevRank = rank(r.class, r.afterBlocking);
        }
        expect(prevRank, `${20 * ch} ${st} in ch ${ch}`).toBe(2); // enough stitches always ruffle
      });
    }
  }
});

describe('audit 2 §7 problem 1 — stitches over are counted against the opened ring (v0.4.4)', () => {
  it('60 sc in a ch-8 ring: stitchesOff = (c_min − need of the opened ring) / stitch width', () => {
    const p = pat(ringRound(8, 'sc', 60));
    const r = analyzeFlatness(p.graph, paramsFor(p), { rule: 'v0.4.4' }).rounds[0];
    expect(r.class).toBe('ruffle');
    const w = stitchParam(paramsFor(p), 'sc').width;
    expect(r.fit?.needLo).toBeGreaterThan(r.fit!.needMax);
    expect(r.stitchesOff).toBeCloseTo((r.eMin * r.fit!.needLo!) / w, 6);
    expect(r.message).toContain(`about ${Math.round(r.stitchesOff)} stitches over`);
  });
});

// the same shell round with its first fan split at the join seam or not, and a round on its tops
const shells = (split: boolean) => `${H}\nRnd 1: mr, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, 2 sc in each st around, join. (24)\n` + (split
  ? 'Rnd 3: ch 3 (does not count as st), 2 dc in same st, sk next st, sc in next st, sk next st, *5 dc in next st, sk next st, sc in next st, sk next st* x5, 3 dc in first st of Rnd 2, join. (36)\nRnd 4: ch 1, sc in same st, ch 5, sk next 4 sts, *sc in next st, ch 5, sk next 5 sts* x5, join. (6, 6 ch-5 sps)\n'
  : 'Rnd 3: ch 3 (does not count as st), 5 dc in same st, sk next st, sc in next st, sk next st, *5 dc in next st, sk next st, sc in next st, sk next st* x5, join. (36)\nRnd 4: sl st in next 2 sts, ch 1, sc in same st, ch 5, sk next 5 sts, *sc in next st, ch 5, sk next 5 sts* x4, sc in next st, ch 5, join. (6, 6 ch-5 sps)\n');
describe('audit 2 §7 problem 2 — fan tops round the seam (v0.4.4)', () => {
  it('a round worked into the middle of each fan follows the seam-split fan too', () => {
    const a = judge(shells(true), 'v0.4.4').rounds[3], b = judge(shells(false), 'v0.4.4').rounds[3];
    // as found (v0.4.3): the split fan's middle stitch was taken for a valley, the fan not followed
    expect(judge(shells(true)).rounds[3].fit!.need).toBeLessThan(b.fit!.need - 1);
    expect(a.fit!.need).toBeCloseTo(b.fit!.need, 9);
    expect([a.class, +a.eMin.toFixed(9), +a.eMax.toFixed(9)]).toEqual([b.class, +b.eMin.toFixed(9), +b.eMax.toFixed(9)]);
  });
});

const square = (split: boolean) => `${H}shape: square\n\nRnd 1: mr, ch 1, 8 sc in ring, join. (8)\n` + (split
  ? 'Rnd 2: ch 1, 2 sc in same st, *sc in next st, 3 sc in next st* x3, sc in next st, sc in first st of Rnd 1, join. (16)\nRnd 3: ch 1, 2 sc in same st, *sc in next 3 sts, 4 sc in next st* x3, sc in next 3 sts, 2 sc in first st of Rnd 2, join. (28)\n'
  : 'Rnd 2: ch 1, 3 sc in same st, *sc in next st, 3 sc in next st* x3, sc in next st, join. (16)\nRnd 3: ch 1, sc in same st, *4 sc in next st, sc in next 3 sts* x3, 4 sc in next st, sc in next 2 sts, join. (28)\n');
describe('audit 2 §7 problem 2 — the corner edit of a seam-split corner (v0.4.4)', () => {
  it('a turning chain at the start of the round is not a chain of the corner', () => {
    const a = judge(square(true), 'v0.4.4').rounds[2], b = judge(square(false), 'v0.4.4').rounds[2];
    expect(a.class).toBe('ruffle');
    expect(a.polygon?.corner?.now).toBe('4 sc');
    expect(a.message).toBe(b.message);
  });
  it('spansHold: a split group holds the chains between its parts round the join, not a space before it', () => {
    const p = pat(`${H}shape: square\n\nRnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12 dc, 4 ch-2 sps)\nRnd 2: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), 2 dc in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, 3 dc in first ch-2 sp of Rnd 1, ch 2, join. (24 dc, 4 ch-2 sps, 4 ch-1 sps)\n`);
    const g = p.graph, R = g.rounds[1];
    const first = g.nodes.slice(R.first, R.last + 1).filter((n) => n.type === 'dc' && n.into[0] && 'space' in n.into[0] && n.into[0].space === g.nodes[R.first + 3].into[0]?.['space' as never]);
    void first;
    // the group worked into the first ch-2 sp of Rnd 1: its 2 dc at the start and its 3 dc at the end
    const key = (n: (typeof g.nodes)[number]) => (n.into[0] && 'space' in n.into[0] ? n.into[0].space : -1);
    const ids: number[] = [];
    const s0 = g.spaces.find((s) => s.round === 0 && s.kind === 'chsp')!.id;
    for (let id = R.first; id <= R.last; id++) if (g.nodes[id].type === 'dc' && key(g.nodes[id]) === s0) ids.push(id);
    const sp = groupSpans(g, ids, true);
    expect(sp).toHaveLength(2);
    const own = g.spaces.filter((s) => s.round === 1 && s.kind === 'chsp');
    const held = own.filter((s) => spansHold(sp, s.chains[0], s.chains[s.chains.length - 1]));
    expect(held.map((s) => s.chains.length)).toEqual([2]); // the corner's ch 2 at the seam, not the ch-1 sp before its last part
  });
});

describe('audit 2 §7 problem 2 — shapeVerdict and points messages (v0.4.4)', () => {
  it('a declared shape whose fallback is a star reads as the circle the rule judges it as', () => {
    // the Lady star declared as a hexagon: guided detection fails, the unguided detector finds the 5-point star
    const src = readFileSync(fileURLToPath(new URL('../../../../spec/fixtures/extra/flatness/lady_star.cro', import.meta.url)), 'utf8');
    const text = src.replace(/^params: .*$/m, (l) => `${l}\nshape: hexagon`);
    const p = pat(text);
    const rule = analyzeFlatness(p.graph, paramsFor(p), { rule: 'v0.4.4' }).rule;
    expect(shapeVerdict(p.graph, { stars: true, seam: true }).shape).toBe(rule.shape);
  });
  it('a round of points flat only after blocking says so (its label and message agree)', () => {
    const P = 'ch 4, sl st in 2nd ch from hook, sc in next 2 ch';
    const t = `${H}\nRnd 1: mr, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, *2 sc in next st, sc in next st* x6, join. (18)\nRnd 3: ch 1, *2 sc in next st, sc in next 2 sts, ${P}, 2 sc in next st, 2 sc in next st, sc in next st, ${P}* x3, join.\n`;
    const r = judge(t, 'v0.4.4').rounds[2];
    expect(r.fit?.kind).toBe('points');
    expect(verdictLabel(r)).toBe('flat after blocking');
    expect(r.message).toMatch(/lies flat after blocking/);
  });
});

/**
 * Engine 3 (designers round 8): natural notation-2 round starts (N7) and the granny layers.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { paramSetById } from '../params';
import { compilePattern } from '../notation';
import { analyzeSymmetry, buildSequences, declaredSymmetry } from '../symmetry';
import { generateDoily } from './generate';
import { naturalStart } from './natural';
import { DOILY_RECIPES, MANDALA_RECIPES } from './mandala/recipes';
import { generateMandala } from './mandala';
import type { DoilySpec } from './types';

const T = paramSetById('thread-10_1.5mm')!;
const W = paramSetById('worsted-4_5.0mm')!;

/**
 * A structure hash that does not depend on where a round starts: per round, the cyclic sequence of
 * elements (stitch type and each leg as round, target kind and offset from the previous element's
 * first leg), at its smallest rotation. Natural notation 2 works J last instead of first, so the
 * same stitches go into the same stitches with the round's start moved by one; this hash is the
 * same for both, and differs as soon as any stitch goes somewhere else.
 */
function structHash(text: string): string {
  const g = compilePattern(text).pattern!.graph;
  const S = buildSequences(g);
  const rounds = S.rounds.map((rs) => {
    const L = rs.elems.length;
    const toks = rs.elems.map((e, i) => {
      const p0 = rs.elems[(i - 1 + L) % L].legs[0];
      return e.base + '|' + e.legs.map((l) => {
        const Lq = S.rounds[l.round]?.elems.length ?? 1;
        const d = p0 && p0.round === l.round && l.pos >= 0 ? (((l.pos - p0.pos) % Lq) + Lq) % Lq : `abs${l.pos >= 0 ? 'x' : l.pos}`;
        return `${l.round}:${l.tl}:${d}:${l.sub}:${l.gap}`;
      }).join(',');
    });
    let best = '';
    for (let k = 0; k < L; k++) { const s = [...toks.slice(k), ...toks.slice(0, k)].join(';'); if (!best || s < best) best = s; }
    return best;
  });
  return createHash('sha256').update(rounds.join('\n')).digest('hex').slice(0, 16);
}
const codes = (text: string) => compilePattern(text).diagnostics.filter((d) => d.severity !== 'info').map((d) => d.code).join(',');

describe('natural notation-2 round starts (N7)', () => {
  it('rewrites the clumsy J-first forms', () => {
    expect(naturalStart('ch 1, 2 sc in same st, 2 sc in each st around, join. (12)')).toBe('ch 1, 2 sc in each st around, join. (12)');
    expect(naturalStart('ch 3 (counts as dc), dc in same st, 2 dc in each st around, join. (24)')).toBe('ch 3 (counts as dc), dc in same st, 2 dc in each st around, join. (24)');
    expect(naturalStart('sl st in same st, sl st in next 4 sts, sl st in next ch-1 sp, ch 1, sc in same sp')).toBe('sl st in next 4 sts, sl st in next ch-1 sp, ch 1, sc in same sp');
    expect(naturalStart('ch 1, sc in same st, ch 5, sk 1 st')).toBe('ch 1, sc in same st, ch 5, sk 1 st');
  });

  // every recipe under engine 3 against the same spec under engine 2 (the clumsy converter form):
  // same structure, same diagnostics; at least some recipes are actually reworded
  it('engine 3 recipes compile to the same structure as the clumsy form', () => {
    let reworded = 0;
    const cases: [string, string, string][] = [];
    for (const r of MANDALA_RECIPES) {
      const ps = paramSetById(r.paramsId) ?? W;
      cases.push([r.id, generateMandala({ ...r.spec, engine: 2 }, ps).text, generateMandala({ ...r.spec, engine: 3 }, ps).text]);
    }
    for (const r of DOILY_RECIPES) cases.push([r.id, generateDoily({ ...r.spec, engine: 2 }, T).text, generateDoily({ ...r.spec, engine: 3 }, T).text]);
    for (const [id, clumsy, natural] of cases) {
      if (clumsy === natural) continue;
      reworded++;
      expect(structHash(natural), id).toBe(structHash(clumsy));
      expect(codes(natural), id).toBe(codes(clumsy));
      expect(natural, id).not.toMatch(/: sl st in same st, sl st in next/);
    }
    expect(reworded).toBeGreaterThanOrEqual(3);
  }, 300_000);
});

describe('granny layers (engine 3)', () => {
  for (const n of [4, 6]) {
    it(`granny centre + granny corners, ${n} repeats: D${n} as declared, flat`, () => {
      const spec: DoilySpec = {
        symmetry: n, engine: 3, mirror: true,
        rounds: [{ motif: 'centre', params: { style: 'granny', st: 'dc', per: 4, ch: 3 } }, { motif: 'corners' }, { motif: 'corners' }, { motif: 'corners' }],
      };
      const r = generateDoily(spec, T);
      expect(r.pattern).toBeTruthy();
      expect(r.rounds.map((x) => x.motif)).toEqual(['centre', 'corners', 'corners', 'corners']);
      expect(r.rounds.every((x) => !x.auto && x.class === 'flat'), r.warnings.join('\n')).toBe(true);
      expect(r.rounds[0].text).toMatch(/4 dc in ring, ch 3/);
      expect(r.rounds[1].text).toMatch(/\(2 [a-z]+, ch \d, 2 [a-z]+\) in next ch-3 sp/);
      const s = analyzeSymmetry(r.pattern!.graph, { intended: declaredSymmetry(r.pattern!.meta) });
      expect(s.group).toBe(`D${n}`);
      expect(s.intended?.status).toBe('as declared');
    }, 120_000);
  }
});

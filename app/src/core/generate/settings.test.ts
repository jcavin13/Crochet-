// The doily settings mean what they say on "Surprise me" designs (version 9, engine 9; audit D1, D3,
// D4, 2026-12-22). Measured over 20 seeds each when it was made; a few seeds each here.
import { describe, expect, it } from 'vitest';
import { analyzeFlatness } from '../flatness';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import { generateDoily, heightStrays, planDoily, randomSpec, straysOf } from '.';
import { layerFits, onlyHeights, outsideHeights } from './heights';
import type { DoilySpec, Height, RoundSpec } from './types';

const P = paramSetById('thread-10_1.5mm')!;
const H: Height[] = ['sc', 'hdc', 'dc', 'tr'];
const SEEDS = [1, 2, 3, 5, 7, 10, 16, 19];
const rnds = (t: string) => t.split('\n').filter((l) => l.startsWith('Rnd '));
const draw = (seed: number, o: Parameters<typeof randomSpec>[1]) => {
  const spec = randomSpec(seed, { symmetry: [4, 16], params: P, ...o });
  return { spec, r: generateDoily(spec, P) };
};
const sound = (t: string) => {
  const c = compilePattern(t);
  expect(c.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
  expect(analyzeFlatness(c.pattern!.graph, P, { rule: 'v0.4.4' }).rounds.filter((x) => x.class !== 'flat' && x.class !== 'n/a')).toEqual([]);
};

describe('stitch heights bind the whole design', () => {
  for (const heights of [['sc'], ['sc', 'dc']] as Height[][]) {
    it(`only ${heights.join(' and ')}`, () => {
      for (const seed of SEEDS) {
        const { r } = draw(seed, { heights });
        sound(r.text);
        const banned = ['hdc', 'dc', 'tr', 'dtr', 'trtr'].filter((h) => !heights.includes(h as Height));
        // read off the written rounds, stitches and all (`2-dc cl`, `fpdc`, `(counts as tr)`)
        for (const l of rnds(r.text)) for (const h of banned) expect(l, `seed ${seed}`).not.toMatch(new RegExp(`\\b(?:\\d-)?(?:[fb]p)?${h}\\b`));
        expect(heights.includes('dc') || !/\b(pc|bobble|puff)\b/.test(rnds(r.text).join(' '))).toBe(true);
      }
    }, 300_000);
  }

  it('says which rounds need another stitch, in the pattern and for the page, when a layer cannot do without', () => {
    const spec: DoilySpec = { symmetry: 8, mirror: true, engine: 9, style: { only: ['sc'] }, rounds: [{ motif: 'hub', params: { form: 'disc' } }, { motif: 'solid' }, { motif: 'waveband', params: { form: 'wave', rounds: 2 } }] };
    const said = heightStrays(spec, planDoily(spec, P).planned)!;
    expect(said).toMatch(/^Stitch heights: Rnd \d+ \(wave band\) needs .*although only sc was asked for\.$/);
    const r = generateDoily(spec, P);
    expect(r.warnings).toContain(said);
    expect(r.text.match(/^notes: .*$/m)![0]).toContain(said);
    // an earlier engine is left as it was made; the page reads its rounds against the choice all the same
    const old = { ...spec, engine: 8 as const, style: {} };
    expect(generateDoily(old, P).text).not.toContain('Stitch heights');
    expect(straysOf(planDoily(old, P).planned, ['sc'])).toContain('needs');
  });

  // the table the sampler draws by, held to what the planner makes of each layer
  const LAYERS: RoundSpec[] = [
    ...['disc', 'picots', 'ringring', 'rosette', 'parts', 'whorl'].map((form) => ({ motif: 'hub' as const, params: { form } })),
    ...['rounded', 'pointed', 'ogee', 'parallel', 'trilobe'].map((form) => ({ motif: 'petalring' as const, params: { form, alt: 'none' } })),
    { motif: 'rose' }, { motif: 'rays', params: { rounds: 2 } },
    { motif: 'wings', params: { lean: 'both', rounds: 3 } }, { motif: 'wings', params: { lean: 'pair', rounds: 3, per: 2 } },
    ...['sc', 'pc', 'puff'].map((knot) => ({ motif: 'trellis' as const, params: { knot, rounds: 2 } })),
    { motif: 'mesh' }, { motif: 'tatring', params: { alt: 0 } },
    ...['pc', 'puff', 'bobble'].map((kind) => ({ motif: 'popcorns' as const, params: { kind } })),
    { motif: 'waveband', params: { form: 'wave', rounds: 2 } }, { motif: 'chequer', params: { rounds: 2 } }, { motif: 'stations', params: { kind: 'pc5' } },
    { motif: 'ridge' }, { motif: 'solid' }, { motif: 'picotloops' }, { motif: 'picot' }, { motif: 'gradpoints' },
    { motif: 'fans', params: { form: 'shell' } }, { motif: 'fans', params: { form: 'scallop' } },
    { motif: 'covered', params: { form: 'solid', crest: 0 } }, { motif: 'covered', params: { form: 'fan', crest: 0 } }, { motif: 'net', params: { rounds: 2, grow: 1 } },
    { motif: 'wedges' }, { motif: 'exchange', params: { rounds: 3 } }, { motif: 'lily', params: { rounds: 3 } }, { motif: 'insertion', params: { rounds: 3 } },
    { motif: 'spikegather' }, { motif: 'starlattice', params: { rounds: 3 } },
  ];
  it('a layer the sampler counts as workable in some heights is worked in them alone', () => {
    const wrong: string[] = [];
    for (const rs of LAYERS) for (let m = 1; m < 15; m++) {
      const only = H.filter((_, i) => m & (1 << i));
      if (!layerFits(rs, only)) continue;
      const rounds: RoundSpec[] = rs.motif === 'hub' ? [rs] : [{ motif: 'hub', params: { form: 'disc' } }, { motif: 'solid' }, { motif: 'solid' }, rs];
      const plan = planDoily({ symmetry: 8, mirror: true, engine: 9, style: { only }, rounds }, P, { backtrack: false });
      if (plan.planned.some((p) => outsideHeights(p.cand.ops, only).length)) wrong.push(`${rs.motif} ${JSON.stringify(rs.params ?? {})} in ${only.join('+')}`);
    }
    expect(wrong).toEqual([]);
  }, 300_000);

  it('all four heights, or none, is no limit', () => {
    expect(onlyHeights(H)).toBeUndefined();
    expect(onlyHeights([])).toBeUndefined();
  });

  it('no magic ring is crammed: more stitches than it holds go into a chain ring', () => {
    const most: Record<string, number> = { sc: 12, hdc: 18, dc: 24, tr: 33 };
    for (const only of [['sc'], ['dc'], ['sc', 'hdc'], H] as Height[][]) for (const symmetry of [5, 8, 11, 16]) for (const form of ['disc', 'picots', 'rosette']) {
      const line = rnds(generateDoily({ symmetry, engine: 9, style: { only }, rounds: [{ motif: 'hub', params: { form } }] }, P).text)[0];
      const mr = /: mr\b.*?(\d+) (sc|hdc|dc|tr) in ring/.exec(line);
      if (mr) expect(Number(mr[1]), line).toBeLessThanOrEqual(most[mr[2]]);
    }
    // the case found: a hub of 33 sc
    const seed1 = rnds(draw(1, { heights: ['sc'] }).r.text)[0];
    expect(seed1).not.toMatch(/mr\b.*\b[2-9]\d sc in ring/);
  });
});

describe('fewest and most rounds count the finished rounds', () => {
  for (const rounds of [[3, 4], [16, 16], [12, 18]] as [number, number][]) {
    it(`${rounds.join(' to ')}`, () => {
      for (const seed of SEEDS.slice(0, 6)) {
        const { r } = draw(seed, { rounds });
        sound(r.text);
        const n = rnds(r.text).length;
        if (n < rounds[0] || n > rounds[1]) expect(r.text.match(/^notes: .*$/m)![0], `seed ${seed}`).toContain(`were asked for; this one takes ${n}.`);
        else expect(r.text).not.toContain('were asked for; this one takes');
        // a miss, said or not, has to stay rare: none of these seeds misses
        expect(n, `seed ${seed}`).toBeGreaterThanOrEqual(rounds[0]);
        expect(n, `seed ${seed}`).toBeLessThanOrEqual(rounds[1]);
      }
    }, 300_000);
  }
});

describe('texture', () => {
  it('solid designs have few rounds with chain spaces, lacy ones many', () => {
    const share = (lacy: number) => {
      const xs = SEEDS.map((seed) => { const { r } = draw(seed, { lacy }); sound(r.text); return r.rounds.filter((x) => x.spaces > 0).length / r.rounds.length; });
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    };
    const solid = share(0), middle = share(0.6), lacy = share(1);
    expect(middle - solid).toBeGreaterThan(0.08);
    expect(lacy - middle).toBeGreaterThan(0.05);
    expect(lacy - solid).toBeGreaterThan(0.2);
  }, 300_000);
});

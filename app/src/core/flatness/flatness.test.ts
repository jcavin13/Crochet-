import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyzeFlatness, midRingStalks } from './index';
import { paramsFor } from '../params';
import { compilePattern } from '../notation';

const dir = fileURLToPath(new URL('../../../../spec/fixtures/', import.meta.url));
const names = readdirSync(dir).filter((f) => f.endsWith('.cro')).map((f) => f.slice(0, -4));

describe('analytic flatness on fixtures', () => {
  for (const name of names) {
    it(name, () => {
      const { pattern } = compilePattern(readFileSync(dir + name + '.cro', 'utf8'));
      const expected = JSON.parse(readFileSync(dir + name + '.expected.json', 'utf8'));
      const rep = analyzeFlatness(pattern!.graph, paramsFor(pattern));
      expect(rep.final).toBe(expected.analytic.final);
      if (expected.analytic.rounds) {
        rep.rounds.forEach((r, i) => {
          expect(r.class, r.label).toBe(expected.analytic.rounds[i].class);
          expect(r.e).toBeCloseTo(expected.analytic.rounds[i].excess, 2);
        });
      } else {
        for (const r of rep.rounds) expect(r.class, r.message + JSON.stringify(r)).toBe('flat');
      }
    });
  }
  it('says how many stitches off', () => {
    const { pattern } = compilePattern('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: inc x6. (12)\nRnd 3: inc x12. (24)\n');
    const rep = analyzeFlatness(pattern!.graph, paramsFor(pattern));
    expect(rep.rounds[2].class).toBe('ruffle');
    expect(rep.rounds[2].message).toMatch(/Rnd 3 will ruffle: about 6 stitches over flat/);
  });
});

describe('honest messages (review R4, R7)', () => {
  const rep = (text: string) => {
    const { pattern, diagnostics } = compilePattern(text);
    if (!pattern) throw new Error(diagnostics.map((d) => d.message).join('\n'));
    return analyzeFlatness(pattern.graph, paramsFor(pattern));
  };
  const fixture = (name: string) => rep(readFileSync(dir + name + '.cro', 'utf8'));

  it('R4: a round flat only by chain compliance is flagged slackOnly and says so', () => {
    // review adv/c04_longloops: 8 sc + ch-12 loops, then ch-20 loops
    const r = rep('Rnd 1: mr, 8 sc in ring. (8)\nRnd 2: *sc in next st, ch 12* x8, join. (8)\nRnd 3: sl st in next ch-12 sp, ch 1, sc in same sp, *ch 20, sc in next ch-12 sp* x7, ch 20, join. (8)');
    const r3 = r.rounds[2];
    expect(r3.class).toBe('flat'); // unchanged classification (the lab mirror agrees on it)
    expect(r3.e).toBeGreaterThan(0.5);
    expect(r3.slackOnly).toBe(true);
    expect(r3.message).toMatch(/^Rnd 3 lies flat only if its chain loops take up the slack \(\+\d+% at nominal loop length\) — expect long, floppy loops\.$/);
  });

  it('solid flat rounds are never slackOnly', () => {
    for (const r of fixture('flat_sc_circle').rounds) expect(r.slackOnly).toBe(false);
    for (const r of fixture('flat_dc_circle').rounds) expect(r.slackOnly).toBe(false);
  });

  it('R7: the closing rounds of a sphere say it is a 3D form, not "78 stitches under flat"', () => {
    const s = fixture('sc_sphere');
    const last = s.rounds[s.rounds.length - 1];
    expect(last.class).toBe('cup');
    expect(last.closing).toBe(true);
    expect(last.message).toBe(`${last.label} closes the shape (far under flat) — this is a 3D form, not a flat piece.`);
    expect(last.stitchesOff).toBeLessThan(-50); // the number itself is unchanged
    expect(s.worst!.message).not.toMatch(/stitches under flat/);
  });

  it('a lace round whose count drops because it is mostly chain bars is judged by its length, not called closing', () => {
    const lace = (rel: string) => {
      const { pattern } = compilePattern(readFileSync(dir + rel, 'utf8'));
      return analyzeFlatness(pattern!.graph, paramsFor(pattern));
    };
    // ring_round Rnd 3: 84 sts → 6 sc joined by ch 9 bars; cluster_fans Rnd 4: 40 dc → clusters and ch 4
    for (const [rel, k] of [['extra/earlier/ring_round.cro', 2], ['extra/earlier/cluster_fans.cro', 3]] as const) {
      const r = lace(rel).rounds[k];
      expect(r.closing, r.message).toBe(false);
      expect(r.message).not.toMatch(/closes the shape/);
    }
    // a solid decrease round still closes
    const s = fixture('sc_sphere');
    expect(s.rounds[s.rounds.length - 1].closing).toBe(true);
  });

  it('rings made mid-round: six on 18 sc stand side by side; one on every stitch is crowded and ruffles', () => {
    const head = 'Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: inc x6. (12)\nRnd 3: *sc, inc* x6. (18)\n';
    const ring = 'ch 5, sl st in 5th ch from hook to form ring, 8 sc in ring just made';
    const fits = rep(`${head}Rnd 4: *sc in next st, ${ring}, 2 sc in next st, sc in next st* x6, join. (72)`).rounds[3];
    expect(fits.class, fits.message).toBe('flat');
    expect(fits.rings).toMatchObject({ n: 6, crowded: false });
    const crowded = rep(`${head}Rnd 4: *sc in next st, ${ring}* x18, join. (162)`).rounds[3];
    expect(crowded.class).toBe('ruffle');
    expect(crowded.rings).toMatchObject({ n: 18, crowded: true });
    expect(crowded.message).toMatch(/^Rnd 4 will ruffle: its 18 rings are crowded — side by side they need about \d+ stitches of edge where they stand, the round has about \d+ \(\+\d+%\); make fewer rings or space them further apart\.$/);
  });

  it('chains after a ring with no stem are the round\'s own arc, not a stalk back down', () => {
    // hook-form tatting rings: the ring stands on its sc, the ch 3 runs along the round to the next sc
    const text = 'Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: inc x6. (12)\nRnd 3: *sc in next st, ch 5, sl st in 5th ch from hook to form ring, 8 sc in ring just made, ch 3, sk 1 st* x6, join. (54 sc, 6 ch-3 sps)';
    const r = rep(text).rounds[2];
    expect([...midRingStalks(compilePattern(text).pattern!.graph)]).toEqual([]);
    expect(r.class, r.message).toBe('flat');
  });

  it('a modest cup still gives the stitch count; a far-under tube says 3D form', () => {
    const cone = fixture('sc_cone');
    const last = cone.rounds[cone.rounds.length - 1];
    expect(last.closing).toBe(false);
    expect(last.message).toMatch(/will cup: about 21 stitches under flat \(−4[34]%\)/);
    const tube = rep('Rnd 1: mr, 6 sc in ring. (6)\nRnd 2: inc x6. (12)\nRnds 3-12: sc in each st around. (12)');
    const t = tube.rounds[tube.rounds.length - 1];
    expect(t.closing).toBe(true);
    expect(t.message).toMatch(/is far under flat \(−\d+%\) — this is a 3D form \(tube, cone or deep bowl\), not a flat piece\./);
  });

  it('R4c: a flat round within tolerance shows its signed stitch difference', () => {
    // review c02_plus3: an sc circle that is +3 at round 7 (tol is 10%, so it reads flat)
    const lines = ['Rnd 1: mr, 6 sc in ring. (6)', 'Rnd 2: inc x6. (12)'];
    for (let k = 3; k <= 6; k++) lines.push(`Rnd ${k}: *${k > 3 ? `sc in next ${k - 2} sts` : 'sc'}, inc* x6. (${6 * k})`);
    lines.push('Rnd 7: *sc in next 3 sts, inc* x9. (45)');
    const r7 = rep(lines.join('\n')).rounds[6];
    expect(r7.class).toBe('flat');
    expect(r7.stitchesOff).toBe(0);
    expect(Math.round(r7.stitchesNominal)).toBe(3);
    expect(r7.message).toBe('Rnd 7 lies flat (+3 sts, within tolerance).');
  });
});

describe('slackOnly wording tiers', () => {
  it('a mildly long lace round "sags a little", not "floppy"', () => {
    const { pattern } = compilePattern(readFileSync(dir + 'simple_doily.cro', 'utf8'));
    const r4 = analyzeFlatness(pattern!.graph, paramsFor(pattern)).rounds[3];
    expect(r4.slackOnly).toBe(true);
    expect(r4.message).toMatch(/^Rnd 4 lies flat only if its chain loops sag a little \(\+1\d% at nominal loop length\)\.$/);
  });
});

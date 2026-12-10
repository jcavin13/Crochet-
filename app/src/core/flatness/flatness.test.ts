import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyzeFlatness, detectStadium, detectStadiumRectangle, midRingStalks } from './index';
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
    expect(r3.message).toMatch(/^Rnd 3 lies flat only if its chain loops take up the slack \(\+\d+% with the loops at their usual length\) — expect long, floppy loops\.$/);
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
    expect(r4.message).toMatch(/^Rnd 4 lies flat only if its chain loops sag a little \(\+1\d% with the loops at their usual length\)\.$/);
  });
});

describe('ovals (issue F3): worked round both sides of a foundation chain', () => {
  // A stadium's perimeter is 2·L + 2π·ρ: each round adds 2π·h at the two ends only, exactly what the
  // circle rule asks of a round whose first round's course is that perimeter (2π·(ρ₁ + Σh) with
  // 2π·ρ₁ = course of round 1). So an oval is judged by the circle rule, honestly; its round 1 is flat
  // by construction, as a round into a magic ring is (its ends are half circles of radius h).
  const oval = [
    'Foundation: ch 11.',
    'Rnd 1: sc in 2nd ch from hook, sc in next 8 chs, 3 sc in next ch, working along the other side of the chain, sc in next 8 chs, 2 sc in next ch, join. (22)',
    'Rnd 2: ch 1, 2 sc in same st, sc in next 8 sts, 2 sc in next st, 2 sc in next st, 2 sc in next st, sc in next 8 sts, 2 sc in next st, 2 sc in next st, join. (28)',
    'Rnd 3: ch 1, 2 sc in same st, sc in next st, sc in next 8 sts, 2 sc in next st, sc in next st, 2 sc in next st, sc in next st, 2 sc in next st, sc in next st, sc in next 8 sts, 2 sc in next st, sc in next st, 2 sc in next st, sc in next st, join. (34)',
  ];
  const run = (lines: string[]) => { const { pattern } = compilePattern(lines.join('\n') + '\n'); return { g: pattern!.graph, rep: analyzeFlatness(pattern!.graph, paramsFor(pattern)) }; };
  it('six increases a round at the ends (sc): every round flat, each needing 2π·h more than the last', () => {
    const { g, rep } = run(oval);
    expect(detectStadium(g)).toBe(true);
    expect(detectStadiumRectangle(g)).toBeNull();
    expect(rep.rule.shape).toBe('circle');
    const rs = rep.rounds.filter((r) => r.class !== 'n/a');
    expect(rs.map((r) => r.class)).toEqual(['flat', 'flat', 'flat']);
    for (let i = 1; i < rs.length; i++) expect(rs[i].fit!.need - rs[i - 1].fit!.need).toBeCloseTo(2 * Math.PI * (rs[i].fit!.rho - rs[i - 1].fit!.rho), 6);
    for (const r of rs) expect(Math.abs(r.e)).toBeLessThan(0.01);
  });
  it('no increases cups (a tube), increases all round ruffle', () => {
    expect(run([...oval, 'Rnd 4: ch 1, sc in each st around, join. (34)', 'Rnd 5: ch 1, sc in each st around, join. (34)']).rep.rounds.slice(-2).map((r) => r.class)).toEqual(['cup', 'cup']);
    expect(run([...oval.slice(0, 2), 'Rnd 2: ch 1, 2 sc in each st around, join. (44)']).rep.rounds[2].class).toBe('ruffle');
  });
  it('v0.4.3: the right total with the increases on the straight sides waves; one per side is within tolerance', () => {
    // 6 increases as in the flat Rnd 2, but 3 on each side and none at the ends: the circle rule's
    // total is exact, the sides grow by 3 stitches on 8
    const sides = 'Rnd 2: ch 1, sc in same st, *2 sc in next st, sc in next st* x3, sc in next 2 sts, sc in next 3 sts, *2 sc in next st, sc in next st* x3, sc in next 2 sts, sc in next 2 sts, join. (28)';
    const r = run([...oval.slice(0, 2), sides]).rep;
    expect(r.rounds[2]).toMatchObject({ class: 'ruffle' });
    expect(r.rounds[2].message).toMatch(/^Rnd 2: the straight sides will wave — about 3 stitches per side over the round below \(\+38%\) while the ends fall short; .* \(oval\)\.$/);
    const sp = compilePattern([...oval.slice(0, 2), sides].join('\n') + '\n').pattern!;
    expect(analyzeFlatness(sp.graph, paramsFor(sp), { rule: 'v0.4.2' }).rounds[2].class).toBe('flat');
    const one = 'Rnd 2: ch 1, 2 sc in same st, 2 sc in next st, sc in next 7 sts, 2 sc in next st, sc in next st, 2 sc in next st, 2 sc in next st, sc in next 7 sts, 2 sc in next st, 2 sc in next st, join. (29)';
    expect(run([...oval.slice(0, 2), one]).rep.rounds[2].class).toBe('flat');
    // decreases on the sides, the ends taking it all: the sides pull in
    const dec = 'Rnd 2: ch 1, 3 sc in same st, sc2tog x4, 3 sc in next st, 3 sc in next st, 3 sc in next st, sc2tog x4, 3 sc in next st, 3 sc in next st, join. (26)';
    const d = run([...oval.slice(0, 2), dec]).rep.rounds[2];
    expect(d.class).toBe('cup');
    expect(d.message).toMatch(/the straight sides will pull in — about 4 stitches per side short of the round below \(−50%\)/);
  });
});

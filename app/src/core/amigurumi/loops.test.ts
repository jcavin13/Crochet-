// Front-loop-only / back-loop-only rounds in the surface-of-revolution generator (loops.ts).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { compilePattern } from '../notation';
import { paramsFile, paramSetById } from '../params';
import { PRESETS, presetProfile, revolve, startCountFor, compressUnits, resolveLoopMarks, realiseAt, type LoopMark, type Profile } from './index';

const worsted = paramSetById('worsted-4_5.0mm')!;

function compileClean(text: string) {
  const c = compilePattern(text);
  const bad = c.diagnostics.filter((d) => d.severity !== 'info');
  expect(bad.map((d) => `${d.code} ${d.message}`), text).toEqual([]);
  expect(c.pattern).toBeDefined();
  return c.pattern!;
}

/** A closed box: flat base, straight wall, flat top (two 90° corners). */
const box: Profile = { points: [{ r: 0, z: 0 }, { r: 30, z: 0 }, { r: 30, z: 40 }, { r: 0, z: 40 }], smooth: false };

describe('loops: old output is unchanged when the options are not used', () => {
  // Every preset × param set × stitch × stagger × repeats × crisp corners, as generated before the
  // loop options existed (HEAD a19fb6f, with the dc-repeat closing loop that never ended stopped at
  // the repeat count: it used to hang, so it had no output to keep). sha256 of the texts in order.
  // Audit of 2026-12-08: the 80 of them that are dc with symmetric repeats (12) on a closed end used
  // to stop at 12 dc and tell the maker to cinch that opening shut; they now close 12 → 6 in one more
  // round (the old output was wrong, not a design choice). The other 784 are pinned to the hash of the
  // old texts (computed from the code before the audit fixes: identical); the 80 to their new texts.
  // (The single hash over all 864 was 413bce75….)
  it('pinned hash over 864 generated patterns (784 unchanged, 80 corrected closings)', () => {
    const hash = createHash('sha256'), fixed = createHash('sha256');
    let n = 0, nFixed = 0;
    for (const ps of paramsFile.sets) for (const p of PRESETS) for (const stitch of ['sc', 'hdc', 'dc'] as const)
      for (const stagger of [true, false]) for (const rep of [false, true]) for (const crisp of [true, false]) {
        const r = revolve({ profile: presetProfile(p.id), params: ps, stitch, stagger, crispCorners: crisp, repeat: rep ? startCountFor(ps, stitch) : 1, title: p.label });
        if (stitch === 'dc' && rep && r.closedEnd) {
          fixed.update(r.text); nFixed++;
          expect(r.rounds[r.rounds.length - 1].count).toBe(6);
        } else hash.update(r.text);
        n++;
      }
    expect(n).toBe(864);
    expect(nFixed).toBe(80);
    expect(hash.digest('hex')).toBe('82a8da70a91eff31ab1be4c10c737e9307fff41ff3eaaf89eacb27bba42525d3');
    expect(fixed.digest('hex')).toBe('087964f5bb48e0f45043b5af0906e82536217aa210cd1f3e16f5ed0935378a52');
  });

  it('empty marks, nominal height 1 and the default corner angle change nothing', () => {
    for (const p of PRESETS) {
      const a = revolve({ profile: presetProfile(p.id), params: worsted });
      const b = revolve({ profile: presetProfile(p.id), params: worsted, loops: [], loopHeight: 1, cornerDeg: 45 });
      expect(b.text).toBe(a.text);
      expect(b.realised).toEqual(a.realised);
      expect(b.sections).toEqual(a.sections);
      expect(b.warnings).toEqual(a.warnings);
    }
  });

  it('compressUnits without a loop is as before; with one every stitch names it', () => {
    const u = ['st', 'st', 'inc', 'st', 'dec'] as const;
    expect(compressUnits([...u], 'sc')).toBe('2 sc, inc, sc, dec');
    expect(compressUnits([...u], 'sc', { loop: 'blo' })).toBe('2 sc blo, inc blo, sc blo, dec blo');
    expect(compressUnits([...u], 'hdc', { loop: 'flo' })).toBe('2 hdc flo, hdc inc flo, hdc flo, hdc2tog flo');
    expect(compressUnits(['st', 'st'], 'sc', { loop: 'blo', intoChain: true })).toBe('sc in each ch around');
  });
});

describe('loops: sharp edges (folds)', () => {
  it('the cylinder still gets its automatic back-loop round at the base corner', () => {
    const r = revolve({ profile: presetProfile('cylinder'), params: worsted });
    const f = r.rounds.filter((x) => x.fold);
    expect(f.map((x) => [x.loop, x.loopUse])).toEqual([['blo', 'corner']]);
    // the fold sits right after the flat base: the first round that stops increasing
    const base = r.sections.find((s) => s.kind === 'flat')!;
    expect(f[0].n).toBe(base.to + 1);
  });

  it('a corner on a decreasing round is proposed; marking it writes the decreases in back loops and folds there', () => {
    const r = revolve({ profile: presetProfile('mushroom'), params: worsted });
    expect(r.loopProposals).toHaveLength(1);
    const p = r.loopProposals[0];
    expect(p.change).not.toBe(0);
    expect(r.warnings.some((w) => w.code === 'corner' && /no back-loop round/.test(w.message))).toBe(true);
    const m = revolve({ profile: presetProfile('mushroom'), params: worsted, loops: [{ from: p.round, loop: 'blo', use: 'fold' }] });
    expect(m.loopProposals).toEqual([]);
    expect(m.warnings.some((w) => /no back-loop round/.test(w.message))).toBe(false);
    const rd = m.rounds[p.round - 1];
    expect(rd.fold && rd.blo).toBe(true);
    expect(rd.text).toMatch(/dec blo/);
    expect(rd.text).not.toMatch(/\bsc(?! blo)\b|dec(?! blo)/);
    // same counts: a mark never changes the schedule at the nominal height
    expect(m.rounds.map((x) => x.count)).toEqual(r.rounds.map((x) => x.count));
    const sec = m.sections.find((s) => s.from === p.round)!;
    expect(sec).toMatchObject({ kind: 'corner', to: p.round });
    expect(sec.rule).toMatch(/^back loops only, −\d+ — folds the fabric$/);
    const pat = compileClean(m.text);
    const gr = pat.graph.rounds[p.round - 1];
    const nodes = pat.graph.nodes.filter((n) => n.round === gr.index);
    expect(nodes.length).toBe(rd.count);
    expect(nodes.every((n) => n.loop === 'blo')).toBe(true);
  });

  it('the corner threshold is a parameter: above 90° the cylinder gets no automatic fold', () => {
    expect(revolve({ profile: presetProfile('cylinder'), params: worsted, cornerDeg: 100 }).text).not.toMatch(/blo/);
    // a lower threshold picks up the bowl's 32° rim turn
    const b = revolve({ profile: presetProfile('bowl'), params: worsted, cornerDeg: 30 });
    expect(b.rounds.some((x) => x.loopUse === 'corner') || b.loopProposals.length === 1).toBe(true);
  });

  it('a marked fold near a corner takes that corner: no second automatic round', () => {
    const auto = revolve({ profile: presetProfile('cylinder'), params: worsted });
    const n = auto.rounds.find((x) => x.fold)!.n;
    const m = revolve({ profile: presetProfile('cylinder'), params: worsted, loops: [{ from: n - 1, loop: 'flo', use: 'fold' }] });
    expect(m.rounds.filter((x) => x.fold).map((x) => [x.n, x.loop])).toEqual([[n - 1, 'flo']]);
    expect(m.sections.find((s) => s.kind === 'corner')!.rule).toMatch(/^front loops only/);
    compileClean(m.text);
  });
});

describe('loops: attachment ridges', () => {
  it('a back-loop round leaves the front loops of the round below free, and the pattern says so', () => {
    const plain = revolve({ profile: box, params: worsted });
    const tube = plain.sections.find((s) => s.kind === 'tube')!;
    const at = tube.from + 2;
    const r = revolve({ profile: box, params: worsted, loops: [{ from: at, loop: 'blo', use: 'ridge', for: 'skirt' }] });
    expect(r.rounds.map((x) => x.count)).toEqual(plain.rounds.map((x) => x.count));
    expect(r.ridges).toEqual([{ round: at, of: at - 1, loop: 'blo', loops: r.rounds[at - 2].count, for: 'skirt' }]);
    const lines = r.text.split('\n');
    const li = lines.findIndex((l) => l.startsWith(`Rnd ${at}:`));
    expect(lines[li]).toBe(`Rnd ${at}: sc blo in each st around. (${r.rounds[at - 1].count})`);
    expect(lines[li - 1]).toBe(`# Ridge: worked in back loops only; the ${r.rounds[at - 2].count} front loops of Rnd ${at - 1} stay free for skirt.`);
    expect(r.text).toMatch(new RegExp(`# Skirt: join yarn in any free front loop of Rnd ${at - 1} .*Not generated here\\.`));
    expect(r.sections.find((s) => s.from <= at && s.to >= at)!.text).toMatch(new RegExp(`Rnd ${at}: back loops only, front loops of Rnd ${at - 1} left free for skirt`));
    // a ridge is not a fold: the realised profile is the same as without it
    expect(r.realised).toEqual(plain.realised);
    compileClean(r.text);
  });

  it('the part name is sanitised for a comment line', () => {
    const r = revolve({ profile: box, params: worsted, loops: [{ from: 9, loop: 'blo', use: 'ridge', for: '  hair\n# Rnd 3: x ' }] });
    expect(r.ridges[0].for).toBe('hair Rnd 3: x');
    compileClean(r.text);
    expect(revolve({ profile: box, params: worsted, loops: [{ from: 9, loop: 'flo', use: 'ridge' }] }).text).toMatch(/back loops of Rnd 8 stay free for a later part/);
  });
});

describe('loops: texture bands', () => {
  it('a span of rounds in front loops, increases and decreases included, compiles and keeps the counts', () => {
    const plain = revolve({ profile: presetProfile('sphere'), params: worsted });
    const K = plain.rounds.length;
    const marks: LoopMark[] = [{ from: 3, to: K - 1, loop: 'flo', use: 'texture' }];
    const r = revolve({ profile: presetProfile('sphere'), params: worsted, loops: marks });
    expect(r.rounds.map((x) => x.count)).toEqual(plain.rounds.map((x) => x.count));
    expect(r.rounds.filter((x) => x.loop === 'flo').map((x) => x.n)).toEqual(Array.from({ length: K - 3 }, (_, i) => i + 3));
    for (const x of r.rounds.slice(2, K - 1)) for (const item of x.text.split(/, |\*/).filter((s) => /sc|inc|dec/.test(s))) expect(item).toMatch(/flo/);
    expect(r.sections.filter((s) => s.loops?.length).length).toBeGreaterThan(0);
    expect(r.sections.some((s) => /front loops only \(texture\)/.test(s.text))).toBe(true);
    const pat = compileClean(r.text);
    expect(pat.graph.rounds.map((g) => g.stitchCount)).toEqual(plain.rounds.map((x) => x.count));
    const inBand = pat.graph.nodes.filter((n) => n.round >= 2 && n.round <= K - 2);
    expect(inBand.every((n) => n.loop === 'flo')).toBe(true);
  });

  it('marks on round 1 or past the end are ignored, with a note', () => {
    const { byRound, ignored } = resolveLoopMarks([{ from: 1, to: 3, loop: 'blo', use: 'texture' }, { from: 40, loop: 'blo', use: 'fold' }], 20);
    expect([...byRound.keys()]).toEqual([2, 3]);
    expect(ignored).toHaveLength(2);
    const r = revolve({ profile: presetProfile('sphere'), params: worsted, loops: [{ from: 1, loop: 'blo', use: 'texture' }, { from: 99, loop: 'blo', use: 'fold' }] });
    expect(r.text).toBe(revolve({ profile: presetProfile('sphere'), params: worsted }).text);
    expect(r.warnings.filter((w) => w.code === 'loops')).toHaveLength(2);
  });
});

describe('loops: the nominal height of one-loop rounds', () => {
  it('default 1 is no adjustment; another value is applied only to marked rounds and labelled nominal', () => {
    const marks: LoopMark[] = [{ from: 8, to: 12, loop: 'blo', use: 'texture' }];
    const a = revolve({ profile: box, params: worsted, loops: marks });
    const b = revolve({ profile: box, params: worsted, loops: marks, loopHeight: 1.2 });
    expect(a.rounds.every((x) => x.heightFactor === undefined)).toBe(true);
    expect(b.rounds.filter((x) => x.heightFactor === 1.2).map((x) => x.n)).toEqual([8, 9, 10, 11, 12]);
    expect(b.warnings.find((w) => w.code === 'loops' && /nominal/.test(w.message))).toBeDefined();
    expect(a.warnings.find((w) => /nominal/.test(w.message))).toBeUndefined();
    // the taller band is in the realised profile, and in the ±h/w redraw: each marked round on the
    // straight wall rises 1.2 h. (This replaced "rounds 8–12 rise 10 % more than without the setting":
    // since the audit of 2026-12-08 the rounds are counted by their real heights, so with ×1.2 the
    // piece has fewer rounds and rounds 8–12 are no longer all on the wall.)
    // (Second audit, 2026-12-08: the fit's noise threshold was doubled to the true size of rounding
    // noise, so a band right next to a change of count is now smoothed towards it a little more;
    // "on the wall" therefore also asks that the round after keeps the count. Rnd 10, the last before
    // the top's first decrease, rises 1.188 h instead of 1.2 h.)
    const wall = b.rounds.filter((x) => x.heightFactor === 1.2 && x.change === 0 && b.rounds[x.n - 2]?.change === 0 && b.rounds[x.n]?.change === 0);
    expect(wall.length).toBeGreaterThan(1);
    for (const x of wall) expect(Math.abs(b.realised[x.n].z - b.realised[x.n - 1].z - 1.2 * b.h)).toBeLessThan(0.01 * b.h);
    expect(realiseAt(b, b.w, b.h)).toEqual(b.realised);
    // a closed piece still closes at its drawn height: the other rounds are a little shorter
    expect(Math.abs(b.dims.heightMm - a.dims.heightMm)).toBeLessThan(b.h);
    compileClean(b.text);
    // without marks the factor has nothing to act on
    expect(revolve({ profile: box, params: worsted, loopHeight: 1.2 }).text).toBe(revolve({ profile: box, params: worsted }).text);
  });
});

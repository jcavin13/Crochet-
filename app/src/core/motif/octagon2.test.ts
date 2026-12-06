/**
 * Generator 2 (MotifSpec.gen, randomMotif version 4): octagon grannies worked like a real granny
 * (issues M10, M11). Version-1 to -3 seeds and every saved design without `gen` are made as before
 * (checked by a before/after hash scan of the presets and seeds 1–100 of each version).
 */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import { designMotif, explainLayer, MOTIF_PRESETS, randomMotif, type MotifSpec } from '.';

const W = paramSetById('worsted-4_5.0mm')!;
const DK = paramSetById('dk-3_4.0mm')!;
const GRANNYISH = ['granny', 'granny-start', 'edge-granny', 'shape-granny'];

/** Rounds of a granny worked over a granny round that put a group into a stitch (the M10 oddity). */
function grannyIntoStitches(d: ReturnType<typeof designMotif>): number[] {
  const lines = d.text.split('\n').filter((l) => /^Rnd \d+/.test(l));
  const out: number[] = [];
  d.rounds!.forEach((r, i) => {
    if ((r.kind !== 'granny' && r.kind !== 'edge-granny') || i === 0 || !GRANNYISH.includes(d.rounds![i - 1].kind)) return;
    if (/ in (next|same) st\b/.test(lines[i].replace(/sl st in (same|next) st/g, ''))) out.push(i + 1);
  });
  return out;
}

describe('granny octagon, generator 2 (M10)', () => {
  it('the preset puts every group into a space and every corner into a corner space', () => {
    const spec = MOTIF_PRESETS.find((p) => p.id === 'granny-octagon')!.spec;
    expect(spec.gen).toBe(2);
    for (const P of [W, DK]) {
      const d = designMotif(spec, P);
      expect(d.flat).toBe(true);
      expect(compilePattern(d.text).diagnostics.filter((x) => x.severity !== 'info')).toEqual([]);
      expect(grannyIntoStitches(d)).toEqual([]);
      // after the travel, nothing of rounds 2… is worked into a stitch: groups and corners go into spaces
      for (const line of d.text.split('\n').filter((l) => /^Rnd [2-9]/.test(l))) {
        expect(line.replace(/sl st in (same|next) st/g, ''), line).not.toMatch(/ in (next|same) st\b|in next \d+ sts/);
        expect(line, line).toMatch(/\) in next ch-\d sp[,*]/);
      }
      // the corner stays a space: small corners are explained in plain words
      const split = d.rounds!.find((r) => r.params.corners === 'split');
      expect(split).toBeTruthy();
      expect(explainLayer(d.spec as MotifSpec, P, split!.index, d.extras.plan)!.sentence).toMatch(/corner stays a space/);
    }
  });

  it('version 4 octagons: flat, recognised as octagons, and no granny round works into a granny\'s stitches', () => {
    let flat = 0, total = 0, circles = 0, agree = 0, rounds = 0;
    const odd: string[] = [], notFlat: string[] = [];
    for (const P of [W, DK]) {
      for (let seed = 1; seed <= 100; seed++) {
        const spec = randomMotif(seed, { shape: 'octagon', rounds: [3, 8], version: 4 });
        if (!spec.layers.some((l) => ['granny', 'moss', 'vstitch', 'crunch', 'lace', 'edge-granny'].includes(l.kind))) continue;
        expect(spec.gen).toBe(2);
        const d = designMotif(spec, P);
        total++;
        if (d.flat) flat++; else notFlat.push(`${seed}/${P.id}`);
        if (!d.extras.flatness?.polygon) circles++;
        // the solver's predictor agrees with the real check round by round
        d.extras.flatness!.rounds.forEach((r, i) => { rounds++; if (r.class === 'n/a' || r.class === d.extras.plan.rounds[i].pred.cls) agree++; });
        const bad = grannyIntoStitches(d);
        if (bad.length) odd.push(`${seed}/${P.id}: Rnd ${bad.join(', ')}`);
        expect(compilePattern(d.text).diagnostics.filter((x) => x.severity !== 'info').map((x) => x.message), `${seed}`).toEqual([]);
      }
    }
    // eslint-disable-next-line no-console
    console.log(`octagon generator 2: ${flat}/${total} flat, ${circles} judged as circles; not flat ${notFlat.join(' ')}`);
    // 2026-12-06: 142 / 146 flat. Seeds 14 and 28 are flat since generator 2 also lets popcorn,
    // cluster and puff rows and shell and loop-fringe edges be plain rounds, and tries the rounds
    // before a ruffled one the other way (corner / plain). Not flat: 6 (a shell edge after three
    // plain rounds) and 9 (a loop fringe straight after the first moss round), both yarns; neither is
    // flat with the version-3 draws and generator 1 either. (138 / 146 before; 144 / 146 before
    // flatness v0.4.2.)
    expect(flat / total).toBeGreaterThanOrEqual(0.97);
    expect(agree).toBe(rounds);
    expect(circles).toBe(0);
    expect(odd).toEqual([]);
  }, 600_000); // ~100 s alone; up to ~350 s on a shared, loaded machine

  it('version 4 draws the same layers as version 3; only the generator differs', () => {
    for (const seed of [1, 7, 42]) {
      const { gen, ...v4 } = randomMotif(seed, { version: 4 });
      expect(gen).toBe(2);
      expect(v4).toEqual(randomMotif(seed, { version: 3 }));
    }
  });
});

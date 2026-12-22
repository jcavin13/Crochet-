/**
 * "Surprise me" by the zone grammar (docs/mandala_design_notes.md §3): a seeded composition of
 * zones, centre out, used by the mandala sampler's version 2 and the doily sampler's version 4.
 *
 *   hub → petal ring (one or two, a back row now and then) → [regroup ×2 or ×1.5]
 *       → open and solid zones alternating (rays / wedges / trellis / net / ring round, then a solid
 *         or patterned band or a station ring), the open zones graded finer outward
 *       → edge (flames when the design is rotation only)
 *
 * Order rules (§3.3): every zone's count is the round's repeats times its own per-repeat count, so
 * it divides the round's stitches; the repeats rise once by ×2 or ×1.5 on a plain band where the
 * round below re-cuts evenly (`regroup`, solved for by the planner). Rhythm (§3.4): open and solid
 * zones alternate; a second petal ring is turned half a step by the straightening round; open zones
 * lose a round each time outward (grading). Leaning zones (one-way wings, ramps, flames, a whorl)
 * only when `mirror` is false. Colour (§3.6): one colour, the accent (palette key B) on one whole
 * band or the hub.
 *
 * Pure: takes the random source, never touches the older samplers' streams.
 */
import { layerFits, releaseHeight } from '../heights';
import type { Height, RoundParams } from '../types';
import type { MandalaRound } from './types';

type Rnd = () => number;
const int = (r: Rnd, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const choose = <T>(r: Rnd, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const Z = (motif: MandalaRound['motif'], params?: RoundParams, extra: Partial<MandalaRound> = {}): MandalaRound =>
  ({ motif, ...(params ? { params } : {}), ...extra });

export interface ZoneOptions {
  /** Base order N0. */
  n: number;
  /** false: rotation only (leaning zones allowed). */
  mirror: boolean;
  /** Dense worsted rounds (mandala) or thread lace (doily). */
  mode: 'mandala' | 'doily';
  /** Put the accent colour on one band or the hub (mandala). */
  accent: boolean;
  /**
   * Doily random v6 / mandala random v4: the feature tier may also be one of the round-catalogue
   * figures of designers round 3 (lily fans, star lattice, insertion columns, gathered spikes).
   * Absent: the lists of v5 / v3, so their draws are unchanged.
   */
  catalogue3?: boolean;
  /**
   * Open-and-solid cycles in the draft (default 6). Generators v7 draw more, so a large size asked
   * can be reached before the draft runs out; the extra cycles come after the default ones, so the
   * first six are drawn as before.
   */
  cycles?: number;
  /**
   * Doily random v9: the texture asked for, 0 solid … 1 lacy. Dense bands take the place of open zones
   * towards 0; towards 1 the dense rounds between the open ones thin out and the nets run on without a
   * closing round. At 0.6 (the page's start) the zones are as likely as when it is absent.
   */
  lacy?: number;
  /** Doily random v9: draw only layers that can be worked in these heights (heights.ts). */
  only?: Height[];
}

/** 0 … 1: how far the texture is turned towards solid (from 0.6 down) and towards lacy (from 0.6 up). */
const solidness = (o: ZoneOptions) => Math.min(1, Math.max(0, (0.6 - (o.lacy ?? 0.6)) / 0.6));
const laciness = (o: ZoneOptions) => Math.min(1, Math.max(0, ((o.lacy ?? 0.6) - 0.6) / 0.4));
/** The choices that can be worked in the heights allowed (all of them when none can: `instead`). */
function able<T>(o: ZoneOptions, xs: readonly T[], layer: (x: T) => MandalaRound, instead: readonly T[] = xs): readonly T[] {
  if (!o.only) return xs;
  const ok = xs.filter((x) => layerFits(layer(x), o.only));
  return ok.length ? ok : instead;
}
/** One dense zone, for the solid end of the texture setting (the same bands the grammar closes open zones with). */
function denseZone(r: Rnd, o: ZoneOptions): MandalaRound[] {
  const kinds = ['band', 'band', 'ridge', 'waveband', 'chequer', 'popcorns', 'stations'] as const;
  const layer = (k: (typeof kinds)[number]): MandalaRound => {
    switch (k) {
      case 'ridge': return Z('ridge', { st: 'sc' });
      case 'waveband': return Z('waveband', { form: 'wave', rounds: 2 });
      case 'chequer': return Z('chequer', { rounds: 2 });
      case 'popcorns': return Z('popcorns', { kind: 'pc' });
      case 'stations': return Z('stations', { kind: 'pc5', sat: 0 });
      default: return Z('solid', { st: choose(r, ['sc', 'hdc', 'dc'] as const) });
    }
  };
  const k = choose(r, able(o, kinds, (x) => (x === 'band' ? Z('solid') : layer(x)), ['band'] as const));
  const plain = Z('solid', { st: choose(r, ['hdc', 'dc', 'dc'] as const) });
  return k === 'chequer' || k === 'popcorns' ? [plain, layer(k), Z('filler')] : [layer(k), plain];
}
/** Towards the lacy end, plain bands and closing rounds become open mesh, except under a zone that stands on a solid one. */
function airier(r: Rnd, o: ZoneOptions, blocks: MandalaRound[][]): MandalaRound[][] {
  const L = o.lacy === undefined ? 0 : laciness(o);
  if (!L) return blocks;
  const onSolid = ['popcorns', 'waveband', 'chequer', 'stations', 'ridge', 'wedges', 'lily', 'rose', 'petalring', 'insertion', 'starlattice', 'spikegather', 'gradpoints'];
  const flat = blocks.flatMap((b, i) => b.map((z) => ({ z, i })));
  const out: MandalaRound[][] = blocks.map(() => []);
  flat.forEach(({ z, i }, k) => {
    const next = flat[k + 1]?.z.motif;
    const open = i > 0 && (z.motif === 'solid' || z.motif === 'filler') && !(next && onSolid.includes(next)) && r() < 0.75 * L;
    out[i].push(open ? Z('mesh') : z);
  });
  return out;
}
/** Put pinned heights that are not allowed back on auto, everywhere in a draft. */
const release = (o: ZoneOptions, rs: MandalaRound[]) => (o.only ? rs.map((z) => releaseHeight(z, o.only)) : rs);

/**
 * The next count up by the order rules: ×2, or ×1.5 where the notes attest it (8 → 12, 10 → 15; a
 * ×1.5 step halves the order the whole piece keeps, so it is not offered below 8).
 */
export function nextOrder(n: number, r: Rnd): number | undefined {
  const opts: number[] = [];
  if (n * 2 <= 24) opts.push(n * 2);
  if ((n === 8 || n === 10) && n * 1.5 <= 24) opts.push(n * 1.5);
  return opts.length ? choose(r, opts) : undefined;
}

const PETALS = ['rounded', 'pointed', 'ogee', 'parallel', 'trilobe'] as const;

/**
 * A long draft of zones (each a block of layers, cut later at a block boundary for the size).
 * The first block is the hub; the last is the edge.
 */
export function composeZones(r: Rnd, o: ZoneOptions): { blocks: MandalaRound[][]; edge: MandalaRound[]; regroup?: number } {
  const blocks: MandalaRound[][] = [];
  const lace = o.mode === 'doily';
  // hub
  const forms = ['disc', 'disc', 'picots', 'ringring', 'rosette', ...(o.n <= 6 ? ['parts'] : []), ...(!o.mirror ? ['whorl', 'whorl'] : [])];
  const hubForm = choose(r, able(o, forms, (form) => Z('hub', { form })));
  let accentAt = o.accent ? (r() < 0.35 ? 'hub' : 'band') : 'none';
  blocks.push([Z('hub', { form: hubForm }, accentAt === 'hub' ? { color: 'B' } : {})]);
  // a plain round so the petals have stitches to sit on
  blocks.push([Z('solid', { st: choose(r, ['dc', 'hdc'] as const) })]);
  // petal zone: one or two rings, the second half a step on (the straightening round between)
  const petals = able(o, PETALS, (form) => Z('petalring', { form }), []);
  const rings = !petals.length ? 0 : r() < 0.4 ? 2 : 1;
  for (let k = 0; k < rings; k++) {
    const form = choose(r, petals);
    let alt = form !== 'parallel' && r() < 0.3 ? 'broadnarrow' : 'none';
    if (!layerFits({ motif: 'petalring', params: { form, alt } }, o.only)) alt = 'none';
    const b = [Z('petalring', { form, alt })];
    if (k === 0 && r() < 0.25 && layerFits({ motif: 'rose' }, o.only)) b.push(Z('rose', { tiers: 2, petal: 'fan' }));
    b.push(Z('filler'));
    blocks.push(b);
  }
  // the one count change: ×2 or ×1.5, on a plain band
  const up = r() < 0.6 ? nextOrder(o.n, r) : undefined;
  blocks.push([Z('solid', { st: 'dc' }), Z('solid', { st: choose(r, ['dc', 'hdc'] as const) }, up ? { regroup: up } : {})]);
  // open and solid zones alternating, the open ones graded (3, 2, 1 rounds)
  let grade = 3;
  for (let cycle = 0; cycle < (o.cycles ?? 6); cycle++) {
    // the solid end of the texture setting: a dense zone where the open one would be
    if (o.lacy !== undefined && r() < 0.85 * solidness(o)) { blocks.push(release(o, denseZone(r, o))); grade--; continue; }
    const zones = lace
      ? ['rays', 'wings', 'trellis', 'trellis', 'mesh', 'tatring']
      : ['rays', 'wings', 'wings', 'trellis'];
    const open = choose(r, able(o, zones, (m) => Z(m as MandalaRound['motif'], m === 'wings' ? { lean: 'both' } : undefined)));
    const g = Math.max(1, grade);
    // the lacy end: no closing round after a net, no solid zone after it
    const runOn = o.lacy !== undefined && r() < laciness(o);
    switch (open) {
      case 'rays': blocks.push([Z('rays', { rounds: Math.max(2, g) }), Z('filler')]); break;
      case 'wings': {
        const leans = o.mirror ? ['both', 'pair'] as const : ['oneway', 'oneway', 'both'] as const;
        const lean = choose(r, able<'both' | 'pair' | 'oneway'>(o, leans, (x) => Z('wings', { lean: x })));
        blocks.push([Z('solid', { st: 'dc' }), Z('wings', { lean, rounds: Math.max(2, g), ...(lean === 'pair' ? { per: 2 } : {}) }), Z('filler')]);
        break;
      }
      case 'trellis': blocks.push([Z('trellis', { knot: choose(r, able(o, ['sc', 'pc', 'puff'] as const, (knot) => Z('trellis', { knot }))), rounds: Math.max(2, g) }), Z('filler')]); break;
      case 'mesh': blocks.push([Z('mesh'), ...(runOn ? [Z('mesh')] : [Z('filler')])]); break;
      case 'tatring': blocks.push([Z('tatring', { alt: choose(r, [0, 1] as const) }), Z('mesh'), ...(runOn ? [] : [Z('filler')])]); break;
    }
    grade--;
    if (runOn) continue;
    // the solid zone after it
    const solid = choose(r, able(o, ['solid', 'solid', 'popcorns', 'waveband', 'chequer', 'stations', 'ridge'] as const, (m) => Z(m)));
    const band: MandalaRound[] = [];
    const accent = accentAt === 'band' && r() < 0.5;
    if (accent) accentAt = 'done';
    const color = accent ? { color: 'B' } : {};
    switch (solid) {
      case 'solid': band.push(Z('solid', { st: choose(r, ['sc', 'hdc', 'dc'] as const) }, color)); break;
      case 'ridge': band.push(Z('ridge', { st: 'sc' }, color)); break;
      case 'popcorns': band.push(Z('popcorns', { kind: choose(r, able(o, ['pc', 'puff', 'bobble'] as const, (kind) => Z('popcorns', { kind }))) }, color), Z('filler')); break;
      case 'waveband': band.push(Z('waveband', { form: o.mirror ? choose(r, ['wave', 'zigzag'] as const) : choose(r, ['wave', 'zigzag', 'ramp'] as const), rounds: 2 }, color)); break;
      case 'chequer': band.push(Z('chequer', { rounds: 2 }, color), Z('filler')); break;
      case 'stations': band.push(Z('stations', { kind: choose(r, ['pc7', 'pc5', 'bobble'] as const), sat: choose(r, [0, 1] as const) }, color)); break;
    }
    band.push(Z('solid', { st: choose(r, ['sc', 'hdc'] as const) }));
    blocks.push(band);
  }
  // edge
  const edges: MandalaRound[][] = [[Z('picotloops')], [Z('picot')], [Z('gradpoints')], [Z('fans', { form: 'shell' })]];
  if (!lace) edges.push([Z('scallops', { form: 'round' })]);
  const edge = !o.mirror && r() < 0.6 && layerFits({ motif: 'flames' }, o.only) ? [Z('flames')] : choose(r, able(o, edges, (e) => e[0]));
  return { blocks: airier(r, o, blocks).map((b) => release(o, b)), edge: release(o, edge), ...(up ? { regroup: up } : {}) };
}

/** Growth style of the newer samplers (doily version 5, mandala version 3). */
export type Growth = 'double' | 'vintage';

/** The re-cut factors of P2 (×3 – ×6, ×3 the commonest) that keep the count at most `max`. */
export function recutFactors(n: number, max = 48): number[] {
  return [3, 3, 4, 5, 6].filter((k) => n * k <= max);
}

/**
 * "Vintage growth" (docs/design_principles.md P1–P7, P11–P13; round catalogue #31): the count of the
 * centre is held all the way out and the piece grows by lengthening chains and adding stitches per
 * repeat (the planner solves the loop lengths flat at the held count); open rounds are closed by a
 * covering or straightening round, more open rounds outward; sc is the ground and dc the usual
 * tallest stitch. One late re-cut by ×3 – ×6 is kept apart (`tail`): a solid sc band, then a fine net
 * on the multiplied count, worked just before the edge (at about 0.7 – 0.9 of the radius).
 */
export function composeVintage(r: Rnd, o: ZoneOptions): { blocks: MandalaRound[][]; tail: MandalaRound[]; edge: MandalaRound[]; factor?: number } {
  const blocks: MandalaRound[][] = [];
  const lace = o.mode === 'doily';
  // a small solid core (P7): one or two rounds
  // at 11 repeats and more a round can only grow by whole repeats (11 – 15 stitches at a time) while
  // an sc round near the centre wants about 6 more: the ring in a ring of beads (an sc ridge on the
  // centre's count) cannot lie flat there, and the plain round after the hub is worked in dc, whose
  // rise wants about a repeat more a round
  const wide = o.n >= 11;
  blocks.push([Z('hub', { form: choose(r, able(o, lace ? ['disc', 'disc', 'picots', 'rosette'] : wide ? ['disc', 'disc', 'disc', 'rosette'] : ['disc', 'disc', 'ringring', 'rosette'], (form) => Z('hub', { form }))) })]);
  // spokes early (P11): rays straight off the core now and then, else a plain sc round
  if (r() < (o.lacy === undefined ? 0.45 : 0.45 * (1 - solidness(o)) + 0.35 * laciness(o))) blocks.push([Z('rays', { rounds: 2, st: 'dc' }), Z('filler', { st: 'sc' })]);
  else blocks.push([Z('solid', { st: wide ? 'dc' : 'sc' })]);
  // the body: open rounds each closed by a filling round (P4), dense rounds between (P3); the open
  // runs lengthen outward; one feature tier (P12) in the middle
  // (counterchange wedges, round catalogue #3: a diamond band without colour)
  const more = o.catalogue3 ? (['lily', 'insertion', 'spikegather', 'starlattice'] as const) : [];
  const petals = able(o, PETALS, (form) => Z('petalring', { form }), []);
  const tiers = lace ? ['wedges', 'petalring', 'wings', 'trellis', 'exchange', ...more] : ['petalring', 'petalring', 'wings', 'trellis', 'exchange', ...more];
  const feature = choose(r, able(o, tiers.filter((m) => m !== 'petalring' || petals.length), (m) => Z(m as MandalaRound['motif'], m === 'wings' ? { lean: 'both' } : undefined)));
  const featureAt = int(r, 1, 2);
  // the band a feature tier stands on: at 11 repeats and more an sc band near the centre can only
  // grow by a whole repeat (+20 – 25 % there) and ruffles or cups; a dc band wants about that much
  const band = wide ? 'dc' : 'sc';
  for (let cycle = 0; cycle < (o.cycles ?? 6); cycle++) {
    if (cycle === featureAt) {
      switch (feature) {
        case 'wedges': blocks.push([Z('solid', { st: band }), Z('wedges', { st: 'sc' }), Z('filler', { st: 'sc' })]); break;
        case 'petalring': blocks.push([Z('petalring', { form: choose(r, petals) }), Z('filler', { st: 'sc' })]); break;
        case 'wings': {
          const lean = o.mirror ? 'both' : choose(r, ['oneway', 'both'] as const);
          blocks.push([Z('solid', { st: band }), Z('wings', { lean, rounds: 3 }), Z('filler', { st: 'sc' })]);
          break;
        }
        case 'exchange': blocks.push([Z('solid', { st: band }), Z('exchange', { rounds: 3 }), Z('filler', { st: 'sc' })]); break;
        // round catalogue #4, #5, #6, #9 (v6 / v4 only): each on a dc band, closed by a filling round
        case 'lily': blocks.push([Z('solid', { st: 'dc' }), Z('lily', { rounds: 3 }), Z('filler', { st: 'sc' })]); break;
        case 'insertion': blocks.push([Z('solid', { st: 'dc' }), Z('insertion', { rounds: 3 }), Z('filler', { st: 'sc' })]); break;
        case 'spikegather': blocks.push([Z('solid', { st: 'dc' }), Z('spikegather'), Z('filler', { st: 'sc' })]); break;
        case 'starlattice': blocks.push([Z('solid', { st: 'dc' }), Z('starlattice', { rounds: 3 }), Z('filler', { st: 'sc' })]); break;
        default: blocks.push([Z('trellis', { knot: 'sc', rounds: 3 }), Z('filler', { st: 'sc' })]);
      }
      continue;
    }
    // the solid end of the texture setting: a dense zone where the open one would be
    if (o.lacy !== undefined && r() < 0.85 * solidness(o)) { blocks.push(denseZone(r, o)); continue; }
    const open = choose(r, lace
      ? ['covered', 'covered', 'mesh', 'net', 'rays']
      : ['covered', 'rays', 'trellis', 'mesh']);
    const runs = cycle < 2 ? 1 : cycle < 4 ? 2 : 3;
    // the lacy end: a net runs on into the next one without a closing round
    const runOn = o.lacy !== undefined && r() < laciness(o);
    switch (open) {
      case 'covered': blocks.push([Z('covered', { form: r() < 0.3 && layerFits({ motif: 'covered', params: { form: 'fan' } }, o.only) ? 'fan' : 'solid', st: 'sc', crest: 0 })]); break;
      case 'mesh': blocks.push([Z('mesh'), ...(runs > 1 || runOn ? [Z('mesh')] : []), ...(runOn ? [] : [Z('filler', { st: 'sc' })])]); break;
      case 'net': blocks.push([Z('net', { rounds: Math.max(2, runs), grow: choose(r, [1, 2] as const) }), ...(runOn ? [] : [Z('filler', { st: 'sc' })])]); break;
      case 'trellis': blocks.push([Z('trellis', { knot: 'sc', rounds: Math.max(2, runs) }), Z('filler', { st: 'sc' })]); break;
      default: blocks.push([Z('rays', { rounds: Math.max(2, runs), st: 'dc' }), Z('filler', { st: 'sc' })]);
    }
    // a dense round between (single-round alternation is the vintage default)
    if (r() < (o.lacy === undefined ? 0.5 : 0.5 + 0.5 * solidness(o) - 0.5 * laciness(o))) blocks.push([Z('solid', { st: choose(r, ['sc', 'sc', 'dc'] as const) })]);
  }
  // the late re-cut onto a solid band, then a fine net to the edge (#31)
  const ks = recutFactors(o.n);
  const factor = ks.length ? choose(r, ks) : undefined;
  const tail: MandalaRound[] = factor
    ? [Z('solid', { st: 'sc' }), Z('mesh', { per: 1 }, { regroup: o.n * factor }), ...(r() < 0.6 ? [Z('mesh')] : [])]
    : [];
  // edge (P10): loops and picot loops first, fans and points less often
  const edges: MandalaRound[][] = [[Z('picotloops')], [Z('picotloops')], [Z('picot')], [Z('fans', { form: 'scallop' })], ...(lace ? [] : [[Z('scallops', { form: 'round' })]])];
  // (a design asked to be solid ends in its solid bands and a close edge, not in the fine net)
  const close = o.lacy !== undefined && r() < solidness(o);
  const edge = !o.mirror && r() < 0.3 && layerFits({ motif: 'flames' }, o.only) ? [Z('flames')] : choose(r, able(o, close ? edges.slice(2) : edges, (e) => e[0], [edges[2]]));
  if (close) return { blocks: airier(r, o, blocks).map((b) => release(o, b)), tail: [], edge: release(o, edge) };
  return { blocks: airier(r, o, blocks).map((b) => release(o, b)), tail: release(o, tail), edge: release(o, edge), ...(factor ? { factor } : {}) };
}

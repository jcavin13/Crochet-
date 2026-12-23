/**
 * A hat design worked out round by round: head → stitches of the band → crown → sides → brim, at the stitch
 * sizes of the yarn or of the person's own gauge. Same design, other head: same look. Pure; no DOM.
 *
 * Heights are along the fabric. A round of post stitches counts as tall as a plain round of that stitch
 * (spec/stitch_params.json has no other number), and neither how much a rib draws in nor how much a hat
 * stretches on a head is measured in this project: the texts say so instead of giving a figure.
 */
import { gaugeFromParams, hookLabel, nearestCount, paramsFromGauge, specialAngles, spreadEvenly, type AmiStitch } from '../amigurumi';
import { paramSetById, stitchParam } from '../params';
import { crownCounts, crownRounds, fiddly, growUnits, steadyRate } from './crown';
import { FLAP_SHORTER, flapLines, flapsOf, planFlaps, tiesAllowed } from './flaps';
import { easeFor, headSize, isSetOn, lengthForHead } from './sizes';
import { motifText, ringText, unitsText, LIFT, type RoundStyle, type Run } from './text';
import { hatYarn } from './yarns';
import { HatError, type BrimKind, type HatDesign, type HatPart, type HatPlan, type HatRound, type TextureBand, type TextureKind } from './types';

/** A count this far from the size asked for is said; one further off than REFUSE is not made. */
export const WARN_PCT = 4;
export const REFUSE_PCT = 10;
/** A count whose rounds all come out even is taken although another is nearer, up to this far off. */
export const TIDY_PCT = 3;
/** Share of the stitches the crown of a pulled-on hat adds while it turns down. */
const TAPER = 0.2;
/** Extra stitches of a slouchy hat's sides over its band. */
export const SLOUCH = 0.2;
/** … and how much longer it is. */
const SLOUCH_LENGTH = 1.22;
/** A brimmed hat sits higher: crown to brim, as a share of the length of a hat that covers the ears. */
const SET_ON_LENGTH = 0.78;

/** Stitches in one repeat, the usual one first. Wider dots stand alone and smaller blocks do not read as a weave (docs/hats/principles.md). */
const REPEATS: Readonly<Record<TextureKind, readonly number[]>> = { puffs: [3, 4], bobbles: [3, 4], lines: [4, 3, 5], ribs: [2], basket: [8, 12, 10] };
const repeatsOf = (b: TextureBand): readonly number[] => (b.close && dotted(b.kind) ? [2, 3] : REPEATS[b.kind]);
const dotted = (kind: TextureKind): boolean => kind === 'puffs' || kind === 'bobbles';
/** Fewest and most rows (or rounds) of each texture: fewer do not show. */
export const TEXTURE_ROWS: Readonly<Record<TextureKind, readonly [number, number]>> = { puffs: [1, 4], bobbles: [1, 4], lines: [3, 9], ribs: [3, 9], basket: [2, 4] };
/** Usual depth of a brim as a share of the head (seen, not worked). */
const BRIM: Readonly<Record<Exclude<BrimKind, 'plain'>, number>> = { rib: 0.085, folded: 0.105, rolled: 0.03, bucket: 0.1, sun: 0.155 };
/** Share of the flat rate a brim grows at (the sine of its slope from upright). */
const FLARE: Readonly<Record<'bucket' | 'sun', number>> = { bucket: 0.68, sun: 0.92 };

const r1 = (x: number) => String(+x.toFixed(1));
const TAU = 2 * Math.PI;

/** Post stitches in dc stand open and in sc have no post to go round, so textures are worked in hdc (bobbles also in sc). */
const groundOf = (kind: TextureKind, body: AmiStitch): AmiStitch => (kind === 'bobbles' && body === 'sc' ? 'sc' : 'hdc');

/** The rounds of one texture band: runs of one repeat of `p` stitches. `ratio`: height over width of its plain stitch. */
function bandRounds(b: TextureBand, p: number, body: AmiStitch, ratio: number): { runs: Run[]; stitch: AmiStitch }[] {
  const g = groundOf(b.kind, body), plain = { runs: [{ st: g, n: p }], stitch: g }, out: { runs: Run[]; stitch: AmiStitch }[] = [];
  const rows = clampRows(b);
  if (dotted(b.kind)) {
    const st = b.kind === 'puffs' ? 'puff' : 'bobble', half = Math.floor(p / 2);
    for (let r = 0; r < rows; r++) {
      // every other row stands between the ones below
      const lead = r % 2 ? (1 + half) % p : 1;
      out.push({ runs: [{ st: g, n: lead }, { st, n: 1 }, { st: g, n: p - 1 - lead }], stitch: g });
      // puffs are small: far apart, their rows follow one another
      if (r < rows - 1 && !(b.kind === 'puffs' && p > 3)) out.push(plain);
    }
    return out;
  }
  // posts to work round: a round of sc is too short for them
  if (body === 'sc') out.push(plain);
  if (b.kind === 'lines') {
    for (let r = 0; r < rows; r++) out.push({ runs: [{ st: g, n: 1 }, { st: `fp${g}`, n: 1 }, { st: g, n: p - 2 }], stitch: g });
  } else {
    const h = p / 2, block = b.kind === 'ribs' ? rows : Math.max(2, Math.round(h / ratio));
    for (let r = 0; r < (b.kind === 'ribs' ? 1 : rows) * block; r++) {
      const [a, c] = Math.floor(r / block) % 2 ? ['bp', 'fp'] : ['fp', 'bp'];
      out.push({ runs: [{ st: `${a}${g}`, n: h }, { st: `${c}${g}`, n: h }], stitch: g });
    }
  }
  return out;
}
const clampRows = (b: TextureBand) => { const [lo, hi] = TEXTURE_ROWS[b.kind]; return Math.max(lo, Math.min(hi, Math.round(b.rows))); };

interface Counts { band: number; sides: number; repeats: number[]; pct: number }

/**
 * Stitches of the band and of the sides: ones that every rib and texture divides, near the size asked for. A person
 * would rather work "13 sc, inc" six times than a round with stitches left over, so a count that keeps the rounds of
 * the crown alike (and those of the brim even) wins over a nearer one, up to TIDY_PCT; then a count whose crown ends
 * with one smaller round that still comes out even. Otherwise the nearest, a little in favour of the usual repeats.
 */
function fitCounts(d: HatDesign, target: number, rib: number, flatRate: number, bands: readonly TextureBand[]): Counts {
  const setOn = isSetOn(d.brim), slouch = d.fit === 'slouchy' && !setOn, taper = setOn ? 0 : TAPER;
  const step = steadyRate(flatRate, d.crown, !setOn);
  const choices = bands.reduce<number[][]>((all, b) => all.flatMap((a) => repeatsOf(b).map((p) => [...a, p])), [[]]);
  let best: (Counts & { score: number }) | undefined;
  for (const repeats of choices) {
    const unusual = repeats.reduce((s, p, k) => s + 0.6 * repeatsOf(bands[k]).indexOf(p), 0);
    const all = repeats.reduce((m, p) => lcm(m, p), 1);
    const multiple = slouch ? rib : lcm(rib, all);
    const nearest = nearestCount(target, multiple);
    for (let band = nearest; band >= 6 && band >= target * 0.94; band -= multiple) consider(band);
    for (let band = nearest + multiple; band <= target * 1.06; band += multiple) consider(band);
    if (!best) consider(nearest);
    function consider(band: number) {
      const pct = 100 * (band / target - 1);
      const take = (sides: number, more: number) => {
        const crown = crownCounts(flatRate, sides, d.crown, taper).counts, last = sides - Math.max(0, ...crown.filter((n) => n < sides));
        const odd = fiddly(crown) + fiddly(sides > band ? [sides, band] : setOn ? brimCounts(band, flatRate, d.brim as 'bucket', 6, step) : []);
        const tier = odd || last < 3 || Math.abs(pct) > TIDY_PCT ? 2 : step && sides % step === 0 ? 0 : 1;
        const score = 100 * tier + Math.abs(pct) + unusual + more + (odd ? 1.5 : 0);
        if (!best || score < best.score - 1e-9) best = { band, sides, repeats, pct, score };
      };
      if (!slouch) { take(band, 0); return; }
      const want = band * (1 + SLOUCH);
      for (let sides = Math.ceil((band * 1.14) / all) * all; sides <= band * 1.3; sides += all) take(sides, 0.15 * Math.abs(100 * (sides / want - 1)));
    }
  }
  return best!;
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

/** The usual length of a hat of this kind for this head (cm), as `lengthCm` of the design. */
export function usualLength(d: Pick<HatDesign, 'size' | 'headCm' | 'fit' | 'brim' | 'flaps'>): number {
  const covers = d.headCm === undefined ? headSize(d.size).lengthCm : lengthForHead(d.headCm);
  // the flaps cover the ears, so the hat need not
  return covers * ((isSetOn(d.brim) ? SET_ON_LENGTH : d.fit === 'slouchy' ? SLOUCH_LENGTH : 1) - (flapsOf(d) ? FLAP_SHORTER : 0));
}

/** A band of texture made one row smaller; null: nothing left of it. */
function smaller(b: TextureBand): TextureBand | null {
  const rows = clampRows(b);
  return rows > TEXTURE_ROWS[b.kind][0] ? { ...b, rows: rows - 1 } : null;
}

export function planHat(d: HatDesign): HatPlan {
  const asked = (d.textures ?? []).map((b) => ({ ...b, rows: clampRows(b) }));
  let bands = [...asked];
  for (;;) {
    const { plan, short } = attempt(d, bands);
    if (short <= 0.5 || !bands.length) {
      const gone = asked.length - bands.length, rows = (bs: readonly TextureBand[]) => bs.reduce((s, b) => s + b.rows, 0);
      if (gone) plan.warnings.push(`This hat is too short for ${bands.length ? 'both textures' : 'the texture'}, so ${bands.length ? 'one of them' : 'it'} is left out. A longer hat or a narrower brim makes room.`);
      else if (rows(bands) < rows(asked)) plan.warnings.push('This hat is too short for all of the texture, so it has fewer rows. A longer hat or a narrower brim makes room.');
      if (short > 0.5) plan.warnings.push('The crown and the brim alone are longer than the length asked for. Make the hat longer or choose a narrower brim.');
      const long = plan.off.lengthPct;
      if (Math.abs(long) > WARN_PCT && short <= 0.5) plan.warnings.push(`A hat has whole rounds, so this one comes out ${r1(Math.abs(long))} % ${long > 0 ? 'longer' : 'shorter'} than planned: ${r1(plan.finished.lengthCm)} cm instead of ${r1(plan.target.lengthCm)} cm. A shorter stitch or a thinner yarn fits closer.`);
      return plan;
    }
    // rows go before a whole band does: those of the deepest band that has any to spare, the later one of two alike
    const spare = bands.map((b) => (smaller(b) ? b.rows : 0)), most = Math.max(...spare);
    const k = most ? spare.lastIndexOf(most) : bands.length - 1, less = smaller(bands[k]);
    bands = less ? bands.map((b, i) => (i === k ? less : b)) : bands.filter((_, i) => i !== k);
  }
}

/** The hat with these texture bands, and by how many plain rounds it is too long to have them. */
function attempt(d: HatDesign, textures: readonly TextureBand[]): { plan: HatPlan; short: number } {
  const base = hatYarn(d.yarnId);
  if (!base) throw new HatError('Choose a yarn first.');
  if (d.gauge && !(d.gauge.stitches > 0 && d.gauge.rows > 0)) throw new HatError('Enter stitches and rounds in 10 cm, both above zero.');
  const params = d.gauge ? paramsFromGauge(d.gauge, d.stitch, base, d.hookMm) : base;
  const gauge = d.gauge ?? gaugeFromParams(base, d.stitch);
  const w = stitchParam(params, d.stitch).width, h = (s: AmiStitch) => stitchParam(params, s).height;
  const size = headSize(d.size), headCm = d.headCm ?? size.headCm;
  if (!(headCm >= 15 && headCm <= 80)) throw new HatError('Enter a head measurement between 15 and 80 cm.');
  const setOn = isSetOn(d.brim), slouch = d.fit === 'slouchy' && !setOn;
  const easePct = d.easePct ?? easeFor(d.fit, d.brim);
  if (!(easePct >= -20 && easePct <= 25)) throw new HatError('Choose an ease between 25 % smaller and 20 % larger than the head.');
  const lengthCm = d.lengthCm ?? usualLength(d);
  if (!(lengthCm >= 5 && lengthCm <= 60)) throw new HatError('Enter a length between 5 and 60 cm.');
  const targetCm = headCm * (1 - easePct / 100);
  const flatRate = (TAU * h(d.stitch)) / w;
  const warnings: string[] = [];

  const ribbed = d.brim === 'rib' || d.brim === 'folded', rib = d.rib ?? 1;
  const taper = setOn ? 0 : TAPER;
  const { band, sides, repeats, pct } = fitCounts(d, (targetCm * 10) / w, ribbed ? 2 * rib : 1, flatRate, textures);
  const why = ribbed && textures.length ? 'The rib and the texture need' : ribbed ? 'The rib needs' : 'The texture needs';
  const tip = `${rib === 2 && ribbed ? 'A rib of 1 and 1, ' : ''}${textures.length ? 'another texture or ' : ''}a thinner yarn`;
  if (Math.abs(pct) > REFUSE_PCT) throw new HatError(`${why} a number of stitches that makes this hat ${r1(Math.abs(pct))} % too ${pct > 0 ? 'big' : 'small'}. Try ${tip[0].toLowerCase()}${tip.slice(1)}.`);
  const circ = (band * w) / 10;
  if (Math.abs(pct) > WARN_PCT) warnings.push(`${why} a number of stitches that divides evenly, so this hat comes out ${r1(Math.abs(pct))} % ${pct > 0 ? 'bigger' : 'smaller'} than planned: ${r1(circ)} cm instead of ${r1(targetCm)} cm. ${tip[0].toUpperCase()}${tip.slice(1)} fits closer.`);

  const colored = d.colors.length > 1;
  const main = d.colors[0]?.key, brimColor = d.brimColor ?? main;
  const joined = d.stitch !== 'sc' || ribbed || textures.length > 0 || (colored && !!(d.stripes?.length || d.repeat || brimColor !== main));
  const style = (stitch: AmiStitch): RoundStyle => ({ joined, stitch });
  const plainText = (s: AmiStitch, n: number) => unitsText(Array(n).fill('st'), style(s));
  const rounds: HatRound[] = [];
  const push = (part: HatPart, count: number, stitch: AmiStitch, text: string, more: Partial<HatRound> = {}) => {
    rounds.push({ n: rounds.length + 1, part, count, height: h(stitch), text, ...(main ? { color: main } : {}), ...more });
  };
  const done = () => rounds.reduce((s, r) => s + r.height, 0);

  /* crown */
  for (const [k, c] of crownRounds(flatRate, sides, d.crown, taper).entries()) {
    push('crown', c.count, d.stitch, k ? unitsText(c.units, style(d.stitch)) : ringText(c.count, style(d.stitch)), { added: c.count - (k ? rounds[k - 1].count : 0), flat: c.flat, ...(d.crown !== 'round' && k ? { lines: specialAngles(c.units, c.count) } : {}) });
  }
  const crownDiameterCm = (2 * rounds.length * h(d.stitch)) / 10;

  /* brim, worked out before the sides so that they fill what is left */
  const brim: { count: number; stitch: AmiStitch; text: string; added?: number }[] = [];
  /** mm of the brim that count in the hat's length, and mm of it that are seen */
  let inLength = 0, seen = 0;
  if (d.brim === 'plain') {
    // a round or two of sc firms the edge of a taller fabric
    if (d.stitch !== 'sc') for (let k = 0; k < 2; k++) brim.push({ count: band, stitch: 'sc', text: plainText('sc', band) });
    inLength = brim.length * h('sc');
  } else {
    const wish = BRIM[d.brim] * headCm * 10 * (d.brimDepth ?? 1);
    const nOf = (mm: number, s: AmiStitch) => Math.max(2, Math.round(mm / h(s)));
    if (d.brim === 'rib' || d.brim === 'folded') {
      // post stitches as tall as those of the hat; a round of sc is too short to work round
      const st: AmiStitch = d.stitch === 'dc' ? 'dc' : 'hdc';
      if (d.stitch === 'sc') brim.push({ count: band, stitch: st, text: plainText(st, band) });
      const folded = d.brim === 'folded', n = nOf(folded ? 2 * wish : wish, st);
      const text = motifText([{ st: `fp${st}`, n: rib }, { st: `bp${st}`, n: rib }], band / (2 * rib), LIFT[st]);
      seen = (folded ? n / 2 : n) * h(st);
      inLength = brim.length * h(st) + seen;
      for (let k = 0; k < n; k++) brim.push({ count: band, stitch: st, text });
    } else if (d.brim === 'rolled') {
      // rolled up on itself about once and a half: three times what is seen, a third of it in the length
      const n = nOf(3 * wish, d.stitch);
      for (let k = 0; k < n; k++) brim.push({ count: band, stitch: d.stitch, text: plainText(d.stitch, band) });
      seen = inLength = (n * h(d.stitch)) / 3;
    } else {
      const n = nOf(wish, d.stitch), counts = brimCounts(band, flatRate, d.brim, n, steadyRate(flatRate, d.crown)), history: number[][] = [];
      for (let k = 1; k <= n; k++) {
        const prev = counts[k - 1], count = counts[k], loop = k === 1 ? 'flo' : undefined;
        if (count === prev) { brim.push({ count, stitch: d.stitch, text: unitsText(Array(count).fill('st'), style(d.stitch), loop), added: 0 }); continue; }
        const sp = growUnits(prev, count, history);
        history.unshift(sp.angles);
        brim.push({ count, stitch: d.stitch, text: unitsText(sp.units, style(d.stitch), loop), added: count - prev });
      }
      seen = n * h(d.stitch);
    }
  }

  /* sides: plain rounds fill what crown, brim, textures and gather leave */
  const gather = sides > band, ratio = (s: AmiStitch) => h(s) / stitchParam(params, s).width;
  const bands = textures.map((b, k) => ({ b, p: repeats[k], rs: bandRounds(b, repeats[k], d.stitch, ratio(groundOf(b.kind, d.stitch))) })).sort((x, y) => x.b.at - y.b.at);
  const fixed = bands.reduce((s, x) => s + x.rs.reduce((t, r) => t + h(r.stitch), 0), 0) + (gather ? h(d.stitch) : 0);
  const room = (lengthCm * 10 - done() - inLength - fixed) / h(d.stitch), least = bands.length ? bands.length + 1 : 1;
  const plain = Math.max(least, Math.round(room));
  const side = (text: string, stitch: AmiStitch, more: Partial<HatRound> = {}) => push('sides', sides, stitch, text, more);
  let laid = 0;
  const lay = (upTo: number) => { for (; laid < upTo; laid++) side(plainText(d.stitch, sides), d.stitch); };
  bands.forEach(({ b, p, rs }, k) => {
    lay(Math.max(laid + 1, Math.min(plain - (bands.length - k), Math.round(b.at * plain))));
    rs.forEach((r, j) => side(r.runs.length === 1 ? plainText(r.stitch, sides) : motifText(r.runs, sides / p, LIFT[r.stitch]), r.stitch,
      { ...(b.color && colored ? { color: b.color } : {}), ...(j ? {} : { before: [BAND_WORDS[b.kind]] }) }));
  });
  lay(plain);
  if (gather) push('gather', band, d.stitch, unitsText(spreadEvenly(sides, band).units, style(d.stitch)), { added: band - sides });
  const lengthMm = done() + inLength;

  /* colours */
  const paint = rounds.filter((r) => r.part !== 'crown'), total = paint.length;
  if (colored && d.repeat?.colors.length) {
    const list = d.repeat.from === 'crown' ? rounds : paint, { colors, rounds: deep } = d.repeat;
    for (let i = 0, k = 0; i < list.length; k++) for (let j = 0; j < Math.max(1, deep[k % deep.length]) && i < list.length; j++, i++) list[i].color = colors[k % colors.length];
  }
  if (colored) for (const s of d.stripes ?? []) {
    const n = Math.min(s.rounds, total), from = Math.max(0, Math.min(total - n, Math.round(s.at * total - n / 2)));
    for (let i = from; i < from + n; i++) paint[i].color = s.color;
  }
  for (const b of brim) push('brim', b.count, b.stitch, b.text, { ...(b.added !== undefined ? { added: b.added } : {}), ...(brimColor ? { color: brimColor } : {}) });

  const flaps = flapsOf(d);
  const plan: HatPlan = {
    design: d, params, gauge, measured: !!d.gauge, headCm, easePct, flatRate, stitches: band, sideStitches: sides, joined, rounds,
    target: { circumferenceCm: targetCm, lengthCm },
    finished: { circumferenceCm: circ, sidesCm: (sides * w) / 10, lengthCm: lengthMm / 10, crownDiameterCm, brimCm: seen / 10 },
    ...(flaps ? { flaps: planFlaps({ ...flaps, ...(colored ? {} : { color: undefined }) }, { band, last: rounds.length, headCm, body: d.stitch, params, circumferenceCm: circ }) } : {}),
    off: { circumferencePct: pct, lengthPct: 100 * (lengthMm / 10 / lengthCm - 1) }, warnings, text: '',
  };
  plan.text = hatText(plan);
  return { plan, short: least - room };
}

/**
 * Stitches of a brim round by round, from the band on. It adds as many as a round of the crown, with a plain round
 * wherever it runs ahead of its slope, so that every round comes out even; a band that does not divide by that number
 * gets there in the first round. Where neither can be done it follows the slope, and some rounds have stitches left over.
 */
function brimCounts(band: number, flatRate: number, brim: 'bucket' | 'sun', n: number, step: number | null): number[] {
  const slope = flatRate * FLARE[brim], out = [band];
  let first = 0, unit = 0;
  if (step) for (let a = step; a >= 2 && !first; a--) if (band % a === 0 && (band + a) % step === 0) { first = a; unit = step; }
  for (let u = Math.floor(flatRate * 1.05); !unit && u >= slope * 0.93; u--) if (band % u === 0) first = unit = u;
  for (let k = 1; k <= n; k++) {
    const last = out[k - 1], due = band + k * slope - last;
    out.push(!unit ? Math.round(band + k * slope) : k === 1 ? band + first : due >= unit / 2 ? last + unit : last);
  }
  return out;
}

const BAND_WORDS: Readonly<Record<TextureKind, string>> = {
  puffs: 'Puffs.',
  bobbles: 'Bobbles: push each one out to the right side.',
  lines: 'Raised lines: each fphdc goes round the front of the post below it.',
  ribs: 'Ribbed band: one stitch round the front of the post, one round the back.',
  basket: 'Basket weave: blocks in front and blocks behind, changing places.',
};

const TRY_ON = 'A rib draws in and stretches. How much depends on yarn and hand and is not measured here: try the hat on as you go, and work more or fewer rounds.';

/** What is written before the first round of each part. */
function heading(p: HatPlan, r: HatRound): string[] {
  const d = p.design, prev = p.rounds[r.n - 2];
  if (r.part === 'crown') {
    if (r.n === 1) return ['Crown: a flat circle, worked from the middle out.'];
    if (prev.flat && !r.flat && !isSetOn(d.brim)) return ['The crown begins to turn down here.'];
    return [];
  }
  if (r.part === prev.part) return [];
  if (r.part === 'sides') return [`Crown done: ${p.sideStitches} stitches. Now work the sides, without increases.`];
  if (r.part === 'gather') return ['Draw the hat in to the band.'];
  switch (d.brim) {
    case 'plain': return ['Edge.'];
    case 'rib': return [`Rib: ${d.rib ?? 1} in front, ${d.rib ?? 1} behind. Keep the right side facing you; do not turn.`, TRY_ON];
    case 'folded': return [`Rib, twice as deep as you see it: it is folded up. ${d.rib ?? 1} in front, ${d.rib ?? 1} behind. Keep the right side facing you; do not turn.`, TRY_ON];
    case 'rolled': return ['These rounds roll up into the brim.'];
    default: return ['Brim. The first round goes into the front loops only, so that the brim turns out.'];
  }
}

function finishing(p: HatPlan): string[] {
  const d = p.design, out: string[] = [];
  if (p.flaps) out.push('Finish: weave in the ends, and close the hole in the middle with the starting end.');
  else out.push(p.joined
    ? 'Finish: weave in the ends, and close the hole in the middle with the starting end. For a smoother edge, leave out the last slip stitch and close the round with a needle.'
    : 'Finish: sl st in the next st to smooth the step. Weave in the ends, and close the hole in the middle with the starting end.');
  if (d.brim === 'folded') out.push(`Fold the rib up by half, about ${r1(p.finished.brimCm)} cm. The rib looks the same from both sides.`);
  if (d.brim === 'rolled') out.push('Roll the last rounds up to the outside. A few hidden stitches keep the roll in place.');
  if (d.brim === 'bucket' || d.brim === 'sun') out.push('A firm yarn (cotton) holds a brim better than a soft one. Press it with steam if the yarn allows it.');
  if (headSize(d.size).baby && d.headCm === undefined || p.headCm < 46.5) out.push('For a baby: no ties, cords, buttons or pompoms that can come off, and take the hat off for sleep.');
  else if (p.flaps && !tiesAllowed(d)) out.push('For a child: no ties or cords on the flaps. A cord at the neck can strangle.');
  return out;
}

/** The round that a set-on brim (bucket, sun) begins with, counted from 0; undefined for an edge that goes straight on down. */
export function brimRound(p: HatPlan): number | undefined {
  const k = isSetOn(p.design.brim) ? p.rounds.findIndex((r) => r.part === 'brim') : -1;
  return k > 0 ? k : undefined;
}

const flapNote = ({ flaps: f }: HatPlan) => (f ? `Two earflaps, ${r1(f.widthCm)} cm wide and ${r1(f.depthCm)} cm deep. ` : '');

export function hatText(p: HatPlan): string {
  const d = p.design, lines: string[] = [], keys = d.colors.length > 0;
  const g = `${r1(p.gauge.stitches)} sts x ${r1(p.gauge.rows)} rounds = 10 cm in ${d.stitch}`;
  const f = p.finished, dif = Math.round(100 * (1 - f.circumferenceCm / p.headCm));
  const ease = dif === 0 ? 'the same as the head' : `${Math.abs(dif)} % ${dif > 0 ? 'smaller' : 'larger'} than the head`;
  const head: [string, string][] = [['title', d.title], ['terms', 'US'], ['notation', '2'], ['yarn', p.params.yarn_weight], ['hook', hookLabel(d.hookMm ?? p.params.hook_mm)]];
  if (paramSetById(p.params.id)) head.push(['params', p.params.id]);
  if (!p.flaps) head.push(['shape', 'circle']);
  if (keys) head.push(['colors', d.colors.map((c) => `${c.key} ${c.name} ${c.hex}`).join('; ')]);
  head.push(['source', 'generated (hat designer)'], ['license', 'CC0-1.0'],
    ['notes', `For a ${r1(p.headCm)} cm head. The band is ${r1(f.circumferenceCm)} cm around before it stretches, ${ease}. ${isSetOn(d.brim) ? 'Crown to brim' : 'Crown to edge'} ${r1(f.lengthCm)} cm along the fabric. ${flapNote(p)}Gauge ${g} (${p.measured ? 'your own' : 'estimated, make a swatch'}). ${p.joined ? 'Joined rounds, right side facing you; the chain at the start of a round is not a stitch.' : 'Worked in a spiral, right side facing you; mark the first stitch of each round.'}`]);
  for (const [k, v] of head) lines.push(`${k}: ${v}`);
  if (p.flaps) lines.push('', 'piece Hat:', 'shape: circle');
  const rs = p.rounds;
  for (let i = 0; i < rs.length;) {
    const r = rs[i], before = [...heading(p, r), ...(r.before ?? [])];
    const flat = (k: number) => rs[k].before?.length || heading(p, rs[k]).length;
    let j = i;
    while (j + 2 < rs.length && rs[j + 1].text === r.text && rs[j + 1].count === r.count && rs[j + 1].color === r.color && !flat(j + 1)) j++;
    if (before.length && r.n === 1 && !p.flaps) lines.push('');
    for (const b of before) lines.push(`# ${b}`);
    const changed = r.color !== undefined && (i === 0 || rs[i - 1].color !== r.color);
    const label = `${j > i ? `Rnds ${r.n}-${rs[j].n}` : `Rnd ${r.n}`}${changed ? ` (${r.color})` : ''}`;
    lines.push(`${label}: ${r.text}${j === rs.length - 1 ? ', fasten off' : ''}. (${r.count})`);
    i = j + 1;
  }
  if (rs.some((r, k) => k > 0 && r.color !== rs[k - 1].color)) lines.push('# To change colour, draw the new yarn through in the slip stitch that joins the round before.');
  const makes = p.flaps ? flapLines(p.flaps, { band: p.stitches, joined: p.joined, ...(keys ? { color: d.colors[0].key } : {}) }) : [], cut = makes.lastIndexOf('');
  lines.push(...makes.slice(0, Math.max(0, cut)), ...(p.flaps ? [''] : []), ...finishing(p).map((c) => `# ${c}`), ...makes.slice(Math.max(0, cut)));
  return lines.join('\n') + '\n';
}

/**
 * Yarn to buy per colour of a pixel design. The lengths are the ones of the pixel checks
 * (`metrics.yarnByColor`, from core/yarn); this only turns them into weight, whole balls and cost
 * for the ball sizes and prices the person typed.
 */
import { MOSAIC_TAIL_MM, effectiveYarnHandling, mosaicEnds, type ColorYarnUsage, type PixelGrid } from '@/core/pixel';
import { ballsNeeded, type ResolvedYarn } from '@/core/yarn';

/** One ball as typed: anything left out is not known. */
export interface Ball {
  /** price of a ball, in the person's own currency */
  price?: number;
  meters?: number;
  grams?: number;
}
export interface BuySettings {
  /** one ball size and price for every colour */
  same: boolean;
  all: Ball;
  /** own ball size and price, by colour (hex) */
  byColor: Record<string, Ball>;
}

export const buyKey = (category: string) => `pixel:yarn-buy:${category}`;
export const NO_BUY: BuySettings = { same: true, all: {}, byColor: {} };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const num = (v: unknown, zero: boolean) => (typeof v === 'number' && Number.isFinite(v) && (zero ? v >= 0 : v > 0) ? v : undefined);
function readBall(v: unknown): Ball {
  const o = obj(v);
  return { price: num(o.price, true), meters: num(o.meters, false), grams: num(o.grams, false) };
}

/** The stored settings; whatever is missing or cannot be read counts as not typed. */
export function readBuy(v: unknown): BuySettings {
  const o = obj(v);
  return {
    same: o.same !== false,
    all: readBall(o.all),
    byColor: Object.fromEntries(Object.entries(obj(o.byColor)).map(([k, b]) => [k, readBall(b)])),
  };
}

/** The ball typed for a colour: its own, or the shared one until it has its own. */
export const ballOf = (s: BuySettings, hex: string): Ball => (s.same ? s.all : s.byColor[hex.toLowerCase()] ?? s.all);

/** Change one ball. A colour's first own entry starts from the shared one. */
export function setBall(s: BuySettings, hex: string | null, patch: Ball): BuySettings {
  if (hex === null) return { ...s, all: { ...s.all, ...patch } };
  return { ...s, byColor: { ...s.byColor, [hex.toLowerCase()]: { ...ballOf({ ...s, same: false }, hex), ...patch } } };
}

export interface ColorNeed extends Pick<ColorYarnUsage, 'key' | 'name' | 'hex' | 'meters'> {
  grams: number;
  /** whole balls to buy, spare yarn included */
  balls: number;
  cost?: number;
}
export interface YarnNeed {
  rows: ColorNeed[];
  total: { meters: number; grams: number; balls: number; cost?: number };
}

/** `includesSpare`: the lengths already hold the allowance, so the balls need no more of it. */
export function yarnNeeded(usage: readonly ColorYarnUsage[], includesSpare: boolean, yarn: ResolvedYarn, buy: BuySettings): YarnNeed {
  const rows = usage.map((u): ColorNeed => {
    const typed = ballOf(buy, u.hex);
    const ballGrams = typed.grams ?? yarn.ballGrams;
    const ballMeters = typed.meters ?? (ballGrams * yarn.metersPer100g) / 100;
    const grams = (u.meters * ballGrams) / ballMeters;
    const { balls } = ballsNeeded(grams * (includesSpare ? 1 : 1 + yarn.allowance), ballGrams);
    return { key: u.key, name: u.name, hex: u.hex, meters: u.meters, grams, balls, cost: typed.price === undefined ? undefined : typed.price * balls };
  });
  const sum = (f: (r: ColorNeed) => number) => rows.reduce((s, r) => s + f(r), 0);
  return {
    rows,
    total: {
      meters: sum((r) => r.meters),
      grams: sum((r) => r.grams),
      balls: sum((r) => r.balls),
      cost: rows.length && rows.every((r) => r.cost !== undefined) ? sum((r) => r.cost!) : undefined,
    },
  };
}

/** What the lengths count besides the stitches, and what they do not. */
export function countedNotes(grid: PixelGrid, usage: readonly ColorYarnUsage[], includesSpare: boolean, allowance: number): string[] {
  const out: string[] = [];
  const spare = `${Math.round(allowance * 100)}\u00a0%`;
  out.push(includesSpare
    ? `Lengths and weights include ${spare} spare for tails, a test swatch and tension.`
    : `Lengths and weights hold no spare. Balls include ${spare} spare for tails, a test swatch and tension.`);
  if (grid.shape === 'rect' && grid.mosaic) {
    const ends = mosaicEnds(grid.height);
    out.push(`The tails are counted: ${MOSAIC_TAIL_MM / 10} cm at each end of every row, ${ends} ends and ${((ends * MOSAIC_TAIL_MM) / 1000).toFixed(1)} m in all.`);
    return out;
  }
  if (grid.mode === 'color' && usage.length > 1) {
    const how = effectiveYarnHandling(grid);
    if (how === 'carried') out.push('The yarn carried inside the stitches is counted.');
    if (how === 'floated') out.push('The strands across the back are counted.');
    if (how === 'bobbins') out.push('Separate bobbins carry no yarn along, but leave more ends.');
    if (how !== 'bobbins' && grid.shape === 'rect' && grid.c2c) out.push('For corner-to-corner the carried yarn is counted low: each square counts as one stitch wide.');
  }
  out.push(`Not counted one by one: tails${grid.shape === 'round' ? ', the starting ring' : ''} and yarn taken up from one ${grid.shape === 'rect' ? 'row' : 'round'} to the next. The spare is there for them.`);
  return out;
}

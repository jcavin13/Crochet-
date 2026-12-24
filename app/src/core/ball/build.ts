/** A half (or a whole ball) growing round by round from the pole, always as wide as the ball there. */
import type { Op } from '../generate/types';
import { arcAt, lay, misfit, type Stage, type Tier } from './model';
import { both, chs, fit, inRing, isBlock, range, shapeOf, st, weave, type Block, type Net, type Sides } from './weave';
import { BallError, type Ink, type Zone } from './types';

export interface Laid { ops: Op[]; tier: Tier; zone: Zone; ink?: Ink }

/** What a round of blocks and loops should come to. */
export interface Aim {
  /** Share of the round that is solid, 0 to 1. */
  share: number;
  /** What may happen to the block. */
  moves: readonly Sides[];
  /** What each of the moves costs, beside how well it lies. */
  dear?: readonly number[];
  nets?: readonly Net[];
  /** Width laid straight, against the room there is. */
  want?: number;
  /** Chains a loop should have. */
  loop?: number;
}

/**
 * Chains of the loops of a round, and of those beside a block. Odd numbers: the next stitch then has a middle chain to sit
 * at, and the lace does not lean to one side.
 */
export const LOOPS: readonly (readonly [loop: number, side: number])[] = [1, 3, 5, 7, 9].flatMap((c) => [c, c - 2, c + 2].filter((s) => s >= 1 && s <= 9).map((s) => [c, s] as const)).concat([[2, 2]]);

/** Stitches crowded into one place, and stitches of one round that end at very different heights pull the lace out of shape. */
export function uneven(t: Tier): number {
  const s = t.spots.filter((x) => x.e.kind === 'st').map((x) => x.s), d = Math.max(...s) - Math.min(...s);
  return 0.12 * Math.max(0, d - 1.6) ** 2 + 4 * t.crowd;
}
/** Loops far from the length wanted, and even ones a little. */
export const loopCost = (c: number, ideal: number) => 0.12 * Math.abs(Math.log(c / ideal)) + (c % 2 || c === 2 ? 0 : 0.05);

/** Rounds worked out before, by the rounds below them and what was asked: many drafts begin alike. */
export type Memory = Map<string, { laid: Laid; key: number } | Error>;

export class Build {
  rounds: Laid[] = [];
  /** Rounds in the second colour, once the ball is worked out. */
  tint(second: (k: number, all: number) => boolean) { this.rounds = this.rounds.map((r, k) => ({ ...r, ink: second(k, this.rounds.length) ? 'B' : 'A' })); }
  /** Number of the rounds made so far, the same for the same rounds. */
  private key = 0;
  constructor(readonly g: Stage, readonly whole: boolean, /** picots on the plain rounds of the net */ readonly picots = false, private readonly memory: Memory = new Map()) {}
  /** A round that depends on the rounds below and on `asked` only: worked out once. */
  private once(asked: string, work: () => void) {
    const id = `${this.key} ${asked}`, known = this.memory.get(id);
    if (known instanceof Error) throw known;
    if (known) { this.rounds.push(known.laid); this.key = known.key; return; }
    try { work(); } catch (e) { if (e instanceof Error) this.memory.set(id, e); throw e; }
    this.memory.set(id, { laid: this.rounds[this.rounds.length - 1], key: this.key });
  }
  /** The rounds in short: the same for two drafts that come to the same ball. */
  get id() { return String(this.key); }
  get below(): Tier | null { return this.rounds[this.rounds.length - 1]?.tier ?? null; }
  get tier(): Tier { return this.below!; }
  get s() { return this.below?.s ?? 0; }
  /** The end of the piece: the equator of a half, the other pole of a whole ball. */
  get end() { return (this.whole ? 1 : 0.5) * Math.PI * this.g.R; }
  get left() { return this.end - this.s; }
  /** Where s lies, 0 at the first pole, 0.5 at the equator, 1 at the other pole. */
  lat(s = this.s) { return s / (Math.PI * this.g.R); }
  zone(): Zone { const t = this.lat(); return t < 0.16 ? 'pole' : t < 0.37 ? 'middle' : t <= 0.63 ? 'equator' : t < 0.84 ? 'lower middle' : 'lower pole'; }
  arc(s = this.s) { return arcAt(this.g, s); }
  /** How full a round should be: just the width of the ball at the poles, loops that hang a little at the equator. */
  ease(most = 1.18, s = this.s + 4) { return 1.04 + (most - 1.04) * Math.min(1, 1.25 * Math.sin(Math.PI * Math.min(1, this.lat(s)))); }
  /** How a round would lie, without keeping it. */
  look(ops: Op[]): Tier { return lay(this.g, this.below, ops); }
  put(ops: Op[]): Tier { const tier = this.look(ops); this.rounds.push({ ops, tier, zone: 'pole' }); this.rounds[this.rounds.length - 1].zone = this.zone(); this.key = this.numberOf(ops); return tier; }
  private numberOf(ops: Op[]): number {
    const id = `${this.key} ${JSON.stringify(ops)}`, known = this.memory.get(id);
    if (known && !(known instanceof Error)) return known.key;
    const key = this.memory.size + 1; this.memory.set(id, { laid: this.rounds[this.rounds.length - 1], key }); return key;
  }
  /** Put the choice that lies best, or say that there is none. */
  best<T>(choices: readonly T[], make: (c: T) => Op[], want = 1.08, tight = 0.87): T {
    const f = fit(this.g, this.below, choices, make, want, tight);
    if (!f) throw new BallError('No round fits here.');
    this.put(f.ops);
    return f.choice;
  }
  /** Put the choice with the least cost, and say which it was. */
  least(choices: Iterable<Op[] | null>, cost: (t: Tier) => number, extra: (k: number) => number = () => 0): number {
    let best: Op[] | null = null, low = Infinity, k = -1, at = -1;
    for (const ops of choices) {
      k++;
      if (!ops) continue;
      let t: Tier; try { t = this.look(ops); } catch { continue; }
      const c = cost(t) + extra(k);
      if (c < low - 1e-9) { low = c; best = ops; at = k; }
    }
    if (!best) throw new BallError('No round fits here.');
    this.put(best);
    return at;
  }
  get blocks() { return shapeOf(this.tier).blocks; }
  get loops() { return this.tier.spots.filter((x) => x.e.kind === 'sp').length; }

  /** The first round: so many dc or tr in the ring, chains between them where they are few. */
  centre(per?: number, tall?: 'dc' | 'tr', want = 1.03) {
    const cs = range(1, 3).flatMap((n) => [0, 1, 2].flatMap((c) => (['dc', 'tr'] as const).map((t) => ({ n, c, t }))))
      .filter((x) => (per === undefined || x.n === per) && (tall === undefined || x.t === tall) && (x.n === 1 || !x.c));
    this.once(`centre ${per} ${tall} ${want}`, () => { this.best(cs, ({ n, c, t }) => (c ? [inRing(st(t), chs(c))] : [inRing(st(t, n))]), want); });
  }

  /** Every block and loop alike; the chains are chosen for the room there is. */
  plain(block: Block, net: Net = 'grow', want = this.ease(), seed?: { at: number; n: number }) {
    const blocks = this.blocks.map(() => block);
    this.once(`plain ${JSON.stringify([block, net, want, seed])}`, () => { this.best(LOOPS, ([loop, side]) => weave(this.tier, { blocks, net, loop, side, ...(seed ? { seed } : {}), ...(this.picots && block === 'cap' ? { picot: true } : {}) }), want); });
  }
  /** Rounds of plain loops. */
  net(rounds: number, want?: number) { for (let k = 0; k < rounds; k++) this.plain('cap', 'grow', want); }

  /** The round that comes nearest the aim, of all moves of the block, nets and chain lengths. */
  toward(a: Aim) { this.once(`toward ${JSON.stringify(a)}`, () => this.towardNow(a)); }
  private towardNow(a: Aim) {
    const want = a.want ?? this.ease(), ideal = a.loop ?? 5, tried: { ops: Op[] | null; c: number; s: number; dear: number }[] = [];
    a.moves.forEach((m, k) => { for (const net of a.nets ?? (['grow', 'hold', 'shrink'] as const)) for (const [c, side] of LOOPS) {
      let ops: Op[] | null = null; try { ops = weave(this.tier, { blocks: [m], net, loop: c, side }); } catch { /* not with this block */ }
      tried.push({ ops, c, s: side, dear: a.dear?.[k] ?? 0 });
    } });
    this.least(tried.map((x) => x.ops), (t) => {
      const solid = t.spots.reduce((n, x, i) => n + (isBlock(t, i) ? x.w : 0), 0) / t.arc;
      return solid ? misfit(t, want) + 5 * (solid - a.share) ** 2 + uneven(t) : Infinity;
    }, (k) => tried[k].dear + (loopCost(tried[k].c, ideal) + loopCost(tried[k].s, ideal)) / 2);
  }
}
export { both, range };

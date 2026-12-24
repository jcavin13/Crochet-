/**
 * Earflaps: where they sit on the edge of a hat, their rows, and ties for grown heads. The round starts at the centre
 * back, so the flaps lie alike on both sides of it. Where the ears are and what is a judgement: docs/hats/principles.md,
 * section 6. Pure; no DOM.
 */
import type { AmiStitch } from '../amigurumi';
import { stitchParam, type ParamSet } from '../params';
import { headSize } from './sizes';
import { LIFT } from './text';
import type { BrimKind, FlapDesign, FlapPlan, HatDesign } from './types';

/** The middle of the ear, from the centre back, as a share of the head (the ear hole is at 0.24, the ear ends at 0.18). */
export const EAR_AT = 0.21;
/** Usual width of a flap as a share of the hat, and its depth as a share of the head. */
export const FLAP_WIDTH = 0.18, FLAP_DEPTH = 0.17;
/** Width and depth against the usual ones, as far as the page offers them. */
export const FLAP_WIDE = { min: 0.75, max: 1.25 } as const, FLAP_DEEP = { min: 0.6, max: 1.5 } as const;
/** How much shorter the hat itself is, as a share of the length that covers the ears. */
export const FLAP_SHORTER = 0.15;
/** Straight rows before the shaping, and the width of the tip, as shares of the rows and of the width. */
const STRAIGHT = 0.35, TIP = 0.3;
/** Length of a tie (cm). */
const TIE_CM = 28;

const FLAP_EDGES: readonly BrimKind[] = ['plain', 'rib'];
/** Why a hat with this edge has no earflaps, or null when it can have them. */
export function flapsBarred(brim: BrimKind): string | null {
  if (FLAP_EDGES.includes(brim)) return null;
  return brim === 'folded' ? 'Flaps grow out of the edge, and this rib folds its edge up. A plain edge or a single rib takes them.'
    : brim === 'rolled' ? 'Flaps grow out of the edge, and this edge rolls up. A plain edge or a rib takes them.'
      : 'The brim stands out where the flaps would hang. A plain edge or a rib takes them.';
}

/**
 * Ties are for grown heads only. A cord at the neck can strangle a child: 16 CFR 1120.3 (hood and neck drawstrings in
 * children's outerwear, sizes 2T to 12) and EN 14682 (clothes for children up to 14).
 */
export const tiesAllowed = (d: Pick<HatDesign, 'size' | 'headCm'>): boolean => (d.headCm ?? headSize(d.size).headCm) >= headSize('adult-s').headCm;

/** The flaps this hat has: none where the edge does not take them, and no ties on a small head, whatever the design says. */
export function flapsOf(d: Pick<HatDesign, 'size' | 'headCm' | 'brim' | 'flaps'>): FlapDesign | undefined {
  if (!d.flaps || flapsBarred(d.brim)) return undefined;
  if (!d.flaps.ties || tiesAllowed(d)) return d.flaps;
  const { ties: _t, ...rest } = d.flaps;
  return rest;
}

const within = (x: number | undefined, r: { min: number; max: number }) => Math.max(r.min, Math.min(r.max, x ?? 1));

/** The flaps of a hat with `band` stitches in its last round, `last`. */
export function planFlaps(f: FlapDesign, o: { band: number; last: number; headCm: number; body: AmiStitch; params: ParamSet; circumferenceCm: number; /** of the edge */ color?: string }): FlapPlan {
  // rows of dc stand open; a flap is there to keep the wind off
  const stitch: AmiStitch = o.body === 'sc' ? 'sc' : 'hdc', p = stitchParam(o.params, stitch), one = o.circumferenceCm / o.band;
  const stitches = Math.max(4, Math.round(o.band * FLAP_WIDTH * within(f.width, FLAP_WIDE)));
  const back = Math.max(1, Math.round(o.band * EAR_AT - stitches / 2)), front = o.band - 2 * (back + stitches);
  const rows = Math.max(3, Math.round((o.headCm * 10 * FLAP_DEPTH * within(f.depth, FLAP_DEEP)) / p.height));
  const counts = flapRows(stitches, rows), tip = counts[rows - 1];
  const ties = f.ties ? Math.max(10, 5 * Math.round((TIE_CM * 10) / stitchParam(o.params, 'ch').width / 5)) : 0;
  return {
    stitch, stitches, counts, back, front, at: [back, o.band - back - stitches], last: o.last, ...(f.color ?? o.color ? { color: f.color ?? o.color } : {}), ties,
    widthCm: stitches * one, depthCm: (rows * p.height) / 10, tipCm: tip * one, backCm: 2 * back * one, frontCm: front * one, rowMm: p.height,
  };
}

/**
 * Stitches of every row: straight first, then one stitch fewer at both ends of a row, few such rows at the start and more
 * towards the tip, so that the corners are round. Always even on both sides.
 */
export function flapRows(stitches: number, rows: number): number[] {
  const straight = Math.min(rows - 1, Math.max(1, Math.round(rows * STRAIGHT))), shaped = rows - straight;
  let tip = Math.max(2, Math.round(stitches * TIP));
  if ((stitches - tip) % 2) tip++;
  const each = Math.min((stitches - tip) / 2, shaped), gone = Array<number>(shaped + 1).fill(0);
  gone[shaped] = each;
  for (let k = shaped - 1; k > 0; k--) gone[k] = Math.max(gone[k + 1] - 1, Math.round(each * (1 - Math.sqrt(1 - (k / shaped) ** 2))));
  return Array.from({ length: rows }, (_, k) => stitches - 2 * (k < straight ? 0 : gone[k - straight + 1]));
}

const plural = (n: number) => (n === 1 ? 'st' : `${n} sts`);

/** The lines of the pieces after the hat, and the `make` lines of them all. `joined`: the hat's rounds are. */
export function flapLines(f: FlapPlan, joined: boolean): string[] {
  const c = f.color ? ` (${f.color})` : '', st = f.stitch, lift = `ch ${LIFT[st]}`, edge = `Rnd ${f.last} of Hat`, out: string[] = [];
  const start = joined ? `The join of Rnd ${f.last}` : `The beginning of Rnd ${f.last}`;
  const names = ['Right flap', 'Left flap'], rows = f.counts;
  names.forEach((name, k) => {
    const at = f.at[k];
    out.push('', `piece ${name}:`);
    for (const line of k ? [
      `Left flap, made like the right one, again with the right side of the hat facing you. Count from the centre back: leave ${plural(at)}, and join yarn in the next one. ${f.front} stay free at the front between the flaps, and ${f.back} after this flap.`,
    ] : [
      `Earflaps, worked in turned rows from the edge down. ${start} is at the centre back. Hold the hat with the right side facing you and the edge up.`,
      `Right flap, as worn: from the centre back leave ${plural(at)} free in the direction you worked, and join yarn in the next one${st === 'sc' ? '' : `, with ${LIFT[st]} chains that are not a stitch`}. If you crochet left-handed, this is the left flap. Both are alike.`,
    ]) out.push(`# ${line}`);
    for (let i = 0; i < rows.length;) {
      let j = i;
      const text = i === 0 ? `sk next ${plural(at)} of ${edge}, ${st} in next ${plural(rows[0])} of ${edge}` : rowText(rows[i - 1], rows[i], st, lift);
      while (i > 0 && j + 1 < rows.length - 1 && rows[j + 1] === rows[j] && rows[i] === rows[i - 1]) j++;
      if (i > 0 && rows[i] < rows[i - 1] && !rows.slice(1, i).some((n, m) => n < rows[m])) out.push('# Shape the end: one stitch fewer at both ends of a row.');
      out.push(`${j > i ? `Rows ${i + 1}-${j + 1}` : `Row ${i + 1}`}${i === 0 ? c : ''}: ${text}, ${j === rows.length - 1 ? 'fasten off' : 'turn'}. (${rows[i]})`);
      i = j + 1;
    }
  });
  const pieces = ['Hat', ...names];
  if (f.ties) {
    const tip = rows[rows.length - 1], lead = Math.floor((tip - 1) / 2);
    ['Right', 'Left'].forEach((side, k) => {
      const row = `Row ${rows.length} of ${side} flap`, name = `${side} tie`;
      out.push('', `piece ${name}:`);
      if (!k) out.push('# Ties, for people of 14 and over only: a cord at the neck can strangle a child. A long chain with a slip stitch in every chain, from the middle of the tip.');
      out.push(`Row 1${c}: ${lead ? `sk next ${plural(lead)} of ${row}, ` : ''}sl st in next st of ${row}, ch ${f.ties}, sl st in 2nd ch from hook, sl st in next ${f.ties - 2} ch, sl st in next st of ${row}, fasten off.`);
      pieces.push(name);
    });
  }
  out.push('', ...pieces.map((n) => `make ${n}: ${n}.`));
  return out;
}

function rowText(from: number, to: number, st: AmiStitch, lift: string): string {
  if (to === from) return `${lift}, ${st} in each st across`;
  const mid = from - 4;
  return [lift, `${st}2tog`, ...(mid > 0 ? [`${st} in next ${plural(mid)}`] : []), `${st}2tog`].join(', ');
}

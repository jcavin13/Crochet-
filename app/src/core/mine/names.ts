/**
 * Plain-English names, families and descriptions for technique keys (see signature.ts for the key
 * grammar). Rules are tried in order; the first match names the technique. The description is
 * filled from the numbers actually seen (ranges), so it says "ch 5–17" rather than "ch k".
 */
import type { RoundSig, Token } from './signature';
import { heightClass, plainOf } from './signature';

/** Coarse technique families: what the transition table and the vintage sampler work on. */
export type Family =
  | 'solid-centre' | 'loop-centre' | 'spoke-centre'
  | 'solid' | 'colourwork'
  | 'loops' | 'spokes' | 'covered' | 'fans' | 'shells'
  | 'picot-band' | 'picot-arches' | 'picot-loops' | 'trefoil'
  | 'points' | 'wedges' | 'clusters' | 'mesh-variant' | 'rings' | 'other';

export const FAMILY_WORDS: Record<Family, string> = {
  'solid-centre': 'solid centre in a ring',
  'loop-centre': 'ring of chain loops',
  'spoke-centre': 'spoked centre',
  solid: 'solid round',
  colourwork: 'two-colour solid round',
  loops: 'chain loops',
  spokes: 'tall spokes with chains',
  covered: 'loops covered solid',
  fans: 'graduated fans in loops',
  shells: 'shells / groups in loops',
  'picot-band': 'solid band with picots',
  'picot-arches': 'picot-topped arches',
  'picot-loops': 'picot-studded chain loops',
  trefoil: 'triple-picot points',
  points: 'points built on chains',
  wedges: 'solid wedges with loops between',
  clusters: 'clusters with chain bridges',
  'mesh-variant': 'mixed loop mesh',
  rings: 'rings made mid-round',
  other: 'other',
};

export interface Named { family: Family; name: string }

const tall = (k: string) => /\bT\b|T\*/.test(k);

/** Family and generic name of a technique key. */
export function nameKey(key: string): Named {
  const k = key.replace(/\+colour$/, '');
  const colour = key.endsWith('+colour');
  if (/^RING\[/.test(k)) return { family: 'solid-centre', name: `Solid centre: ${/T/.test(k) ? 'tall stitches' : 'sc'} into a ring` };
  if (/^SOLID\[/.test(k)) {
    if (colour) return { family: 'colourwork', name: `Two-colour solid round${/\+inc/.test(k) ? ' with increases' : ''} (colour wedges)` };
    return { family: 'solid', name: `Solid ${/T/.test(k) ? 'dc/tr' : 'sc'} round${/\+inc/.test(k) ? ' with increases' : ', no increases'}` };
  }
  if (/^FILL\[ST\]/.test(k)) return { family: 'fans', name: 'Graduated fans filling each loop (short–tall–short)' };
  if (/^FILL\[/.test(k)) return { family: 'covered', name: `Loops covered solid with ${/T/.test(k) ? 'dc' : 'sc'}` };
  if (/^G\[[ST]\]@ring ch$/.test(k)) return /T/.test(k)
    ? { family: 'spoke-centre', name: 'Spoked ring: tall stitch and chain loop into the ring' }
    : { family: 'loop-centre', name: 'Ring of chain loops (sc into the ring, ch k)' };
  if (/^G\[T\*\]@ring ch$/.test(k)) return { family: 'spoke-centre', name: 'Groups into the ring with chains between (granny start)' };
  // a chain closed on itself mid-round (notation 3.4), or worked into such rings in a later round
  if (/(^| )R( |$)/.test(k)) return { family: 'rings', name: 'Rings made mid-round: a chain closed on itself between the anchors' };
  if (/@own/.test(k)) return { family: 'points', name: 'Points built on a chain (worked back along it, short to tall)' };
  if (/tog\]/.test(k) || /\bcl\b/.test(k) || /puff|pc/.test(k)) return { family: 'clusters', name: /tog/.test(k) ? 'Gathered clusters (decrease over several stitches) with chain bridges' : 'Clusters / puffs with chain bridges' };
  if (/G\[T\]@sp (\(p\)\+|p p p)/.test(k)) return { family: 'trefoil', name: 'Triple-picot points (trefoil) on tall stitches in the loops' };
  if (/\(ch p\)\+|ch p ch|\(p ch\)\+/.test(k)) return { family: 'picot-loops', name: 'Picot-studded chain loops' };
  if (/^E\[S\*\]@st p$/.test(k) || /^E\[S\]@st p( ch)?$/.test(k)) return { family: 'picot-band', name: 'Solid sc band with a picot every few stitches' };
  if (/^G\[[ST]\*,p,[ST]\*\]@sp ch$/.test(k) || /^G\[[ST]\*,p,[ST]\*\]@sp$/.test(k)) return { family: 'picot-arches', name: 'Picot-topped arches: (n sts, picot, n sts) in each loop' };
  if (/^E\[[ST]\*\]@st ch( G\[[ST]\]@sp ch| \(G\[[ST]\]@sp ch\)\+)$/.test(k)) return { family: 'wedges', name: 'Solid wedges with a growing net of loops between (star points)' };
  if (/^E\[[ST]\*?\]@st( G\[[ST]\]@sp)? ch( E\[[ST]\*?\]@st)? ch G\[[ST]\]@sp$/.test(k) || /^E\[T\*?\]@st G\[T\]@sp ch E/.test(k)) return { family: 'wedges', name: 'Solid wedges narrowing into open bars' };
  if (/^E\[[ST]\*\]@st ch$/.test(k)) return { family: 'wedges', name: `Solid ${tall(k) ? 'dc' : 'sc'} blocks separated by chain bars` };
  if (/^E\[T\]@st ch$/.test(k)) return { family: 'spokes', name: 'Spoke-and-web: a tall stitch on a stitch, ch k' };
  if (/^G\[T\]@sp ch$/.test(k)) return { family: 'spokes', name: 'Spoke-and-web over loops: a tall stitch in each loop, ch k' };
  if (/^E\[S\]@st ch$/.test(k)) return { family: 'loops', name: 'Chain loops anchored by sc on stitches' };
  if (/^G\[S\]@sp ch$/.test(k)) return { family: 'loops', name: 'Loops on loops: sc in each loop, ch k' };
  if (/^G\[S,c,S\]@sp ch( G\[S\]@sp ch)+$/.test(k)) return { family: 'mesh-variant', name: 'Loop mesh with a chain point in every few loops' };
  if (/^(E\[[ST]\]@st ch )+E\[[ST]\]@st ch$/.test(k) || /^E\[S\]@st ch E\[S\]@st ch$/.test(k)) return { family: 'loops', name: 'Chain loops anchored on stitches (uneven spacing)' };
  if (/G\[T\*,c,T\*\]@sp/.test(k) && /E\[T\*?\]@st|\(G\[T\*\]@sp( ch)?\)\+|G\[T\*\]@sp/.test(k)) return { family: 'shells', name: 'Granny corners: (n dc, ch, n dc) in each corner, groups or dc along the sides' };
  if (/^\(G\[T\*\]@sp( ch)?\)\+/.test(k)) return { family: 'shells', name: 'Granny groups: n dc in each space, side by side' };
  if (/^G\[T\*\]@sp ch$/.test(k) || /^G\[T\*\]@sp$/.test(k)) return { family: 'shells', name: 'Groups of tall stitches in each loop, ch k between (closed shells)' };
  if (/^G\[T,c,T\]@(sp|st) ch$/.test(k)) return { family: 'shells', name: 'V-stitches with chains between' };
  if (/^G\[T\*,c,T\*\]@sp ch/.test(k)) return { family: 'shells', name: 'Open shells (n tall, ch, n tall) with chains between' };
  if (/^G\[T\*,p,T\*\]@sp ch/.test(k) || /T\*,p,T\*/.test(k)) return { family: 'picot-arches', name: 'Picot shells: (n tall, picot, n tall) in each loop' };
  if (/^G\[S\]@sp ch G\[T\*\]@sp ch$/.test(k)) return { family: 'shells', name: 'Shells alternating with sc in the loops' };
  if (/^E\[T\*?\]@st G\[T,c,T\]@sp$/.test(k)) return { family: 'wedges', name: 'Solid wedges widening with a V over each gap' };
  if (/^E\[S\]@st ch G\[T\*\]@sp ch$/.test(k)) return { family: 'shells', name: 'Shells in the loops with sc on the stitches between' };
  if (/G\[S\]@sp ch/.test(k) && /G\[S,c,S\]/.test(k)) return { family: 'mesh-variant', name: 'Loop mesh with chain points' };
  if (/G\[S\]@sp ch/.test(k) && /G\[T\*\]@sp/.test(k)) return { family: 'shells', name: 'Shells set into a loop mesh' };
  if (/^(E\[[ST]\*?\]@st ch ?)+$/.test(k) || /^(G\[[ST]\]@sp ch ?)+$/.test(k)) return { family: 'loops', name: 'Chain loops (mixed anchors)' };
  if (/p/.test(k.replace(/@sp|@st/g, ''))) return { family: 'picot-loops', name: 'Edging with picots' };
  return { family: 'other', name: 'Mixed round' };
}

/* ------------------------------------------------------------------ numbers */

export interface Features {
  /** Longest chain (a bridge or a chain inside a group). */
  chain: number;
  /** Largest number of stitches in one group or run. */
  group: number;
  /** Stitches of the round below skipped before an anchor (largest). */
  skip: number;
  /** Picot size (largest). */
  picot: number;
}

export function featuresOf(unit: Token[]): Features {
  let chain = 0, group = 0, skip = 0, picot = 0;
  for (const t of unit) {
    if (t.t === 'C' || t.t === 'R') chain = Math.max(chain, t.n);
    else if (t.t === 'P') picot = Math.max(picot, t.n);
    else if (t.t === 'E') { group = Math.max(group, t.n); skip = Math.max(skip, t.skip); }
    else {
      skip = Math.max(skip, t.skip);
      let g = 0;
      for (const i of t.items) {
        if (i.k === 'st') g += i.n;
        else if (i.k === 'ch') chain = Math.max(chain, i.n);
        else picot = Math.max(picot, i.n);
      }
      group = Math.max(group, g);
    }
  }
  return { chain, group, skip, picot };
}

const range = (lo: number, hi: number) => (lo === hi ? `${lo}` : `${lo}–${hi}`);

/** Heights used, in words ("sc", "dc and tr"). */
export function heightWords(hs: string[]): string {
  const uniq = [...new Set(hs)];
  return uniq.length <= 1 ? uniq[0] ?? '' : `${uniq.slice(0, -1).join(', ')} and ${uniq[uniq.length - 1]}`;
}

/**
 * One sentence about a technique, from its rounds: what is made, into what, with the numbers seen.
 */
export function describeTechnique(key: string, sigs: RoundSig[]): string {
  const fs = sigs.map((s) => featuresOf(s.unit));
  const hs = heightWords(sigs.flatMap((s) => s.heights));
  const ch = fs.map((f) => f.chain).filter((x) => x > 0), gr = fs.map((f) => f.group).filter((x) => x > 0), sk = fs.map((f) => f.skip).filter((x) => x > 0);
  const rng = (xs: number[]) => (xs.length ? range(Math.min(...xs), Math.max(...xs)) : '');
  const reps = sigs.map((s) => s.repeats);
  const fam = nameKey(key).family;
  const rep = `, ${range(Math.min(...reps), Math.max(...reps))} repeats around`;
  switch (fam) {
    case 'solid-centre': return `${rng(sigs.map((s) => s.stitches))} ${hs} worked into a chain ring or magic ring.`;
    case 'loop-centre': case 'spoke-centre': return `${hs} into the ring with ch ${rng(ch)} between${rep}.`;
    case 'solid': return `${hs} in every stitch${/\+inc/.test(key) ? ', increasing evenly' : ''}${rep}.`;
    case 'colourwork': return `${hs} in every stitch, changing colour inside the repeat so wedges of colour build up${rep}.`;
    case 'covered': return `each chain loop worked over solidly with ${rng(gr)} ${hs}${rep}.`;
    case 'fans': return `graduated groups (${hs}) filling each loop, short at the ends and tallest in the middle, ${rng(gr)} stitches per fan${rep}.`;
    case 'loops': return `${hs} anchors with ch ${rng(ch)} loops between${sk.length ? `, skipping ${rng(sk)} stitches` : ''}${rep}.`;
    case 'spokes': return `one ${hs} with ch ${rng(ch)} between${sk.length ? `, skipping ${rng(sk)}` : ''}${rep}.`;
    case 'picot-band': return `${hs} in every stitch with a ch-${rng(fs.map((f) => f.picot))} picot every ${rng(gr)} stitches${rep}.`;
    case 'picot-arches': return `(${rng(gr.map((g) => Math.floor(g / 2)))} ${hs}, picot, ${rng(gr.map((g) => Math.ceil(g / 2)))} ${hs}) in each loop, ch ${rng(ch)} between${rep}.`;
    case 'picot-loops': return `chain loops studded with ch-${rng(fs.map((f) => f.picot))} picots, ch ${rng(ch)} pieces${rep}.`;
    case 'trefoil': return `a tall stitch in each loop topped by three picots in a cluster, short chains and sc between${rep}.`;
    case 'rings': return `${hs} anchors with chains between, a ring of ${rng(sigs.flatMap((x) => x.unit.flatMap((t) => (t.t === 'R' ? [t.n] : []))))} chains closed on itself mid-round${rep}.`;
    case 'points': return `a chain of ${rng(ch.length ? ch : [0])} with stitches worked back along it from short to tall, so each repeat stands out as a point${rep}.`;
    case 'wedges': return `blocks of ${rng(gr)} ${hs} separated by ch ${rng(ch)} bars or loops${rep}.`;
    case 'clusters': return `clusters (${hs}) with ch ${rng(ch)} between${rep}.`;
    case 'shells': return `groups of ${rng(gr)} ${hs} in the loops with ch ${rng(ch)} between${rep}.`;
    default: return `${sigs[0].words}${rep}.`;
  }
}

/** Stitch heights in order from short to tall. */
export const heightOrder = (b: string) => ['slst', 'sc', 'hdc', 'dc', 'tr', 'dtr', 'trtr'].indexOf(plainOf(b));
export { heightClass };

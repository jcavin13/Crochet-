/**
 * "Already covered" is computed, not guessed: every designer motif is generated across its
 * parameters (one parameter pinned at a time, the rest solved) on solid and lace interfaces and a
 * few symmetry orders; each round it makes is reduced to its signature with the same extractor the
 * corpus goes through. A corpus technique is covered when some motif produces its key — fully when
 * the numbers seen in the corpus are inside what the motif produced, partly otherwise.
 */
import { generateDoily, planDoily } from '../generate/generate';
import { CATALOGUE_ORDER, MOTIFS, MOTIF_ORDER, VINTAGE_ORDER } from '../generate/motifs';
import type { DoilySpec, MotifId, RoundSpec } from '../generate/types';
import { buildSequences } from '../symmetry';
import { paramSetById, paramsFile, type ParamSet } from '../params';
import { roundSignature } from './signature';
import { featuresOf } from './names';
import type { Range, Technique } from './corpus';

export interface Ranges { chain?: Range; group?: Range; skip?: Range; picot?: Range }
export interface Produced extends Ranges {
  motifs: MotifId[];
  /** The numbers each motif reached. */
  byMotif: Partial<Record<MotifId, Ranges>>;
  /** One example of the motif's notation for the round. */
  words: string;
}
export type DesignerKeys = Record<string, Produced>;

const CONTEXTS: Record<'solid' | 'spokes' | 'mesh' | 'ring' | 'granny', RoundSpec[]> = {
  ring: [],
  granny: [{ motif: 'centre', params: { style: 'granny', st: 'dc', per: 3, ch: 2 } }],
  solid: [{ motif: 'centre', params: { style: 'solid', st: 'dc' } }, { motif: 'solid', params: { st: 'dc' } }, { motif: 'solid', params: { st: 'dc' } }, { motif: 'solid', params: { st: 'dc' } }],
  spokes: [{ motif: 'centre', params: { style: 'solid', st: 'dc' } }, { motif: 'solid', params: { st: 'dc' } }, { motif: 'spokes' }],
  mesh: [{ motif: 'centre', params: { style: 'solid', st: 'dc' } }, { motif: 'solid', params: { st: 'dc' } }, { motif: 'mesh' }],
};

/** Parameter sets tried on top of the one-at-a-time variants (combinations a single pin cannot reach). */
const EXTRA: Partial<Record<MotifId, RoundSpec['params'][]>> = {
  centre: [{ style: 'granny', st: 'dc', per: 3, ch: 2 }, { style: 'granny', st: 'dc', per: 4, ch: 3 }, { style: 'granny', st: 'tr', per: 5, ch: 5 }],
};

const widen = (r: Range | undefined, x: number): Range | undefined => (x > 0 ? (r ? { lo: Math.min(r.lo, x), hi: Math.max(r.hi, x) } : { lo: x, hi: x }) : r);

/**
 * Signatures of everything the designer's motifs make. `motifs` defaults to every doily motif and
 * vintage layer, except the crab-stitch edge: the signatures do not tell a reverse sc from an sc
 * (both short), so it would be credited with the sc bands it does not make.
 */
export function designerKeys(params?: ParamSet, motifs: MotifId[] = [...MOTIF_ORDER.filter((id) => id !== 'crab'), ...VINTAGE_ORDER, ...CATALOGUE_ORDER]): DesignerKeys {
  const ps = params ?? paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
  const out: DesignerKeys = {};
  for (const id of motifs) {
    const m = MOTIFS[id];
    const ctxs = id === 'centre' ? (['ring'] as const) : ([...(m.accepts.includes('ring') ? ['ring'] as const : []), 'solid', 'spokes', 'mesh', 'granny'] as const);
    const variants: RoundSpec['params'][] = [{}, ...(EXTRA[id] ?? [])];
    for (const d of m.params) {
      if (d.key === 'per') continue;
      for (const v of d.values.slice(0, 16)) variants.push({ [d.key]: v });
    }
    for (const c of ctxs) {
      for (const n of [6, 8, 12]) {
        for (const prm of n === 8 ? variants : [{}, ...(EXTRA[id] ?? [])]) {
          const rounds: RoundSpec[] = [...CONTEXTS[c], { motif: id, params: prm }];
          if (rounds[0].motif !== 'centre' && id !== 'covered' && id !== 'centre') continue;
          const spec: DoilySpec = { symmetry: n, rounds };
          const plan = planDoily(spec, ps, { backtrack: false });
          const r = generateDoily(spec, ps, { plan });
          if (!r.pattern) continue;
          const g = r.pattern.graph;
          const seqs = buildSequences(g);
          r.rounds.forEach((gr, i) => {
            if (gr.motif !== id || gr.auto) return;
            const s = roundSignature(g, i, seqs);
            if (!s) return;
            const f = featuresOf(s.unit);
            const e: Produced = out[s.key] ?? { motifs: [], byMotif: {}, words: s.words };
            if (!e.motifs.includes(id)) e.motifs.push(id);
            const add = (x: Ranges) => { x.chain = widen(x.chain, f.chain); x.group = widen(x.group, f.group); x.skip = widen(x.skip, f.skip); x.picot = widen(x.picot, f.picot); };
            add(e);
            add(e.byMotif[id] ??= {});
            out[s.key] = e;
          });
        }
      }
    }
  }
  return out;
}

export interface Coverage {
  /** 'yes': an existing motif makes it with these numbers; 'partly': the structure, not all the numbers; 'layer': only a vintage layer makes it; 'no'. */
  status: 'yes' | 'partly' | 'layer' | 'no';
  /** Existing doily motifs that make it. */
  by: MotifId[];
  /** Vintage layers that make it. */
  layers: MotifId[];
  /** What is outside the existing motifs' range ("ch 11–17; the motifs make ch 1–8"). */
  gap?: string;
}

const VINTAGE = new Set<string>([...VINTAGE_ORDER, ...CATALOGUE_ORDER]);
const outside = (want: Range | undefined, have: Range | undefined) => !!want && (!have || want.lo < have.lo || want.hi > have.hi);
const fmt = (r: Range) => (r.lo === r.hi ? `${r.lo}` : `${r.lo}–${r.hi}`);

export function coverageOf(t: Pick<Technique, 'key' | 'ranges'>, keys: DesignerKeys): Coverage {
  // colour is not a stitch structure: a two-colour solid round is made by the mandala's colour per round, not by a doily motif
  const k = keys[t.key] ?? keys[t.key.replace(/\+colour$/, '')];
  if (!k) return { status: 'no', by: [], layers: [] };
  const by = k.motifs.filter((m) => !VINTAGE.has(m)), layers = k.motifs.filter((m) => VINTAGE.has(m));
  if (!by.length) return { status: 'layer', by, layers };
  // the numbers the existing motifs reach (vintage layers excluded)
  const gaps: string[] = [];
  const ex = existingRanges(t.key, keys);
  if (outside(t.ranges.chain, ex.chain)) gaps.push(`ch ${fmt(t.ranges.chain!)}; the motifs make ${ex.chain ? `ch ${fmt(ex.chain)}` : 'no chains'}`);
  // in solid rounds a group is a run of stitches, as long as the round is wide: not a limit of the motif
  if (!/^(SOLID|RING)\[/.test(t.key) && outside(t.ranges.group, ex.group)) gaps.push(`${fmt(t.ranges.group!)} stitches per group; the motifs make ${ex.group ? fmt(ex.group) : 'none'}`);
  if (outside(t.ranges.picot, ex.picot)) gaps.push(`ch-${fmt(t.ranges.picot!)} picots; the motifs make ${ex.picot ? `ch-${fmt(ex.picot)}` : 'none'}`);
  if (t.key.endsWith('+colour')) gaps.push('the colour changes inside the round: the doily designer works in one colour, the Mandala mode changes colour only between rounds');
  return gaps.length ? { status: 'partly', by, layers, gap: gaps.join('; ') } : { status: 'yes', by, layers };
}

/** Ranges reached by the existing (non-vintage) motifs. */
function existingRanges(key: string, keys: DesignerKeys): Ranges {
  const k = keys[key] ?? keys[key.replace(/\+colour$/, '')];
  const out: Ranges = {};
  if (!k) return out;
  const join = (a: Range | undefined, b: Range | undefined) => (!a ? b : !b ? a : { lo: Math.min(a.lo, b.lo), hi: Math.max(a.hi, b.hi) });
  for (const [m, r] of Object.entries(k.byMotif)) {
    if (VINTAGE.has(m) || !r) continue;
    out.chain = join(out.chain, r.chain); out.group = join(out.group, r.group); out.skip = join(out.skip, r.skip); out.picot = join(out.picot, r.picot);
  }
  return out;
}

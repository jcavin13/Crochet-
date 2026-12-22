/**
 * "Stitch heights the designer may use", obeyed by whole rounds (engine 9, `StyleSpec.only`).
 *
 * What counts as which height: a cluster, a bobble and a popcorn are made of dc (or tr) legs, a puff
 * of hdc; anything taller than tr goes with tr. sc also anchors chain loops and picots whatever is
 * chosen (`sc in next sp, ch 5`), so with sc off only a plain round of sc is out of bounds.
 */
import type { Height, Item, MotifId, Op, RoundSpec, Stitch } from './types';

export const ALL_HEIGHTS: readonly Height[] = ['sc', 'hdc', 'dc', 'tr'];

/** The choice as a limit: undefined when every height (or none) is chosen. */
export function onlyHeights(heights: readonly Height[] | undefined): Height[] | undefined {
  const xs = ALL_HEIGHTS.filter((h) => heights?.includes(h));
  return xs.length && xs.length < ALL_HEIGHTS.length ? xs : undefined;
}

function heightOf(s: Stitch | { t: 'slst' }): Height | null {
  switch (s.t) {
    case 'slst': return null;
    case 'cl': return s.base;
    case 'pc': return 'dc';
    case 'puff': return 'hdc';
    case 'dtr': case 'trtr': return 'tr';
    case 'rsc': return 'sc';
    default: return s.t;
  }
}

/** The heights a round's ops are made of; `sc` only for a plain round of it (see the file's head). */
export function heightsOf(ops: readonly Op[]): Set<Height> {
  const out = new Set<Height>();
  let open = false;
  const add = (s: Stitch | { t: 'slst' }) => { const h = heightOf(s); if (h) out.add(h); };
  const items = (xs: readonly Item[]) => {
    for (const it of xs) {
      if (it.k === 'ch' || it.k === 'picot') open = true;
      else { if (it.k !== 'st') open = true; add(it.s); }
    }
  };
  for (const o of ops) {
    switch (o.k) {
      case 'into': items(o.items); break;
      case 'each': add(o.s); break;
      case 'tog': out.add(o.s); break;
      case 'hook': case 'along': case 'other': open = true; add(o.s); break;
      case 'ring': open = true; items(o.items); break;
      case 'ch': case 'picot': open = true; break;
      default: break;
    }
  }
  if (open || out.size > 1) out.delete('sc');
  return out;
}

/** The heights a round uses that were not chosen (tallest last); empty when it keeps to the choice. */
export function outsideHeights(ops: readonly Op[], only: readonly Height[] | undefined): Height[] {
  if (!only?.length) return [];
  const used = heightsOf(ops);
  return ALL_HEIGHTS.filter((h) => used.has(h) && !only.includes(h));
}

/** All of these heights are in a layer (`all`), or it takes any one of them (`any`). Layers not listed take whatever is chosen. */
type Needs = { all?: Height[]; any?: Height[] };
const NEEDS: Partial<Record<MotifId, Needs | Record<string, Needs>>> = {
  hub: { ringring: { all: ['dc'] }, rosette: { all: ['hdc', 'dc'] }, parts: { all: ['dc'] }, whorl: { all: ['hdc', 'dc', 'tr'] } },
  petalring: {
    rounded: { all: ['hdc', 'dc'] }, ogee: { all: ['hdc', 'dc'] }, parallel: { all: ['dc', 'tr'] },
    pointed: { all: ['hdc', 'dc', 'tr'] }, trilobe: { all: ['hdc', 'dc', 'tr'] }, spear: { all: ['dc', 'tr'] },
  },
  rose: { all: ['dc'] },
  wings: { both: { any: ['dc', 'tr'] }, oneway: { any: ['dc', 'tr'] }, pair: { all: ['dc', 'tr'] } },
  trellis: { pc: { all: ['dc'] }, puff: { all: ['hdc'] } },
  popcorns: { pc: { all: ['dc'] }, puff: { all: ['hdc'] }, bobble: { all: ['dc'] } },
  waveband: { all: ['hdc', 'dc', 'tr'] },
  chequer: { all: ['dc'] },
  stations: { all: ['hdc', 'dc'] },
  ridge: { any: ['sc', 'hdc', 'dc'] },
  gradpoints: { any: ['sc', 'dc', 'tr'] },
  fans: { shell: { all: ['dc'] }, scallop: { all: ['hdc', 'dc'] } },
  flames: { all: ['hdc', 'dc', 'tr'] },
  covered: { fan: { all: ['dc'] } },
  wedges: { any: ['sc', 'dc'] },
  lily: { all: ['dc', 'tr'] }, insertion: { all: ['dc', 'tr'] }, starlattice: { all: ['dc', 'tr'] }, spikegather: { any: ['dc', 'tr'] },
};
const isNeeds = (x: Needs | Record<string, Needs>): x is Needs => Array.isArray((x as Needs).all) || Array.isArray((x as Needs).any);

/**
 * Can a layer of the zone grammar be worked in these heights alone? What the sampler draws from
 * (heights.test.ts plans every layer in every choice of heights and holds this table to it).
 */
export function layerFits(rs: Pick<RoundSpec, 'motif' | 'params'>, only: readonly Height[] | undefined): boolean {
  if (!only) return true;
  const e = NEEDS[rs.motif];
  if (!e) return true;
  const meets = (n: Needs | undefined) => !n || ((n.all ?? []).every((h) => only.includes(h)) && (!n.any || n.any.some((h) => only.includes(h))));
  if (isNeeds(e)) return meets(e);
  const p = rs.params ?? {};
  const form = p.form ?? p.lean ?? p.knot ?? p.kind;
  // a layer whose form is left open fits when any of its forms does
  if (form === undefined) return Object.values(e).some(meets);
  return meets(e[String(form)]) && (p.alt !== 'broadnarrow' || meets(e.spear));
}

/** A layer with a pinned height that was not chosen put back on auto (the planner then picks among the chosen). */
export function releaseHeight<R extends RoundSpec>(rs: R, only: readonly Height[] | undefined): R {
  const h = rs.params?.st;
  if (!only || typeof h !== 'string' || only.includes(h as Height)) return rs;
  const { st: _st, ...params } = rs.params!;
  const { params: _p, ...rest } = rs;
  return (Object.keys(params).length ? { ...rest, params } : rest) as R;
}

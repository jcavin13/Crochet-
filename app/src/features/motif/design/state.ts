// Design-tab state (persisted with usePersistentState under `motif:design`), its migration, the
// layer-stack edits (pure; tested) and how a target result is baked back into layers.
import { DEFAULT_PALETTE, LAYERS, MOTIF_PRESETS, SIDES_OF, type DesignResult, type MotifLayer, type MotifShapeKind, type MotifSpec } from '@/core/motif';

export const STATE_KEY = 'motif:design';

export interface MotifUiState {
  v: 1;
  spec: MotifSpec;
  paramsId: string;
  presetId?: string;
  /** id of the saved motif being edited (saving replaces it) */
  editingId?: string;
  seed: number;
  view: 'art' | 'chart';
  /** read-out of the last size / edge solve */
  targetNote?: string;
  /** opened from the Layout tab (to edit or re-solve a motif there): offer "Back to layout" */
  returnTo?: { tab: 'layout'; project: string };
}

const classic = MOTIF_PRESETS[0];
export const initialState: MotifUiState = {
  v: 1, spec: classic.spec, paramsId: 'worsted-4_5.0mm', presetId: classic.id, seed: 2026, view: 'art',
};

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const SHAPES: MotifShapeKind[] = ['triangle', 'square', 'pentagon', 'hexagon', 'octagon', 'circle'];

/** A spec read from storage or a saved motif, checked field by field (unknown layers dropped). */
export function cleanSpec(x: unknown): MotifSpec | null {
  if (!isObj(x) || x.v !== 1 || !SHAPES.includes(x.shape as MotifShapeKind) || !Array.isArray(x.layers)) return null;
  const layers = (x.layers as unknown[]).filter((l): l is MotifLayer => isObj(l) && typeof l.kind === 'string' && l.kind in LAYERS)
    .map((l) => ({ kind: l.kind, ...(isObj(l.params) ? { params: l.params as MotifLayer['params'] } : {}), ...(typeof l.color === 'string' ? { color: l.color } : {}), ...(l.locked ? { locked: true } : {}) }));
  const palette = Array.isArray(x.palette) ? (x.palette as unknown[]).filter((c): c is { key: string; name: string; hex: string } => isObj(c) && typeof c.key === 'string' && typeof c.hex === 'string' && typeof c.name === 'string') : undefined;
  return {
    v: 1, shape: x.shape as MotifShapeKind, layers,
    ...(typeof x.repeats === 'number' ? { repeats: x.repeats } : {}),
    ...(palette?.length ? { palette } : {}),
    ...(isObj(x.colorPlan) && typeof x.colorPlan.kind === 'string' ? { colorPlan: x.colorPlan as unknown as MotifSpec['colorPlan'] } : {}),
    ...(typeof x.title === 'string' ? { title: x.title } : {}),
    ...(x.terms === 'UK' ? { terms: 'UK' as const } : {}),
    ...(typeof x.lacy === 'number' ? { lacy: x.lacy } : {}),
    ...(typeof x.seed === 'number' ? { seed: x.seed } : {}),
    // the generator version (core/motif/spec.ts): a design made with generator 2 or 3 stays one after a reload
    ...(x.gen === 2 || x.gen === 3 ? { gen: x.gen } : {}),
  };
}

/** Bring any saved value up to the current version; a damaged save falls back to the initial state. */
export function migrateState(saved: unknown): MotifUiState {
  if (!isObj(saved) || saved.v !== 1) return initialState;
  const spec = cleanSpec(saved.spec);
  if (!spec) return initialState;
  return {
    v: 1, spec,
    paramsId: typeof saved.paramsId === 'string' ? saved.paramsId : initialState.paramsId,
    presetId: typeof saved.presetId === 'string' ? saved.presetId : undefined,
    editingId: typeof saved.editingId === 'string' ? saved.editingId : undefined,
    seed: typeof saved.seed === 'number' && Number.isFinite(saved.seed) ? saved.seed : initialState.seed,
    view: saved.view === 'chart' ? 'chart' : 'art',
    targetNote: typeof saved.targetNote === 'string' ? saved.targetNote : undefined,
    returnTo: isObj(saved.returnTo) && saved.returnTo.tab === 'layout' && typeof saved.returnTo.project === 'string' ? { tab: 'layout', project: saved.returnTo.project } : undefined,
  };
}

/* ------------------------------------------------------------------ layer edits (pure) */

export const insertLayer = (ls: MotifLayer[], at: number, add: MotifLayer[]) => [...ls.slice(0, at), ...add, ...ls.slice(at)];
export const removeLayer = (ls: MotifLayer[], i: number) => ls.filter((_l, j) => j !== i);
export const duplicateLayer = (ls: MotifLayer[], i: number) => insertLayer(ls, i + 1, [{ ...ls[i], locked: undefined }]);
export function moveLayer(ls: MotifLayer[], i: number, d: -1 | 1): MotifLayer[] {
  const j = i + d;
  if (j < 0 || j >= ls.length) return ls;
  const out = ls.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
/** Lock: freeze the numbers the solver chose (so later edits leave the round alone). */
export const lockLayer = (ls: MotifLayer[], i: number, chosen: Record<string, number | string>) => ls.map((l, j) => (j === i ? { ...l, params: { ...chosen }, locked: true } : l));
export const unlockLayer = (ls: MotifLayer[], i: number) => ls.map((l, j) => (j === i ? { ...l, locked: undefined } : l));
export const setLayerParam = (ls: MotifLayer[], i: number, key: string, v: number | string | undefined) => ls.map((l, j) => {
  if (j !== i) return l;
  const p = { ...(l.params ?? {}) };
  if (v === undefined) delete p[key]; else p[key] = v;
  return { ...l, params: p };
});
export const setLayerColor = (ls: MotifLayer[], i: number, color: string | undefined) => ls.map((l, j) => (j === i ? { ...l, color } : l));

/** A shape change keeps the layers that fit the new shape and swaps the start or shaping when needed. */
export function changeShape(spec: MotifSpec, shape: MotifShapeKind): MotifSpec {
  const n = SIDES_OF[shape];
  const layers = spec.layers.filter((l) => (n ? LAYERS[l.kind].polygon && (!LAYERS[l.kind].sides || LAYERS[l.kind].sides!.includes(n)) : LAYERS[l.kind].circle));
  const repeats = n ? (spec.repeats && spec.repeats % n === 0 ? spec.repeats : n * Math.max(1, Math.round((spec.repeats ?? 12) / n))) : spec.repeats ?? 12;
  const fallback: MotifLayer[] = n ? [{ kind: 'solid-start' }, { kind: 'solid' }, { kind: 'solid' }, { kind: 'edge' }] : [{ kind: 'ring' }, { kind: 'band' }, { kind: 'band' }, { kind: 'edge' }];
  return { ...spec, shape, repeats: Math.min(24, repeats), layers: layers.length >= 2 ? layers : fallback, target: undefined, title: undefined };
}

/**
 * A solved target written back into the layers: rounds the solver added become layers, rounds it
 * left out disappear, and the edge round's numbers are pinned (so the stitch count stays exact while
 * the user keeps editing).
 */
export function bakeTarget(spec: MotifSpec, d: DesignResult): MotifSpec {
  const plan = d.extras.plan;
  const out: MotifLayer[] = [];
  const keepAuto = /size|reach/;
  plan.rounds.forEach((r, i) => {
    const isLast = i === plan.rounds.length - 1;
    const src = r.source >= 0 && !r.auto ? spec.layers[r.source] : undefined;
    if (src) out.push(isLast ? { ...src, params: { ...r.params } } : src);
    else if (r.auto && keepAuto.test(r.autoReason ?? '')) out.push({ kind: r.kind, ...(isLast ? { params: { ...r.params } } : {}) });
  });
  return { ...spec, layers: out, target: undefined };
}

export const defaultPalette = DEFAULT_PALETTE;

// Edging designer UI state: the working spec (persisted), how it was made, the yarn and hook.
import { EDGING_PRESETS, BODY_ORDER, EDGE_ORDER, randomEdging, type EdgingSpec, type Layer, type LayerKind } from '@/core/edging';
import { paramSetById, paramsFile } from '@/core/params';

export type Mode = 'build' | 'random' | 'presets';
export interface EdgingUiState {
  v: 1;
  mode: Mode;
  spec: EdgingSpec;
  presetId?: string;
  seed: number;
  paramsId: string;
}

export const STATE_KEY = 'edging:state';
export const initialState: EdgingUiState = {
  v: 1, mode: 'presets', spec: EDGING_PRESETS[0].spec, presetId: EDGING_PRESETS[0].id, seed: 1, paramsId: 'thread-10_1.5mm',
};

const KINDS = new Set<LayerKind>([...BODY_ORDER, ...EDGE_ORDER]);
const okLayer = (l: unknown): l is Layer => !!l && typeof l === 'object' && KINDS.has((l as Layer).kind);

/** Whatever was stored, a usable state (unknown layers dropped, bad values replaced). */
export function migrateState(raw: unknown): EdgingUiState {
  if (!raw || typeof raw !== 'object') return initialState;
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<EdgingUiState>;
  const s = r.spec as Partial<EdgingSpec> | undefined;
  const base = initialState.spec;
  const spec: EdgingSpec = s && typeof s === 'object' ? {
    v: 1,
    kind: s.kind === 'insertion' ? 'insertion' : 'edging',
    heading: s.heading === 'dc' || s.heading === 'mesh' ? s.heading : 'sc',
    body: Array.isArray(s.body) ? s.body.filter(okLayer).filter((l) => BODY_ORDER.includes(l.kind)).slice(0, 8) : base.body,
    ...(okLayer(s.edge) && (EDGE_ORDER as LayerKind[]).includes(s.edge.kind) ? { edge: s.edge } : {}),
    length: s.length && typeof s.length === 'object' && ['repeats', 'cm', 'square'].includes((s.length as { mode: string }).mode) ? s.length : base.length,
    ...(s.terms === 'UK' ? { terms: 'UK' as const } : {}),
    ...(typeof s.title === 'string' && s.title ? { title: s.title } : {}),
    ...(s.mirror === false ? { mirror: false } : {}),
    ...(typeof s.seed === 'number' ? { seed: s.seed } : {}),
  } : base;
  return {
    v: 1,
    mode: r.mode === 'build' || r.mode === 'random' ? r.mode : 'presets',
    spec,
    ...(typeof r.presetId === 'string' ? { presetId: r.presetId } : {}),
    seed: typeof r.seed === 'number' && Number.isFinite(r.seed) ? Math.max(0, Math.floor(r.seed)) : 1,
    paramsId: typeof r.paramsId === 'string' && paramSetById(r.paramsId) ? r.paramsId : 'thread-10_1.5mm',
  };
}

export const paramsOf = (id: string) => paramSetById(id) ?? paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];

/** A surprise design for a seed, keeping the user's length, terms and title. */
export function surprise(state: EdgingUiState, seed: number): EdgingUiState {
  const spec = randomEdging(seed);
  return { ...state, mode: 'random', seed, presetId: undefined, spec: { ...spec, ...(state.spec.terms ? { terms: state.spec.terms } : {}) } };
}

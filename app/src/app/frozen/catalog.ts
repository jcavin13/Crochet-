// The curated presets the designers offer, each as the exact generator call its page makes when the
// preset is picked on a fresh page (default yarn, terms and settings). `npm run presets:freeze`
// writes each one's text to data/presets/<designer>/<id>.cro; the pages then open a preset from
// that frozen text (seed contract, decision 65, guarantee 2); the tripwire (tripwire.ts) checks that
// each snapshot is still the recorded text and compiles to the recorded stitches, and that the page
// still asks for the key it was frozen under. Every call is built with the page's own pick function,
// so page and catalogue agree.
import { PRESETS } from '@/core/generate';
import { DOILY_RECIPES, MANDALA_RECIPES } from '@/core/generate/mandala/recipes';
import { OFFERED_DOILY_RECIPES, OFFERED_MANDALA_RECIPES } from '@/core/generate/mandala/recipes4';
import { ROUND_RECIPES } from '@/core/generate/mandala/recipes5';
import { OVAL_PRESETS } from '@/core/generate/oval';
import { CATALOGUE3_PRESETS } from '@/core/generate/vintage/catalogue3-presets';
import { MANDALA_PRESETS } from '@/core/generate/mandala';
import { SNOWFLAKE_BRANCH_PRESETS, SNOWFLAKE_PRESETS } from '@/core/generate/snowflake';
import { ALL_EDGING_PRESETS } from '@/core/edging';
import { MOTIF_PRESETS } from '@/core/motif';
import { PRESETS as SHAPE_PRESETS } from '@/core/amigurumi';
import { paramSetById, paramsFile } from '@/core/params';
import { afterPick, doilyCall, initialState, initialSnow, ovalPick, presetPick, type DesignerState } from '@/features/designer/state';
import { initialMandala, layersSpec, mandalaParams, mandalaPresetPick, type MandalaState } from '@/features/designer/mandala/state';
import { snowParams } from '@/features/designer/snowflake/params';
import { initialState as edgingInitial, paramsOf as edgingParams } from '@/features/edging/state';
import { initialState as motifInitial } from '@/features/motif/design/state';
import { INITIAL as SHAPE_INITIAL, fromPreset, revolveOptionsOf, shapeCall, shapeGauge, shapeTitle, type ShapeState } from '@/features/amigurumi/shapeState';
import { DEMOS } from '@/features/blanket/demos';
import { BALL_STYLES } from '@/core/ball/styles';
import { ballCall } from '@/features/balls/call';
import type { GeneratorCall } from './key';
import { AFTER_PINS } from './after';

export type Designer = 'doily' | 'mandala' | 'snowflake' | 'edging' | 'motif' | 'amigurumi' | 'blanket' | 'ball';
export const DESIGNERS: Designer[] = ['doily', 'mandala', 'snowflake', 'edging', 'motif', 'amigurumi', 'blanket', 'ball'];
/**
 * Designers whose presets are ready but may not be frozen yet: a frozen text is for ever, so the first freeze is done on purpose, by
 * name (`npm run presets:freeze -- --only ball`). As soon as one of a designer's presets is frozen this no longer matters, and every
 * check applies to it as to the others.
 */
export const AWAITING: readonly Designer[] = ['ball'];
/** Nothing of this designer is frozen yet, on purpose. */
export const waiting = (d: Designer, frozen: readonly { designer: string }[]): boolean => AWAITING.includes(d) && !frozen.some((p) => p.designer === d);

export interface CatalogEntry {
  designer: Designer;
  /** the preset's id in its designer (vintage reconstructions: `after:<slug>`) */
  id: string;
  label: string;
  /** the file stem under data/presets/<designer>/ */
  file: string;
  call: GeneratorCall;
}

const fileOf = (id: string) => id.replace(/[^a-z0-9-]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase();

/** The doily page's generator call for a preset picked on a fresh page. */
export function doilyPresetCall(patch: Partial<DesignerState>): GeneratorCall {
  const { spec: _s, params: _p, ...call } = doilyCall({ ...initialState, mode: 'presets', ...patch });
  return call;
}

function doily(): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  const add = (id: string, label: string, patch: Partial<DesignerState>) => {
    out.push({ designer: 'doily', id, label, file: fileOf(id), call: doilyPresetCall(patch) });
  };
  for (const p of PRESETS) add(p.id, p.label, presetPick(p, 'classic', initialState));
  for (const p of [...DOILY_RECIPES, ...OFFERED_DOILY_RECIPES, ...CATALOGUE3_PRESETS, ...ROUND_RECIPES]) add(p.id, p.label, presetPick(p, 'recipe', initialState));
  for (const p of OVAL_PRESETS) add(p.id, p.label, ovalPick(p));
  // the vintage reconstructions offered under "After vintage pieces" (vintage.tsx), from their pins
  // (after.ts), never from the live catalogue: regenerating it cannot move a frozen preset's key
  for (const p of AFTER_PINS) add(p.id, p.label, afterPick(p.id, p.recon));
  return out;
}

function mandala(): CatalogEntry[] {
  return [...MANDALA_PRESETS, ...MANDALA_RECIPES, ...OFFERED_MANDALA_RECIPES].map((p) => {
    const state: MandalaState = { ...initialMandala, mode: 'presets', ...mandalaPresetPick(p) };
    const spec = layersSpec(state);
    return { designer: 'mandala', id: p.id, label: p.label, file: fileOf(p.id), call: { generator: 'mandala', input: { spec, params: mandalaParams(state) } } };
  });
}

function snowflake(): CatalogEntry[] {
  return [...SNOWFLAKE_PRESETS, ...SNOWFLAKE_BRANCH_PRESETS].map((p) => ({
    designer: 'snowflake', id: p.id, label: p.label, file: fileOf(p.id),
    call: { generator: 'snowflake', input: { spec: p.spec, params: snowParams(initialSnow.paramsId) } },
  }));
}

function edging(): CatalogEntry[] {
  return ALL_EDGING_PRESETS.map((p) => ({
    designer: 'edging', id: p.id, label: p.label, file: fileOf(p.id),
    call: { generator: 'edging', input: { spec: p.spec, params: edgingParams(edgingInitial.paramsId) } },
  }));
}

function motif(): CatalogEntry[] {
  const params = paramSetById(motifInitial.paramsId) ?? paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
  return MOTIF_PRESETS.map((p) => ({ designer: 'motif', id: p.id, label: p.label, file: fileOf(p.id), call: { generator: 'motif', input: { spec: p.spec, params } } }));
}

function amigurumi(): CatalogEntry[] {
  // the app's stitch sizes on a fresh install ("auto", no pattern open): the default set
  const appParams = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
  return SHAPE_PRESETS.map((p) => {
    const st: ShapeState = { ...SHAPE_INITIAL, ...fromPreset(p.id), loops: undefined };
    const params = shapeGauge(st, appParams).gauge.params;
    return { designer: 'amigurumi', id: p.id, label: p.label, file: fileOf(p.id), call: shapeCall(revolveOptionsOf(st, params, shapeTitle(st, st.points))) };
  });
}

function blanket(): CatalogEntry[] {
  return DEMOS.map((d) => ({ designer: 'blanket', id: d.id, label: d.name, file: fileOf(d.id), call: { generator: 'blanket', input: { spec: d.spec } } }));
}

function ball(): CatalogEntry[] {
  return BALL_STYLES.map((s) => ({ designer: 'ball', id: s.id, label: s.label, file: fileOf(s.id), call: ballCall(s.design) }));
}

const BUILD: Record<Designer, () => CatalogEntry[]> = { doily, mandala, snowflake, edging, motif, amigurumi, blanket, ball };

/** Every curated preset, designer by designer (or one designer's). */
export function presetCatalog(only?: Designer): CatalogEntry[] {
  return (only ? [only] : DESIGNERS).flatMap((d) => BUILD[d]());
}

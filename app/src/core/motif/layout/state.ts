/**
 * Persisted planner state (versioned) — several saved projects, a checklist of made motifs per
 * project — plus undo/redo history and spec migration. Pure.
 */
import type { MotifColor, MotifDesign } from '../types';
import { BORDER_BY_KIND } from './border';
import { JOIN_BY_ID } from './join';
import { DEFAULT_SPEC, type LayoutSpec, type PlacementRule } from './spec';
import { TILING_BY_ID } from './tilings';

export interface LayoutProject {
  id: string;
  name: string;
  spec: LayoutSpec;
  /** made so far, per count-row id */
  ticks: Record<string, number>;
  updated: number;
  /**
   * Copies of the user's saved motifs this project uses (without the compiled pattern), so the
   * project still opens if one is deleted from "my motifs". Keyed by design id.
   */
  designs?: Record<string, MotifDesign>;
  /**
   * The project's pattern text as the planner last wrote it (seed contract, decision 65): `key`
   * fingerprints what the text was made from. Reopening the same project shows this text, even
   * if a later planner would write it differently. Added on first open of an older project.
   */
  frozen?: FrozenProjectText;
}

export interface FrozenProjectText { text: string; key: string; at: number }

/** Keep `text` as the project's frozen text, unless the project already holds one for this key. */
export function freezeProjectText(p: LayoutProject, key: string, text: string, now = Date.now()): LayoutProject {
  if (p.frozen && p.frozen.key === key) return p;
  return { ...p, frozen: { text, key, at: now } };
}

/** The text to show for a project whose current inputs fingerprint to `key`: the frozen one when it
 *  was made from these same inputs, else the freshly written `live` text. */
export function keptProjectText(p: LayoutProject, key: string, live: string): { text: string; differs: boolean } {
  if (p.frozen && p.frozen.key === key) return { text: p.frozen.text, differs: p.frozen.text !== live };
  return { text: live, differs: false };
}

export interface PlannerState {
  v: 1;
  projects: LayoutProject[];
  current: string;
  /** open step (accordion) */
  step: number;
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const RULES: PlacementRule[] = ['no-adjacent', 'random', 'checkerboard', 'diagonal', 'rings', 'rows', 'columns', 'gradient-lr', 'gradient-centre', 'mirror'];

/** Any saved value → a valid spec (never throws). */
export function migrateSpec(x: unknown): LayoutSpec {
  if (!isObj(x) || x.v !== 1) return DEFAULT_SPEC;
  const d = DEFAULT_SPEC;
  const s = x as Partial<LayoutSpec>;
  const palette = Array.isArray(s.palette) && s.palette.length && s.palette.every((c) => isObj(c) && typeof c.key === 'string' && typeof c.hex === 'string') ? (s.palette as MotifColor[]) : d.palette;
  const r = s.region as LayoutSpec['region'] | undefined;
  const region: LayoutSpec['region'] = isObj(r) && (r.kind === 'rect' ? num(r.cols, 0) > 0 && num(r.rows, 0) > 0 : r.kind === 'size' ? num(r.widthCm, 0) > 0 && num(r.heightCm, 0) > 0 : (r.kind === 'hex' || r.kind === 'diamond') && num(r.n, 0) > 0) ? r : d.region;
  const kinds: LayoutSpec['kinds'] = {};
  if (isObj(s.kinds)) {
    for (const [k, a] of Object.entries(s.kinds)) {
      if (!isObj(a) || !Array.isArray(a.designs)) continue;
      kinds[k] = {
        designs: a.designs.filter((u) => isObj(u) && typeof u.id === 'string').map((u) => ({ id: u.id, weight: num(u.weight, 1), colorways: Array.isArray(u.colorways) ? u.colorways.filter((c) => isObj(c) && typeof c.id === 'string' && isObj(c.map)) : [] })),
        blocks: typeof a.blocks === 'string' ? (a.blocks as LayoutSpec['kinds'][string]['blocks']) : 'checkerboard',
        medallion: typeof a.medallion === 'number' ? a.medallion : undefined,
      };
    }
  }
  const pl: Record<string, unknown> = isObj(s.placement) ? s.placement : {};
  const join = isObj(s.join) && typeof s.join.method === 'string' && JOIN_BY_ID[s.join.method as keyof typeof JOIN_BY_ID] ? s.join : d.join;
  const border = isObj(s.border) && Array.isArray(s.border.rounds) ? { enabled: !!s.border.enabled, rounds: s.border.rounds.filter((b) => isObj(b) && BORDER_BY_KIND[b.kind as keyof typeof BORDER_BY_KIND] && typeof b.color === 'string') } : d.border;
  return {
    v: 1, name: typeof s.name === 'string' ? s.name : d.name, template: typeof s.template === 'string' ? s.template : undefined,
    tiling: typeof s.tiling === 'string' && TILING_BY_ID[s.tiling] ? s.tiling : d.tiling,
    region, options: isObj(s.options) ? s.options : {}, mask: Array.isArray(s.mask) ? s.mask.filter((k): k is string => typeof k === 'string') : [],
    palette, kinds: Object.keys(kinds).length ? kinds : d.kinds,
    placement: { rule: RULES.includes(pl.rule as PlacementRule) ? (pl.rule as PlacementRule) : d.placement.rule, seed: num(pl.seed, d.placement.seed), dither: pl.dither !== false },
    paint: isObj(s.paint) ? (s.paint as LayoutSpec['paint']) : {},
    join: { method: join.method, color: typeof join.color === 'string' ? join.color : d.join.color, ...((join as { easing?: unknown }).easing === true ? { easing: true } : {}) },
    border, pace: Math.max(1, num(s.pace, d.pace)), copies: Math.max(1, Math.round(num(s.copies, 1))), units: s.units === 'in' ? 'in' : 'cm',
  };
}

export const newProject = (spec: LayoutSpec = DEFAULT_SPEC, id = `lp-${Date.now().toString(36)}`): LayoutProject => ({ id, name: spec.name, spec, ticks: {}, updated: 0 });

export const initialPlanner: PlannerState = { v: 1, projects: [newProject(DEFAULT_SPEC, 'lp-default')], current: 'lp-default', step: 0 };

export function migratePlanner(x: unknown): PlannerState {
  if (!isObj(x) || x.v !== 1 || !Array.isArray(x.projects)) return initialPlanner;
  const projects: LayoutProject[] = x.projects.filter(isObj).filter((p) => typeof p.id === 'string').map((p) => ({
    id: p.id as string, name: typeof p.name === 'string' ? p.name : 'Project', spec: migrateSpec(p.spec),
    ticks: isObj(p.ticks) ? Object.fromEntries(Object.entries(p.ticks).filter(([, v]) => typeof v === 'number')) as Record<string, number> : {},
    updated: num(p.updated, 0),
    ...(isObj(p.designs) ? { designs: Object.fromEntries(Object.entries(p.designs).filter(([, d]) => isObj(d) && typeof d.shape === 'string' && isObj(d.edge) && Array.isArray(d.bands))) as Record<string, MotifDesign> } : {}),
    ...(isObj(p.frozen) && typeof p.frozen.text === 'string' && typeof p.frozen.key === 'string' ? { frozen: { text: p.frozen.text, key: p.frozen.key, at: num(p.frozen.at, 0) } } : {}),
  }));
  if (!projects.length) return initialPlanner;
  const current = typeof x.current === 'string' && projects.some((p) => p.id === x.current) ? x.current : projects[0].id;
  return { v: 1, projects, current, step: num(x.step, 0) };
}

/* ------------------------------------------------------------------ history */

export interface History<T> { past: T[]; present: T; future: T[] }
export const HISTORY_LIMIT = 80;
export const historyOf = <T>(present: T): History<T> => ({ past: [], present, future: [] });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export function record<T>(h: History<T>, next: T): History<T> {
  if (same(h.present, next)) return h;
  const past = [...h.past, h.present];
  return { past: past.length > HISTORY_LIMIT ? past.slice(past.length - HISTORY_LIMIT) : past, present: next, future: [] };
}
export function undo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}
export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}
/** Bring the history in line with a present that changed outside it (e.g. loaded). */
export function sync<T>(h: History<T>, present: T): History<T> {
  return same(h.present, present) ? h : record(h, present);
}

// The colours of the settings on the stitches that are shown: a colour is seen on the piece at once, while the pattern is still being written.
import { roundColorsOf, type MandalaColor } from '@/core/generate/mandala';
import { surpriseKey, type MandalaMade } from '../make';
import type { MandalaState } from './state';

/** What the stitches depend on: everything but colours, name and the rest of the page. */
export const stitchKey = (s: MandalaState): string => (s.mode === 'random' ? `random ${surpriseKey({ ...s, terms: 'US' })}`
  : JSON.stringify([s.symmetry, s.rounds.map(({ color: _c, locked: _l, ...r }) => r), s.paramsId, s.target, s.mirror, s.engine]));

export interface Coloured { /** the colour of every round, centre first, by its letter */ keys: string[]; hexes: string[]; palette: MandalaColor[] }
const dressed = (keys: string[], palette: MandalaColor[]): Coloured => ({ keys, palette, hexes: keys.map((k) => palette.find((c) => c.key === k)?.hex ?? '#999999') });

/** The rounds of `made` in the colours of `state`; in their own while `state` asks for other stitches. */
export function colouredNow(state: MandalaState, made: MandalaMade): Coloured {
  const { spec, result } = made, own = dressed(result.colors, spec.palette);
  if (stitchKey(state) !== stitchKey(made.state)) return own;
  const random = state.mode === 'random';
  // (in one colour a draw sets an accent of its own on one round, which only the draw knows)
  if (random && state.colorPlan.kind !== spec.colorPlan.kind && (state.colorPlan.kind === 'single' || spec.colorPlan.kind === 'single')) return own;
  return dressed(roundColorsOf(state.colorPlan, result.rounds.map((r) => r.source), random ? spec.rounds : state.rounds, state.palette), state.palette);
}

/** Rounds of one colour that follow one another: [{ key: 'A', from: 1, to: 2 }, …]. */
export function runsOf(keys: readonly string[]): { key: string; from: number; to: number }[] {
  const out: { key: string; from: number; to: number }[] = [];
  keys.forEach((key, i) => { const last = out[out.length - 1]; if (last?.key === key) last.to = i + 1; else out.push({ key, from: i + 1, to: i + 1 }); });
  return out;
}
const span = (r: { from: number; to: number }) => (r.from === r.to ? String(r.from) : `${r.from}-${r.to}`);
/** Where a colour is used: "1-2, 13". */
export const roundsIn = (keys: readonly string[], key: string): string => runsOf(keys).filter((r) => r.key === key).map(span).join(', ');
/** Every round with its colour, in words: "Rounds 1-2 Sand (A), 3-4 Terracotta (B)". */
export const byRound = (keys: readonly string[], palette: readonly MandalaColor[]): string =>
  `Rounds ${runsOf(keys).map((r) => `${span(r)} ${palette.find((c) => c.key === r.key)?.name ?? ''} (${r.key})`).join(', ')}`;

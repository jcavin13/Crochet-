/**
 * Types of the mandala mode. A mandala is a doily (same engine: n-fold rounds solved flat) with a
 * different surface — dense, textured rounds — and a colour per round, so a MandalaSpec is a
 * DoilySpec plus a palette, a colour plan and optional per-round colours.
 */
import type { DoilySpec, GenerateResult, RoundSpec } from '../types';

export interface MandalaColor {
  /** Palette key written in the pattern: 'A', 'B', … */
  key: string;
  name: string;
  /** #rrggbb */
  hex: string;
}

export type ColorPlanKind = 'cycle' | 'bands' | 'gradient' | 'mirror' | 'random' | 'single';

export interface MandalaColorPlan {
  kind: ColorPlanKind;
  /** 'bands': rounds per colour band (2 or 3). */
  band?: number;
  /** 'random': the seed (no two adjacent rounds alike). */
  seed?: number;
  /** 'cycle' / 'bands' / 'mirror': start this many colours into the palette. */
  offset?: number;
}

export interface MandalaRound extends RoundSpec {
  /** A colour tapped by hand for this layer (a palette key); wins over the colour plan. */
  color?: string;
}

export interface MandalaSpec extends Omit<DoilySpec, 'rounds' | 'mode'> {
  /** (DoilySpec.mirror: false = rotation only by design; absent on designs made before the zone grammar.) */
  rounds: MandalaRound[];
  palette: MandalaColor[];
  colorPlan: MandalaColorPlan;
}

export interface ColorYarn extends MandalaColor {
  meters: number;
  grams: number;
  /** Rounds worked in this colour (1-based round numbers). */
  rounds: number[];
}

export interface MandalaResult extends GenerateResult {
  /** Colour key of every generated round (index = round − 1). */
  colors: string[];
  /** The palette entries the pattern uses, in palette order. */
  used: MandalaColor[];
  /** Net yarn per colour from core/yarn (the graph's colour changes), largest first. */
  byColor: ColorYarn[];
  /** analyzeSymmetry of the compiled graph. */
  symmetry?: { order: number; group: string; intended?: string; status?: string };
  /** Rounds that lie flat only thanks to chain slack ("flat (loose loops)"). */
  looseLoops: number;
}

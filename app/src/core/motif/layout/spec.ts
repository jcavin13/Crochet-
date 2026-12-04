/**
 * The layout spec: everything the user chooses (persisted, versioned). Plain JSON.
 */
import type { MotifColor } from '../types';
import type { Region, TilingId, TilingOptions } from './tilings';

/** A colourway in project terms: each design colour key → a project palette key. */
export interface ProjectColorway { id: string; name: string; map: Record<string, string> }

export interface DesignUse {
  /** MotifDesign id */
  id: string;
  /** weight for random block assignment */
  weight: number;
  /** empty: the design's own colours */
  colorways: ProjectColorway[];
}

/** How several designs share one slot kind. */
export type BlockRule = 'checkerboard' | 'alternate' | 'rows' | 'columns' | 'medallion' | 'random';

export interface KindAssign {
  designs: DesignUse[];
  blocks: BlockRule;
  /** medallion: rings (from the centre) that get the first design */
  medallion?: number;
}

export type PlacementRule = 'no-adjacent' | 'random' | 'checkerboard' | 'diagonal' | 'rings' | 'rows' | 'columns' | 'gradient-lr' | 'gradient-centre' | 'mirror';

export type JoinMethodId = 'whip-blo' | 'whip-both' | 'mattress' | 'slst' | 'sc-ridge' | 'braid' | 'jayg' | 'cord' | 'none';

export type BorderRoundKind = 'sc' | 'hdc' | 'dc' | 'shell' | 'picot';

export interface LayoutSpec {
  v: 1;
  name: string;
  /** project template it started from (display only) */
  template?: string;
  tiling: TilingId;
  region: Region;
  options: TilingOptions;
  /** slot keys switched off (shaped throws) */
  mask: string[];
  /** project palette (keys A, B, …) */
  palette: MotifColor[];
  /** design(s) per slot kind (part kinds take their base kind's) */
  kinds: Record<string, KindAssign>;
  placement: { rule: PlacementRule; seed: number; dither?: boolean };
  /** manual paint per slot key */
  paint: Record<string, { design?: string; colorway?: string }>;
  /** easing: ease up to 10 % difference in while joining (an explicit, labelled choice; compiled as `, easing`) */
  join: { method: JoinMethodId; color: string; easing?: boolean };
  border: { enabled: boolean; rounds: { kind: BorderRoundKind; color: string }[] };
  /** stitches per minute, for the time estimate */
  pace: number;
  /** identical panels (a cushion: front and back) */
  copies: number;
  units: 'cm' | 'in';
}

export const DEFAULT_PALETTE: MotifColor[] = [
  { key: 'A', name: 'Mustard', hex: '#e0b448' },
  { key: 'B', name: 'Coral', hex: '#e07a5f' },
  { key: 'C', name: 'Teal', hex: '#3d8f8a' },
  { key: 'D', name: 'Blush', hex: '#f2c6c2' },
  { key: 'E', name: 'Cream', hex: '#f4efe4' },
  { key: 'F', name: 'Navy', hex: '#2b3a55' },
];

export const DEFAULT_SPEC: LayoutSpec = {
  v: 1, name: 'Granny-square throw', tiling: 'square-grid', region: { kind: 'rect', cols: 8, rows: 10 }, options: {}, mask: [],
  palette: DEFAULT_PALETTE,
  kinds: { A: { designs: [{ id: 'sample:granny', weight: 1, colorways: [] }], blocks: 'checkerboard' } },
  placement: { rule: 'no-adjacent', seed: 7, dither: true },
  paint: {},
  join: { method: 'sc-ridge', color: 'E' },
  border: { enabled: true, rounds: [{ kind: 'sc', color: 'E' }, { kind: 'dc', color: 'C' }, { kind: 'sc', color: 'E' }] },
  pace: 20, copies: 1, units: 'cm',
};

// The shape of data/presets/manifest.json (written by app/scripts/presets-freeze.ts).
import type { GeneratorName } from './key';

export const MANIFEST_VERSION = 1;

export interface FrozenEntry {
  /** the designer that offers the preset */
  designer: string;
  /** the preset's id in that designer */
  id: string;
  label: string;
  /** path under data/presets/, e.g. "doily/classic.cro" */
  file: string;
  generator: GeneratorName;
  /** presetKey() of the exact generator input the page asks for when the preset is picked */
  key: string;
  /** first 16 hex digits of the SHA-256 of the text */
  sha256: string;
  chars: number;
  /** the day it was frozen (absent: 2026-12-08, the first freeze); the date column of its data/MANIFEST.csv row */
  date?: string;
}

export interface FrozenManifest { version: number; about: string; presets: FrozenEntry[] }

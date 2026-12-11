// The "After vintage pieces" presets, pinned (seed contract, decision 65; generators_v7_plan.md,
// "G12: catalogue"). Each pin is one reconstruction of a vintage piece as the doily designer builds
// it: the spec the page hands the generator, and the summary of how close it came. The presets are
// built from these pins, never from the live catalogue (core/mine/catalogue.json), so regenerating
// the catalogue cannot change a frozen preset's key: `npm run mine:corpus` may rebuild a piece
// differently, and the new rebuild is offered only once it is pinned under a NEW id
// (`after:<slug>@2`, …) by `npm run after:pins` and frozen by `npm run presets:freeze`.
//
// after-pins.json is append-only: an existing pin is never edited, reordered or removed
// (after-pins.test.ts holds the pins as of each append).
import type { DoilySpec } from '@/core/generate';
import pinsJson from './after-pins.json';
import { stableStringify } from './key';

export interface PinnedRecon {
  spec: DoilySpec;
  /** rounds made exactly as written, with the same technique, in all; rounds the designer added */
  exact: number;
  technique: number;
  total: number;
  added: number;
}

export interface AfterPin {
  /** the preset id: `after:<slug>` for a piece's first reconstruction, `after:<slug>@<n>` after */
  id: string;
  /** the corpus slug of the vintage piece */
  slug: string;
  label: string;
  /**
   * The vintage sampler version ("more like this", DesignerState.random.vintageVersion) from which
   * this pin is the piece's base: a version reads the newest pin of the piece with `like` ≤ it.
   */
  like: number;
  recon: PinnedRecon;
}

export interface AfterPinsFile { about: string; pins: AfterPin[] }

export const AFTER_PINS: AfterPin[] = (pinsJson as unknown as AfterPinsFile).pins;
const byId = new Map(AFTER_PINS.map((p) => [p.id, p]));

/** The pin of a preset id ("after:<slug>" or "after:<slug>@2"). */
export const afterPin = (id: string): AfterPin | undefined => byId.get(id);

/** Every pin of a piece, oldest first. */
export const pinsOf = (slug: string): AfterPin[] => AFTER_PINS.filter((p) => p.slug === slug);

/** The newest pin of a piece: what "Open the reconstruction" opens. */
export const latestPin = (slug: string): AfterPin | undefined => pinsOf(slug).at(-1);

/**
 * The reconstruction "more like this" varies for a piece under a vintage sampler version: the
 * newest pin offered by that version (absent → 1, the version every older save was made with).
 * A piece first pinned after that version falls back to its oldest pin.
 */
export function likeBase(slug: string, version?: number): DoilySpec | undefined {
  const ps = pinsOf(slug);
  const v = version ?? 1;
  return (ps.filter((p) => p.like <= v).at(-1) ?? ps[0])?.recon.spec;
}

/** The pin is the catalogue's live reconstruction (the same spec), so its per-round notes apply. */
export const pinIsLive = (pin: AfterPin, live?: { spec: DoilySpec }): boolean =>
  !!live && stableStringify(live.spec) === stableStringify(pin.recon.spec);

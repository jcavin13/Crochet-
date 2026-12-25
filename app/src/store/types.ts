import type { Pattern } from '@/app/coreApi';

export type PatternOrigin = 'fixture' | 'corpus' | 'user' | 'designer';

export type PatternRecord = {
  id: string;
  title: string;
  /** Notation (.cro) source. */
  text: string;
  createdAt: number;
  updatedAt: number;
  origin: PatternOrigin;
  /**
   * A graph imported from `.crochet.json` without notation. Used as the pattern until the text
   * is edited (editing clears it).
   */
  graph?: Pattern;
  /** Built-in records (fixtures, corpus) are read-only; duplicate them to edit. */
  readOnly?: boolean;
  /** Built-ins: file name stem, e.g. "simple_doily". */
  slug?: string;
  /**
   * Saved from a designer: the generator and its exact input, kept beside the text so the design can
   * be regenerated on request ("Regenerate with the latest designer", which makes a new copy). The
   * text is the pattern; this is never used to reopen it (seed contract, decision 65).
   */
  design?: SavedDesign;
  /**
   * Pasted in (features/paste): the words it was read from and the answers given, kept beside the text
   * so that the reading can be looked at again. Never shared: a share link carries only `text`.
   */
  pasted?: PastedFrom;
};

export type PastedFrom = { text: string; answers: Record<string, string> };

export type SavedDesign = {
  /** core generator name (app/frozen/key.ts GeneratorName) */
  generator: string;
  /** its exact input, as the designer page passed it */
  input: unknown;
  /** when the text was generated, ms since epoch */
  madeAt: number;
  /** the frozen preset it was (data/presets/manifest.json), if any */
  preset?: { designer: string; id: string };
  /**
   * The page settings that drew it, for a "surprise me" design (doily or mandala page state: the
   * seed, the size, the symmetry…): "Regenerate with the latest designer" draws them again with
   * today's sampler (issues G9). Absent: the design's own layers are re-solved instead.
   */
  settings?: SavedSettings;
};

export type SavedSettings = { designer: 'doily' | 'mandala' | 'pixel'; state: unknown };

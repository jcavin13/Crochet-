/**
 * What the reader of pasted patterns gives back (docs/paste.md).
 *
 * `readPattern(raw)` turns a pattern as people write it into a text in the app's own notation
 * (spec/notation.md). It stands in front of the strict parser and never changes it: what it writes
 * has to pass `compilePattern` like any other text. What it was not sure of comes back as questions,
 * what it left out or did not understand comes back line by line.
 */
import type { Terms } from '../graph/types';

/** A place in the text as it was pasted: line from 1, columns from 0, end exclusive. */
export interface Place { line: number; start: number; end: number }

export type LineStatus =
  /** read into the pattern (`to`) */
  | 'read'
  /** nothing on the line */
  | 'blank'
  /** left out: materials, chat, an explanation; `why` says which */
  | 'left out'
  /** kept as a note in the pattern (stuffing, sewing, eyes); no stitches in it */
  | 'note'
  /** not understood: the words stay in the pattern as a comment, the stitches are missing */
  | 'not understood'
  /** understood on its own, but it waits for a round before it that was not */
  | 'waiting';

export interface LineReport {
  /** 1-based number of the line in the pasted text */
  line: number;
  text: string;
  status: LineStatus;
  /** the lines of the new text it became (1-based), if any */
  to: number[];
  why?: string;
  /** ids of the questions about this line */
  questions: string[];
}

export interface ReadingOption {
  id: string;
  /** the reading in plain words */
  label: string;
  /** what it leads to, when that is known ("makes 24 stitches") */
  detail?: string;
}

export type QuestionKind = 'terms' | 'size' | 'chain' | 'repeat' | 'each' | 'stitch' | 'rows' | 'start' | 'words';

export interface Question {
  id: string;
  kind: QuestionKind;
  at: Place;
  /** the words the question is about, as pasted */
  quote: string;
  ask: string;
  options: ReadingOption[];
  /** id of the option taken for now (for `rows`: the number as text) */
  taken: string;
  /** why that one was taken for now */
  why: string;
  /** a number can be typed instead of choosing */
  number?: { min: number; max: number; unit: string };
  /** the person has answered it */
  answered: boolean;
}

/** Something the reader did that is worth seeing, but that needs no answer. */
export interface Remark {
  line: number;
  kind:
    /** two readings were possible and the counts settled it */
    | 'settled'
    /** the written count does not agree with the instructions */
    | 'count'
    /** the pattern leaves something open and the reader filled it in */
    | 'filled in'
    /** wording changed, stitches not */
    | 'reworded';
  text: string;
}

/** A round of the new text: how many stitches it makes, and whether the pattern itself says so. */
export interface RowCount {
  /** its line in `text` */
  line: number;
  /** "24", "12 dc, 12 ch-1 sps" */
  count: string;
  /** yes: the pattern gives the same number; no: another one; open: it gives none, so only the reading says so */
  check: 'yes' | 'no' | 'open';
}

export interface PasteResult {
  /** The pattern in the app's notation, with the words that were not read as `#` comments. */
  text: string;
  /** `text` compiles without an error and has at least one round. */
  ok: boolean;
  title: string;
  terms: Terms;
  lines: LineReport[];
  /** open and answered questions, in the order of the text */
  questions: Question[];
  remarks: Remark[];
  /** rounds and rows, counting each line of instructions once */
  read: number;
  total: number;
  /** the rounds of `text` with their numbers, and whether the pattern gives the same one */
  counts: RowCount[];
  /** the instructions that were read: how many have a number of the pattern to check against */
  checks: { yes: number; no: number; open: number };
  /** names of the parts, when there is more than one */
  parts: string[];
}

export type Answers = Record<string, string>;

export interface PasteOptions {
  answers?: Answers;
}

// Reading one saved pattern back. Whatever is in storage, this never throws: a record that still
// has its text is usable (a missing name or date is filled in), one without readable text, or with
// a stitch graph that leads nowhere, is damaged, and is shown as such (never deleted by the app).
import { extractTitle } from './text';
import type { PatternOrigin, PatternRecord } from './types';
import { json, sumOf, sumText } from './sum';
import { graphProblem } from './validGraph';

export const KEY = (id: string) => `pattern:${id}`;
const ORIGINS: PatternOrigin[] = ['fixture', 'corpus', 'user', 'designer'];
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const time = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

/** The record stored under `key`, or undefined when it cannot be read. A sound record comes back as it is. */
export function readRecord(key: string, raw: unknown): PatternRecord | undefined {
  if (!isObj(raw) || typeof raw.text !== 'string') return undefined;
  if (raw.graph !== undefined && graphProblem(raw.graph)) return undefined;
  const id = key.slice(KEY('').length);
  const design = raw.design === undefined || (isObj(raw.design) && typeof raw.design.generator === 'string');
  if (raw.id === id && typeof raw.title === 'string' && time(raw.createdAt) === raw.createdAt && time(raw.updatedAt) === raw.updatedAt
    && ORIGINS.includes(raw.origin as PatternOrigin) && design && !raw.readOnly) return raw as PatternRecord;
  const { design: d, readOnly: _r, ...rest } = raw;
  return {
    ...rest, id, text: raw.text,
    title: typeof raw.title === 'string' && raw.title ? raw.title : extractTitle(raw.text),
    createdAt: time(raw.createdAt), updatedAt: time(raw.updatedAt),
    origin: ORIGINS.includes(raw.origin as PatternOrigin) ? (raw.origin as PatternOrigin) : 'user',
    ...(design && d !== undefined ? { design: d } : {}),
  } as PatternRecord;
}

/** Fingerprint of what a stored pattern says (its name, text and stitches), not of when it was saved. */
export function recordSum(raw: unknown): string {
  if (!isObj(raw) || typeof raw.text !== 'string') return sumOf(raw);
  return sumText(json([raw.text, raw.title ?? null, raw.graph ?? null]));
}

/** A name for something that cannot be read. */
export function damagedTitle(raw: unknown): string {
  return isObj(raw) && typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 120) : 'Pattern without a name';
}

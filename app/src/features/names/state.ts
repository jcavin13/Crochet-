/** What the page of the name snowflakes keeps between visits, on this device only. Pure; what is stored is read with care. */
export const NAMES_KEY = 'names:state';
/** What a saved pattern keeps beside its text. */
export const GENERATOR = 'name-snowflake';
export type Terms = 'US' | 'UK';
export type PaperSize = 'A4' | 'Letter';

export interface NamesState {
  v: 1;
  /** as it is typed */
  name: string;
  terms: Terms;
  /** the written pattern does not carry the name */
  nameless: boolean;
  /** the names of the family sheet, one on each line, as they are typed */
  family: string;
  heading: string;
  paper: PaperSize;
}
export const initialNames = (): NamesState => ({ v: 1, name: '', terms: 'US', nameless: false, family: '', heading: '', paper: 'A4' });

/** Shown until a name is typed. */
export const EXAMPLE = 'Winter';
/** Names on one sheet at most: more would be too small to tell apart. */
export const MOST_NAMES = 24;
const LINE = 80;

export const cleanName = (s: string) => s.replace(/[\r\n\t]+/g, ' ').slice(0, LINE);
export const cleanFamily = (s: string) => s.replace(/\r\n?/g, '\n').slice(0, 4000);
/** The names of the sheet: a line each, or with commas between them; empty lines and names that come twice are left out. */
export function familyNames(s: string): string[] {
  const out: string[] = [], seen = new Set<string>();
  for (const x of s.split(/[\n,;]+/)) { const n = cleanName(x).replace(/\s+/g, ' ').trim(); if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); out.push(n); } }
  return out;
}
export function withName(family: string, name: string): string {
  const n = cleanName(name).trim();
  return !n || familyNames(family).some((x) => x.toLowerCase() === n.toLowerCase()) ? family : `${family.replace(/\s+$/, '')}${family.trim() ? '\n' : ''}${n}`;
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const text = (x: unknown) => (typeof x === 'string' ? x : '');
export function cleanNames(raw: unknown): NamesState {
  if (!isObj(raw)) return initialNames();
  return { v: 1, name: cleanName(text(raw.name)), terms: raw.terms === 'UK' ? 'UK' : 'US', nameless: raw.nameless === true, family: cleanFamily(text(raw.family)), heading: cleanName(text(raw.heading)), paper: raw.paper === 'Letter' ? 'Letter' : 'A4' };
}
/** The page as it was for a pattern saved from it, or null for any other. */
export function savedState(saved: { generator: string; input: unknown } | undefined, now: NamesState): NamesState | null {
  if (saved?.generator !== GENERATOR || !isObj(saved.input) || !text(saved.input.name)) return null;
  return cleanNames({ ...now, name: saved.input.name, terms: saved.input.terms, nameless: saved.input.nameless });
}

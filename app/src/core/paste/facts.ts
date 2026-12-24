/**
 * What the pattern says about itself outside its rounds: US or UK words, its colours, its own
 * stitches, whether a chain counts, how big it is meant to be.
 */
import type { Terms } from '../graph/types';
import { colourAt, colourName, Palette } from './colours';
import type { Sorted } from './lines';
import { Phrases, readCounts } from './phrase';
import type { Counts, Item } from './tree';
import { walkItems } from './tree';
import { isP, isW, join, STITCHES, tokenize, type Tok } from './words';
import type { SpecialDef } from './write';
import type { CleanLine } from './clean';

export interface TermsFinding {
  terms: Terms;
  /** said outright, or clear from the words */
  sure: boolean;
  /** "it says “UK terms”", "it says “htr” and “miss”" */
  why: string;
}

export interface Facts {
  terms: TermsFinding;
  palette: Palette;
  defs: Map<string, SpecialDef>;
  /** one-word names for the plain stitches: X = sc, V = inc, A = dec (as written, capitals count) */
  alias: Map<string, Pick<Tok, 'k' | 'v'>>;
  /** names of the definitions as words, longest first */
  names: { words: string[]; name: string }[];
  incBase?: string;
  decBase?: string;
  /** `line`: from which line on it holds (a remark inside a round); without it everywhere */
  chains: { n?: number; counts: Counts; line?: number; /** said of one round only, not "throughout" */ said?: boolean }[];
  hook?: string;
  params?: string;
  /** rows per centimetre, when a gauge is given */
  rowsPerCm?: number;
  /** "size 10 cm" and the like, unused by the rounds */
}

const GENERIC = ['cl', 'puff', 'pc', 'bobble', 'picot', 'shell', 'vst'];

export function gatherFacts(lines: CleanLine[], sorted: Sorted): Facts {
  const palette = new Palette();
  const facts: Facts = { terms: { terms: 'US', sure: false, why: '' }, palette, defs: new Map(), alias: new Map(), names: [], chains: [] };
  const all = lines.map((l) => l.text).join('\n');

  for (const f of sorted.facts) for (const def of definitions(f.toks)) define(facts, def.left, def.right);
  inPassing(facts, sorted);
  colours(facts, sorted);
  for (const f of sorted.facts) chainFacts(facts, f.toks);
  facts.names.sort((a, b) => b.words.length - a.words.length);

  const hook = /(\d+(?:[.,]\d+)?)\s*mm/i.exec(all);
  if (hook) { const h = parseFloat(hook[1].replace(',', '.')); if (h >= 0.5 && h <= 25) facts.hook = `${h.toFixed(h % 1 ? (Math.round(h * 100) % 10 ? 2 : 1) : 1)}mm`; }
  facts.params = /\b(?:size|no\.?|number)\s*(?:10|20|30|40|50|60|80)\b.{0,20}\b(?:thread|cotton)|\bcrochet (?:thread|cotton)\b|\bsteel hook\b|\bthread\b.{0,12}\b(?:size|no)/i.test(all) ? 'thread-10_1.5mm'
    : /\b(?:fingering|sock yarn|4[- ]ply|sport)\b/i.test(all) ? 'fingering-1_2.75mm'
      : /\b(?:dk|double knit(?:ting)?|light worsted|8[- ]ply)\b/i.test(all) ? 'dk-3_4.0mm'
        : /\b(?:worsted|aran|chunky|bulky)\b/i.test(all) ? 'worsted-4_5.0mm' : undefined;
  const g = /(\d+)\s*(?:rows?|rnds?|rounds?)\s*(?:=|to|per|in|x|by|is|measures?)*\s*(\d+(?:\.\d+)?)?\s*(cm|in(?:ch(?:es)?)?|")/i.exec(all);
  if (g) { const cm = (g[2] ? parseFloat(g[2]) : g[3].toLowerCase() === 'cm' ? 10 : 4) * (g[3].toLowerCase() === 'cm' ? 1 : 2.54); const r = parseInt(g[1], 10); if (cm > 0 && r > 0 && r / cm < 20 && r / cm > 0.1) facts.rowsPerCm = r / cm; }

  facts.terms = findTerms(lines, sorted);
  return facts;
}

/** "a = b, c = d"; "Shell: 5 dc in the same st"; "Color A = coral". */
function definitions(t: Tok[]): { left: Tok[]; right: Tok[] }[] {
  const out: { left: Tok[]; right: Tok[] }[] = [];
  let toks = t;
  // "Notes: Shell = …"
  // "MC: navy, CC: cream"
  const colons = toks.map((x, i) => (isP(x, ':') ? i : -1)).filter((i) => i >= 0);
  if (colons.length > 1 && !toks.some((x) => isP(x, '=')) && colons.every((c, k) => k === 0 || [',', ';', '.'].includes(toks.slice(colons[k - 1] + 1, c).reverse().find((x) => x.k === 'p')?.v ?? ''))) {
    let a = 0;
    for (let k = 0; k < colons.length; k++) { let z = toks.length; if (k + 1 < colons.length) { z = colons[k + 1] - 1; while (z > colons[k] && toks[z].k !== 'p') z--; } out.push({ left: toks.slice(a, colons[k]), right: toks.slice(colons[k] + 1, z) }); a = z + 1; }
    return out;
  }
  const eq0 = toks.findIndex((x) => isP(x, '='));
  if (eq0 > 2 && toks.slice(0, 4).some((x, k) => isP(x, ':') && k < eq0) && !toks.slice(0, eq0).some((x) => isW(x, 'color', 'yarn') )) toks = toks.slice(toks.findIndex((x) => isP(x, ':')) + 1);
  if (isP(toks[1], ':') && isW(toks[0], 'notes', 'note', 'abbreviations', 'st', 'colors', 'color') && toks.length > 4) toks = toks.slice(2);
  // several on one line: "Y = yellow, B = black", "Shell = 5 dc in the same stitch. Half shell = 3 dc …"
  const eqs = toks.map((x, i) => (isP(x, '=') ? i : -1)).filter((i) => i >= 0);
  if (eqs.length > 1) {
    const cuts: number[] = [0];
    for (let k = 1; k < eqs.length; k++) { let a = eqs[k] - 1; while (a > eqs[k - 1] && !(toks[a].k === 'p' && [',', ';', '.'].includes(toks[a].v))) a--; if (a > eqs[k - 1]) cuts.push(a + 1); }
    cuts.push(toks.length);
    for (let k = 0; k + 1 < cuts.length; k++) out.push(...definitions(toks.slice(cuts[k], cuts[k + 1])));
    return out;
  }
  let i = toks.findIndex((x) => isP(x, '='));
  if (i < 0) i = toks.findIndex((x) => isP(x, ':'));
  if (i < 0) i = toks.findIndex((x, k) => k > 0 && (isP(x, '–') || (isP(x, '-') && !x.tight)));
  if (i <= 0 || i > 10) return out;
  const right = toks.slice(i + 1);
  const dot = right.findIndex((x, k) => isP(x, '.') && right.slice(k + 1).some((y) => isP(y, ':') || isP(y, '=')));
  out.push({ left: toks.slice(0, i), right: dot >= 0 ? right.slice(0, dot) : right });
  if (dot >= 0) out.push(...definitions(right.slice(dot + 1)));
  return out;
}

const plainCtx = { colour: () => undefined };

function define(f: Facts, left: Tok[], right: Tok[]): void {
  const L = join(left.filter((x) => x.raw !== 'the' && x.raw !== 'a'));
  const R = join(right);
  if (!L.length || !R.length) return;
  // "X = single crochet", "V = increase"
  if (left.length === 1 && left[0].k === 'word' && /^[A-Za-z]{1,4}$/.test(left[0].raw)) {
    const plain = R.filter((x) => x.k !== 'p' && !isW(x, 'st', 'a', 'the', 'invisible'));
    const one = plain.length === 1 ? plain[0] : undefined;
    const known = ['ch', 'st', 'sp', 'sk', 'rnd', 'rep', 'tch', 'lp', 'mr', 'yo', 'beg', 'rs', 'ws', 'tog', 'fo', 'blo', 'flo', 'prev', 'next', 'row', 'turn', 'join'].includes(left[0].v);
    if (one && !known && (one.k === 'stitch' || one.k === 'inc' || (one.k === 'word' && (one.v === 'ch' || one.v === 'mr')))) { f.alias.set(left[0].raw, { k: one.k, v: one.v }); return; }
  }
  const colourish = L.some((x) => isW(x, 'color', 'yarn')) || (L.length === 1 && /^[A-Z][A-Z0-9]{0,2}$/.test(L[0].raw)) || (L.length === 4 && isP(L[2], ')') );
  // colours
  if ((L.some((x) => isW(x, 'color', 'yarn', 'main', 'contrast', 'contrasting')) || (L.length === 1 && /^[A-Z][A-Z0-9]{0,2}$/.test(L[0].raw) && L[0].k !== 'stitch')) && !R.some((x) => x.k === 'stitch')) {
    const keyTok = [...L].reverse().find((x) => /^[A-Z][A-Z0-9]{0,2}$/.test(x.raw) || (x.k === 'num' && L.length > 1));
    const at = R.findIndex((_, i) => colourName(R, i));
    const known = at >= 0;
    if (keyTok && (known || L.some((x) => isW(x, 'color'))) && !R.some((x) => x.k === 'stitch')) {
      const stop = R.findIndex((x) => x.k === 'p' && !isP(x, '-')); const words = R.slice(0, stop < 0 ? Math.min(3, R.length) : Math.min(stop, 3)).filter((x) => x.k !== 'num');
      const name = known && at > 2 ? colourName(R, at)!.name : words.map((x) => x.raw).join(' ');
      if (name) { const k = f.palette.add(name, keyTok.k === 'num' ? undefined : keyTok.raw.toUpperCase()); if (keyTok.k === 'num') f.palette.entries.find((e) => e.key === k)!.words.push(`color ${keyTok.raw}`); }
    }
    return;
  }
  void colourish;
  // increases and decreases: which stitch they are made of
  if (L.length <= 3 && L.some((x) => x.k === 'inc')) {
    const dir = L.find((x) => x.k === 'inc')!.v;
    if (dir === 'dec') { const t = R.find((x) => x.k === 'tog') ; const s = t?.v ?? (R.some((x) => isW(x, 'tog')) ? R.find((x) => x.k === 'stitch' && STITCHES.has(x.v))?.v : undefined); if (s && STITCHES.has(s)) f.decBase = s; } else { const s = R.find((x, i) => x.k === 'stitch' && STITCHES.has(x.v) && (R[i - 1]?.k === 'num' || R.length < 4)); if (s && R.some((x) => x.k === 'num')) f.incBase = s.v; }
    return;
  }
  // stitches with a name of their own
  if (L.length === 1 && (L[0].k === 'stitch' || (L[0].k === 'word' && ['ch', 'st', 'sp', 'sk', 'rnd', 'rep', 'tch', 'lp', 'mr', 'yo', 'beg', 'rs', 'ws', 'tog', 'fo', 'blo', 'flo', 'prev', 'next', 'hook', 'row', 'turn', 'join'].includes(L[0].v)))) return;
  if (L.every((x) => x.k === 'word' && !GENERIC.includes(x.v)) && !R.some((x) => x.k === 'num' || isP(x, '('))) return;
  if (!R.some((x) => x.k === 'stitch' || x.k === 'tog' || x.k === 'special' || isW(x, 'ch'))) return;
  if (!R.some((x) => x.k === 'num' || x.k === 'tog')) return;
  // names: the whole left side, what stands in brackets, and both without their brackets
  const names: Tok[][] = [];
  const open = L.findIndex((x) => isP(x, '('));
  if (open >= 0) {
    const close = L.findIndex((x) => isP(x, ')'));
    names.push(L.slice(0, open), L.slice(open + 1, close < 0 ? L.length : close));
  } else names.push(L.filter((x) => x.k !== 'p'));
  const clean = names.map((n) => n.filter((x) => x.k !== 'p')).filter((n) => n.length > 0 && n.length <= 5);
  if (!clean.length) return;
  const generic = clean.flat().find((x) => x.k === 'special')?.v;
  const lone = clean.find((n) => n.length === 1 && n[0].k === 'special');
  const name = lone && GENERIC.includes(lone[0].v) ? lone[0].v : `=${clean[0].map((x) => x.v).join(' ')}`;
  // a wordy making-of ("yo, insert hook, pull up a loop …") tells only the number of legs
  const raw = R.some((x) => isW(x, 'yo', 'insert', 'drop', 'yarn', 'draw', 'pull', 'remove', 'hook')) && !R.some((x) => isW(x, 'from')) ? undefined : Phrases.read(stripped(R), plainCtx);
  let items = raw?.filter((x) => x.i !== 'note') ?? [];
  if (raw && raw.some((x) => x.i === 'unknown')) items = [];
  if (generic === 'picot') {
    const n = R.find((x, i) => x.k === 'num' && isW(R[i - 1], 'ch'))?.n ?? 3;
    items = [{ i: 'special', name: 'picot', legs: n, at: { line: left[0].line, start: 0, end: 0 } }];
    set(f, clean, name, { name, items: n === 3 ? [] : items, single: false }, n === 3);
    if (n !== 3) f.defs.set(name, { name, items, single: true });
    return;
  }
  if (!items.length) {
    // the making-of of a stitch the notation knows
    const legs = R.find((x, i) => x.k === 'num' && R[i + 1]?.k === 'stitch')?.n ?? R.find((x) => x.k === 'tog')?.n;
    const base = R.find((x) => x.k === 'stitch' && STITCHES.has(x.v))?.v;
    if (generic && legs && generic !== 'shell' && generic !== 'vst') { set(f, clean, name, { name, single: true, items: [{ i: 'special', name: `${generic}`, legs, ...(base ? { base } : {}), at: { line: left[0].line, start: 0, end: 0 } }] }); }
    return;
  }
  // "5 dc in the same st" → 5 dc
  const inner = items.length === 1 && items[0].i === 'group' ? items[0].items : items;
  const single = inner.length === 1 && (inner[0].i === 'tog' || inner[0].i === 'special');
  set(f, clean, name, { name, items: inner, single });
}

/** "5 dc in next sc (shell made)", "(2 dc, ch 2, 2 dc) in next sp (fan made)": the name is given in passing. */
function inPassing(f: Facts, s: Sorted): void {
  for (const b of s.parts.flatMap((p) => p.blocks)) {
    if (b.t === 'note') continue;
    const t = join(b.toks);
    for (let i = 3; i < t.length - 1; i++) {
      if (!isW(t[i], 'made', 'completed') || t[i - 1].k !== 'special' || !(isP(t[i - 2], '(') || isP(t[i - 3], '(')) || !isP(t[i + 1], ')')) continue;
      const name = t[i - 1].v;
      if (f.defs.has(name) || !['shell', 'vst'].includes(name)) continue;
      // back to the place, and what goes into it
      let a = i - 2; while (a > 0 && !isP(t[a], '(')) a--;
      let p = a - 1; while (p > 0 && !(isW(t[p], 'in') && (t[p - 1].k === 'stitch' || isP(t[p - 1], ')')))) { if (isP(t[p], ',') || isP(t[p], '*') || isP(t[p], ';')) break; p--; }
      if (!isW(t[p], 'in')) continue;
      let q = p - 1;
      if (isP(t[q], ')')) { while (q > 0 && !isP(t[q], '(')) q--; } else if (t[q - 1]?.k === 'num') q--; else continue;
      const items = Phrases.read(t.slice(q, p), { colour: () => undefined });
      const inner = items.length === 1 && items[0].i === 'group' ? items[0].items : items;
      if (inner.length && inner.every((x) => x.i === 'st' || x.i === 'ch')) f.defs.set(name, { name, items: inner, single: false });
    }
  }
}

/** "(dc, ch 1, dc) all in the same st or space" — the tail about the place says nothing more. */
function stripped(R: Tok[]): Tok[] {
  const i = R.findIndex((x, k) => isW(x, 'or') && k > 2);
  return i > 0 ? R.slice(0, i) : R;
}

function set(f: Facts, names: Tok[][], name: string, d: SpecialDef, keep = false): void {
  if (!keep) f.defs.set(name, d);
  for (const n of names) f.names.push({ words: n.map((x) => x.v), name });
}

/** One-word names put back: 6X → 6 sc. */
export function unalias(t: Tok[], f: Facts): Tok[] {
  if (!f.alias.size) return t;
  return t.map((x) => { const a = x.k === 'word' || x.k === 'num' ? f.alias.get(x.raw) : undefined; return a ? { ...x, ...a } : x; });
}

/** Named stitches of the pattern as one word each. */
export function named(t: Tok[], f: Facts): Tok[] {
  if (!f.names.length) return t;
  const out: Tok[] = [];
  outer: for (let i = 0; i < t.length; i++) {
    for (const n of f.names) {
      if (n.words.length > 1 || n.name.startsWith('=')) {
        if (i + n.words.length <= t.length && n.words.every((w, k) => t[i + k].v === w && t[i + k].k !== 'p')) {
          const last = t[i + n.words.length - 1];
          out.push({ k: 'special', v: n.name, raw: t.slice(i, i + n.words.length).map((x) => x.raw).join(' '), line: t[i].line, start: t[i].start, end: last.line === t[i].line ? last.end : t[i].end, tight: t[i].tight });
          i += n.words.length - 1;
          continue outer;
        }
      }
    }
    out.push(t[i]);
  }
  return out;
}

/** Colours named in headings and labels, in the order they come up. */
function colours(f: Facts, s: Sorted): void {
  const p = f.palette;
  for (const x of s.facts) {
    if (x.section === 'abbreviations') continue;
    // "Colour 1: teal. Colour 2: mustard." is read by define(); a list of yarns is not a colour plan
  }
  for (const part of s.parts) {
    for (let i = 0; i < part.head.length; i++) { const c = colourAt(p, part.head, i); if (c) i += c.len - 1; }
  }
}

function chainFacts(f: Facts, t: Tok[]): void {
  // one sentence at a time
  let a = 0;
  for (let i = 0; i <= t.length; i++) {
    if (i < t.length && !(isP(t[i], '.') || isP(t[i], ';'))) continue;
    const s = join(t.slice(a, i));
    a = i + 1;
    const w = s.findIndex((x) => isW(x, 'counts', 'count', 'counted'));
    if (w < 0 || !s.slice(0, w).some((x) => isW(x, 'ch', 'begch', 'tch'))) continue;
    if (s.slice(0, w).some((x) => isW(x, 'sk', 'skipped'))) continue;
    const c = readCounts(s.slice(Math.max(0, w - 1)));
    if (!c) continue;
    const k = s.findIndex((x) => isW(x, 'ch', 'begch', 'tch'));
    const n = s[k + 1]?.k === 'num' ? s[k + 1].n : s[k - 1]?.k === 'num' ? s[k - 1].n : undefined;
    f.chains.push({ ...(n !== undefined ? { n } : {}), counts: c });
  }
}

/** US or UK? Said, or told by the words. */
export function findTerms(lines: CleanLine[], s: Sorted): TermsFinding {
  const all = lines.map((l) => l.text).join('\n');
  const us = /\b(?:US|U\.S\.A?\.?|USA|american)\b(?=[^.\n]{0,24}\b(?:terms?|terminology|stitch|crochet|abbrev|english|names?)|\s*[)\]!.,]|\s*$)|\b(?:terms?|terminology)\W{0,3}(?:US\b|USA\b|american)/im.exec(all);
  const uk = /\b(?:UK|U\.K\.|british)\b(?=[^.\n]{0,24}\b(?:terms?|terminology|stitch|crochet|abbrev|english|names?)|\s*[)\]!.,]|\s*$)|\b(?:terms?|terminology)\W{0,3}(?:UK\b|british)/im.exec(all);
  // a word that only the other language has speaks against what is said
  const stitchesSaid = new Set(join(s.parts.flatMap((p) => p.blocks).flatMap((b) => (b.t === 'note' ? [] : b.toks))).filter((x) => x.k === 'stitch' || x.k === 'tog').map((x) => x.v));
  if (uk && !us && (stitchesSaid.has('sc') || stitchesSaid.has('hdc'))) return { terms: 'US', sure: false, why: `it says “${uk[0].trim()}”, but it uses ${stitchesSaid.has('sc') ? 'sc' : 'hdc'}, a word only US patterns have` };
  if (us && !uk && stitchesSaid.has('htr') && !stitchesSaid.has('sc')) return { terms: 'UK', sure: false, why: `it says “${us[0].trim()}”, but it uses htr, a word only UK patterns have` };
  if (us && !uk) return { terms: 'US', sure: true, why: `it says “${us[0].trim()}”` };
  if (uk && !us) return { terms: 'UK', sure: true, why: `it says “${uk[0].trim()}”` };
  if (us && uk && us.index !== uk.index) { const f = us.index < uk.index ? us : uk; return { terms: f === us ? 'US' : 'UK', sure: false, why: `it names both, “${f[0].trim()}” first` }; }

  // "10 dc (single crochet for Americans)", "1 tr (US dc)", "dc (UK tr)": the name before the bracket is in the other language
  const aside = /\b(sc|dc|hdc|tr|htr|dtr|treble|double crochet|single crochet)s?\s*\(([^()]{0,30}\b(?:US|USA|UK|british|americans?|AUS)\b[^()]{0,30})\)/i.exec(all);
  if (aside && /\b(?:sc|dc|hdc|tr|htr|dtr|crochet|treble)\b/i.test(aside[2])) { const t = /US|USA|american/i.test(aside[2]) && !/AUS/.test(aside[2]) ? 'UK' : 'US'; return { terms: t, sure: true, why: `it says “${aside[0].trim()}”` }; }
  const words: Tok[] = join(s.parts.flatMap((p) => p.blocks).flatMap((b) => (b.t === 'note' ? [] : b.toks)));
  const extra: Tok[] = join(s.facts.flatMap((x) => (x.section === 'abbreviations' || x.section === 'special' ? x.toks : [])));
  let u = 0, k = 0;
  const say: Record<'US' | 'UK', string[]> = { US: [], UK: [] };
  const vote = (t: 'US' | 'UK', n: number, q: string) => { if (t === 'US') u += n; else k += n; const w = `“${q}”`; if (!say[t].includes(w) && say[t].length < 3) say[t].push(w); };
  const seen = new Set<string>();
  for (const w of [words, extra]) w.forEach((x, i) => {
    const once = (key: string, f: () => void) => { if (!seen.has(key)) { seen.add(key); f(); } };
    const low = x.raw.toLowerCase();
    if ((x.k === 'stitch' || x.k === 'tog') && x.v === 'sc') once('sc', () => vote('US', 6, x.raw));
    if ((x.k === 'stitch' || x.k === 'tog') && x.v === 'hdc') once('hdc', () => vote('US', 6, x.raw));
    if ((x.k === 'stitch' || x.k === 'tog') && x.v === 'htr') once('htr', () => vote('UK', 6, x.raw));
    if (x.old) once('old', () => vote('UK', 6, x.raw));
    if (low === 'miss') once('miss', () => vote('UK', 3, x.raw));
    if (low === 'skip' || low === 'sk') once('skip', () => vote('US', 1.5, x.raw));
    if (low === 'ss') once('ss', () => vote('UK', 0.7, x.raw));
    if (x.k === 'num' && isW(w[i + 1], 'ch') && w[i + 1].tight) once('nch', () => vote('UK', 0.8, `${x.raw}ch`));
    // "3 ch (counts as 1 tr)"
    if (isW(x, 'ch')) {
      const n = w[i + 1]?.k === 'num' ? w[i + 1].n : w[i - 1]?.k === 'num' ? w[i - 1].n : undefined;
      const near = w.slice(i + 1, i + 9);
      const c = near.findIndex((y) => isW(y, 'counts', 'count') || isP(y, '='));
      const st = c >= 0 ? near.slice(c).find((y) => y.k === 'stitch') : undefined;
      if (n && st && !near.slice(0, c).some((y) => y.k === 'stitch')) {
        const more = near.slice(near.indexOf(st)).some((y) => isW(y, 'ch'));
        const q = `${n} ch counts as a ${st.v}`;
        if (!more) { if (st.v === 'dc' && n === 3) once('k3dc', () => vote('US', 4, q)); if (st.v === 'tr' && n === 3) once('k3tr', () => vote('UK', 4, q)); if (st.v === 'tr' && n === 4) once('k4tr', () => vote('US', 4, q)); if (st.v === 'dtr' && n === 4) once('k4dtr', () => vote('UK', 4, q)); if (st.v === 'dc' && n === 1) once('k1dc', () => vote('UK', 4, q)); }
      }
    }
    // which chain from the hook a stitch goes into, and which chain stands before it, tells its height
    if (x.k === 'ord' && isW(w[i + 1], 'ch') && w.slice(i + 1, i + 4).some((y) => isW(y, 'hook'))) {
      const st = [...w.slice(Math.max(0, i - 5), i)].reverse().find((y) => y.k === 'stitch' && y.v !== 'slst');
      if (st?.v === 'dc' && x.n! >= 4) once('dc4', () => vote('US', 4, `dc in ${x.raw} ch from hook`));
      // ("ch 2, 11 dc in 2nd ch from hook" is a ring, in either language)
      const many = w.slice(Math.max(0, i - 5), i).some((y) => y.k === 'num' && y.n! >= 5);
      if (st?.v === 'dc' && x.n === 2 && !many) once('dc2', () => vote('UK', 4, `dc in ${x.raw} ch from hook`));
      if (st?.v === 'tr' && x.n === 4) once('tr4', () => vote('UK', 4, `tr in ${x.raw} ch from hook`));
      if (st?.v === 'tr' && x.n! >= 5) once('tr5', () => vote('US', 3, `tr in ${x.raw} ch from hook`));
    }
  });
  // the chain that opens a round
  for (const p of s.parts) for (const b of p.blocks) {
    if (b.t !== 'round') continue;
    const t = join(b.toks);
    let i = 0; while (i < t.length && (t[i].k === 'p' || isW(t[i], 'mr', 'turn', 'in', 'with', 'work', 'make', 'a', 'the') || (t[i].k === 'stitch' && t[i].v === 'slst'))) i++;
    // "ch 8, sl st in first ch to form ring, ch 3, 17 tr in ring": the chain behind the ring
    const ring = t.slice(0, 18).findIndex((x) => isW(x, 'ring', 'circle'));
    if (ring > 0 && t.slice(ring + 1, ring + 5).some((x) => isW(x, 'ch')) && !t.slice(0, ring).some((x) => x.k === 'stitch' && x.v !== 'slst')) { i = ring + 1; while (i < t.length && t[i].k === 'p') i++; }
    const n = isW(t[i], 'ch') && t[i + 1]?.k === 'num' ? t[i + 1].n : t[i]?.k === 'num' && isW(t[i + 1], 'ch') ? t[i].n : undefined;
    if (n === undefined) continue;
    const st = t.slice(i + 2, i + 14).find((y) => y.k === 'stitch' && y.v !== 'slst' && STITCHES.has(y.v));
    // "ch 3, 11 dc in ring, join to top of ch 3": the chain is as high as the stitch beside it
    const top = t.slice(i + 2).some((y, q, a) => (isW(y, 'top') && a.slice(q, q + 5).some((z) => isW(z, 'ch', 'begch', 'tch'))) || (y.k === 'ord' && y.n === n && a.slice(q + 1, q + 3).some((z) => isW(z, 'ch', 'of'))));
    if (top && st && !seen.has(`top${n}`)) { if (st.v === 'dc' && n === 3) { seen.add('top3'); vote('US', 3.5, 'ch 3 and dc side by side'); } if (st.v === 'tr' && n === 3) { seen.add('top3'); vote('UK', 3.5, '3 ch and tr side by side'); } if (st.v === 'tr' && n === 4) { seen.add('top4'); vote('US', 3.5, 'ch 4 and tr side by side'); } if (st.v === 'dtr' && n === 4) { seen.add('top4'); vote('UK', 3.5, '4 ch and dtr side by side'); } }
    if (st?.v === 'dc' && n === 3 && !seen.has('c3dc')) { seen.add('c3dc'); vote('US', 1.4, `ch 3 before a dc`); }
    if (st?.v === 'dc' && n === 1 && !seen.has('c1dc')) { seen.add('c1dc'); vote('UK', 2.2, `1 ch before a dc`); }
    if (st?.v === 'tr' && n === 3 && !seen.has('c3tr')) { seen.add('c3tr'); vote('UK', 2.2, `3 ch before a tr`); }
    // ("ch 4, *tr in next st, ch 1*": a UK treble and the chain beside it)
    if (st?.v === 'tr' && n === 4 && !seen.has('c4tr') && !t.slice(i + 2).some((y, q, a) => isW(y, 'ch') && ((a[q + 1]?.k === 'num' && a[q + 1].n === 1) || (a[q - 1]?.k === 'num' && a[q - 1].n === 1)))) { seen.add('c4tr'); vote('US', 2.2, `ch 4 before a tr`); }
  }
  const stitches = [...words].filter((x) => x.k === 'stitch' && x.v !== 'slst').length + words.filter((x) => x.k === 'tog' || x.k === 'inc' || x.k === 'special').length;
  if (!stitches) return { terms: 'US', sure: true, why: 'no stitch in it differs between US and UK terms' };
  // inc and dec alone are amigurumi, where sc is meant; the names never come up
  const named = words.some((x) => (x.k === 'stitch' && x.v !== 'slst') || x.k === 'tog');
  if (!named) return { terms: 'US', sure: true, why: 'its words are the same in both' };
  const t: Terms = k > u ? 'UK' : 'US';
  const gap = Math.abs(k - u);
  const list = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] ?? '');
  // one word that only one of the two has, or several that lean the same way
  if (gap >= 2 && Math.max(u, k) >= 3 && Math.min(u, k) <= 2.3) return { terms: t, sure: true, why: `it says ${list(say[t])}` };
  return { terms: t, sure: false, why: say[t].length ? `it says ${list(say[t])}, which points to ${t} terms but does not settle it` : 'nothing in it says so; most patterns on the web are in US terms' };
}

export { tokenize, walkItems };
export type { Item };

/**
 * Mining the corpus: every round of every pattern (each piece definition of a project) reduced to
 * its signature, clustered into techniques by structure, with provenance, numbers seen, what comes
 * before and after, and the analytic flatness verdict of every round. Deterministic: the same files
 * give the same output (files are processed in path order; no dates, no randomness).
 */
import { compilePattern } from '../notation';
import { analyzeFlatness } from '../flatness';
import { analyzeSymmetry, buildSequences } from '../symmetry';
import { paramSetById, paramsFile, paramsFor, type ParamSet } from '../params';
import { piecesOf, pieceGraph } from '../project/pieces';
import type { Graph } from '../graph';
import { roundSignature, type RoundSig, type Token } from './signature';
import { describeTechnique, featuresOf, nameKey, type Family, type Features } from './names';

export interface CorpusFile {
  /** Path relative to the repository root, e.g. `data/corpus/vintage-beeton-doyley-rosette-6.cro`. */
  path: string;
  text: string;
}

export interface MinedRound {
  /** 0-based index within its piece. */
  index: number;
  label: string;
  key: string;
  family: Family;
  words: string;
  repeats: number;
  coverage: number;
  numbers: number[];
  unit: Token[];
  features: Features;
  heights: string[];
  stitches: number;
  /** Analytic flatness of the round (spec/flatness.md), as the app computes it. */
  cls: string;
  e: number;
  eMin: number;
  eMax: number;
  slackOnly: boolean;
  /**
   * The round (0-based index within the piece) every stitch of this round is worked into, when that
   * is an earlier round than the one just before: a tier of loops worked behind the petals of the
   * round before (`dc in next st of Rnd 3`, notation.md 3.13). Absent for ordinary rounds.
   */
  behind?: number;
  /**
   * The earlier round whose point chains this round works up the other side of (`in other side of
   * next N ch`, notation.md 3.9): the second half of a leaf made in two rounds (a point chain
   * worked back from the hook, then finished along its base side). Absent for ordinary rounds.
   */
  leaf?: number;
}

export interface MinedPiece {
  name: string; rounds: MinedRound[]; ringChains: number; order: number; group: string;
  /** Worked in rows (an edging, insertion or swatch: open rows on a foundation chain), not in rounds. */
  rows?: true;
}

export interface MinedPattern {
  slug: string;
  path: string;
  title: string;
  /** Short title: the piece's own name ("D'Oyley No. 5, Pattern No. 1: six-loop rosette"). */
  short: string;
  vintage: boolean;
  project: boolean;
  year?: number;
  /** Book as named in the title's parenthesis ("Beeton's Book of Needlework"). */
  book?: string;
  /** "Beeton's Book of Needlework, 1870, D'Oyley No. 5, Pattern No. 1" */
  credit: string;
  source?: string;
  license?: string;
  confidence?: string;
  notes?: string;
  terms?: string;
  compiles: boolean;
  pieces: MinedPiece[];
  /** Finished diameter by the flatness model (mm), single-piece patterns. */
  diameterMm: number;
}

export interface Occurrence {
  slug: string;
  piece?: string;
  round: string;
  year?: number;
  book?: string;
  vintage: boolean;
  words: string;
  repeats: number;
  cls: string;
  e: number;
  slackOnly: boolean;
  coverage: number;
}

export interface Range { lo: number; hi: number }

export interface Technique {
  /** Stable id: a hash of the key. */
  id: string;
  key: string;
  name: string;
  family: Family;
  description: string;
  count: number;
  vintageCount: number;
  occurrences: Occurrence[];
  ranges: { chain?: Range; group?: Range; skip?: Range; picot?: Range; repeats: Range };
  /** Technique id → how often it comes right before / after (within a piece). */
  before: Record<string, number>;
  after: Record<string, number>;
  /** Analytic verdicts over the occurrences (vintage pieces lie flat when blocked). */
  flat: { flat: number; loose: number; ruffle: number; cup: number; eLo: number; eHi: number };
  /** A unit to draw (the first occurrence's). */
  example: { unit: Token[]; repeats: number; words: string };
}

export interface Mining {
  patterns: MinedPattern[];
  techniques: Technique[];
}

/* ------------------------------------------------------------------ headers */

function headers(text: string): Record<string, string> {
  const h: Record<string, string> = {};
  for (const line of text.split('\n')) {
    if (/^\s*$/.test(line)) break;
    const m = /^([a-z][a-z-]*):\s*(.*)$/i.exec(line);
    if (m && !/^(rnd|row|round)s?\b/i.test(m[1])) h[m[1].toLowerCase()] = m[2].trim();
  }
  return h;
}

export const slugOf = (path: string) => path.split('/').pop()!.replace(/\.cro$/, '');

/** Book, year and credit line from the title and source headers. */
export function provenance(title: string, source = ''): { book?: string; year?: number; short: string; credit: string } {
  const paren = /\(([^()]*)\)\s*(?:,\s*rounds? [\d–-]+)?\s*$/.exec(title);
  const short = (paren ? title.slice(0, paren.index) : title).trim().replace(/[,:]\s*$/, '');
  let book = paren?.[1].trim();
  if (book) book = book.split(/,\s*(?=(Fig|No|Nos|Pattern|pattern|p)\b\.?)/)[0].trim();
  const ym = /\b(1[6-9]\d\d)\b/.exec(source) ?? /\b(1[6-9]\d\d)\b/.exec(title);
  const year = ym ? Number(ym[1]) : undefined;
  const piece = short.split(':')[0].trim();
  const credit = [book, year, piece].filter(Boolean).join(', ');
  return { book, year, short, credit };
}

/* ------------------------------------------------------------------ one pattern */

function paramsOf(text: string, pattern?: { meta?: { params?: string } }): ParamSet {
  const id = headers(text).params ?? pattern?.meta?.params;
  return (id && paramSetById(id)) || paramSetById(paramsFile.default_set) || paramsFile.sets[0];
}

function minePiece(g: Graph, params: ParamSet, name: string): MinedPiece {
  const seqs = buildSequences(g);
  const fl = analyzeFlatness(g, params);
  const sym = analyzeSymmetry(g);
  const rounds: MinedRound[] = [];
  for (let r = 0; r < g.rounds.length; r++) {
    const s: RoundSig | null = roundSignature(g, r, seqs);
    if (!s) continue;
    const f = fl.rounds[r];
    const nm = nameKey(s.key);
    rounds.push({
      index: r, label: s.label, key: s.key, family: nm.family, words: s.words, repeats: s.repeats, coverage: s.coverage,
      numbers: s.numbers, unit: s.unit, features: featuresOf(s.unit), heights: s.heights, stitches: s.stitches,
      cls: f?.class ?? 'n/a', e: f?.e ?? 0, eMin: f?.eMin ?? 0, eMax: f?.eMax ?? 0, slackOnly: !!f?.slackOnly,
    });
    const behind = behindOf(g, r);
    if (behind !== undefined) rounds[rounds.length - 1].behind = behind;
    const leaf = leafOf(g, r);
    if (leaf !== undefined) rounds[rounds.length - 1].leaf = leaf;
  }
  // the starting ring (a ring made mid-round, notation 3.4, is not the centre)
  const ring = g.spaces.find((sp) => sp.kind === 'ring' && !sp.mid);
  const rows = g.rounds.some((x) => x.kind === 'row') && g.rounds.every((x) => x.kind !== 'round');
  return { name, rounds, ringChains: ring ? ring.chains.length : 0, order: sym.order, group: sym.group, ...(rows ? { rows: true as const } : {}) };
}

/**
 * The earlier round all of round r's stitches are worked into, when it is not round r − 1 (a tier
 * worked behind the round before, notation.md 3.13); undefined otherwise. Anchors into the round's
 * own chains (points worked back from the hook) and joins do not decide it.
 */
function behindOf(g: Graph, r: number): number | undefined {
  const R = g.rounds[r];
  if (!R || R.first < 0) return undefined;
  const into = new Set<number>();
  for (let id = R.first; id <= R.last; id++) {
    const n = g.nodes[id];
    if (n.type === 'slst' || n.type === 'ch' || n.type === 'picot') continue;
    for (const a of n.into) {
      const ar = 'node' in a ? g.nodes[a.node]?.round : g.spaces[a.space]?.round;
      if (ar !== undefined && ar !== r) into.add(ar);
    }
  }
  if (into.size !== 1) return undefined;
  const k = [...into][0];
  return k < r - 1 ? k : undefined;
}

/**
 * The earlier round whose own chains round r's stitches are worked into on their other side (the
 * chain's base loops, `part: "base"`), when those chains carry stitches worked back along them in
 * their own round (point chains): r finishes leaves begun there. Undefined otherwise.
 */
function leafOf(g: Graph, r: number): number | undefined {
  const R = g.rounds[r];
  if (!R || R.first < 0) return undefined;
  const counts = new Map<number, number>();
  for (let id = R.first; id <= R.last; id++) {
    const n = g.nodes[id];
    if (n.type === 'ch' || n.type === 'picot') continue;
    for (const a of n.into) {
      if (!('node' in a) || a.part !== 'base') continue;
      const c = g.nodes[a.node];
      if (!c || c.type !== 'ch' || c.round >= r) continue;
      counts.set(c.round, (counts.get(c.round) ?? 0) + 1);
    }
  }
  let best: number | undefined, most = 0;
  for (const [k, v] of counts) if (v > most) { most = v; best = k; }
  if (best === undefined) return undefined;
  // a point chain: stitches of its own round are worked back along it
  const P = g.rounds[best];
  for (let id = P.first; id <= P.last; id++) {
    for (const a of g.nodes[id].into) if ('node' in a && !a.part && g.nodes[a.node]?.type === 'ch' && g.nodes[a.node].round === best && g.nodes[id].type !== 'ch') return best;
  }
  return undefined;
}

export function minePattern(file: CorpusFile): MinedPattern {
  const h = headers(file.text);
  const title = h.title ?? slugOf(file.path);
  const slug = slugOf(file.path);
  const vintage = /(^|\/)vintage-/.test(file.path) || /public domain/i.test(h.license ?? '');
  const prov = provenance(title, h.source);
  const c = compilePattern(file.text);
  const base: MinedPattern = {
    slug, path: file.path, title, short: prov.short, vintage, project: false, year: prov.year, book: prov.book, credit: prov.credit,
    source: h.source, license: h.license, confidence: h.confidence ?? /confidence:\s*([^.;]+)/i.exec(h.notes ?? '')?.[1]?.trim(),
    notes: h.notes, terms: h.terms, compiles: !!c.pattern, pieces: [], diameterMm: 0,
  };
  if (!c.pattern) return base;
  const g = c.pattern.graph;
  const params = paramsOf(file.text, c.pattern) ?? paramsFor(c.pattern);
  if (g.pieces?.length) {
    base.project = true;
    // each piece definition once — and a definition that is stitch for stitch another one (a
    // second medallion defined only for its colours) is not counted again
    const seen = new Set<string>(), prints = new Set<string>();
    for (const p of piecesOf(g)) {
      if (p.role !== 'piece' || p.firstNode < 0) continue;
      const def = p.def ?? p.name;
      if (seen.has(def)) continue;
      seen.add(def);
      const mined = minePiece(pieceGraph(g, p.id), params, def);
      const print = JSON.stringify(mined.rounds.map((r) => [r.key, r.numbers, r.repeats]));
      if (prints.has(print)) continue;
      prints.add(print);
      base.pieces.push(mined);
    }
    return base;
  }
  const piece = minePiece(g, params, 'Piece');
  base.pieces = [piece];
  const fl = analyzeFlatness(g, params);
  base.diameterMm = 2 * (fl.rounds[fl.rounds.length - 1]?.r ?? 0);
  return base;
}

/* ------------------------------------------------------------------ the catalogue */

/** FNV-1a, 32 bit, as 7 base-36 characters: a stable id for a technique key. */
export function keyId(key: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `t${h.toString(36).padStart(7, '0')}`;
}

const rangeOf = (xs: number[]): Range | undefined => (xs.length ? { lo: Math.min(...xs), hi: Math.max(...xs) } : undefined);

export function mineCorpus(files: CorpusFile[]): Mining {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const patterns = sorted.map(minePattern);
  const by = new Map<string, { sigs: { p: MinedPattern; piece: MinedPiece; r: MinedRound }[] }>();
  for (const p of patterns) for (const piece of p.pieces) for (const r of piece.rounds) {
    const e = by.get(r.key) ?? { sigs: [] };
    e.sigs.push({ p, piece, r });
    by.set(r.key, e);
  }
  const techniques: Technique[] = [];
  for (const [key, { sigs }] of by) {
    const nm = nameKey(key);
    const asSig = sigs.map(({ r }) => ({ unit: r.unit, heights: r.heights, repeats: r.repeats, stitches: r.stitches, words: r.words }) as unknown as RoundSig);
    const f = sigs.map((x) => x.r.features);
    const pos = (xs: number[]) => xs.filter((x) => x > 0);
    const vin = sigs.filter((x) => x.p.vintage);
    const flat = { flat: 0, loose: 0, ruffle: 0, cup: 0, eLo: Infinity, eHi: -Infinity };
    for (const { r } of vin) {
      if (r.cls === 'ruffle') flat.ruffle++;
      else if (r.cls === 'cup') flat.cup++;
      else if (r.cls === 'flat') { if (r.slackOnly) flat.loose++; else flat.flat++; }
      if (r.cls !== 'n/a') { flat.eLo = Math.min(flat.eLo, r.e); flat.eHi = Math.max(flat.eHi, r.e); }
    }
    if (!Number.isFinite(flat.eLo)) { flat.eLo = 0; flat.eHi = 0; }
    const first = (vin[0] ?? sigs[0]).r;
    techniques.push({
      id: keyId(key), key, name: nm.name, family: nm.family,
      description: describeTechnique(key, asSig),
      count: sigs.length, vintageCount: vin.length,
      occurrences: sigs.map(({ p, piece, r }) => ({
        slug: p.slug, ...(p.project ? { piece: piece.name } : {}), round: r.label, year: p.year, book: p.book, vintage: p.vintage,
        words: r.words, repeats: r.repeats, cls: r.cls, e: Math.round(r.e * 1000) / 1000, slackOnly: r.slackOnly, coverage: Math.round(r.coverage * 100) / 100,
      })),
      ranges: {
        chain: rangeOf(pos(f.map((x) => x.chain))), group: rangeOf(pos(f.map((x) => x.group))), skip: rangeOf(pos(f.map((x) => x.skip))),
        picot: rangeOf(pos(f.map((x) => x.picot))), repeats: rangeOf(sigs.map((x) => x.r.repeats))!,
      },
      before: {}, after: {}, flat,
      example: { unit: first.unit, repeats: first.repeats, words: first.words },
    });
  }
  // what comes before / after, within a piece
  const idOf = new Map(techniques.map((t) => [t.key, t]));
  for (const p of patterns) for (const piece of p.pieces) {
    for (let i = 1; i < piece.rounds.length; i++) {
      const a = idOf.get(piece.rounds[i - 1].key)!, b = idOf.get(piece.rounds[i].key)!;
      a.after[b.id] = (a.after[b.id] ?? 0) + 1;
      b.before[a.id] = (b.before[a.id] ?? 0) + 1;
    }
  }
  techniques.sort((a, b) => b.vintageCount - a.vintageCount || b.count - a.count || (a.key < b.key ? -1 : 1));
  return { patterns, techniques };
}

/* ------------------------------------------------------------------ transitions */

export interface Transitions {
  /** Family → next family → count (vintage pieces only). */
  families: Record<string, Record<string, number>>;
  /** Technique id → next technique id → count (vintage pieces only). */
  techniques: Record<string, Record<string, number>>;
  /** First-round family → count; last-round family → count. */
  openings: Record<string, number>;
  endings: Record<string, number>;
  /** Per vintage piece: family sequence and shape facts. */
  pieces: { slug: string; book?: string; year?: number; order: number; rounds: number; diameterMm: number; families: Family[] }[];
  /** Runs of 2–3 consecutive techniques (keys) that occur at least twice in the vintage pieces. */
  ngrams: { keys: string[]; count: number; where: string[] }[];
}

export function transitions(m: Mining): Transitions {
  const families: Transitions['families'] = {}, techniques: Transitions['techniques'] = {};
  const openings: Record<string, number> = {}, endings: Record<string, number> = {};
  const pieces: Transitions['pieces'] = [];
  const grams = new Map<string, { keys: string[]; count: number; where: string[] }>();
  const inc = (o: Record<string, Record<string, number>>, a: string, b: string) => { (o[a] ??= {})[b] = (o[a][b] ?? 0) + 1; };
  for (const p of m.patterns) {
    if (!p.vintage) continue;
    for (const piece of p.pieces) {
      const rs = piece.rounds;
      if (!rs.length) continue;
      openings[rs[0].family] = (openings[rs[0].family] ?? 0) + 1;
      endings[rs[rs.length - 1].family] = (endings[rs[rs.length - 1].family] ?? 0) + 1;
      for (let i = 1; i < rs.length; i++) {
        inc(families, rs[i - 1].family, rs[i].family);
        inc(techniques, keyId(rs[i - 1].key), keyId(rs[i].key));
      }
      for (const n of [2, 3]) for (let i = 0; i + n <= rs.length; i++) {
        const keys = rs.slice(i, i + n).map((r) => r.key);
        if (new Set(keys).size === 1) continue;
        const k = keys.join(' → ');
        const g = grams.get(k) ?? { keys, count: 0, where: [] };
        g.count++; g.where.push(`${p.slug} ${rs[i].label}–${rs[i + n - 1].label.replace(/^Rnd /, '')}`);
        grams.set(k, g);
      }
      pieces.push({ slug: p.slug, book: p.book, year: p.year, order: piece.order, rounds: rs.length, diameterMm: Math.round(p.diameterMm), families: rs.map((r) => r.family) });
    }
  }
  const ngrams = [...grams.values()].filter((g) => g.count >= 2).sort((a, b) => b.count - a.count || b.keys.length - a.keys.length || (a.keys.join() < b.keys.join() ? -1 : 1));
  return { families, techniques, openings, endings, pieces, ngrams };
}

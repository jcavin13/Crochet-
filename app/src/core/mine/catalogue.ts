/**
 * The compact technique catalogue the app ships (`catalogue.json`, written by
 * `npm run mine:corpus`): techniques with provenance and coverage, the vintage pieces with their
 * technique sequences and "after …" reconstructions, and the priors the vintage sampler draws from.
 */
import type { DoilySpec, Entry, MotifId, RoundParams } from '../generate/types';
import type { Family } from './names';
import type { Mining, Range, Technique, Transitions } from './corpus';
import { keyId } from './corpus';
import type { Coverage, DesignerKeys } from './coverage';
import { coverageOf } from './coverage';
import type { Comparison, Reconstruction } from './reconstruct';
import type { Token } from './signature';

export interface CatTechnique {
  id: string;
  key: string;
  name: string;
  family: Family;
  description: string;
  count: number;
  vintageCount: number;
  ranges: Technique['ranges'];
  before: Record<string, number>;
  after: Record<string, number>;
  flat: Technique['flat'];
  coverage: Coverage;
  /** A designer layer that makes it and the params to pin ("add this as a round"). */
  layer?: { motif: MotifId; params: RoundParams };
  example: { entries: Entry[]; repeats: number; words: string; picots: number };
  occurrences: { slug: string; piece?: string; round: string; year?: number; book?: string; vintage: boolean; words: string; cls: string; e: number; slackOnly: boolean }[];
}

export interface CatRecon {
  spec: DoilySpec;
  layers: { motif: MotifId; from: number; to: number; how: 'exact' | 'approx' }[];
  notes: string[];
  exact: number;
  technique: number;
  total: number;
  added: number;
  rounds: { label: string; match: Comparison['rounds'][number]['match'] }[];
}

export interface CatPattern {
  slug: string;
  path: string;
  title: string;
  short: string;
  vintage: boolean;
  project: boolean;
  year?: number;
  book?: string;
  credit: string;
  confidence?: string;
  /** First sentence of the `notes:` header. */
  note?: string;
  /** Editorial choices from the notes header (sentences about readings, inferences, corrections). */
  choices: string[];
  order: number;
  rounds: number;
  diameterMm: number;
  pieces: { name: string; sequence: string[] }[];
  recon?: CatRecon;
}

export interface LayerPriors {
  /** Layer motif → next layer motif → count; '$end' closes the piece. */
  next: Record<string, Record<string, number>>;
  openings: Record<string, number>;
  /** Symmetry order → count. */
  symmetry: Record<string, number>;
  /** Rounds in a piece → count. */
  rounds: Record<string, number>;
  /** Values the reconstructions pinned, per layer and parameter (the "character" of the vintage pieces). */
  params: Record<string, Record<string, (number | string)[]>>;
  pieces: number;
}

export interface Catalogue {
  version: 1;
  counts: {
    patterns: number; vintagePatterns: number; projects: number; rounds: number; vintageRounds: number;
    techniques: number; vintageTechniques: number;
    coverage: Record<Coverage['status'], number>;
    vintageCoverage: Record<Coverage['status'], number>;
  };
  techniques: CatTechnique[];
  patterns: CatPattern[];
  families: Transitions['families'];
  openings: Transitions['openings'];
  endings: Transitions['endings'];
  ngrams: Transitions['ngrams'];
  /** Priors over designer layers for the vintage sampler: all books, and per book with ≥ 3 pieces. */
  priors: { all: LayerPriors; books: Record<string, LayerPriors> };
}

/* ------------------------------------------------------------------ building */

/** Designer entries for drawing a unit (picots are not entries; they are counted). */
export function unitEntries(unit: Token[]): { entries: Entry[]; picots: number } {
  const entries: Entry[] = [];
  let picots = 0;
  const st = (base: string): Entry => {
    const b = base.split(':')[0];
    if (/cl$/.test(b)) return { kind: 'st', type: (/^tr/.test(b) ? 'tr' : 'dc'), cluster: true };
    if (/^puff/.test(b)) return { kind: 'st', type: 'puff' };
    if (/^pc/.test(b)) return { kind: 'st', type: 'popcorn' };
    const p = /^([a-z]+?)\d+tog$/.exec(b)?.[1] ?? b;
    const t = (['sc', 'hdc', 'dc', 'tr', 'dtr'].includes(p) ? p : p === 'slst' ? 'sc' : 'dc') as 'sc';
    return { kind: 'st', type: t };
  };
  for (const t of unit) {
    if (entries.length >= 40) break;
    if (t.t === 'C' || t.t === 'R') entries.push({ kind: 'sp', len: t.n });
    else if (t.t === 'P') picots++;
    else if (t.t === 'E') for (let i = 0; i < Math.min(t.n, 24); i++) entries.push(st(t.base));
    else for (const it of t.items) {
      if (it.k === 'st') for (let i = 0; i < Math.min(it.n, 24); i++) entries.push(st(it.base));
      else if (it.k === 'ch') entries.push({ kind: 'sp', len: it.n });
      else picots++;
    }
  }
  return { entries, picots };
}

const sentences = (s = '') => s.split(/(?<=[.;])\s+(?=[A-Z"'(])/).map((x) => x.trim()).filter(Boolean);

export function buildCatalogue(
  m: Mining, tr: Transitions, keys: DesignerKeys,
  recons: Map<string, { rec: Reconstruction; cmp: Comparison }>,
): Catalogue {
  // a designer layer for each technique: from the reconstructions (the layer that made it), else a covering motif
  const layerOf = new Map<string, { motif: MotifId; params: RoundParams }>();
  for (const { rec } of recons.values()) {
    const p = m.patterns.find((x) => x.slug === rec.slug)!;
    for (const l of rec.layers) {
      if (l.how !== 'exact') continue;
      for (let k = l.from; k <= l.to; k++) {
        const key = p.pieces[0].rounds[k]?.key;
        if (key && !layerOf.has(key)) layerOf.set(key, { motif: l.spec.motif, params: l.spec.params ?? {} });
      }
    }
  }
  const techniques: CatTechnique[] = m.techniques.map((t) => {
    const coverage = coverageOf(t, keys);
    // fully covered: the existing motif; otherwise the layer that rebuilt it in a reconstruction, or a vintage layer
    const rec = layerOf.get(t.key);
    const layer = coverage.status === 'yes'
      ? (rec && coverage.by.includes(rec.motif) ? rec : { motif: coverage.by[0], params: {} })
      : rec ?? (coverage.layers[0] ?? coverage.by[0] ? { motif: (coverage.layers[0] ?? coverage.by[0])!, params: {} } : undefined);
    const ex = unitEntries(t.example.unit);
    return {
      id: t.id, key: t.key, name: t.name, family: t.family, description: t.description, count: t.count, vintageCount: t.vintageCount,
      ranges: t.ranges, before: t.before, after: t.after, flat: { ...t.flat, eLo: round3(t.flat.eLo), eHi: round3(t.flat.eHi) }, coverage,
      ...(layer ? { layer } : {}),
      example: { entries: ex.entries, repeats: t.example.repeats, words: t.example.words, picots: ex.picots },
      // every vintage occurrence; a few of the others (the original corpus is listed in the report)
      occurrences: [...t.occurrences.filter((o) => o.vintage), ...t.occurrences.filter((o) => !o.vintage).slice(0, 3)].map(({ coverage: _c, repeats: _r, ...o }) => o),
    };
  });
  const tally = (ts: CatTechnique[]) => {
    const c: Record<Coverage['status'], number> = { yes: 0, partly: 0, layer: 0, no: 0 };
    for (const t of ts) c[t.coverage.status]++;
    return c;
  };
  const patterns: CatPattern[] = m.patterns.map((p) => {
    const rc = recons.get(p.slug);
    const notes = sentences(p.notes);
    return {
      slug: p.slug, path: p.path, title: p.title, short: p.short, vintage: p.vintage, project: p.project, year: p.year, book: p.book,
      credit: p.credit, confidence: p.confidence, note: notes[0],
      choices: notes.filter((s) => /\b(read as|inference|inferred|corrected|is written|are written|written as|cannot|reading|transcribed|translated|kept in|assumed|interpreted|not stated|the book gives|as written)\b/i.test(s)).slice(0, 8),
      order: p.pieces[0]?.order ?? 1, rounds: p.pieces.reduce((a, x) => a + x.rounds.length, 0), diameterMm: Math.round(p.diameterMm),
      pieces: p.pieces.map((x) => ({ name: x.name, sequence: x.rounds.map((r) => keyId(r.key)) })),
      ...(rc ? {
        recon: {
          spec: rc.rec.spec, notes: rc.rec.notes, exact: rc.cmp.exact, technique: rc.cmp.technique, total: rc.cmp.total, added: rc.cmp.added,
          layers: rc.rec.layers.map((l) => ({ motif: l.spec.motif, from: l.from, to: l.to, how: l.how })),
          rounds: rc.cmp.rounds.map((r) => ({ label: r.label, match: r.match })),
        },
      } : {}),
    };
  });
  const vin = m.patterns.filter((p) => p.vintage);
  const roundsOf = (ps: typeof m.patterns) => ps.reduce((a, p) => a + p.pieces.reduce((b, x) => b + x.rounds.length, 0), 0);
  // priors over designer layers, from the reconstructions
  const priorsOf = (slugs: string[]): LayerPriors => {
    const pr: LayerPriors = { next: {}, openings: {}, symmetry: {}, rounds: {}, params: {}, pieces: 0 };
    for (const s of slugs) {
      const rc = recons.get(s);
      if (!rc) continue;
      pr.pieces++;
      const seq = rc.rec.layers.map((l) => l.spec.motif as string);
      pr.openings[seq[0]] = (pr.openings[seq[0]] ?? 0) + 1;
      // each transition counts once per piece: Lambert's seventeen increase rounds are one habit, not seventeen votes
      const seen = new Set<string>();
      for (let i = 0; i < seq.length; i++) {
        const a = seq[i], b = i + 1 < seq.length ? seq[i + 1] : '$end';
        if (seen.has(`${a}>${b}`)) continue;
        seen.add(`${a}>${b}`);
        (pr.next[a] ??= {})[b] = (pr.next[a][b] ?? 0) + 1;
      }
      const n = String(rc.rec.spec.symmetry);
      pr.symmetry[n] = (pr.symmetry[n] ?? 0) + 1;
      const k = String(rc.cmp.total);
      pr.rounds[k] = (pr.rounds[k] ?? 0) + 1;
      for (const l of rc.rec.layers) {
        for (const [key, v] of Object.entries(l.spec.params ?? {})) {
          if (key.includes('@') || key === 'per' || key === 'ringCh') continue;
          const list = ((pr.params[l.spec.motif] ??= {})[key] ??= []);
          list.push(v);
        }
      }
    }
    return pr;
  };
  const vinSlugs = vin.filter((p) => !p.project).map((p) => p.slug);
  const books: Record<string, LayerPriors> = {};
  const byBook = new Map<string, string[]>();
  for (const p of vin) if (!p.project && p.book) byBook.set(p.book, [...(byBook.get(p.book) ?? []), p.slug]);
  for (const [b, slugs] of [...byBook].sort()) if (slugs.length >= 3) books[b] = priorsOf(slugs);
  return {
    version: 1,
    counts: {
      patterns: m.patterns.length, vintagePatterns: vin.length, projects: m.patterns.filter((p) => p.project).length,
      rounds: roundsOf(m.patterns), vintageRounds: roundsOf(vin),
      techniques: techniques.length, vintageTechniques: techniques.filter((t) => t.vintageCount > 0).length,
      coverage: tally(techniques), vintageCoverage: tally(techniques.filter((t) => t.vintageCount > 0)),
    },
    techniques, patterns,
    families: tr.families, openings: tr.openings, endings: tr.endings, ngrams: tr.ngrams.slice(0, 30),
    priors: { all: priorsOf(vinSlugs), books },
  };
}

const round3 = (x: number) => Math.round(x * 1000) / 1000;
export type { Range };

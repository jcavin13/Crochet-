/**
 * Ovals (round catalogue #10, C&D 1915 Figs. 41 and 70; docs/oval_rounds_note.md): a foundation chain
 * worked round both sides (notation 3.9 "working along the other side of the chain"), then rounds that
 * work one stitch over each stitch of the two straight sides and put all their increases round the two
 * ends, which grow as half discs.
 *
 * Not the sector engine of generate.ts: an oval is two sectors (a side and an end each), which the
 * plan / mirror / emit path does not take (`MIN_SYMMETRY` = 3). Each round is solved here against the
 * real check instead: the increases at each end are chosen by compiling the pattern so far and reading
 * `analyzeFlatness` (rule v0.4.3 judges ovals: the circle rule on the total, and the side stitches
 * within 10 % or one stitch per side of the round below, `core/flatness/oval.ts`). Pure and
 * deterministic; the designer offers it as the "oval start" with its own presets.
 */
import { compilePattern, generatedNotation2 } from '../notation';
import { analyzeFlatness } from '../flatness';
import { analyzeSymmetry } from '../symmetry';
import { stitchParam, type ParamSet } from '../params';
import { yarnOf } from './generate';
import type { GenerateResult, GeneratedRound, MotifId } from './types';

export type OvalStitch = 'sc' | 'hdc' | 'dc';

/** One round after the start. */
export type OvalRound =
  /** a solid round: one stitch over each stitch (or ch-1 space) of the sides, the increases at the ends */
  | { kind: 'solid'; st: OvalStitch }
  /** a beading: `dc, ch 1, sk 1` along the sides, `dc, ch 1` over each end stitch (some ends skip or double) */
  | { kind: 'beading' }
  /** an sc edge with a picot after every `every` sc (the ends increased as an sc round) */
  | { kind: 'picot'; every: number };

export interface OvalSpec {
  /** Stitches along each straight side of round 1 (the foundation chain less its two end chains). */
  length: number;
  /** The stitch of round 1 (`7 dc in 4th ch from hook …` in the dc form). */
  st: OvalStitch;
  rounds: OvalRound[];
}

/** One element of a round: a stitch or a chain space, standing over a side or an end. */
type OvalPart = 'side' | 'end';
interface El { kind: 'st' | 'sp'; part: OvalPart }
/** One action of a round over one element below. */
interface Act { take: number; text: (where: string) => string; out: El[] }

const STITCHES_IN_DISC: Record<OvalStitch, number> = { sc: 6, hdc: 8, dc: 12 };
const SKIP_FROM_HOOK: Record<OvalStitch, number> = { sc: 2, hdc: 3, dc: 4 };
const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

/**
 * The k (of m) positions that take an increase, spread evenly and symmetrically about the end's
 * middle: position j and m − 1 − j together, the middle one alone when k and m are odd (issues G12:
 * the even spread `⌊(i + ½)·m / k⌋` put a pair of an end's increases one place off its middle, so
 * every oval lost its mirror at its second increase round). An odd k on an even end has no symmetric
 * spread; it keeps the even one.
 */
function spreadIncreases(m: number, k: number): boolean[] {
  const out = Array<boolean>(m).fill(false);
  if (k <= 0) return out;
  if (k >= m) return out.fill(true);
  if (k % 2 === 0 || m % 2 === 1) {
    for (let i = 0; i < Math.floor(k / 2); i++) {
      const j = Math.floor(((i + 0.5) * m) / k);
      out[j] = true;
      out[m - 1 - j] = true;
    }
    if (k % 2) out[(m - 1) / 2] = true;
    if (out.filter(Boolean).length === k) return out;
    out.fill(false);
  }
  for (let i = 0; i < k; i++) out[Math.min(m - 1, Math.floor(((i + 0.5) * m) / k))] = true;
  return out;
}

/**
 * Where the picots of an edge go: after which actions, spread about every `every` stitches within
 * each run of actions over one part (a side or an end) and symmetric about the run's middle, so the
 * edge keeps the oval's two mirrors (issues G12: a running count from the round start broke even the
 * half turn). `parts` and `sts` per action; the runs are read round the circle.
 */
function picotPlaces(parts: OvalPart[], sts: number[], every: number): Set<number> {
  const n = parts.length;
  const out = new Set<number>();
  const start = parts.findIndex((p, i) => p !== parts[(i - 1 + n) % n]);
  if (start < 0) return out;
  for (let i = 0; i < n;) {
    const s = (start + i) % n;
    let r = 1;
    while (i + r < n && parts[(start + i + r) % n] === parts[s]) r++;
    const idx = Array.from({ length: r }, (_, j) => (s + j) % n);
    const S = idx.reduce((a, j) => a + sts[j], 0);
    // after action t of the run (t = 0 … r − 2: inside the run); t mirrors r − 2 − t
    const cum: number[] = [];
    idx.reduce((a, j, t) => (cum[t] = a + sts[j]), 0);
    let q = Math.round(S / every);
    if (q % 2 === 1 && r % 2 === 1) q--;
    q = Math.min(q, r - 1);
    const pick = new Set<number>();
    for (let k = 0; k < Math.floor(q / 2); k++) {
      const want = ((k + 0.5) * S) / q;
      let t = 0;
      for (let u = 0; u < r - 1; u++) if (Math.abs(cum[u] - want) < Math.abs(cum[t] - want)) t = u;
      if (t >= r - 2 - t) break;
      pick.add(t); pick.add(r - 2 - t);
    }
    if (q % 2 === 1) pick.add((r - 2) / 2);
    for (const t of pick) out.add(idx[t]);
    i += r;
  }
  return out;
}

/** Runs of consecutive elements standing over an end, read round the circle: [start, length]. */
function endRuns(els: El[]): [number, number][] {
  const n = els.length;
  const start = els.findIndex((e, i) => e.part === 'end' && els[(i - 1 + n) % n].part !== 'end');
  if (start < 0) return [];
  const runs: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const j = (start + i) % n;
    if (els[j].part !== 'end') continue;
    const last = runs[runs.length - 1];
    if (last && (last[0] + last[1]) % n === j) last[1]++;
    else runs.push([j, 1]);
  }
  return runs;
}

/** Per element below, how many extra stitches the end puts there (k per end, spread). */
function extraPerElement(els: El[], k: number): number[] {
  const extra = Array<number>(els.length).fill(0);
  for (const [s, len] of endRuns(els)) {
    const twice = k > len;
    const pos = spreadIncreases(len, twice ? k - len : k);
    for (let i = 0; i < len; i++) extra[(s + i) % els.length] = (twice ? 1 : 0) + (pos[i] ? 1 : 0);
  }
  return extra;
}

const placeOf = (e: El) => (e.kind === 'st' ? 'st' : 'ch-1 sp');

/** The actions of a round with `k` increases at each end (beading: k extra beads, or −k skips). */
function roundActs(r: OvalRound, below: El[], k: number): Act[] | null {
  const extra = r.kind === 'beading' ? below.map(() => 0) : extraPerElement(below, k);
  if (r.kind === 'solid' || r.kind === 'picot') {
    const s = r.kind === 'solid' ? r.st : 'sc';
    const picots = r.kind === 'picot' ? picotPlaces(below.map((e) => e.part), extra.map((x) => 1 + x), r.every) : new Set<number>();
    return below.map((e, i) => {
      const n = 1 + extra[i];
      const out: El[] = Array.from({ length: n }, () => ({ kind: 'st', part: e.part }));
      const picot = picots.has(i);
      return { take: 1, out, text: (w) => `${n > 1 ? `${n} ${s}` : s} in ${w}${picot ? ', picot' : ''}` };
    });
  }
  // beading: on the sides `dc in next st, ch 1, sk 1`; over each end stitch `dc, ch 1`; k > 0 puts
  // a second bead on k end stitches, k < 0 skips one stitch after −k of them
  if (below.some((e) => e.kind !== 'st')) return null;
  const acts: Act[] = [];
  const runs = endRuns(below);
  const kind = new Map<number, 'double' | 'skip' | 'skipBefore'>();
  for (const [s, len] of runs) {
    const pos = spreadIncreases(len, Math.min(len, Math.abs(k)));
    for (let i = 0; i < len; i++) {
      if (!pos[i]) continue;
      // a skip past the end's middle is the mirror image of one before it: `sk next st, dc in next
      // st, ch 1` (issues G12); never at the round's first stitch, which the round starts in
      const at = (s + i - 1 + below.length) % below.length;
      if (k < 0 && 2 * i > len - 1 && i > 0 && at !== 0 && !kind.has(at)) kind.set(at, 'skipBefore');
      else kind.set((s + i) % below.length, k > 0 ? 'double' : 'skip');
    }
  }
  // the beads along a side: each `dc, ch 1` over two stitches (`sk 1`) or over one, the dc landing
  // on stitches placed alike from either end of the side — the first and the last stitch included,
  // the gaps between them a palindrome of 2s with as few 1s as can be (issues G12: pairs from the
  // side's start left the dc half a stitch off the side's middle whenever the side was even)
  const gapsOf = (n: number): number[] => {
    const twos = (k: number) => Array<number>(k).fill(2);
    if (n % 2 === 0) return twos(n / 2);
    const p = (n - 1) / 2;
    if (p % 2 === 0) return [...twos(p / 2), 1, ...twos(p / 2)];
    const h = (n - 3) / 4, a = Math.floor(h / 2), b = h - a;
    return [...twos(a), 1, ...twos(b), 1, ...twos(b), 1, ...twos(a)];
  };
  const sideTakes = (L: number): number[] => [...gapsOf(L - 1), 1];
  let side: number[] = [];
  for (let i = 0; i < below.length;) {
    const e = below[i];
    if (e.part === 'side') {
      if (!side.length) { let L = 0; while (i + L < below.length && below[i + L].part === 'side') L++; side = sideTakes(L); }
      const pair = side.shift() === 2;
      acts.push({ take: pair ? 2 : 1, out: [{ kind: 'st', part: 'side' }, { kind: 'sp', part: 'side' }], text: (w) => `dc in ${w}, ch 1${pair ? ', sk next st' : ''}` });
      i += pair ? 2 : 1;
      continue;
    }
    const how = kind.get(i);
    if (how === 'skip' && i + 1 < below.length && below[i + 1].part === 'end') {
      acts.push({ take: 2, out: [{ kind: 'st', part: 'end' }, { kind: 'sp', part: 'end' }], text: (w) => `dc in ${w}, ch 1, sk next st` });
      i += 2;
    } else if (how === 'skipBefore' && i + 1 < below.length && below[i + 1].part === 'end') {
      acts.push({ take: 2, out: [{ kind: 'st', part: 'end' }, { kind: 'sp', part: 'end' }], text: (w) => `sk ${w}, dc in next st, ch 1` });
      i += 2;
    } else if (how === 'double') {
      acts.push({ take: 1, out: [{ kind: 'st', part: 'end' }, { kind: 'sp', part: 'end' }, { kind: 'st', part: 'end' }, { kind: 'sp', part: 'end' }], text: (w) => `(dc, ch 1, dc, ch 1) in ${w}` });
      i++;
    } else {
      acts.push({ take: 1, out: [{ kind: 'st', part: 'end' }, { kind: 'sp', part: 'end' }], text: (w) => `dc in ${w}, ch 1` });
      i++;
    }
  }
  // the chain space after an end's last bead stands where the side begins: labelled so, each part's
  // run is centred on the oval's axis (the end's beads about its middle bead, the side's about its
  // middle one), and the round above spreads its increases about the right place (issues G12)
  acts.forEach((act, j) => {
    const last = act.out[act.out.length - 1];
    if (last.part === 'end' && last.kind === 'sp' && acts[(j + 1) % acts.length].out[0].part === 'side') act.out[act.out.length - 1] = { ...last, part: 'side' };
  });
  return acts;
}

/** The round written out: its first stitch in the join's stitch, the turning-chain idiom of emit.ts. */
function writeRound(n: number, r: OvalRound, acts: Act[], below: El[]): { line: string; out: El[] } {
  const parts: string[] = [];
  const first = r.kind === 'solid' ? r.st : r.kind === 'picot' ? 'sc' : 'dc';
  let i = 0;
  const out: El[] = [];
  for (let a = 0; a < acts.length; a++) {
    const act = acts[a];
    const e = below[i];
    let t = act.text(a === 0 ? `same ${e.kind === 'st' ? 'st' : 'sp'}` : `next ${placeOf(e)}`);
    if (a === 0) {
      // `ch 3 (counts as dc)` for the first dc; `ch 1, sc in same st` / `ch 2, hdc in same st`
      if (first === 'dc') {
        const m = /^(\d+ )?dc in same st(.*)$/.exec(t);
        const nDc = m?.[1] ? Number(m[1]) : 1;
        if (m && nDc === 1 && m[2].startsWith(', ch 1')) t = `ch 4 (counts as dc, ch 1)${m[2].slice(', ch 1'.length)}`;
        else if (m) t = `ch 3 (counts as dc)${nDc > 1 ? `, ${nDc - 1 > 1 ? `${nDc - 1} dc` : 'dc'} in same st` : ''}${m[2]}`;
        else t = `ch 4 (counts as dc, ch 1), (dc, ch 1) in same st`;
      } else t = `ch ${first === 'sc' ? 1 : 2}, ${t}`;
    }
    parts.push(t);
    out.push(...act.out);
    i += act.take;
  }
  // fold runs: "sc in next st" into "sc in next N sts" (a picot after the run's last), and
  // "2 sc in next st" repeated into "2 sc in each of next N sts"
  const folded: string[] = [];
  for (const p of parts) {
    const prev = folded[folded.length - 1];
    const m = /^(sc|hdc|dc) in next st(, picot)?$/.exec(p);
    const pm = prev ? /^(sc|hdc|dc) in next (\d+ sts|st)$/.exec(prev) : null;
    if (m && pm && pm[1] === m[1]) {
      const c = pm[2] === 'st' ? 1 : Number(pm[2].split(' ')[0]);
      folded[folded.length - 1] = `${m[1]} in next ${c + 1} sts${m[2] ?? ''}`;
      continue;
    }
    const inc = /^(\d+ (?:sc|hdc|dc)) in next st$/.exec(p);
    const pinc = prev ? /^(\d+ (?:sc|hdc|dc)) in (?:next st|each of next (\d+) sts)$/.exec(prev) : null;
    if (inc && pinc && pinc[1] === inc[1]) {
      folded[folded.length - 1] = `${inc[1]} in each of next ${(pinc[2] ? Number(pinc[2]) : 1) + 1} sts`;
      continue;
    }
    folded.push(p);
  }
  const sts = out.filter((e) => e.kind === 'st').length;
  const sps = out.filter((e) => e.kind === 'sp').length;
  const count = sps ? `(${sts} sts, ${sps} ch-1 sps)` : `(${sts})`;
  return { line: `Rnd ${n}: ${folded.join(', ')}, join. ${count}`, out };
}

/** Round 1 and the elements it leaves. */
function startRound(o: OvalSpec): { foundation: string; line: string; out: El[] } {
  const L = Math.max(1, Math.round(o.length));
  const E = STITCHES_IN_DISC[o.st] / 2;
  const skip = SKIP_FROM_HOOK[o.st];
  const F = skip - 1 + 1 + L + 1;
  const s = o.st;
  const out: El[] = [
    { kind: 'st', part: 'end' },
    ...Array.from({ length: L }, () => ({ kind: 'st' as const, part: 'side' as const })),
    ...Array.from({ length: E }, () => ({ kind: 'st' as const, part: 'end' as const })),
    ...Array.from({ length: L }, () => ({ kind: 'st' as const, part: 'side' as const })),
    ...Array.from({ length: E - 1 }, () => ({ kind: 'st' as const, part: 'end' as const })),
  ];
  const line = `Rnd 1: ${s} in ${ord(skip)} ch from hook, ${s} in next ${L} chs, ${E} ${s} in next ch, working along the other side of the chain, ${s} in next ${L} chs, ${E - 1 > 1 ? `${E - 1} ${s}` : s} in next ch, join. (${2 * L + 2 * E})`;
  return { foundation: `Foundation: ch ${F}.`, line, out };
}

const MOTIF: Record<OvalRound['kind'], MotifId> = { solid: 'solid', beading: 'mesh', picot: 'picot' };

export interface OvalDesign {
  oval: OvalSpec;
  title?: string;
  terms?: 'US' | 'UK';
  seed?: number;
}

/**
 * The oval written and solved: for every round the increases at each end that the real check calls
 * flat (closest to e = 0), tried from none up to twice the end's stitches.
 */
export function generateOval(d: OvalDesign, params: ParamSet): GenerateResult {
  const o = d.oval;
  const terms = d.terms ?? 'US';
  const width = stitchParam(params, o.st).width;
  const title = d.title?.trim() || `Oval ${o.st === 'sc' ? 'mat' : 'doily'}, ${o.rounds.length + 1} rounds`;
  const head = [
    '# Generated by the doily designer (oval start). Edit freely: it is ordinary notation.',
    `title: ${title}`,
    `terms: ${terms}`,
    `hook: ${params.hook_mm}mm`,
    `params: ${params.id}`,
    'source: generated by the designer (oval)',
    'license: CC0-1.0',
    `notes: An oval worked round both sides of a foundation chain: one stitch over each stitch of the straight sides, the increases at the two ends. Oval start after The Priscilla Crochet Book: Centrepieces and Doilies (1915), Figs. 41 and 70. About ${Math.round((o.length * width) / 10)} cm of straight side.`,
    'symmetry: D2',
    '',
  ];
  const start = startRound(o);
  const lines = [start.foundation, start.line];
  let below = start.out;
  const rawText = (ls: string[]) => [...head, ...ls].join('\n') + '\n';
  const check = (ls: string[]) => {
    const c = compilePattern(generatedNotation2(rawText(ls)).text);
    return c.pattern ? { c, f: analyzeFlatness(c.pattern.graph, params, { rule: 'v0.4.4' }) } : null;
  };
  o.rounds.forEach((r, i) => {
    const ends = endRuns(below).map(([, len]) => len);
    const m = Math.max(1, ...ends);
    const ks = r.kind === 'beading' ? Array.from({ length: 2 * m + 1 }, (_, j) => j - m) : Array.from({ length: 2 * m + 1 }, (_, j) => j);
    let best: { score: number; line: string; out: El[] } | null = null;
    for (const k of ks) {
      const acts = roundActs(r, below, k);
      if (!acts) continue;
      const w = writeRound(i + 2, r, acts, below);
      const res = check([...lines, w.line]);
      if (!res) continue;
      const fr = res.f.rounds[res.f.rounds.length - 1];
      const bad = res.c.diagnostics.some((x) => x.severity === 'error') ? 100 : 0;
      // flat as a plain round: not by its fans scalloping the edge, its stitches packed on a chain,
      // loose chain loops or blocking — each leaves the next round too much to take up
      const plain = (fr.slackOnly ? 0.5 : 0) + (fr.afterBlocking ? 0.3 : 0) + (fr.fit?.kind === 'scallop' ? 0.5 : 0) + (fr.fit?.packed ? 0.3 : 0);
      // an odd number of increases on an end of even length cannot sit symmetrically about the end's
      // middle (the oval loses its mirrors): preferred only when no symmetric count is as flat
      // (a beading's skip, `dc, ch 1, sk next st`, is never its own mirror image)
      const lopsided = ends.some((len) => (len % 2 === 0 || r.kind === 'beading' && k < 0) && Math.abs(k) % 2 === 1 && Math.abs(k) < len) ? 0.25 : 0;
      const score = bad + (fr.class === 'flat' ? 0 : 10) + plain + Math.abs(fr.e) + lopsided;
      if (!best || score < best.score - 1e-9) best = { score, line: w.line, out: w.out };
      // more increases only make it fuller: stop once past flat with a flat round in hand
      if (best.score < 10 && fr.e > 0 && (fr.class !== 'flat' || plain > 0)) break;
    }
    if (best) { lines.push(best.line); below = best.out; }
  });
  // the last round fastens off
  const conv = generatedNotation2(rawText(lines).replace(/(\n[^\n]*)\. (\([^\n]*\))\n$/, '$1. Fasten off. $2\n'));
  let text = conv.text;
  let compiled = compilePattern(text);
  // the symmetry declared is the symmetry the stitches have (engine 6's rule): the two ends are worked
  // from a round start that walks, so an oval is often only near-D2; declare what the check finds.
  // Generators v7: the check reads the foundation chain as a line (as the symmetry page does), so the
  // half turn of an oval is recognised (the frozen oval presets keep the text the ring reading gave)
  if (compiled.pattern) {
    const got = analyzeSymmetry(compiled.pattern.graph, { intended: 'D2' }).group;
    if (got !== 'D2') {
      text = text.replace(/^symmetry: D2\n/m, /^[CD]\d+$/.test(got) && got !== 'C1' ? `symmetry: ${got}\n` : '');
      compiled = compilePattern(text);
    }
  }
  const diagnostics = compiled.diagnostics.filter((x) => x.severity !== 'info').map((x) => ({ severity: x.severity, code: x.code, message: x.message }));
  const pattern = compiled.pattern;
  // generators v7: judged by the rule the app displays (v0.4.4)
  const flatness = pattern ? analyzeFlatness(pattern.graph, params, { rule: 'v0.4.4' }) : undefined;
  const roundLines = text.split('\n').filter((l) => /^Rnd \d+/.test(l));
  const kinds: OvalRound[] = [{ kind: 'solid', st: o.st }, ...o.rounds];
  const rounds: GeneratedRound[] = roundLines.map((line, i) => {
    const f = flatness?.rounds[i + 1];
    const gr = pattern?.graph.rounds[i + 1];
    const k = kinds[i];
    return {
      number: i + 1, motif: i === 0 ? 'centre' : MOTIF[k.kind], params: { ...(k.kind === 'solid' ? { st: k.st } : {}), ...(k.kind === 'picot' ? { every: k.every } : {}), ...(i === 0 ? { length: o.length } : {}) }, source: i,
      e: f?.e ?? 0, eMin: f?.eMin ?? 0, eMax: f?.eMax ?? 0, class: f?.class ?? 'n/a', aim: 'flat', slackOnly: f?.slackOnly || undefined, afterBlocking: f?.afterBlocking || undefined,
      stitches: gr?.stitchCount ?? 0, spaces: 0, message: f?.message ?? '', text: line, repeats: 2, entries: [], rho: f?.rho ?? 0, r: f?.r ?? 0,
    };
  });
  const warnings = rounds.filter((r) => r.class !== 'flat').map((r) => r.message).filter(Boolean);
  for (const x of diagnostics) warnings.push(`Compiler ${x.severity}: ${x.message}`);
  const last = flatness?.rounds[flatness.rounds.length - 1];
  const y = pattern ? yarnOf(pattern, params) : { meters: 0, grams: 0 };
  return {
    text, pattern, flatness, rounds, warnings, diagnostics,
    stats: { rounds: rounds.length, stitches: rounds.reduce((a, r) => a + r.stitches, 0), chains: pattern ? pattern.graph.nodes.filter((nd) => nd.type === 'ch').length : 0, diameterMm: 2 * (last?.r ?? 0), yarnM: y.meters, yarnG: y.grams },
  };
}

/** Oval presets of the doily designer (thread, then a cotton mat). */
export const OVAL_PRESETS: { id: string; label: string; blurb: string; oval: OvalSpec; title: string }[] = [
  {
    id: 'oval-mat-sc', label: 'Oval mat', title: 'Oval mat',
    blurb: 'After The Priscilla Crochet Book: Centrepieces and Doilies (1915), Fig. 70. An sc oval round a foundation chain: one sc in each stitch along the straight sides, all the increases at the two ends, and a picot edge.',
    oval: { length: 16, st: 'sc', rounds: [{ kind: 'solid', st: 'sc' }, { kind: 'solid', st: 'sc' }, { kind: 'solid', st: 'sc' }, { kind: 'solid', st: 'sc' }, { kind: 'solid', st: 'sc' }, { kind: 'picot', every: 3 }] },
  },
  {
    id: 'oval-beaded', label: 'Beaded oval', title: 'Beaded oval doily',
    blurb: 'After The Priscilla Crochet Book: Centrepieces and Doilies (1915), Fig. 41. A dc oval round a foundation chain, a beading of dc and ch 1, a dc round over it and a picot edge — the increases always at the ends.',
    oval: { length: 14, st: 'dc', rounds: [{ kind: 'solid', st: 'dc' }, { kind: 'beading' }, { kind: 'solid', st: 'dc' }, { kind: 'solid', st: 'sc' }, { kind: 'picot', every: 4 }] },
  },
  {
    id: 'oval-runner', label: 'Long oval', title: 'Long oval mat',
    blurb: 'A long hdc oval for a tray or runner: hdc rounds with the increases at the ends, two beadings with a dc round between, and a picot edge.',
    oval: { length: 30, st: 'hdc', rounds: [{ kind: 'solid', st: 'hdc' }, { kind: 'solid', st: 'hdc' }, { kind: 'beading' }, { kind: 'solid', st: 'dc' }, { kind: 'beading' }, { kind: 'solid', st: 'sc' }, { kind: 'picot', every: 3 }] },
  },
];

/**
 * A litter of doilies: six young of two parents. A doily is a stack of layers from the centre out, so a child takes runs of layers from both, and is then
 * solved again round by round by the designer itself (core/generate): new counts, new chains, every round flat by the app's own rule. A child that
 * does not come out flat is not shown; another is tried. Pure; no DOM. The same parents and number give the same six.
 */
import { generateDoily, MAX_SYMMETRY, MOTIFS, planDoily, prng, PRESETS, randomSpec, spanOf, type DoilySpec, type GenerateResult, type MotifId, type RoundParams, type RoundSpec } from '../generate';
import { realMissesOf } from '../generate/generate';
import { paramSetById, paramsFile } from '../params';
import { childId, hash, inOrder, LITTER, type Gift, type Giver } from './kin';
import { DOILY_WORDS, LACE_END, LACE_FRONT } from './names';

export interface DoilyKin { id: string; spec: DoilySpec; words: readonly [string, string] }
/** `givers`: whose each round of the finished pattern is, for the picture. */
export interface DoilyBaby extends DoilyKin { title: string; gifts: Gift[]; result: GenerateResult; givers: Giver[] }
export interface DoilyWish { paramsId?: string }
/** The thread a family is made in when nothing else is said: the one the doily designer starts with. */
export const DOILY_THREAD = 'thread-10_1.5mm';

type Side = 'a' | 'b';
type Layer = RoundSpec & { by: Giver };
const other = (s: Side): Side => (s === 'a' ? 'b' : 'a');

/** Layers that every doily has some of: they tell nobody whose child it is. */
const PLAIN: ReadonlySet<MotifId> = new Set<MotifId>(['centre', 'hub', 'solid', 'mesh', 'filler', 'arches', 'spokes', 'moss', 'net']);
/** Layers only good for the last round. */
const EDGES: ReadonlySet<MotifId> = new Set<MotifId>(['picot', 'crab', 'fringe', 'flames', 'picotloops', 'rim', 'scallops', 'picotjoin', 'points', 'gradpoints', 'crownpoint']);
/** What gives a layer its look; every other number is only where the solver starts, for it was right beside other rounds. */
const LOOKS = /^(style|st|kind|form|base|petal|finish|cover|crown|open|tiers|rounds|picots|between|leaf|shape|edge|dir|lean)(@\d+)?$/;

function layersOf(spec: DoilySpec, by: Side): Layer[] {
  return spec.rounds.map(({ params, prefer, motif }) => {
    const keep: RoundParams = {}, soft: RoundParams = { ...prefer };
    for (const [k, v] of Object.entries(params ?? {})) if (LOOKS.test(k)) keep[k] = v; else soft[k] = v;
    return { motif, by, ...(Object.keys(keep).length ? { params: keep } : {}), ...(Object.keys(soft).length ? { prefer: soft } : {}) };
  });
}
interface Parts { start: Layer[]; inner: Layer[]; outer: Layer[]; edge: Layer[] }
/** The beginning (the centre and what stands on it), the inner and the outer half of what follows, and the last round. */
function partsOf(L: Layer[], cut: number): Parts {
  const n = L.length, tail = n > 2 && (EDGES.has(L[n - 1].motif) || MOTIFS[L[n - 1].motif].texture === 'edge' || !PLAIN.has(L[n - 1].motif)) ? 1 : 0, first = Math.max(1, Math.min(n - tail - 1, Math.round(0.24 * n))), mid = L.slice(first, n - tail), h = Math.max(0, Math.min(mid.length, Math.round(mid.length / 2) + cut));
  return { start: L.slice(0, first), inner: mid.slice(0, h), outer: mid.slice(h), edge: L.slice(n - tail) };
}
/** Six ways to put two together; each litter has all of them, dealt anew. */
const WAYS = ['a within b', 'b within a', 'a with a ring of b', 'b with a ring of a', 'by turns, a first', 'by turns, b first'] as const;
/** Rounds a layer takes, about. */
const span = (r: RoundSpec) => { try { return spanOf(r); } catch { return 1; } };
/** Layers that go on from one another without a gap in the pattern: no two alike side by side, one centre, edges only outside. */
function tidy(L: Layer[], most: number): Layer[] {
  const out: Layer[] = [];
  L.forEach((r, k) => { if (k && (r.motif === 'centre' || r.motif === 'hub')) return; if (k < L.length - 1 && EDGES.has(r.motif)) return; const last = out[out.length - 1]; if (last && last.motif === r.motif && last.by !== r.by && PLAIN.has(r.motif)) return; out.push(r); });
  // too many: the plain ones in the middle go first
  while (out.reduce((s, r) => s + span(r), 0) > most && out.length > 4) {
    const at = out.map((r, k) => ({ r, k })).filter(({ r, k }) => k > 1 && k < out.length - 1 && PLAIN.has(r.motif)), pick = at.length ? at[Math.floor(at.length / 2)].k : Math.floor(out.length / 2);
    out.splice(pick, 1);
  }
  return out;
}

interface Plan { spec: DoilySpec; layers: Layer[]; marks: string[]; score: number; fresh?: string }
function compose(rnd: () => number, way: (typeof WAYS)[number], S: Record<Side, DoilySpec>): Plan {
  const flip = way.startsWith('b') || way === 'by turns, b first', x: Side = flip ? 'b' : 'a', y = other(x), often = (p: number) => rnd() < p, int = (n: number) => Math.floor(rnd() * n);
  const LX = layersOf(S[x], x), LY = layersOf(S[y], y), X = partsOf(LX, int(3) - 1), Y = partsOf(LY, int(3) - 1), marked = (L: Layer[]) => L.filter((r) => !PLAIN.has(r.motif) && !EDGES.has(r.motif));
  let L: Layer[];
  if (way.includes('within')) L = [...X.start, ...X.inner, ...(often(0.5) ? X.outer.slice(0, 1) : []), ...(Y.outer.length > 1 || !Y.inner.length ? Y.outer : [...Y.inner.slice(-1), ...Y.outer]), ...Y.edge];
  else if (way.includes('ring')) {
    const own = marked(LY), some = own.length ? own.slice(int(own.length)).slice(0, 2) : Y.inner.slice(0, 2), at = LY.indexOf(some[0]), next = LY[at + some.length];
    L = [...X.start, ...X.inner, ...some, ...(next && PLAIN.has(next.motif) && next.motif !== 'solid' ? [next] : []), ...X.outer, ...(often(0.5) ? X.edge : Y.edge)];
  } else L = [...X.start, ...Y.inner, ...X.outer, ...Y.edge];
  let fresh: string | undefined;
  if (often(0.22)) {
    // a small surprise: an edge neither has
    const may = (['picot', 'crab', 'fringe', 'picotarch', 'fans'] as MotifId[]).filter((m) => !LX.some((r) => r.motif === m) && !LY.some((r) => r.motif === m)), m = may.length ? may[int(may.length)] : undefined;
    if (m) { if (EDGES.has(L[L.length - 1].motif)) L = L.slice(0, -1); L = [...L, { motif: m, by: 'new', ...(m === 'fans' ? { params: { form: 'scallop' } } : {}) }]; fresh = `${MOTIFS[m].label.toLowerCase()} at the edge`; }
  }
  const rounds = (q: Layer[]) => q.reduce((s, r) => s + span(r), 0), most = Math.max(7, Math.min(16, Math.round(0.6 * (rounds(LX) + rounds(LY)) + 1)));
  L = tidy(L, most);
  const pick = often(way.includes('ring') ? 0.75 : 0.5) ? x : y, n = Math.min(MAX_SYMMETRY, S[pick].symmetry), lacy = ((S.a.style?.lacy ?? 0.6) + (S.b.style?.lacy ?? 0.6)) / 2, leans = L.some((r) => MOTIFS[r.motif].leans);
  const spec: DoilySpec = { symmetry: n, rounds: L.map(({ by: _by, ...r }) => r), target: { shape: 'flat' }, style: { lacy: Math.round(lacy * 20) / 20, heights: ['sc', 'hdc', 'dc', 'tr'] }, mirror: !leans, engine: 9 };
  const w: Record<Side, number> = { a: 0, b: 0 }; L.forEach((r) => { if (r.by === 'a' || r.by === 'b') w[r.by] += (PLAIN.has(r.motif) ? 0.45 : 1.5) * Math.min(3, span(r)) ** 0.5; });
  const only = (s: Side) => L.some((r) => r.by === s && !PLAIN.has(r.motif)), share = Math.min(w.a, w.b) / Math.max(1e-6, w.a + w.b);
  return { spec, layers: L, marks: [...L.map((r, k) => `${k}${r.motif}${r.by}`), ...L.map((r) => r.motif), `n${n}`], score: 2 * Math.min(1, share / 0.42) + (only('a') ? 0.7 : 0) + (only('b') ? 0.7 : 0), ...(fresh ? { fresh } : {}) };
}
const unlike = (x: readonly string[], y: readonly string[]): number => { const a = new Set(x), b = new Set(y), both = [...a].filter((v) => b.has(v)).length; return 1 - both / Math.max(1, a.size + b.size - both); };

/** How many are put together for one child; how many of those are planned quickly, solved in full, and mended where a round misses. */
const DRAWS = 24, DRAWN = 12, SOLVED = 4, MENDED = 3;
/** Rounds off flat, errors, layers the solver had to leave out: 0 for a sound one. */
const faults = (r: GenerateResult): number => r.rounds.filter((q) => q.class !== 'flat' && q.class !== 'n/a').length + 10 * r.diagnostics.length + (r.pattern ? 0 : 100);

/** The six of litter `litter`, each ready as soon as it is asked for. */
export function* doilyLitter(first: DoilyKin, second: DoilyKin, litter: number, wish: DoilyWish = {}): Generator<DoilyBaby> {
  const [ia] = inOrder(first.id, second.id), [A, B] = first.id === ia ? [first, second] : [second, first], S: Record<Side, DoilySpec> = { a: A.spec, b: B.spec }, seed = hash(`${A.id}+${B.id}#${litter}`), deal = prng(seed), ways = [...WAYS];
  const params = paramSetById(wish.paramsId ?? DOILY_THREAD) ?? paramSetById(paramsFile.default_set)!;
  for (let k = ways.length - 1; k > 0; k--) { const j = Math.floor(deal() * (k + 1)); [ways[k], ways[j]] = [ways[j], ways[k]]; }
  const off = Math.floor(deal() * LACE_END.length), names: [string, string][] = [[A.words[0], B.words[1]], [B.words[0], A.words[1]], [A.words[0], LACE_END[off]], [LACE_FRONT[off], B.words[1]], [B.words[0], LACE_END[(off + 5) % LACE_END.length]], [LACE_FRONT[(off + 5) % LACE_FRONT.length], A.words[1]]];
  const before: Plan[] = [], texts = new Set<string>();
  for (let k = 0; k < LITTER; k++) {
    const rnd = prng(hash(`${seed}/${k}`)), all = Array.from({ length: DRAWS }, () => compose(rnd, ways[k], S)), rank = (p: Plan) => p.score + 1.5 * Math.min(1, ...before.map((q) => unlike(p.marks, q.marks)));
    const sorted = all.map((p, i) => ({ p, i, r: rank(p) })).sort((a, b) => b.r - a.r || a.i - b.i), seen = new Set<string>(); let best = undefined as { p: Plan; result: GenerateResult; bad: number } | undefined, solved = 0;
    const words = names[k][0] === names[k][1] ? [names[k][0], LACE_END[(off + 9) % LACE_END.length]] as const : names[k], title = words.join(' ');
    // first a quick plan of each, without mending: one that comes out flat at once is nearly always sound, and a hopeless one costs a hundredfold
    const quick: { p: Plan; miss: number; i: number }[] = [];
    const solve = (p: Plan) => {
      const spec = { ...p.spec, title }; let result: GenerateResult;
      try { result = generateDoily(spec, params); } catch { return; }
      // (a last round alone makes nobody a child of its parent)
      const own = (s: Side) => result.rounds.filter((r) => p.layers[r.source]?.by === s).length, slight = Math.min(own('a'), own('b')) < Math.max(2, 0.2 * result.rounds.length) ? 1.5 : 0;
      const lost = p.layers.filter((_, i) => !result.rounds.some((r) => r.source === i && !r.auto)).length, bad = faults(result) + slight + 3 * lost + (texts.has(shapeOf(result)) ? 2 : 0) + (p.spec.mirror && /^symmetry: C/m.test(result.text) ? 0.5 : 0);
      if (!best || bad < best.bad) best = { p: { ...p, spec }, result, bad };
    };
    for (const { p } of sorted) {
      const key = JSON.stringify(p.spec); if (seen.has(key)) continue; seen.add(key);
      if (quick.length >= DRAWN || solved >= SOLVED) break;
      let miss: number; try { miss = realMissesOf(p.spec, params, planDoily(p.spec, params, { backtrack: false })).length; } catch { continue; }
      if (miss) { quick.push({ p, miss, i: quick.length }); continue; }
      solve(p); solved++;
      if (best && best.bad < 1) break;
    }
    for (const { p } of quick.sort((u, v) => u.miss - v.miss || u.i - v.i).slice(0, MENDED)) { if (best && best.bad < 1) break; solve(p); }
    if (!best) continue;
    const { p, result } = best; before.push(p); texts.add(shapeOf(result));
    const givers = result.rounds.map((r): Giver => p.layers[r.source]?.by ?? 'both');
    yield { id: childId(A.id, B.id, litter, k + 1), spec: p.spec, words, title, result, givers, gifts: giftsOf(result, givers, p, S) };
  }
}
/** The stitches of a pattern without its name. */
const shapeOf = (r: GenerateResult) => r.rounds.map((q) => q.text.replace(/^[^:]*:/, '')).join('\n');
/** "Rounds 1 to 3: centre, spokes", and whose they are. */
function giftsOf(result: GenerateResult, givers: Giver[], p: Plan, S: Record<Side, DoilySpec>): Gift[] {
  const out: Gift[] = [], R = result.rounds;
  for (let i = 0; i < R.length;) {
    let j = i; while (j + 1 < R.length && givers[j + 1] === givers[i]) j++;
    const what = [...new Set(R.slice(i, j + 1).filter((r) => !r.auto).map((r) => MOTIFS[r.motif].label.toLowerCase()))].join(', ');
    out.push({ what: `${i === j ? `round ${R[i].number}` : `rounds ${R[i].number} to ${R[j].number}`}${what ? `: ${what}` : ''}`, by: givers[i] }); i = j + 1;
  }
  const n = p.spec.symmetry, a = S.a.symmetry === n, b = S.b.symmetry === n;
  out.push({ what: `${n} repeats round`, by: a === b ? 'both' : a ? 'a' : 'b' });
  return out;
}

/** A doily to begin a family with: one of the designer's presets that lies flat, or `s` and a number for a surprise. */
export const FIRST_DOILIES = PRESETS.filter((p) => !p.spec.target || p.spec.target.shape === 'flat');
export const surpriseId = (n: number) => `s${n}`;
export function firstDoily(id: string, paramsId = DOILY_THREAD): DoilyKin | null {
  const p = FIRST_DOILIES.find((x) => x.id === id);
  if (p) return { id, spec: p.spec, words: DOILY_WORDS[id] ?? [p.label.split(' ')[0], 'Lace'] };
  const m = /^s([1-9]\d{0,6})$/.exec(id); if (!m) return null;
  const n = Number(m[1]), h = hash(id), words = [LACE_FRONT[h % LACE_FRONT.length], LACE_END[(h >>> 8) % LACE_END.length]] as const;
  // (cut short: a grown "Surprise me" has 12 to 18 rounds, too many to tell its children's rounds apart by)
  return { id, spec: { ...randomSpec(n, { rounds: [8, 11], params: paramSetById(paramsId) ?? undefined }), title: words.join(' ') }, words };
}

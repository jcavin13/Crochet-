/** The stitch count written behind a round: "(24)", "[24 dc]", "- 36 sts", "12 dc and 12 ch-1 sps". */
import type { Graph, Terms } from '../graph/types';
import { nodeCounts } from '../graph/targets';
import { usType } from './write';
import { isP, isW, STITCHES, type Tok } from './words';

export interface CountPart { n: number; unit: 'st' | 'sp' | 'other' | string; len?: number; /** what is counted, when it is no stitch: petals, groups */ name?: string }
export interface Count { parts: CountPart[]; text: string; line: number }

const FILLER = ['total', 'in', 'all', 'now', 'have', 'you', 'should', 'will', 'a', 'of', 'the', 'made', 'for', 'and', 'at', 'end', 'rnd', 'row', 'count', 'makes', 'corner', 'each', 'complete', 'each2', 'altogether', 'giving', 'approx', 'around', 'approximately', 'plus'];

/** Words that are a count and nothing else. */
export function parseCount(t: Tok[]): Count | undefined {
  const w = t.filter((x) => !(x.k === 'p' && [',', ';', '.', '=', ':', '-', '–', '(', ')', '[', ']', '"'].includes(x.v)));
  if (!w.length || w.length > 24) return undefined;
  const parts: CountPart[] = [];
  let i = 0;
  while (i < w.length) {
    const c = w[i];
    if (c.k !== 'num') { if (c.k === 'word' && FILLER.includes(c.v)) { i++; continue; } return undefined; }
    const n = c.n!;
    i++;
    // the unit
    const a = w[i];
    // "6 5ch-sps"
    if (a?.k === 'num' && isW(w[i + 1], 'ch') && w[i + 1].tight && isW(w[i + 2], 'sp', 'lp')) { parts.push({ n, unit: 'sp', len: a.n! }); i += 3; continue; }
    // "12 5-dc groups"
    if (a?.k === 'num' && (w[i + 1]?.k === 'stitch' || w[i + 1]?.k === 'special') && w.length > i + 2 && w[i + 2].k === 'word' && /^(?:group|groups|set|sets|cluster|fan|fans|scallops?|petals?|blocks?)$/.test(w[i + 2].v)) { parts.push({ n, unit: 'other', name: w[i + 2].raw }); i += 3; continue; }
    if (!a || a.k === 'num') { parts.push({ n, unit: 'st' }); continue; }
    // "4 x 3-dc clusters"
    if (isW(a, 'x') && w.length > i + 1) { if (w.slice(i + 1).every((x) => x.k === 'num' || x.k === 'stitch' || x.k === 'special' || isW(x, 'group', 'groups', 'st'))) { parts.push({ n, unit: 'other' }); i = w.length; continue; } return undefined; }
    if (isW(a, 'ch')) {
      let len: number | undefined;
      i++;
      if (w[i]?.k === 'num') { len = w[i].n; i++; }
      if (isW(w[i], 'corner')) i++;
      if (isW(w[i], 'sp', 'lp')) { i++; parts.push({ n, unit: 'sp', ...(len !== undefined ? { len } : {}) }); } else parts.push({ n, unit: len !== undefined ? 'sp' : 'other', ...(len !== undefined ? { len } : {}) });
      continue;
    }
    if (isW(a, 'st')) { i++; parts.push({ n, unit: 'st' }); continue; }
    if (isW(a, 'sp', 'lp')) { i++; parts.push({ n, unit: 'sp' }); continue; }
    if (a.k === 'stitch' && (STITCHES.has(a.v) || a.v === 'rsc') && !a.post) { i++; if (isW(w[i], 'st')) i++; parts.push({ n, unit: a.v }); continue; }
    if (a.k === 'special' && ['pc', 'puff', 'cl', 'bobble', 'picot'].includes(a.v)) { i++; if (isW(w[i], 'st')) i++; parts.push({ n, unit: `*${a.v === 'bobble' ? 'cl' : a.v}` }); continue; }
    if (a.k === 'stitch' || a.k === 'special' || a.k === 'tog' || a.k === 'inc') { i++; if (isW(w[i], 'st', 'sp')) i++; parts.push({ n, unit: 'other', ...(a.k === 'special' ? { name: a.raw } : {}) }); continue; }
    if (a.k === 'word' && FILLER.includes(a.v)) { parts.push({ n, unit: 'st' }); continue; }
    if (a.k === 'word' && /^(?:petal|group|repeat|rep|corner|point|spoke|loop|fan|leaf|leaves|motif|ripple|ridge|v|vs|block|square|mesh|scallop|bump|points|spokes|leg|legs|groups|picot|knot|knots|row|rnd|flower|flowers|wave|waves|cm|inches|inch)s?$/.test(a.v)) { i++; parts.push({ n, unit: 'other', name: a.raw }); continue; }
    return undefined;
  }
  if (!parts.length) return undefined;
  return { parts, text: t.map((x, k) => (k && !x.tight ? ' ' : '') + x.raw).join('').trim(), line: t[0].line };
}

/** Take the count out of the words of a round. */
export function takeCount(t: Tok[]): { toks: Tok[]; count?: Count; /** a sentence at the end that could be work as well: ". 2 sc." */ weak?: boolean } {
  // a bracket near the end with only "turn", "join", "fasten off" and the like behind it
  const quiet = (a: number): boolean => {
    for (let k = a; k < t.length; k++) {
      const x = t[k];
      if (x.k === 'p') { if (x.v === '*' || x.v === '**') return false; continue; }
      // "Sl st to first sc" behind the count is the join
      if (x.k === 'stitch' && x.v !== 'slst' && !(k > a && (t[k - 1].k === 'ord' || isW(t[k - 1], 'first', 'beg', 'top')))) return false;
      if (x.k === 'tog' || x.k === 'inc' || x.k === 'special') return false;
      if (isW(x, 'rep', 'x', 'times', 'in') && k === a) return false;
      if (isW(x, 'in', 'around') && !t.slice(a, k).some((y) => isW(y, 'join') || y.k === 'stitch')) return false;
    }
    return true;
  };
  for (let b = t.length - 1; b >= 0; b--) {
    if (!isP(t[b], ')') && !isP(t[b], ']')) continue;
    let d = 0, a = b;
    for (; a >= 0; a--) { if (isP(t[a], ')') || isP(t[a], ']')) d++; else if (isP(t[a], '(') || isP(t[a], '[')) { d--; if (d === 0) break; } }
    if (a < 0) break;
    const c = parseCount(t.slice(a + 1, b));
    // "(1 inc, 1 sc), repeat" is the round itself, not a number behind it
    const work = (x: Tok) => x.k === 'stitch' || x.k === 'inc' || x.k === 'tog' || x.k === 'special' || isW(x, 'ch', 'like', 'as', 'same');
    const itself = !!c && c.parts.some((p) => p.unit !== 'st') && !t.slice(0, a).some(work) && t.slice(b + 1).some((x) => isW(x, 'rep', 'around', 'times', 'x', 'end', 'all'));
    if (c && !itself && quiet(b + 1)) return { toks: [...t.slice(0, a), ...t.slice(b + 1)], count: c };
    b = a;
  }
  // "– 36 sts", "= 24", ": 16 sc"
  for (let a = t.length - 1; a >= 1; a--) {
    const x = t[a];
    if (x.k !== 'p') continue;
    if (!['-', '–', '=', ':', '.', ';', ',', '|'].includes(x.v)) { if (x.v === '*' || x.v === ')' || x.v === ']') break; continue; }
    // up to the next full stop or the end
    let b = a + 1; while (b < t.length && !isP(t[b], '.')) b++;
    let words = t.slice(a + 1, b);
    if (!words.length) continue;
    let c = parseCount(words);
    // "-- 40 sts" at the end of a line, and other words on the next
    if (!c || !quiet(b)) { let e = a + 1; while (e < b && t[e].line === t[a + 1].line) e++; if (e > a + 1 && e < b && !(t[e - 1].k === 'word' && /^(?:in|into|the|of|next|each|same|to)$/i.test(t[e - 1].raw))) { const d = parseCount(t.slice(a + 1, e)); if (d && quiet(e)) { c = d; b = e; words = t.slice(a + 1, e); } } }
    if (!c || !quiet(b)) { if (x.v === '-' || x.v === '–' || x.v === '=') continue; if (c) continue; if (words.length > 14) break; continue; }
    const strong = x.v === '–' || x.v === '|' || x.v === '=' || (x.v === '-' && !x.tight) || (x.v === ':' && a > 2);
    // ". 26 DC." — a sentence of its own that says how many there are now
    const exhausted = t.slice(0, a).some((y) => isW(y, 'around', 'across', 'end', 'each', 'join', 'rep') || isP(y, '*') || isP(y, ')') || (y.k === 'stitch' && y.v === 'slst'));
    // "…; 1 inc around" is work
    if (!strong && words.some((y) => y.k === 'inc' || y.k === 'tog' || isW(y, 'around', 'across', 'rep', 'each', 'all'))) continue;
    if (strong || (x.v === '.' && exhausted && words.length >= 1 && (words.length > 1 || words[0].k === 'num')) || (x.v === ';' && exhausted && words.length > 1)) return { toks: [...t.slice(0, a), ...(b < t.length ? t.slice(b) : [])], count: c, ...(!strong && !words.some((y) => isW(y, 'total', 'have')) ? { weak: true } : {}) };
  }
  return { toks: t };
}

export interface Made { stitches: number; /** clusters, popcorns, puffs, picots */ things: Record<string, number>; by: Record<string, number>; spaces: Record<number, number>; allSpaces: number; chains: number; /** slip stitches that are the round itself */ slips: number }

export function madeIn(g: Graph, r: number): Made {
  const R = g.rounds[r];
  const m: Made = { things: {}, stitches: 0, by: {}, spaces: {}, allSpaces: 0, chains: 0, slips: 0 };
  if (!R || R.first < 0) return m;
  for (let i = R.first; i <= R.last; i++) {
    const n = g.nodes[i];
    const thing = n.type === 'popcorn' ? 'pc' : n.type === 'puff' ? 'puff' : n.type === 'picot' ? 'picot' : n.tag === 'cluster' || (n.into.length > 2 && n.type !== 'ch') ? 'cl' : undefined;
    if (thing) m.things[thing] = (m.things[thing] ?? 0) + 1;
    if (nodeCounts(n)) { m.stitches++; if (thing === 'cl') continue; const t = n.type === 'ch' ? n.countsAs! : n.type; m.by[t] = (m.by[t] ?? 0) + 1; } else if (n.type === 'ch' && n.role !== 'tch') m.chains++; else if (n.type === 'slst') m.slips++;
  }
  for (const s of g.spaces) if (s.round === r && s.kind === 'chsp') { m.allSpaces++; m.spaces[s.chains.length] = (m.spaces[s.chains.length] ?? 0) + 1; }
  return m;
}

/**
 * "ch 3, 5 dc in next sp, *6 dc in next sp* x3" makes four parts of 6 when the chain counts, and three of 6 and one of 5
 * when it does not. The parts of a round are mostly alike: is there one that is longer or shorter than the others?
 */
export function uneven(g: Graph, r: number, turns: number): boolean {
  const R = g.rounds[r];
  if (!R || R.first < 0) return false;
  const T: string[] = [];
  // the ring the first round is worked into is no part of it
  let from = R.first;
  while (from <= R.last && g.nodes[from].type === 'ch') from++;
  if (from === R.first || g.nodes[from]?.type !== 'slst') from = R.first;
  // (a run of chains is one thing with its length; slip stitches are ways, not work)
  let run = 0;
  for (let i = from; i <= R.last; i++) {
    const n = g.nodes[i];
    const chain = n.type === 'ch' && !(n.countsAs && nodeCounts(n));
    if (chain && n.role !== 'tch') { run++; if (run > 1) T.pop(); T.push(`ch${run}`); continue; }
    if (!chain && n.type !== 'slst') T.push(n.countsAs ?? n.type);
    run = 0;
  }
  const N = T.length;
  if (N > 800) return false;
  let found = false;
  for (let p = Math.floor(N / turns); p >= N / (turns + 2) && p > 1; p--) for (let a = 0; a + turns * p <= N; a++) {
    let i = a; const end = a + (turns - 1) * p;
    while (i < end && T[i] === T[i + p]) i++;
    if (i < end) continue;
    if (N % p === 0) return false;
    found = true; break;
  }
  return found;
}

/** Do the stitches made agree with what is written? `loose`: only when its chains or spaces are counted along. */
export function agrees(c: Count, m: Made, terms: Terms): 'yes' | 'loose' | 'no' | 'open' {
  let open = false, loose = false;
  for (const p of c.parts) {
    if (p.unit === 'other') { open = true; continue; }
    if (p.unit[0] === '*') { if ((m.things[p.unit.slice(1)] ?? 0) !== p.n) return 'no'; if (c.parts.filter((q) => q.unit !== 'sp').length === 1 && p.unit !== '*picot' && p.n !== m.stitches) loose = true; continue; }
    if (p.unit === 'sp') {
      const have = p.len !== undefined ? m.spaces[p.len] ?? 0 : m.allSpaces;
      if (have !== p.n) return 'no';
      continue;
    }
    if (p.unit === 'st') {
      if (p.n === m.stitches || (m.stitches === 0 && p.n === m.slips)) continue;
      if (m.chains > 0 && (p.n === m.stitches + m.chains || p.n === m.stitches + m.allSpaces || p.n === m.allSpaces)) { loose = true; continue; }
      return 'no';
    }
    const t = usType(p.unit, terms);
    if (!t) { open = true; continue; }
    const cl = m.things.cl ?? 0;
    const have = (m.by[t] ?? 0) + (cl && !c.parts.some((q) => q.unit === '*cl') && (m.by[t] ?? 0) !== p.n ? cl : 0);
    if (have === p.n) { if (c.parts.filter((q) => q.unit !== 'sp').length === 1 && p.n !== m.stitches && !m.things.cl) loose = true; continue; }
    // "(24 dc)" for a round of dc and a few others is mostly the total
    if (c.parts.length === 1 && p.n === m.stitches) { loose = true; continue; }
    return 'no';
  }
  return loose ? 'loose' : open ? 'open' : 'yes';
}

/** The count as the notation writes it. */
export function writeCount(c: Count | undefined, m: Made, terms: Terms): string {
  if (!m.stitches && m.slips && !m.allSpaces) return '';
  if (c && c.parts.every((p) => p.unit !== 'other' && p.unit[0] !== '*') && agrees(c, m, terms) === 'yes') {
    const bare = c.parts.filter((p) => p.unit === 'st');
    if (bare.length <= 1) return `(${[...bare, ...c.parts.filter((p) => p.unit !== 'st')].map((p) => (p.unit === 'st' ? `${p.n}` : p.unit === 'sp' ? (p.len !== undefined ? `${p.n} ch-${p.len} ${p.n === 1 ? 'sp' : 'sps'}` : `${p.n} sps`) : `${p.n} ${p.unit}`)).join(', ')})`;
  }
  if (m.stitches > 0) return `(${m.stitches})`;
  const lens = Object.entries(m.spaces);
  if (lens.length === 1) return `(${lens[0][1]} ch-${lens[0][0]} ${lens[0][1] === 1 ? 'sp' : 'sps'})`;
  return '';
}

const REPEATED = /^(?:petal|group|repeat|rep|point|spoke|fan|leaf|leaves|ripple|scallop|bump|flower|wave|shell|v-?st|v|set|block)s?$/i;

/**
 * "(8 petals)", "12 groups": things that are no stitches. In a round made of a repeat they are its
 * repeats; when the number is found nowhere in the round, the reading and the pattern do not agree.
 */
export function thingsMissing(c: Count, m: Made, text: string): CountPart | undefined {
  const rep = /\*([^*]+)\* x(\d+)/.exec(text);
  if (!rep) return undefined;
  // copies of the repeat written out before and behind it, told by its longest instruction
  const mark = rep[1].split(/,(?![^(]*\))/).map((x) => x.trim()).sort((a, b) => b.length - a.length)[0];
  const around = text.replace(rep[0], '');
  let copies = 0;
  for (let i = around.indexOf(mark); i >= 0; i = around.indexOf(mark, i + mark.length)) copies++;
  const n = parseInt(rep[2], 10);
  const have = new Set([n, n + 1, n + copies, m.stitches, m.allSpaces, ...Object.values(m.things), ...Object.values(m.by), ...Object.values(m.spaces)]);
  return c.parts.find((p) => p.unit === 'other' && p.name && REPEATED.test(p.name) && ![...have].some((h) => h === p.n || h === 2 * p.n || (p.n > 0 && h > p.n && h % p.n === 0)));
}

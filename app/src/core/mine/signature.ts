/**
 * Round signatures: one round of a stitch graph reduced to its repeat unit, with structure and
 * numbers separated (core/mine README in index.ts).
 *
 *   roundSignature(graph, r, seqs)  → RoundSig
 *
 * Built on core/symmetry's `buildSequences` (one cyclic element sequence per round, round-start
 * artefacts — travel slip stitches, joins, turning chains that do not count, ring chains — already
 * removed). Steps:
 *
 *  1. groups: consecutive stitches worked into the same place (a stitch, a chain space, a picot,
 *     a single chain) form one group; chain spaces and picots between two stitches of one group
 *     are inside it (`(dc, ch 2, dc)`, `(3 sc, picot, 3 sc)`). Into a ring, chains separate groups.
 *  2. runs: single stitches into successive stitches of the round below merge into one run
 *     (`dc in next 6 sts`).
 *  3. bridges: chain spaces and picots between groups.
 *  4. the repeat: the smallest period of the token cycle; when the round is not exactly periodic
 *     (a vintage first repeat with ch 2 where the rest have ch 3, a displaced increase), the
 *     dominant block of the smallest period that covers ≥ 75 % of the round, with the coverage
 *     recorded.
 *  5. canonical form: the rotation of the unit that starts with a group and has the smallest
 *     structure string. Structure = token kinds, stitch-height classes (S = sc/hdc, T = dc and
 *     taller, cl / puff / pc / tog), what each group is worked into (ring / st / sp / picot / ch);
 *     numbers (stitch counts, chain lengths, skips, repeats, exact heights) are parameters.
 *  6. solid rounds (stitches only, no chains or picots) are normalised to SOLID (into stitches:
 *     `+inc` when any stitch takes two or more, `+even` otherwise), FILL (covering chain loops) or
 *     RING (into the ring), with `+colour` when the yarn colour changes inside the repeat.
 */
import type { Graph } from '../graph';
import type { Elem, RoundSeq, Sequences } from '../symmetry/sequence';

/** `own`: worked back along a chain of the same round (a point built on a chain, `dc in 3rd ch from hook`). */
export type Into = 'ring' | 'st' | 'sp' | 'picot' | 'ch' | 'own' | '?';

export type GItem =
  | { k: 'st'; base: string; n: number }
  | { k: 'ch'; n: number }
  | { k: 'picot'; n: number };

export type Token =
  /** Items worked into one place. `skip` = elements of the round below passed over before it (−1: unknown). */
  | { t: 'G'; items: GItem[]; into: Into; intoLen: number; skip: number }
  /** One stitch into each of `n` successive stitches. */
  | { t: 'E'; base: string; n: number; into: Into; skip: number }
  /** A chain space between groups. */
  | { t: 'C'; n: number }
  /** A picot between groups. */
  | { t: 'P'; n: number }
  /**
   * A ring made mid-round: a chain closed on itself (`ch 10, sl st in 6th ch from hook to form
   * ring`, notation 3.4) — `n` chains in the ring. A later round may work into it (`in next ring`).
   */
  | { t: 'R'; n: number };

export interface RoundSig {
  round: number;
  label: string;
  /** Technique key: structure only (no numbers). */
  key: string;
  /** Structure of each token of the canonical unit. */
  structure: string[];
  /** The canonical unit with its numbers. */
  unit: Token[];
  /** How many times the unit goes round. */
  repeats: number;
  /** Fraction of the round's tokens the dominant unit covers (1 = exactly periodic). */
  coverage: number;
  /** The unit is a shorter structure repeated with different numbers (uneven spacing); `repeats` counts the short one. */
  uneven: boolean;
  /** Stitches (counting) in the round. */
  stitches: number;
  /** Elements in the round (stitches, spaces, picots). */
  elements: number;
  /** Numbers of the unit, flattened in canonical order (for parameter ranges). */
  numbers: number[];
  /** The repeat in crocheter's words (US terms): "sc in next st, ch 7, sk 3". */
  words: string;
  /** Yarn colour changes inside the round. */
  colour: boolean;
  /** Distinct stitch heights used (US names). */
  heights: string[];
}

/* ------------------------------------------------------------------ height classes */

// rsc (crab stitch) is a short stitch: a reversed sc round reads as a short band, not a tall one
const SHORT = new Set(['sc', 'hdc', 'slst', 'esc', 'ch', 'rsc']);
const TALL_ORDER = ['slst', 'sc', 'hdc', 'dc', 'tr', 'dtr', 'trtr', 'qtr'];

/** Height class of an element base ("dc", "tr3cl", "dc3tog", "puff3", "pc5", "sc:blo"). */
export function heightClass(base: string): string {
  const b = base.split(':')[0];
  if (/cl$/.test(b)) return 'cl';
  if (/^puff/.test(b)) return 'puff';
  if (/^pc\d*$/.test(b)) return 'pc';
  if (/tog$/.test(b)) return 'tog';
  if (b === 'slst') return 'sl';
  return SHORT.has(b) ? 'S' : 'T';
}

/** The plain stitch type of a base ("tr3cl" → "tr", "dc" → "dc", "puff3" → "puff"). */
export function plainOf(base: string): string {
  const b = base.split(':')[0];
  const m = /^([a-z]+?)(\d+)(cl|tog)$/.exec(b);
  if (m) return m[1];
  if (/^puff/.test(b)) return 'puff';
  if (/^pc/.test(b)) return 'pc';
  return b;
}

const heightRank = (base: string) => { const i = TALL_ORDER.indexOf(plainOf(base)); return i < 0 ? 3 : i; };

/* ------------------------------------------------------------------ tokens */

interface Raw { e: Elem; i: number }

function intoOf(e: Elem, own?: number): { into: Into; len: number; key: string } {
  const l = e.legs[0];
  if (!l) return { into: '?', len: 0, key: '?' };
  if (l.tl === 'ring') return { into: 'ring', len: 0, key: 'ring' };
  // only a plain chain of this round is a point's chain: a stitch into a stitch made earlier in the
  // round ("sc in last dc", notation 3.13) is worked into a stitch
  if (own !== undefined && l.round === own && l.tl === 'ch') return { into: 'own', len: 0, key: 'own' };
  if (l.sub >= 0) return { into: 'ch', len: l.size, key: `${l.round}:${l.pos}:${l.sub}` };
  if (l.tl.startsWith('sp')) return { into: 'sp', len: l.size, key: `${l.round}:${l.pos}` };
  if (l.tl.startsWith('picot')) return { into: 'picot', len: 0, key: `${l.round}:${l.pos}` };
  return { into: 'st', len: 0, key: `${l.round}:${l.pos}` };
}

/** Raw groups of a cyclic element list, rotated to start at a group boundary. */
function groupsOf(elems: Elem[], own: number): Raw[][] | null {
  const L = elems.length;
  if (!L || !elems.some((e) => e.kind === 'st')) return null;
  const tgt = elems.map((e) => (e.kind === 'st' ? intoOf(e, own) : null));
  const isOwn = (i: number) => elems[i].kind === 'st' && tgt[i]!.into === 'own';
  const prevSt = (i: number) => { for (let k = 1; k <= L; k++) { const j = (i - k + L) % L; if (elems[j].kind === 'st') return j; } return -1; };
  const nextSt = (i: number) => { for (let k = 1; k <= L; k++) { const j = (i + k) % L; if (elems[j].kind === 'st') return j; } return -1; };
  const sameGroup = (a: number, b: number) => {
    const ta = tgt[a], tb = tgt[b];
    return !!ta && !!tb && ta.key === tb.key && ta.key !== '?';
  };
  // break before element i?
  const brk = elems.map((e, i) => {
    const p = (i - 1 + L) % L;
    // a point built on a chain: the chain run and the stitches worked back along it are one group
    if (e.kind === 'ch') return elems[p].kind !== 'ch';
    if (isOwn(i)) return !(elems[p].kind === 'ch' || isOwn(p));
    if (e.kind === 'st') {
      if (elems[p].kind === 'st') return !sameGroup(p, i);
      // after chains / picots: inside one group only when the stitch before them is in the same
      // place and that place is not the ring (into a ring, chains separate the groups)
      const ps = prevSt(i);
      return !(ps >= 0 && ps !== i && sameGroup(ps, i) && tgt[i]!.into !== 'ring');
    }
    const ps = prevSt(i), ns = nextSt(i);
    const inside = ps >= 0 && ns >= 0 && ps !== ns && sameGroup(ps, ns) && tgt[ps]!.into !== 'ring'
      && [...Array(((ns - ps + L) % L) - 1).keys()].every((k) => elems[(ps + 1 + k) % L].kind !== 'st');
    return !inside;
  });
  const starts = brk.map((b, i) => (b ? i : -1)).filter((i) => i >= 0);
  if (!starts.length) return [elems.map((e, i) => ({ e, i }))];
  const out: Raw[][] = [];
  for (let s = 0; s < starts.length; s++) {
    const a = starts[s], b = s + 1 < starts.length ? starts[s + 1] : starts[0] + L;
    const g: Raw[] = [];
    for (let j = a; j < b; j++) g.push({ e: elems[j % L], i: j % L });
    out.push(g);
  }
  return out;
}

function tokenOf(g: Raw[], own: number): Token {
  const first = g[0].e;
  const firstSt = g.find((x) => x.e.kind === 'st')?.e;
  if (!firstSt && (first.kind === 'sp' || first.kind === 'ch')) return { t: 'C', n: first.kind === 'sp' ? first.nodes.length : g.length };
  if (!firstSt && first.kind === 'picot') return { t: 'P', n: Number(first.base.replace('picot', '')) || 3 };
  const items: GItem[] = [];
  for (const { e } of g) {
    const last = items[items.length - 1];
    if (e.kind === 'st') {
      if (last?.k === 'st' && last.base === e.base) last.n++;
      else items.push({ k: 'st', base: e.base, n: 1 });
    } else if (e.kind === 'picot') items.push({ k: 'picot', n: Number(e.base.replace('picot', '')) || 3 });
    else if (e.kind === 'ch' && last?.k === 'ch') last.n++;
    else items.push({ k: 'ch', n: e.kind === 'sp' ? e.nodes.length : 1 });
  }
  const t = intoOf(firstSt!, own);
  return { t: 'G', items, into: t.into, intoLen: t.len, skip: -1 };
}

/* ------------------------------------------------------------------ structure strings */

/** Structure of a group's items: consecutive stitches of one height class merge ("S,T*,S"). */
function itemsStructure(items: GItem[]): string {
  const parts: { s: string; n: number }[] = [];
  for (const it of items) {
    const s = it.k === 'st' ? heightClass(it.base) : it.k === 'ch' ? 'c' : 'p';
    const last = parts[parts.length - 1];
    if (it.k === 'st' && last && last.s === s) last.n += it.n;
    else parts.push({ s, n: it.k === 'st' ? it.n : 1 });
  }
  return parts.map((p) => (p.s === 'c' || p.s === 'p' ? p.s : p.n > 1 ? `${p.s}*` : p.s)).join(',');
}

export function tokenStructure(t: Token): string {
  switch (t.t) {
    case 'C': return 'ch';
    case 'P': return 'p';
    case 'R': return 'R';
    case 'E': return `E[${heightClass(t.base)}${t.n > 1 ? '*' : ''}]@${t.into}`;
    case 'G': return `G[${itemsStructure(t.items)}]@${t.into}`;
  }
}

function tokenNumbers(t: Token): number[] {
  switch (t.t) {
    case 'C': case 'P': case 'R': return [t.n];
    case 'E': return [t.n, t.skip];
    case 'G': return [...t.items.map((i) => i.n), ...(t.into === 'sp' ? [t.intoLen] : []), t.skip];
  }
}

/* ------------------------------------------------------------------ words */

const plural = (n: number, w: string) => (n === 1 ? w : `${w}s`);
const stName = (base: string) => {
  const b = base.split(':')[0];
  const m = /^([a-z]+?)(\d+)(cl|tog)$/.exec(b);
  if (m) return m[3] === 'cl' ? `${m[2]}-${m[1]} cl` : b;
  if (/^puff/.test(b)) return 'puff';
  if (/^pc/.test(b)) return 'pc';
  return b === 'slst' ? 'sl st' : b;
};
const itemWords = (it: GItem) => (it.k === 'st' ? (it.n === 1 ? stName(it.base) : `${it.n} ${stName(it.base)}`) : it.k === 'ch' ? `ch ${it.n}` : it.n === 3 ? 'picot' : `ch-${it.n} picot`);
const intoWords = (into: Into, len: number) => (into === 'own' ? 'the chain just made' : into === 'ring' ? 'ring' : into === 'sp' ? `ch-${len} sp` : into === 'picot' ? 'picot' : into === 'ch' ? `ch of a ch-${len} loop` : 'st');

export function unitWords(unit: Token[]): string {
  const parts: string[] = [];
  for (const t of unit) {
    if (t.t === 'C') parts.push(`ch ${t.n}`);
    else if (t.t === 'P') parts.push(t.n === 3 ? 'picot' : `ch-${t.n} picot`);
    else if (t.t === 'R') parts.push(`ch-${t.n} ring`);
    else {
      if (t.skip > 0 && t.into === 'st') parts.push(`sk ${t.skip}`);
      if (t.t === 'E') parts.push(t.n === 1 ? `${stName(t.base)} in next st` : `${stName(t.base)} in next ${t.n} sts`);
      else {
        if (t.into === 'own') {
          const ch = t.items.filter((i) => i.k === 'ch').reduce((a, i) => a + i.n, 0);
          parts.push(`ch ${ch}, then back along it: ${t.items.filter((i) => i.k !== 'ch').map(itemWords).join(', ')}`);
          continue;
        }
        const one = t.items.length === 1 && t.items[0].k === 'st';
        const body = one ? itemWords(t.items[0]) : `(${t.items.map(itemWords).join(', ')})`;
        parts.push(`${body} in ${t.into === 'ring' ? 'ring' : `next ${intoWords(t.into, t.intoLen)}`}`);
      }
    }
  }
  return parts.join(', ');
}

/**
 * A block of one or two tokens repeated two or more times in a row is one technique whatever the
 * count (a wedge with 2, 3 or 4 loops after it; 3 or 4 granny groups along a side): `(…)+`.
 */
export function compressRuns(structure: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < structure.length) {
    let done = false;
    for (const b of [2, 1]) {
      if (i + 2 * b > structure.length) continue;
      const block = structure.slice(i, i + b);
      // a block starts at a group (or is about picots): "(G[S]@sp ch)+", "(p)+", "(ch p)+"
      if (!/^[GE]\[/.test(block[0]) && !block.includes('p')) continue;
      let k = 1;
      while (i + (k + 1) * b <= structure.length && structure.slice(i + k * b, i + (k + 1) * b).every((x, j) => x === block[j])) k++;
      if (k >= 2) { out.push(`(${block.join(' ')})+`); i += k * b; done = true; break; }
    }
    if (!done) out.push(structure[i++]);
  }
  return out;
}

/* ------------------------------------------------------------------ the signature */

const fullKey = (t: Token) => `${tokenStructure(t)}#${tokenNumbers(t).join('.')}`;

function rotations<T>(a: T[]): T[][] { return a.map((_, i) => [...a.slice(i), ...a.slice(0, i)]); }

/** Elements of a round of `seqs`, with skips computed against the round below. */
export function roundSignature(graph: Graph, r: number, seqs: Sequences): RoundSig | null {
  const rs: RoundSeq | undefined = seqs.rounds[r];
  if (!rs) return null;
  // a foundation chain (a row piece's first row: chains made before any stitch, and nothing worked
  // into an earlier round): the row is worked into it as into the stitches of a round below, not
  // back along it as a point is — its chains are no elements, and stitches into them stand in chains
  const firstSt = Math.min(...rs.elems.filter((e) => e.kind === 'st').flatMap((e) => e.nodes));
  const foundation = rs.elems.length > 0 && rs.elems[0].kind === 'ch'
    && !rs.elems.some((e) => e.legs.some((l) => l.round >= 0 && l.round < rs.round));
  const elems = foundation ? rs.elems.filter((e) => !(e.kind === 'ch' && Math.max(...e.nodes) < firstSt)) : rs.elems;
  const groups = groupsOf(elems, foundation ? -1 : rs.round);
  if (!groups) return null;
  let tokens: (Token & { pos?: [number, number]; posEnd?: number; round?: number })[] = groups.map((g) => {
    const t = tokenOf(g, foundation ? -1 : rs.round) as Token & { pos?: [number, number]; posEnd?: number; round?: number };
    const st = g.find((x) => x.e.kind === 'st');
    if (st && st.e.legs[0] && st.e.legs[0].round >= 0 && st.e.legs[0].round !== rs.round) {
      const lastSt = [...g].reverse().find((x) => x.e.kind === 'st')!.e;
      const lastLeg = lastSt.legs[lastSt.legs.length - 1];
      t.round = st.e.legs[0].round; t.pos = [st.e.legs[0].pos, st.e.legs[0].pos];
      t.posEnd = lastLeg && lastLeg.round === t.round ? lastLeg.pos : st.e.legs[0].pos;
    }
    return t;
  });
  // rings made mid-round (notation 3.4: `… to form ring`): their chains and the closing slip stitch
  // are not elements of the sequence; each comes back as a ring token after the group made before it
  const rings = (graph.spaces ?? []).filter((sp) => sp.kind === 'ring' && sp.mid && sp.round === rs.round && sp.chains.length);
  if (rings.length) {
    const lastNode = groups.map((g) => Math.max(...g.flatMap((x) => x.e.nodes)));
    const after = new Map<number, number[]>();
    for (const sp of rings) {
      let k = -1;
      lastNode.forEach((n, j) => { if (n < sp.chains[0] && (k < 0 || n > lastNode[k])) k = j; });
      // a ring before every element of the round (it starts the round): after the last group
      if (k < 0) k = lastNode.length - 1;
      after.set(k, [...(after.get(k) ?? []), sp.chains.length]);
    }
    tokens = tokens.flatMap((t, j) => [t, ...(after.get(j) ?? []).map((n) => ({ t: 'R' as const, n }))]);
  }
  // runs: single stitches into successive stitches of the round below
  const below = (t: { round?: number }) => (t.round !== undefined ? seqs.rounds[t.round]?.elems.length ?? 0 : 0);
  const single = (t: Token) => t.t === 'G' && t.into === 'st' && t.items.length === 1 && t.items[0].k === 'st' && t.items[0].n === 1;
  const asRun = (t: Token & { pos?: [number, number]; posEnd?: number; round?: number }) =>
    (single(t) ? { t: 'E' as const, base: (t as Extract<Token, { t: 'G' }>).items[0].k === 'st' ? ((t as Extract<Token, { t: 'G' }>).items[0] as { base: string }).base : '', n: 1, into: 'st' as Into, skip: -1, pos: t.pos, posEnd: t.posEnd, round: t.round } : t);
  tokens = tokens.map(asRun);
  const merged: typeof tokens = [];
  for (const t of tokens) {
    const last = merged[merged.length - 1];
    if (last && last.t === 'E' && t.t === 'E' && last.base === t.base && last.round === t.round && last.posEnd !== undefined && t.pos
      && (last.posEnd + 1) % Math.max(1, below(last)) === t.pos[0]) {
      last.n++; last.posEnd = t.posEnd;
      continue;
    }
    merged.push({ ...t });
  }
  // cyclic: the last run may continue into the first
  if (merged.length > 1) {
    const a = merged[merged.length - 1], b = merged[0];
    if (a.t === 'E' && b.t === 'E' && a.base === b.base && a.round === b.round && a.posEnd !== undefined && b.pos && (a.posEnd + 1) % Math.max(1, below(a)) === b.pos[0]) {
      b.n += a.n; b.pos = a.pos; merged.pop();
    }
  }
  tokens = merged;
  // skips: elements of the round below passed over between consecutive targets
  const targeted = tokens.filter((t) => t.pos && t.t !== 'C' && t.t !== 'P');
  if (targeted.length) {
    for (let k = 0; k < targeted.length; k++) {
      const t = targeted[k], p = targeted[(k - 1 + targeted.length) % targeted.length];
      const L = below(t);
      if (!L || p.round !== t.round || p.posEnd === undefined || !t.pos) continue;
      // stitches of the round below passed over (chain spaces and picots are not counted)
      const gap = (((t.pos[0] - p.posEnd - 1) % L) + L) % L;
      const belowElems = seqs.rounds[t.round!]!.elems;
      let d = 0;
      for (let k = 1; k <= gap; k++) if (belowElems[(p.posEnd + k) % L].kind === 'st') d++;
      (t as { skip: number }).skip = targeted.length === 1 && t.t === 'E' && (t as { n: number }).n === L ? 0 : d;
    }
  }
  // the whole round one run ("dc in each st around"): a unit of one stitch
  if (tokens.length === 1 && tokens[0].t === 'E') {
    const t = tokens[0];
    const n = t.n;
    tokens = Array.from({ length: n }, () => ({ t: 'E' as const, base: t.base, n: 1, into: 'st' as Into, skip: 0 }));
  }
  const clean: Token[] = tokens.map((t) => {
    const { pos: _p, posEnd: _e, round: _r, ...rest } = t as Token & { pos?: unknown; posEnd?: unknown; round?: unknown };
    return rest as Token;
  });

  // ---- the repeat
  const T = clean.length;
  const fk = clean.map(fullKey), sk = clean.map(tokenStructure);
  let unitAt = 0, u = T, coverage = 1;
  let found = false;
  for (let p = 1; p < T && !found; p++) {
    if (T % p) continue;
    if (fk.every((k, i) => k === fk[i % p])) { u = p; found = true; }
  }
  if (!found) {
    // structure-periodic with varying numbers (a vintage first repeat), or dominant block
    let best: { p: number; o: number; cov: number } | null = null;
    for (let p = 1; p <= Math.max(1, Math.floor(T / 2)); p++) {
      for (let o = 0; o < p; o++) {
        const blocks = new Map<string, number>();
        const nb = Math.floor(T / p);
        for (let b = 0; b < nb; b++) {
          const key = Array.from({ length: p }, (_, k) => fk[(o + b * p + k) % T]).join('|');
          blocks.set(key, (blocks.get(key) ?? 0) + 1);
        }
        const top = Math.max(...blocks.values());
        const cov = (top * p) / T;
        if (!best || cov > best.cov + 1e-9) best = { p, o, cov };
      }
      if (best && best.p === p && best.cov >= 0.75) break;
    }
    // prefer a structure-exact period (numbers vary: take the most common numbers per block)
    let sp = 0;
    for (let p = 1; p <= T / 2; p++) if (T % p === 0 && sk.every((k, i) => k === sk[i % p])) { sp = p; break; }
    if (sp && (!best || best.cov < 0.75 || sp <= best.p)) {
      const counts = new Map<string, { n: number; o: number }>();
      for (let b = 0; b < T / sp; b++) {
        const key = Array.from({ length: sp }, (_, k) => fk[b * sp + k]).join('|');
        const c = counts.get(key); if (c) c.n++; else counts.set(key, { n: 1, o: b * sp });
      }
      const top = [...counts.values()].sort((a, b) => b.n - a.n || a.o - b.o)[0];
      u = sp; unitAt = top.o; coverage = (top.n * sp) / T;
    } else if (best) {
      u = best.p; coverage = best.cov;
      // the first occurrence of the dominant block
      const nb = Math.floor(T / best.p);
      const keys = Array.from({ length: nb }, (_, b) => Array.from({ length: best!.p }, (_, k) => fk[(best!.o + b * best!.p + k) % T]).join('|'));
      const freq = new Map<string, number>();
      for (const k of keys) freq.set(k, (freq.get(k) ?? 0) + 1);
      const topKey = [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0];
      unitAt = (best.o + keys.indexOf(topKey) * best.p) % T;
    }
  }
  let unit = Array.from({ length: u }, (_, k) => clean[(unitAt + k) % T]);
  const repeats = Math.max(1, Math.round(T / u));

  // ---- canonical rotation: start with a group, smallest structure string
  const cands = rotations(unit).map((rot) => ({ rot, s: rot.map(tokenStructure).join(' '), bridge: rot[0].t === 'C' || rot[0].t === 'P' || rot[0].t === 'R' ? 1 : 0, n: rot.map(fullKey).join(' ') }));
  cands.sort((a, b) => a.bridge - b.bridge || (a.s < b.s ? -1 : a.s > b.s ? 1 : 0) || (a.n < b.n ? -1 : a.n > b.n ? 1 : 0));
  unit = cands[0].rot;
  let structure = unit.map(tokenStructure);
  // the same structure repeated with different numbers inside the repeat (anchors spread unevenly,
  // "sk 2 … sk 2 … sk 1"): the technique is the shorter structural unit; the numbers keep them all
  let uneven = false;
  let reps = repeats;
  for (let p = 1; p < structure.length; p++) {
    if (structure.length % p || !structure.every((x, i) => x === structure[i % p])) continue;
    uneven = unit.some((t, i) => fullKey(t) !== fullKey(unit[i % p]));
    reps = repeats * (structure.length / p);
    structure = structure.slice(0, p);
    break;
  }

  // ---- colour inside the round
  const R = graph.rounds[rs.round];
  let colour = false;
  if (R && R.first >= 0) for (let id = R.first + 1; id <= R.last; id++) if (graph.nodes[id]?.color) { colour = true; break; }

  // ---- solid normalisation
  const heights = [...new Set(unit.flatMap((t) => (t.t === 'E' ? [plainOf(t.base)] : t.t === 'G' ? t.items.flatMap((i) => (i.k === 'st' ? [plainOf(i.base)] : [])) : [])))]
    .sort((a, b) => heightRank(a) - heightRank(b));
  const solid = unit.every((t) => t.t === 'E' || (t.t === 'G' && t.items.every((i) => i.k === 'st')));
  let key = compressRuns(structure).join(' ');
  if (solid) {
    const classes = [...new Set(unit.flatMap((t) => (t.t === 'E' ? [heightClass(t.base)] : t.t === 'G' ? t.items.map((i) => heightClass((i as { base: string }).base)) : [])))].sort().join('');
    const intos = new Set(unit.map((t) => (t as { into: Into }).into));
    if (intos.has('ring')) key = `RING[${classes}]`;
    else if (intos.has('sp') || intos.has('ch')) key = `FILL[${classes}]`;
    else {
      const inc = unit.some((t) => t.t === 'G' && t.items.reduce((a, i) => a + i.n, 0) > 1);
      key = `SOLID[${classes}]${inc ? '+inc' : '+even'}`;
    }
    structure = [key];
  }
  if (colour) key += '+colour';

  const numbers = unit.flatMap(tokenNumbers);
  return {
    round: rs.round, label: rs.label, key, structure, unit, repeats: reps, uneven, coverage,
    stitches: elems.filter((e) => e.stitch).length, elements: elems.length,
    numbers, words: unitWords(unit), colour, heights,
  };
}

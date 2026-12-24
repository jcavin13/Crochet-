/**
 * What the crochet-along screen says at a place: the step now as a sentence and as the pattern's
 * abbreviations, how far one is, and what comes next. Everything is read from the stitches of the
 * place itself (`place.ts`), so the words and the marks in the chart always mean the same.
 */
import { nameOf } from '../notation/vocab';
import { pieceOfAnchor } from '../project/pieces';
import type { Graph, Node, Terms } from '../graph/types';
import type { Step, StepList } from '../counter/steps';
import { nodeText } from '../counter/text';
import { runAt, type Place, type Range, type Run } from './place';
import { inWords, inWordsLow } from './words';

export interface Said {
  /** a sentence: "3 double crochet in the next chain-2 space" */
  words: string;
  /** the same in the pattern's abbreviations: "3 dc in next ch-2 sp" */
  short: string;
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const rounds = (label: string) => label.replace(/^Rnd\b/, 'Round');

/** "sc in next st" many times over: "sc in each of next 36 sts"; "inc (2 sc in next st)": "36 inc". */
export function runText(text: string, run: Pick<Run, 'count'>, own: boolean): string {
  if (own) return text;
  const inc = /^((?:\w+ )?inc)(?: \(.*\))?(?: in next st)?$/.exec(text);
  if (inc) return `${run.count} ${inc[1]}`;
  const m = /^(.*) next (ch-\d+ |other side of )?(st|sp|ch|loop|row end|picot|[a-z]+)$/.exec(text);
  if (m && !/\bbetween\b/.test(m[1]) && m[2] !== 'other side of ') {
    const u = m[3], many = u === 'st' ? 'sts' : u === 'sp' ? 'sps' : u === 'ch' ? 'chs' : /^(loop|row end|picot)$/.test(u) ? `${u}s` : u;
    return `${m[1]} each of next ${run.count} ${m[2] ?? ''}${many}`;
  }
  return `${text} x${run.count}`;
}

/** One stitch of the graph, stitch by stitch: "Chain: 2 of 4", "Double crochet in the chain-2 space". */
function stitchSaid(graph: Graph, id: number, terms: Terms): Said {
  const n = graph.nodes[id];
  if (n.type === 'ch' && !n.tag) {
    const plain = (m: Node | undefined) => !!m && m.type === 'ch' && !m.tag && m.round === n.round && (m.role ?? '') === (n.role ?? '');
    let a = id, b = id;
    while (plain(graph.nodes[a - 1]) && !graph.nodes[a - 1].countsAs) a--;
    while (plain(graph.nodes[b + 1]) && !graph.nodes[b].countsAs) b++;
    const k = b - a + 1, at = id - a + 1, top = graph.nodes[b].countsAs;
    const note = top ? inWordsLow(`ch 1 (counts as ${nameOf(top, terms)})`, terms).replace(/^chain 1 \(counts/, k === 1 ? '(it counts' : `(the ${k} together count`) : '';
    return {
      words: k === 1 ? `Chain 1${note ? ` ${note}` : ''}` : `Chain: ${at} of ${k}${note ? ` ${note}` : ''}`,
      short: k === 1 ? 'ch 1' : `ch (${at} of ${k})`,
    };
  }
  let text = nodeText(graph, id, terms);
  // a cluster and a popcorn say what they are made of
  if (n.tag === 'cluster') text = text.replace(/^cl\b/, `${n.into.length}-${nameOf(n.type, terms)} cl`);
  if (n.type === 'popcorn') text = text.replace(/^pc\b/, `${n.legs ?? 5}-${nameOf('dc', terms)} pc`);
  return { words: inWords(text, terms), short: text };
}

/** A seam's stitches: "Sew side 3 of Motif 1 to side 1 of Motif 4 with whip stitch". */
function seamSaid(graph: Graph, r: Range, terms: Terms): Said | undefined {
  const P = graph.pieces?.[graph.rounds[graph.nodes[r.first].round]?.piece ?? -1];
  const j = P?.role === 'seam' ? P.joins?.[0] : undefined;
  if (!P || !j) return undefined;
  const pieces = graph.pieces!, a = `side ${j.side} of ${pieces[j.piece].name}`, b = `side ${j.toSide} of ${pieces[j.to].name}`;
  const n = r.last - r.first + 1, of = P.lastNode - P.firstNode + 1;
  const how = j.method === 'sc seam' ? inWordsLow(nameOf('sc', terms), terms) : j.method === 'sl st seam' ? 'slip stitch' : j.method;
  const sewn = j.method === 'whip stitch' || j.method === 'mattress';
  const at = n === of ? `${of} stitches` : n === 1 ? `stitch ${r.first - P.firstNode + 1} of ${of}` : `stitches ${r.first - P.firstNode + 1} to ${r.last - P.firstNode + 1} of ${of}`;
  return {
    words: `${sewn ? 'Sew' : 'Crochet'} ${a} to ${b} with ${how === 'mattress' ? 'mattress stitch' : how}${j.blo ? ', through the back loops only' : ''}: ${at}`,
    short: `${sewn ? j.method : `${nameOf(j.method === 'sc seam' ? 'sc' : 'slst', terms)} seam`}: ${a} + ${b}`,
  };
}

/** Equal clauses after one another, told once: "sc in corner space of Motif 1, then sc in …" three times → "3 sc in …". */
function gathered(text: string): string {
  const parts = text.split(', then ');
  if (parts.length < 2) return text;
  const out: { t: string; n: number }[] = [];
  for (const t of parts) { const l = out[out.length - 1]; if (l && l.t === t && !/^\d/.test(t)) l.n++; else out.push({ t, n: 1 }); }
  return out.map((o) => (o.n > 1 ? `${o.n} ${o.t}` : o.t)).join(', ');
}

/** What a step (or the run it begins) says. */
export function stepSaid(graph: Graph, list: StepList, step: Step, terms: Terms, run?: Run): Said {
  const range = run ?? { first: step.first, last: step.last };
  const R = graph.rounds[step.round];
  if (list.granularity === 'round') {
    const chains = R.stitchCount === 0;
    return { words: `Work ${rounds(R.label).replace(/^R/, 'r').replace(/^F/, 'f')}: ${chains ? `${R.last - R.first + 1} chains` : `${R.stitchCount} stitches`}`, short: step.text };
  }
  const seam = seamSaid(graph, range, terms);
  if (seam) return seam;
  if (list.granularity === 'stitch') return stitchSaid(graph, step.first, terms);
  let text = step.join ? gathered(step.text) : step.text;
  if (run) text = runText(text, run, step.first === run.first && step.last === run.last);
  return { words: inWords(text, terms), short: text };
}

export interface Position {
  /** stitches of the round made before the pointer */
  made: number;
  /** stitches the next tap makes */
  makes: number;
  total: number;
  /** "Stitch 14 of 36", "Stitches 14 to 16 of 36", "After stitch 13 of 36" */
  text: string;
}

/** How far in the round: the stitch being made, in words that cannot be read as the one just made. */
export function positionAt(graph: Graph, list: StepList, at: Range): Position {
  const R = graph.rounds[graph.nodes[at.first].round];
  const c = list.countPrefix, made = c[at.first] - c[R.first], makes = c[at.last + 1] - c[at.first], total = R.stitchCount;
  const text = total === 0 ? '' : makes === 0 ? (made === 0 ? `Before stitch 1 of ${total}` : `After stitch ${made} of ${total}`)
    : makes === 1 ? `Stitch ${made + 1} of ${total}` : `Stitches ${made + 1} to ${made + makes} of ${total}`;
  return { made, makes, total, text };
}

export interface AlongText {
  now: Said;
  /** in a run: how many are still to do, the one now included */
  left?: number;
  /** part of a step is made already (after a change of "count by"): "2 of 5 made" */
  part?: string;
  position?: Position;
  /** what comes after it; `round`: it begins a new round (its label) */
  next?: Said & { round?: string; color?: string };
  /** pieces this step joins to */
  join?: string[];
}

/** Crab stitch runs from left to right; in the left hand from right to left. */
const forHand = (s: Said, hand: 'right' | 'left'): Said => (hand === 'right' ? s : { words: s.words.replace('left to right', 'right to left'), short: s.short.replace('left to right', 'right to left') });

export function sayPlace(graph: Graph, list: StepList, at: Place, terms: Terms, hand: 'right' | 'left' = 'right'): AlongText | undefined {
  const { step, whole, now } = at;
  if (!step || !whole || !now) return undefined;
  const out: AlongText = { now: forHand(stepSaid(graph, list, step, terms, at.run), hand), position: positionAt(graph, list, now) };
  if (at.run) {
    out.left = at.run.count - at.run.done;
    const into = (at.done - at.run.first) % at.run.unit;
    if (into) out.part = `${into} of ${at.run.unit} made`;
  } else if (at.done > step.first && list.granularity === 'round') out.part = `${out.position!.made} of ${out.position!.total} stitches made`;
  else if (at.done > step.first) out.part = `${at.done - step.first} of ${step.last - step.first + 1} made`;
  if (step.join) out.join = step.join;
  const n = at.nextStep;
  if (n) {
    out.next = { ...forHand(stepSaid(graph, list, n, terms, runAt(list, graph, n.first)), hand), ...(n.round !== step.round ? { round: roundName(graph, n.round) } : {}), ...(n.colorChange && n.colorChange.at === n.first ? { color: n.colorChange.text } : {}) };
  }
  return out;
}

/** "Round 5", "Row 2 of Body": a round's name in full. */
export function roundName(graph: Graph, r: number): string {
  const R = graph.rounds[r];
  if (!R) return '';
  const P = graph.pieces?.[R.piece ?? -1];
  // (a seam, or any piece of one round, is known by its own name)
  return !P ? rounds(R.label) : P.firstRound === P.lastRound ? P.name : `${rounds(R.label)} of ${P.name}`;
}

/** The other pieces the nodes of a range reach into. */
export function reaches(graph: Graph, r: Range): number[] {
  if (!graph.pieces) return [];
  const own = graph.rounds[graph.nodes[r.first].round]?.piece ?? 0, out = new Set<number>();
  for (let i = r.first; i <= r.last; i++) for (const a of graph.nodes[i].into) { const p = pieceOfAnchor(graph, a); if (p !== own) out.add(p); }
  return [...out];
}

export { cap };

/**
 * The pasted text sorted into its kinds: headings, materials, abbreviations, parts, rounds, and what
 * stands between them. A round's instructions may run over several lines and a line may hold several
 * rounds; every word keeps the place it came from.
 */
import type { CleanLine } from './clean';
import { COLOURS, colourName } from './colours';
import { isP, isW, join, ORDINALS, stitchy, tokenize, type Tok } from './words';
import type { Place } from './types';

export interface Label {
  kind: 'round' | 'row' | undefined;
  from: number;
  to: number;
  /** "Rows 4, 6 and 8" */
  list?: number[];
  /** "Row 2 and all even rows" */
  every?: 'even' | 'odd';
  /** words in brackets behind the number: a colour, a side, a count */
  paren: Tok[];
  at: Place;
}

export type Block =
  | { t: 'round'; label: Label; toks: Tok[]; lines: number[] }
  /** instructions without a number: "Chain 26.", "Repeat Row 2 until …", "Fasten off." */
  | { t: 'free'; toks: Tok[]; lines: number[] }
  | { t: 'note'; text: string; line: number; /** further lines of the same sentence */ more?: number[] };

export interface Part {
  name: string;
  make: number;
  /** words of its heading behind the name: a colour */
  head: Tok[];
  line?: number;
  /** a border or a finishing round worked on the part before it */
  onward?: boolean;
  blocks: Block[];
}

export interface Fact { toks: Tok[]; line: number; section: Section | undefined }
export type Section = 'materials' | 'abbreviations' | 'special' | 'notes' | 'gauge' | 'finishing' | 'junk';

export interface Sorted {
  title: string;
  titleLine?: number;
  parts: Part[];
  facts: Fact[];
  /** what every line was, for those that did not go into a round */
  why: Map<number, string>;
}

const KIND = String.raw`rnds?|rounds?|rows?|rds?|rw|r`;
const NUM = String.raw`\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve`;
const NUMW: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const val = (s: string): number => NUMW[s.toLowerCase()] ?? ORDINALS[s.toLowerCase()] ?? parseInt(s, 10);
const UNITS = String.raw`(?:sc|dc|hdc|tr|htr|dtr|sts?|stitch(?:es)?|ch|chs|chains?|inc|dec|times|x|more|mm|cm|sl|ss|slst|slip|single|double|half|treble|triple|picots?|cl|clusters?|puffs?|shells?|bobbles?|popcorns?|pc|rows?|rounds?|rnds?)\b`;
/** "-7", " to 7", ", 6 & 8"; with spaces round the dash a stitch behind the number means it is no range: "R3 - 1 sl st" */
const LABEL_A = new RegExp(String.raw`^\W{0,3}(${KIND})\.?\s*#?\s*(${NUM})\b((?:(?:(?:-|–)(?:${KIND})?\.?(?:${NUM})\b|\s*(?:-|–|to|through|thru|till|&|and|,|\+)\s*(?:(?:${KIND})\.?\s*(?:${NUM})\b|(?:${NUM})\b(?!\s*${UNITS}))))*)`, 'i');
const LABEL_B = new RegExp(String.raw`^\W{0,3}(?:the\s+)?((?:\d+(?:st|nd|rd|th|d))|${Object.keys(ORDINALS).join('|')})((?:\s*(?:-|–|to|and|&|,)\s*(?:(?:\d+(?:st|nd|rd|th|d))|${Object.keys(ORDINALS).join('|')}))*)\s+(${KIND})\b`, 'i');
const LABEL_C = /^\W{0,2}(\d{1,3})(?:\s*(?:-|–|to)\s*(\d{1,3}))?\s*(?:[.):|]|\s[-–]\s)(?!\d)\s*(?=\S)/;
const EVERY = /^\W{0,3}(?:(?:rows?|rnds?|rounds?)\s*(\d+)\s*\(?\s*(?:and|&|,)\s*)?(?:all|every)\s+(?:other\s+)?(even|odd|ws|wrong side|rs|right side)(?:[- ]numbered)?\s*(?:rows?|rnds?|rounds?)\b(?:\s*(?:to|through|until|up to)\s*(?:rows?|rnds?|rounds?)?\s*(\d+))?\s*\)?/i;
/** "Next round:", "Next 3 rounds:", "Last row:" */
const LABEL_N = new RegExp(String.raw`^\W{0,3}(?:the\s+)?(?:next|following|last|final|pattern|main|second|third)\s+(?:(${NUM})\s+)?(rnds?|rounds?|rows?)\s*(?=[:(–-])`, 'i');
const LABEL_S = /^\W{0,3}step\s*(\d{1,2})\s*(?=[.:)–-])/i;

const JUNK = /^(?:rnd|round|row)s?\s*[|,]?\s*(?:instructions?|directions?|pattern|stitches|what to do)\b|^(?:page\s*\d+(?:\s*(?:of|\/)\s*\d+)?|\d+\s*\/\s*\d+|\d{1,3})$|https?:\/\/|www\.|©|\bcopyright\b|all rights reserved|\bposted (?:on|by|in)\b|\bcomments?\b.*\||share this|you (?:may|might) also like|advertisement|\bpin (?:it|this)\b|subscribe|newsletter|\bclick\b|\bprint this\b|table of contents|\bpage \d+ of \d+\b/i;

const SECTION: [RegExp, Section][] = [
  [/^(?:materials?|supplies|you(?:'ll| will)? need|what you(?:'ll| will)? need|things you need|yarn(?: weight| used)?|hooks?|notions|tools|equipment|needles?|thread(?: size)?|colou?rs?(?: used)?)\b/i, 'materials'],
  [/^(?:gauge|tension|finished (?:size|measurements|diameter)|(?:approx\.? |approximate )?(?:finished )?(?:size|measurements|dimensions)|measures|skill(?: level)?|level|difficulty)\b/i, 'gauge'],
  [/^(?:abbreviations?|stitch(?:es)? (?:used|key|abbreviations|glossary)|terms?|terminology)\b|^(?:key|legend)\s*(?:[:–-]|$)/i, 'abbreviations'],
  [/^(?:special (?:st(?:itch(?:es)?|s)?|abbreviations|instructions)|stitch guide|stitch(?:es)? explanations?|pattern stitch(?:es)?)\b/i, 'special'],
  [/^(?:(?:pattern |general |design(?:er)?(?:'s)? )?notes?|tips?|about|before you (?:start|begin)|important|hints?|please note|nb)\b/i, 'notes'],
  [/^(?:finishing|assembly|assembling|making up|to make up|to assemble|sewing(?: up)?|putting it together|construction|to finish off|blocking|embroidery|face|joining the (?:parts|pieces))\b/i, 'finishing'],
];
const PLAIN_HEAD = /^(?:instructions?|directions?|pattern|the pattern|method|let's (?:start|begin|go)|how to (?:make|do) (?:it|this)|to make)\W*$|^(?:(?:now|then|next|here)\s+)?(?:we\s+)?(?:(?:start|begin|starts|begins)\s+)?(?:the\s+)?(?:increas|decreas|shap)(?:e|es|ing)\b[^\d,]{0,30}:\s*$/i;
const ONWARD = /^(?:the )?(?:border|edging|edge|trim|brim|band|finishing (?:round|row|edge)|final round|last round|outer edge)\b/i;

/** Two or more numbers in a label tail: "-7", ", 6 & 8", "through 10". */
function spanOf(first: string, tail: string): { from: number; to: number; list?: number[]; cut?: number } {
  const from = val(first);
  // a smaller number behind it is no range ("R3 - 1 sl st")
  let last = from;
  for (const m of tail.matchAll(new RegExp(String.raw`(?:-|–|to|through|thru|till|&|and|,|\+)\s*(?:${KIND})?\.?\s*(${NUM}|${Object.keys(ORDINALS).join('|')}|\d+(?:st|nd|rd|th|d))\b`, 'gi'))) {
    const n = val(m[1]);
    if (!(n > last)) { const s = spanOf(first, tail.slice(0, m.index).replace(/\s+$/, '')); return { ...s, cut: tail.length - tail.slice(0, m.index).replace(/\s+$/, '').length }; }
    last = n;
  }
  const nums = [...tail.matchAll(new RegExp(String.raw`(-|–|to|through|thru|till|&|and|,|\+)\s*(?:${KIND})?\.?\s*(${NUM}|${Object.keys(ORDINALS).join('|')}|\d+(?:st|nd|rd|th|d))\b`, 'gi'))].map((m) => ({ sep: m[1].toLowerCase(), n: val(m[2]) }));
  if (!nums.length) return { from, to: from };
  const list = [from];
  for (const x of nums) {
    if (/^(?:-|–|to|through|thru|till)$/.test(x.sep) && x.n > list[list.length - 1]) for (let k = list[list.length - 1] + 1; k <= x.n && list.length < 2000; k++) list.push(k);
    else list.push(x.n);
  }
  const steady = list.every((n, i) => i === 0 || n === list[i - 1] + 1);
  return steady ? { from, to: list[list.length - 1] } : { from, to: list[list.length - 1], list };
}

interface Found { label: Label; end: number }

const wordAt = (s: string, i: number) => /^\s*([a-z']+)/i.exec(s.slice(i))?.[1].toLowerCase() ?? '';
/** "R5 as R3", "Row 7 same as Row 3" */
const AS_ROW = /^\s*(?:is\s+|the\s+)?(?:same\s+)?as\s+(?:for\s+)?(?:r|rnds?|rounds?|rows?)\.?\s*\d/i;
const PROSE = new Set(['is', 'are', 'form', 'forms', 'should', 'will', 'has', 'have', 'sets', 'set', 'establish', 'establishes', 'was', 'to', 'of', 'again', 'until', 'for', 'once', 'as', 'on', 'only', 'at', 'then', 'before', 'after', 'times', 'more', 'needs']);

/** A round label at the start of `l.text.slice(from)`. `mid`: in the middle of a line, where a colon or a dash has to follow. */
export function labelAt(l: CleanLine, from: number, numbered: number | undefined, mid = false, /** a heading stands before it: a list may begin again */ fresh = false): Found | undefined {
  const s = l.text.slice(from);
  let m: RegExpExecArray | null;
  let label: Label | undefined;
  let end = 0;
  const kindOf = (w: string): Label['kind'] => (/^r(?:ow|w)/i.test(w) ? 'row' : /^r$/i.test(w) ? undefined : 'round');
  const at = (len: number): Place => ({ line: l.line, start: l.map[from], end: l.map[from + Math.max(0, len - 1)] + 1 });
  if ((m = EVERY.exec(s))) {
    const w = m[2].toLowerCase();
    label = { kind: /row/i.test(m[0]) ? 'row' : 'round', from: m[1] ? parseInt(m[1], 10) : /even|ws|wrong/.test(w) ? 2 : 1, to: m[3] ? parseInt(m[3], 10) : 0, every: /even|ws|wrong/.test(w) ? 'even' : 'odd', paren: [], at: at(m[0].length) };
    end = m[0].length;
  } else if ((m = LABEL_B.exec(s))) {
    const { cut: _cut, ...span } = spanOf(m[1], m[2] ?? ''); void _cut;
    label = { kind: kindOf(m[3]), ...span, paren: [], at: at(m[0].length) };
    end = m[0].length;
  } else if ((m = LABEL_A.exec(s))) {
    const { cut = 0, ...span } = spanOf(m[2], m[3] ?? '');
    label = { kind: kindOf(m[1]), ...span, paren: [], at: at(m[0].length - cut) };
    end = m[0].length - cut;
  } else if (!mid && numbered !== undefined && (m = LABEL_N.exec(s))) {
    const n = m[1] ? val(m[1]) : 1;
    label = { kind: /^row/i.test(m[2]) ? 'row' : 'round', from: numbered, to: numbered + n - 1, paren: [], at: at(m[0].length) };
    end = m[0].length;
  } else if (!mid && numbered !== undefined && (m = /^\W{0,3}(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*(rnds?|rounds?|rows?|r)\s*(?=[:.)=–-])/i.exec(s)) && (parseInt(m[1], 10) === numbered || (parseInt(m[1], 10) === 1 && fresh))) {
    const a = parseInt(m[1], 10), b = m[2] ? parseInt(m[2], 10) : a;
    if (b < a) return undefined;
    label = { kind: kindOf(m[3]), from: a, to: b, paren: [], at: at(m[0].length) };
    end = m[0].length;
  } else if (!mid && (m = LABEL_S.exec(s)) && join(tokenize(l, from + m[0].length)).some(stitchy)) {
    label = { kind: undefined, from: parseInt(m[1], 10), to: parseInt(m[1], 10), paren: [], at: at(m[0].length) };
    end = m[0].length;
  } else if (!mid && numbered !== undefined && (m = LABEL_C.exec(s)) && (parseInt(m[1], 10) === numbered || (parseInt(m[1], 10) === 1 && fresh))) {
    const a = parseInt(m[1], 10), b = m[2] ? parseInt(m[2], 10) : a;
    const rest = tokenize(l, from + m[0].length);
    if (b >= a && join(rest).some(stitchy)) return { label: { kind: undefined, from: a, to: b, paren: [], at: at(m[0].length) }, end: from + m[0].length };
    return undefined;
  } else return undefined;
  // brackets behind the number: a side, a colour, a count; "Rnd 3 in white:", "Rnd 3, RS:"
  let hard = false;
  for (let guard = 0; guard < 3; guard++) {
    const p = /^\s*[([]([^)\]]*)[)\]]/.exec(s.slice(end));
    if (!p) break;
    const inner = tokenize(l, from + end + p[0].indexOf(p[1], 1) , from + end + p[0].indexOf(p[1], 1) + p[1].length);
    // "Rnd 2 (sc, inc) x 6" is no label bracket
    if (inner.some((t) => t.k === 'inc' || t.k === 'tog' || isP(t, ',')) || (inner.some(stitchy) && !/^\s*[:.–-]/.test(s.slice(end + p[0].length)))) break;
    if (/^\s*(?:x|times|\d+\s*(?:x|times)|around|in\b)/i.test(s.slice(end + p[0].length))) break;
    label.paren.push(...inner);
    end += p[0].length;
  }
  const colour = /^\s*(?:,|in|with|-|–)?\s*([a-z][a-z ]{0,22}?)\s*:/i.exec(s.slice(end)) ?? /^\s*[-–]\s*([a-z][a-z ]{0,22}?)\s*[-–](?=\s)/i.exec(s.slice(end));
  if (colour) {
    const a = from + end + colour[0].indexOf(colour[1]);
    const t = tokenize(l, a, a + colour[1].length);
    const c = t.findIndex((x, i) => colourName(t, i) || /^[A-Z]{1,2}$/.test(x.raw));
    if (c >= 0 || t.every((x) => isW(x, 'rs', 'ws', 'right', 'wrong', 'side'))) { label.paren.push(...t); end += colour[0].length - 1; }
  }
  const t = /^\s*(?:[:;.)=|]|[-–](?!\s*\d+\s*(?:$|[,.)])))[\s:.)=|–-]*/.exec(s.slice(end));
  if (t) { hard = true; end += t[0].length; }
  if (mid && !(t && /[:;)=]|[-–]/.test(t[0]))) { if (!t || !/^\s*\./.test(t[0]) || !tokenize(l, from + end).some(stitchy)) return undefined; }
  if (!hard) {
    // no colon: something that can start an instruction has to follow, not a sentence about the row
    const w = wordAt(s, end);
    if (PROSE.has(w) && !AS_ROW.test(s.slice(end))) return undefined;
    const rest = tokenize(l, from + end);
    if (rest.length && !rest.slice(0, 6).some((x) => stitchy(x) || x.k === 'num' || isP(x, '*') || isP(x, '(') || isP(x, '[')) && !/^(?:repeat|rep|join|work|as|same|turn|with|using|in)$/.test(w)) return undefined;
  }
  return { label, end: from + end };
}

/** Labels inside a line ("… (6). R2: inc x6"). */
function splitLine(l: CleanLine, numbered: number | undefined, fresh = false): { from: number; found?: Found }[] {
  const out: { from: number; found?: Found }[] = [];
  const first = labelAt(l, 0, numbered, false, fresh);
  out.push({ from: 0, ...(first ? { found: first } : {}) });
  const re = new RegExp(String.raw`(?:^|[.;,)\]!*]|\s[-–]|\s)\s*(?=(?:${KIND})\.?\s*\d+(?:\s*(?:-|–|to|&|and|\+)\s*(?:${KIND})?\s*\d+)*\s*(?:\([^)]*\)\s*)?(?::|\s[-–]\s|[)=.])|(?:\d+(?:st|nd|rd|th|d)|${Object.keys(ORDINALS).join('|')})\s+(?:rnds?|rounds?|rows?)\s*(?:[:;]|\.?\s*[–-]|\.(?=\s*[A-Z\d*(])))`, 'gi');
  re.lastIndex = first ? first.end : 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(l.text))) {
    const a = m.index + m[0].length;
    if (m[0] === '') { re.lastIndex++; }
    if (a === 0 || /[a-z]/i.test(l.text[a - 1])) continue;
    // "repeat Rnd 2.", "as Row 3:", "end of Row 8)" are not labels
    const before = l.text.slice(0, a).toLowerCase();
    if (/(?:repeat|rep|as|of|in|like|from|to|until|after|between|and|for|on|through|than|see|same|work|at|before|last|until|with)\s*$/.test(before)) continue;
    const f = labelAt(l, a, undefined, true);
    if (f) out.push({ from: a, found: f });
  }
  // "stuff a little, r8 dec all": without a colon only the number that comes next, with work behind it
  const last = out[out.length - 1];
  const want = last.found ? last.found.label.to + 1 : numbered;
  if (want !== undefined) {
    const from = last.found ? last.found.end : last.from;
    const m2 = new RegExp(String.raw`[.;,]\s+(?=(?:${KIND})\.?\s*${want}\s+(?:\d|[*([]|(?:sc|hdc|dc|tr|inc|dec|sl|ss|ch|single|double|half|treble|chain)\b))`, 'i').exec(l.text.slice(from));
    if (m2) { const a = from + m2.index + m2[0].length, f = labelAt(l, a, want); if (f && f.label.from === want) out.push({ from: a, found: f }); }
  }
  return out;
}

/** "(sc, inc)*6 (18)", "inc *6": the star is a times sign */
const timesStar = (t: Tok[], k: number) => t[k + 1]?.k === 'num' && t[k + 1].tight && k > 0 && (t[k - 1].k !== 'p' || t[k - 1].v === ')' || t[k - 1].v === ']') && (!t[k + 2] || t[k + 2].k === 'p' || t[k + 2].line !== t[k + 1].line);
const balance = (t: Tok[]) => { let d = 0, stars = 0; for (const [k, x] of t.entries()) if (x.k === 'p' && !(x.v === '*' && timesStar(t, k))) { if (x.v === '(' || x.v === '[') d++; else if (x.v === ')' || x.v === ']') d--; else if (x.v === '*') stars++; } return { d, stars }; };
/** a repeat whose end is still to come: "*…" without "* " or "repeat from *" behind it */
const openStar = (t: Tok[]) => { const { d, stars } = balance(t); if (d > 0) return true; if (stars === 0) return false; const rep = t.some((x, i) => isW(x, 'rep') && t.slice(i).some((y) => isP(y, '*'))); return rep ? stars === 1 : stars % 2 === 1; };

const NOTEY = /^(?:stuff|insert|sew|weave|attach|place (?:the |a |safety |your )?(?:eyes?|marker|stitch marker)|add (?:the |some |safety |your )?(?:eyes?|stuffing|safety|filling)|put (?:the |in |your )?(?:eyes?|safety)|start (?:to )?stuff|begin (?:to )?stuff|continue (?:to )?stuff|now stuff|embroider|glue|flatten|use a|(?:leav|mov|mark|not|pull|steam|block|thread|pinch|fold)(?:e|ing)?\b|tips?\b|notes?\b|hints?\b|don't stuff|do not stuff|tighten|close (?:the|up)|if you|you (?:can|should|will|may|now)|i |we |this |these |happy |enjoy|thank|have fun|congrat|that's|your )/i;

export function sortLines(lines: CleanLine[]): Sorted {
  const why = new Map<number, string>();
  const facts: Fact[] = [];
  const parts: Part[] = [];
  let part: Part | undefined;
  let title = '';
  let titleLine: number | undefined;
  let section: Section | undefined;
  /** the round or instruction a broken line may go on */
  let open: (Block & { t: 'round' | 'free' }) | undefined;
  let blankSince = false;
  /** the section has its text on its own line ("Terms: US"): a blank line ends it */
  let brief = false;
  let pending: { text: string; line: number; make: number; head: Tok[] } | undefined;
  let lastNote: { line: number; block: Extract<Block, { t: 'note' }> } | undefined;
  /** next number in "1. … 2. …" lists */
  let next = 1;

  const newPart = (name: string, make: number, head: Tok[], line?: number): Part => {
    const p: Part = { name, make, head, blocks: [], ...(line !== undefined ? { line } : {}) };
    if (ONWARD.test(name) && parts.length) p.onward = true;
    parts.push(p); next = 1; open = undefined;
    return p;
  };
  const lastRound = (p: Part | undefined) => { for (let k = (p?.blocks.length ?? 0) - 1; k >= 0; k--) { const b = p!.blocks[k]; if (b.t === 'round') return b; } return undefined; };
  const hasWork = (p: Part | undefined) => !!p && p.blocks.some((b) => b.t !== 'note');
  /** the heading waiting for its first round becomes a part, or a note when the numbers just go on */
  const settle = (from: number | undefined, first?: { kind: Label['kind']; toks: Tok[] }): void => {
    const prev = part && lastRound(part);
    const goesOn = from !== undefined && prev && from === prev.label.to + 1;
    if (pending) {
      const h = pending; pending = undefined;
      if (goesOn) { part!.blocks.push({ t: 'note', text: h.text, line: h.line }); why.set(h.line, 'a heading'); return; }
      if (part && !hasWork(part) && part.line === undefined) { part.name = h.text; part.make = h.make; part.head = h.head; part.line = h.line; } else part = newPart(h.text, h.make, h.head, h.line);
      why.set(h.line, 'the name of a part');
      return;
    }
    if (!part) { part = newPart('', 1, []); return; }
    // numbering starts again without a heading: rounds after rows go round the piece, anything else is a new one
    if (from === 1 && prev && prev.label.to >= 1) {
      const ring = first && join(first.toks).slice(0, 8).some((x, k, a) => isW(x, 'mr') || (isW(x, 'ch') && a[k + 1]?.k === 'num' && a[k + 1].n! >= 3 && a.slice(k + 2).some((y) => isW(y, 'join', 'ring'))));
      const onto = prev.label.kind === 'row' && first?.kind === 'round' && !ring;
      part = newPart(onto ? 'Border' : `Part ${parts.length + 1}`, 1, []);
      if (onto) part.onward = true;
    }
  };

  const titles = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    // "ROUND LITTLE BIRD          Page 1 of 2": the page number at the edge goes
    const edge = /(?:\s{2,}|\s*\|\s*)page\s*\d+(?:\s*(?:of|\/)\s*\d+)?\s*$/i.exec(l.text);
    if (edge && edge.index > 0 && l.text.slice(0, edge.index).trim()) { l.text = l.text.slice(0, edge.index); l.map = l.map.slice(0, edge.index + 1); }
    const text = l.text;
    if (!text.replace(/[\s*_=~.\-–#|]+/g, '')) { if (!text.trim()) { blankSince = true; if (brief) { section = undefined; brief = false; } } else why.set(l.line, 'a line of signs'); continue; }
    const bare = text.replace(/^[\s*_#=~–"-]+|[\s*_#=~–"-]+$/g, '').trim();
    if (JUNK.test(bare) && !labelAt(l, 0, next)) { why.set(l.line, /page/i.test(bare) || /^\d/.test(bare) ? 'a page number' : /©|copyright|rights/i.test(bare) ? 'a copyright line' : 'not part of the pattern'); section = /also like/i.test(bare) ? 'junk' : section; continue; }
    if (title && titles.has(bare.toLowerCase()) && l.line !== titleLine) { why.set(l.line, 'the title again'); continue; }

    const inside = open && balance(open.toks).d > 0;
    const cuts = splitLine(l, inside ? undefined : next, !!pending);
    // --- what stands before the first label of the line ---
    if (!cuts[0].found) {
      const end = cuts[1]?.from ?? text.length;
      loose({ ...l, text: text.slice(0, end), map: [...l.map.slice(0, end), l.map[end]] }, cuts.length > 1 ? text.slice(0, end).replace(/^[\s*_#=~–"-]+|[\s*_#=~–",;-]+$/g, '').trim() : bare, i, cuts.length > 1);
    }
    for (let k = 0; k < cuts.length; k++) {
      const f = cuts[k].found;
      if (!f) continue;
      if (section !== 'finishing' || f.label.from === 1) section = undefined;
      const end = cuts[k + 1]?.from ?? text.length;
      settle(f.label.every ? undefined : f.label.from, { kind: f.label.kind, toks: tokenize(l, f.end, end) });
      const b: Block & { t: 'round' } = { t: 'round', label: f.label, toks: tokenize(l, f.end, end), lines: [l.line] };
      part!.blocks.push(b);
      open = b; next = (f.label.every ? f.label.from : f.label.to) + 1;
    }
    blankSince = false;
  }
  if (pending) { why.set(pending.line, 'a heading with nothing under it'); part?.blocks.push({ t: 'note', text: pending.text, line: pending.line }); }

  /** A line, or the start of one, that has no round number. */
  function loose(l: CleanLine, bare: string, i: number, before: boolean): void {
    // "Make a slip knot. Chain 16.", "Start with a slip knot and ch 4"
    const knot = /^\W*(?:(?:make|start with|begin with|tie)\s+)?(?:a\s+)?slip\s?knot(?:\s+(?:on|onto)\s+(?:your|the)\s+hook)?\s*(?:[.,;:]|\band\b)?\s*(?:then\s+)?(?=\S)/i.exec(l.text);
    if (knot && instructs(join(tokenize(l, knot[0].length)))) { l = { ...l, text: l.text.slice(knot[0].length), map: l.map.slice(knot[0].length) }; bare = l.text; }
    // "Using a 2.5 mm hook make 8ch, …", "With 3.5 mm hook and cream yarn, make 6 ch …": the hook goes, the colour stays
    const tool = /^\W*(using|with|on)\s+((?:an?\s+|your\s+|the\s+)?[^.,:;()*]{0,28}?\bhook\b\s*(?:and\b|,)?\s*)(?=\S)/i.exec(l.text.replace(/(\d)\.(\d)/g, '$1_$2'));
    if (tool) {
      const at = tool.index + tool[0].length, rest = l.text.slice(at);
      const yarn = /^((?:an?\s+|your\s+|the\s+)?(?:[a-z-]+\s+){0,3}(?:yarn|cotton|wool|thread|colou?r(?:\s+[a-z])?))\s*,?\s*(?=\S)/i.exec(rest);
      const start = at + (yarn ? yarn[0].length : 0);
      if (instructs(join(tokenize(l, start)))) {
        const hue = !!yarn && /[a-z]{3,}/i.test(yarn[1].replace(/\b(?:an?|your|the|yarn|cotton|wool|thread|main|colou?r)\b/gi, ''));
        l = { ...l, text: hue ? `${tool[1]} `.padEnd(at) + l.text.slice(at) : ' '.repeat(start) + l.text.slice(start) }; bare = l.text.trim();
      }
    }
    // "No. 10.–Make a chain of 8 stitches, and unite it.": the name of the pattern and its beginning in one line
    const run = /^\W*(?:(?:pattern\s+)?no\.?\s*\d+\w?|fig(?:ure)?s?\.?\s*\d+)[^–\d]{0,40}?\s*–\s*(?=\S)/i.exec(l.text);
    if (run && instructs(join(tokenize(l, run[0].length)))) {
      if (hasWork(part)) { pending = { text: run[0].replace(/[\s.–]+$/, '').replace(/\./g, '').trim(), line: l.line, make: 1, head: [] }; open = undefined; }
      else if (!title) { title = run[0].replace(/[\s.–]+$/, '').trim(); titleLine = l.line; titles.add(title.toLowerCase()); }
      l = { ...l, text: l.text.slice(run[0].length), map: l.map.slice(run[0].length) }; bare = l.text;
    }
    // "Market bag base. Ch 4, join into a ring.", "Sleepy mouse, magic ring, 6 sc.": the start behind other words
    // "Handle. Ch 12.", "Lid - magic ring, 6 sc": the next piece
    const other = hasWork(part) && !open ? startBehind(l) : hasWork(part) && /^\W*[A-Z]/.test(l.text) ? startBehind(l) : undefined;
    if (other) {
      const name = l.text.slice(0, other.head).replace(/^[\s*_#=~–"-]+/, '').trim();
      if (/^[A-Z][\w' -]{2,28}(?:\s*\([^)]*\))?$/.test(name) && name.split(/\s+/).length <= 4 && !NAMELESS.test(name) && !NOTEY.test(name) && !ONWARD.test(name) && !labelAt(l, 0, next)) {
        pending = { text: name.replace(/\s*\(.*$/, ''), line: l.line, make: makeOf(name) ?? 1, head: /\(/.test(name) ? tokenize(l, l.text.indexOf('('), l.text.indexOf(')') + 1).slice(1) : [] };
        settle(undefined); section = undefined;
        l = { ...l, text: ' '.repeat(other.at) + l.text.slice(other.at) }; bare = l.text.trim();
      }
    }
    const cut = hasWork(part) || (section && section !== 'materials' && section !== 'gauge') ? undefined : startBehind(l);
    if (cut) {
      const head = l.text.slice(0, cut.head).replace(/^[\s*_#=~–"-]+/, '').trim();
      if (!title && head.split(/\s+/).length <= 9) { title = head.replace(/^(["'])(.*)\1$/, '$2').replace(/"/g, ''); titleLine = l.line; titles.add(head.toLowerCase()); }
      else { part ??= newPart('', 1, []); part.blocks.push({ t: 'note', text: head, line: l.line }); }
      l = { ...l, text: ' '.repeat(cut.at) + l.text.slice(cut.at) }; bare = l.text.trim(); section = undefined;
    }
    const toks = tokenize(l);
    if (!toks.length) return;
    const text = l.text;
    const words = join(toks);
    const st = words.filter(stitchy).length;
    const only = bare.replace(/\s+/g, ' ');

    // "Red", "yellow yarn" on a line of its own among lines without numbers: that colour from here on
    if ((title || hasWork(part)) && !pending && section !== 'materials' && colourOnly(only.replace(/[.:]$/, '')) && !lines.slice(i + 1).some((x, k, a) => x.text.trim() && a.slice(0, k).every((y) => !y.text.trim()) && labelAt(x, 0, 1))) {
      const say: Tok[] = [{ ...toks[0], k: 'word', v: 'with', raw: 'with', end: toks[0].start }, ...toks];
      section = undefined;
      if (open && open.t === 'free' && hasWork(part)) { open.toks.push(...say); if (!open.lines.includes(l.line)) open.lines.push(l.line); return; }
      if (!part) settle(undefined);
      const b: Block & { t: 'free' } = { t: 'free', toks: say, lines: [l.line] };
      part!.blocks.push(b); open = b; return;
    }

    // a side note over two lines: "Put the eyes five stitches / apart."
    if (lastNote && lastNote.line === l.line - 1 && !blankSince && st === 0 && /^[a-z(]/.test(only) && !/[.!?:]$/.test(lastNote.block.text) && !startsWork(toks)) {
      lastNote.block.text += ` ${only}`; lastNote.block.more = [...(lastNote.block.more ?? []), l.line]; lastNote.line = l.line; why.set(l.line, 'kept as a note'); return;
    }

    const edging = /^([^:]{3,30}):\s*\S/.exec(text);
    const border = !!edging && hasWork(part) && ONWARD.test(edging[1]) && st > 0 && !(open && openStar(open.toks));

    // a round that is not finished: a broken line
    if (open && !border && hasWork(part) && section !== 'finishing' && section !== 'junk') {
      const unfinished = openStar(open.toks);
      const lastTok = open.toks[open.toks.length - 1];
      const tailText = open.toks.slice(-12).map((x) => x.raw).join(' ');
      const ended = lastTok && lastTok.k === 'p' && (['.', ':', '!'].includes(lastTok.v) || ([')', ']'].includes(lastTok.v) && /[([]\s*\d+[^()[\]]*[)\]]\s*$/.test(tailText) && !/[*]|\bch\b.*,|\bin\b/.test(tailText.slice(Math.max(tailText.lastIndexOf('('), tailText.lastIndexOf('['))))));
      const lower = /^[\s([*]*[a-z0-9([*]/.test(text) && !/^[A-Z]/.test(text);
      const heading = !unfinished && /^[^a-z]*[A-Z]/.test(text) && headingOf(l, only, toks) !== undefined && st === 0;
      const counted = /\(\s*\d+[^()]*\)\W*$|[–=-]\s*\d+(?:\s*\w+)?\W*$/.test(open.toks.slice(-9).map((x) => x.raw).join(' '));
      const goes = (isW(toks[0], 'rep') && toks.some((x) => isP(x, '*'))) || (!blankSince && /^(?:in|into|around|all in|x\s*\d+|\d+\s*(?:more\s+)?(?:times|x)|times|of|from)\b/.test(text));
      // "R5-7 sc 24 / sl st, cut yarn": done once, when the last of them is worked
      const once = !unfinished && open.t === 'round' && open.label.to > open.label.from && /^\W*(?:sl\.?\s?st|slip\s?st|join|fo\b|fasten|cut|finish|bind|break)/i.test(text) && !words.some((x) => x.k === 'stitch' && x.v !== 'slst' || x.k === 'inc' || x.k === 'tog' || x.k === 'special');
      const isCount = /^[\s([=–-]*\d+[\s)\]]*(?:sts?|stitches|sc|dc|hdc|tr|htr)?[\s).\]]*$/i.test(text);
      // "in the next round we grow": said to the reader
      const chatty = !unfinished && st === 0 && /\b(?:i|i'm|i've|i'll|we|we're|we'll|you|you'll|you're|my|mine)\b/i.test(only) && !/\d|\beach\b|\baround\b|\bring\b|\btimes\b/i.test(only);
      // "Sc around for 12 more rounds." is an instruction of its own
      const more = !unfinished && /^\W*[A-Z]/.test(text) && /\bfor\s+(?:the\s+)?(?:next\s+)?\w+\s+(?:more\s+)?(?:rounds?|rnds?|rows?)\b/i.test(only);
      // "… SL / ST to join": broken in the middle of a name
      const cut = lastTok?.line === l.line - 1 && /^(?:sl|slip|double|half|treble|single)$/i.test(lastTok.raw) && /^\W*(?:st|stitch|crochet|double|treble)\b/i.test(text);
      if (cut || !heading && !once && !more && !chatty && !NOTEY.test(only) && ((unfinished && (st > 0 || /[*)\]]/.test(text) || lower)) || goes || (!blankSince && isCount && !counted) || (!blankSince && !ended && (lower || st > 0)) || (!blankSince && ended && lower && st > 0 && open.t === 'round' && !/[)\]]/.test(lastTok!.v)))) {
        open.toks.push(...toks); if (!open.lines.includes(l.line)) open.lines.push(l.line);
        return;
      }
    }

    // "Edging: Ch 1, sc evenly around, …"
    const onto = /^([^:]{3,30}):\s*\S/.exec(text);
    // "Leaves: join green to any stitch, …": it goes on where the piece ended
    const joins = !!onto && /^\W*(?:(?:with|using)\b[^.,;]{2,25}?,?\s*)?(?:re)?(?:join|attach)\b/i.test(text.slice(onto[1].length + 1).replace(/^[\s:]+/, ''));
    if (onto && hasWork(part) && (ONWARD.test(onto[1]) || joins) && st > 0) {
      part = newPart(onto[1].trim(), 1, joins ? tokenize(l, 0, onto[1].length) : [], l.line); part.onward = true; section = undefined;
      const b: Block & { t: 'free' } = { t: 'free', toks: tokenize(l, onto[1].length + 1), lines: [l.line] };
      part.blocks.push(b); open = b; return;
    }
    // "Nut (tan): magic ring of 6 sc. …", "Ears (make 2): ch 5, …": the name and the work in one line
    const inl = !before && /^\W*([A-Z][A-Za-z' -]{2,28}?)\s*(\([^():]*\))?\s*:\s*(?=\S)/.exec(text);
    if (inl && st > 0 && !NAMELESS.test(inl[1]) && !SECTION.some(([re]) => re.test(inl[1])) && !ONWARD.test(inl[1]) && !colourOnly(inl[1]) && (inl[2] || hasWork(part))) {
      const j = join(tokenize(l, inl[0].length));
      while (j.length && isW(j[0], 'start', 'beg', 'with', 'using', 'make', 'a', 'the', 'work', 'then', 'now')) j.shift();
      const ch = j[0]?.k === 'num' ? j[1] : j[0], n = j[0]?.k === 'num' ? j[0] : j[1];
      if (isW(j[0], 'mr') || (isW(ch, 'ch') && n?.k === 'num') || (j[0]?.k === 'num' && j[1]?.k === 'stitch' && j.slice(2, 6).some((x) => isW(x, 'mr')))) {
        pending = { text: inl[1].trim(), line: l.line, make: makeOf(inl[2] ?? '') ?? 1, head: inl[2] ? tokenize(l, inl[0].indexOf('('), inl[0].indexOf(')') + 1).slice(1) : [] };
        settle(undefined); section = undefined;
        const b: Block & { t: 'free' } = { t: 'free', toks: tokenize(l, inl[0].length), lines: [l.line] };
        part!.blocks.push(b); open = b; return;
      }
    }
    // sections
    const sec = SECTION.find(([re]) => re.test(only));
    if (sec && !(sec[1] === 'materials' && /^colou?rs? [a-z0-9]\b/i.test(only) && st > 0)) {
      const rest = only.replace(sec[0], '').replace(/^[\s:–-]+/, '');
      const heading = headingOf(l, only, toks);
      if (sec[1] !== 'finishing' && !(heading && partAhead(i) && st === 0 && !/[:=]/.test(only) && sec[1] !== 'abbreviations' && sec[1] !== 'special' && sec[1] !== 'notes' && sec[1] !== 'materials' && sec[1] !== 'gauge')) {
        section = sec[1]; brief = !!rest;
        facts.push({ toks, line: l.line, section });
        why.set(l.line, reason(section, rest));
        if (rest && section !== 'abbreviations' && section !== 'special' && !blankAhead(i)) { /* its own line may be all there is */ }
        open = undefined;
        return;
      }
      if (sec[1] === 'finishing' && hasWork(part)) {
        section = 'finishing'; open = undefined;
        part!.blocks.push({ t: 'note', text: only, line: l.line }); why.set(l.line, 'finishing: kept as a note');
        return;
      }
    }
    if (PLAIN_HEAD.test(before ? l.text.trim() : only)) { section = undefined; why.set(l.line, 'a heading'); open = undefined; return; }

    // "6 rounds even", "3 rnds straight" on a line of its own
    if (hasWork(part) && section !== 'finishing' && /^\W*(?:\d+|[a-z]+)\s+(?:more\s+)?(?:rounds?|rnds?|rows?)\s+(?:even|straight|plain|without|of\s+(?:sc|hdc|dc|tr|htr|single|double|half|treble))\b/i.test(only)) {
      const b: Block & { t: 'free' } = { t: 'free', toks, lines: [l.line] };
      part!.blocks.push(b); open = b; return;
    }
    // the title: the first line that is no instruction
    const heading = headingOf(l, only, toks);
    if (!title && !pending && !hasWork(part) && !parts.length && !words.some((x, k) => isW(x, 'mr') && words[k + 1]?.k === 'num') && !/^(?:\W*(?:foundation|start|begin|make|work|with|a)\b[^.]{0,20})?\bch(?:ain)?s?\b[^.]*\bmultiples?\s+of\b/i.test(only) && !(heading && heading.make > 1 && partAhead(i)) && (st === 0 || !instructs(words)) && only.length <= 110 && !(/[:=]/.test(only.slice(0, -1)) && st > 0) && !before) {
      title = only.replace(/[\s:–.-]+$/, '').replace(/^(["'])(.*)\1$/, '$2').replace(/"/g, ''); titleLine = l.line; titles.add(bare.toLowerCase()); titles.add(title.toLowerCase());
      why.set(l.line, 'the title');
      return;
    }

    if (section === 'junk') { why.set(l.line, 'not part of the pattern'); return; }

    // "With color A:" on a line of its own
    if (st === 0 && toks.length <= 7 && /^(?:with|using|change to|switch to|join)\b/i.test(only) && !isW(toks[toks.length - 1], 'hook') && toks.some((x, k) => isW(x, 'color', 'yarn') || colourName(toks, k) || /^[A-Z]{1,2}$/.test(x.raw)) && (pending || part || partAhead(i))) {
      section = undefined;
      if (!part || pending) settle(undefined);
      const b: Block & { t: 'free' } = { t: 'free', toks, lines: [l.line] };
      part!.blocks.push(b); open = undefined; return;
    }
    // a heading of a part
    if (heading && !(NOTEY.test(only) && (/[.!]$/.test(only) || hasWork(part))) && !(section && !blankSince && heading.make === 1 && listed(l.raw, only)) && partAhead(i)) { pending = { text: heading.name, line: l.line, make: heading.make, head: heading.head }; section = undefined; open = undefined; why.set(l.line, 'the name of a part'); return; }

    if (section === 'finishing') { part?.blocks.push({ t: 'note', text: only, line: l.line }); why.set(l.line, 'finishing: kept as a note'); return; }

    // definitions and explanations
    const def = /^[^=:–]{1,40}(?:=|:|\s[–-]\s)\s*\S/.test(text) && !/^(?:foundation|setup|set-up|start|to (?:begin|start)|begin|base|beginning|ring)\b/i.test(only);
    // "The ch-3 at the start of a round counts as a dc throughout."
    if (words.some((x) => isW(x, 'counts', 'count', 'counted')) && words.some((x) => isW(x, 'ch', 'begch', 'tch')) && !words.some((x, k) => x.k === 'num' && (words[k + 1]?.k === 'stitch') && !isW(words[k - 1], 'first', 'as', 'a', '=')) && !words.some((x) => isP(x, '*') || isW(x, 'join', 'turn'))) {
      facts.push({ toks, line: l.line, section: 'notes' }); why.set(l.line, 'a note about the pattern'); return;
    }
    const begins = blankSince && !(def && isDefinition(toks)) && startsWork(toks) && words[0] && (isW(words[0], 'ch', 'mr', 'with', 'using', 'make', 'beg') || (words[0].k === 'num' && isW(words[1], 'ch')));
    if ((section === 'abbreviations' || section === 'special') && !begins) { facts.push({ toks, line: l.line, section }); why.set(l.line, 'an explanation of the stitches'); return; }
    if (def && (!hasWork(part) || /^\W*(?:picot|shell|v-?st(?:itch)?|cluster|bobble|popcorn|puff)s?(?:\s+st(?:itch)?)?\s*(?:=|:|\s[–-]\s)/i.test(only)) && !(toks[0].k === 'num') && isDefinition(toks)) { facts.push({ toks, line: l.line, section: section ?? 'special' }); why.set(l.line, 'an explanation of the stitches'); return; }

    // instructions without a number
    if (st > 0 && !NOTEY.test(only) && startsWork(toks)) {
      section = undefined;
      // "Sl st in each remaining chain.": still the row that is worked on the chain
      const before0 = part && !pending ? part.blocks[part.blocks.length - 1] : undefined;
      if (before0?.t === 'free' && !blankSince && /\b(?:remaining|rest of the|other)\b[^.]*\bch(?:ains?|s)?\b/i.test(only) && part!.blocks.every((x) => x.t !== 'round')) { before0.toks.push(...toks); before0.lines.push(l.line); open = before0; return; }
      if (!part || pending) settle(undefined);
      const b: Block & { t: 'free' } = { t: 'free', toks, lines: [l.line] };
      // "Magic ring, 6 sc. (6)" is the first round, and the list goes on with 2.
      if (!hasWork(part) && next === 1 && words.some((x) => isW(x, 'mr')) && words.some((x) => x.k === 'stitch' && x.v !== 'slst')) next = 2;
      part!.blocks.push(b); open = b; return;
    }
    if (hasWork(part) && !NOTEY.test(only) && words.some((x) => isW(x, 'rep', 'fo', 'turn', 'join')) && !isW(words[0], 'the', 'if')) {
      const b: Block & { t: 'free' } = { t: 'free', toks, lines: [l.line] };
      part!.blocks.push(b); open = b; return;
    }
    if (hasWork(part) && /^(?:work|continue|knit|crochet|go on)\b.*\b(?:even|straight|as established|in pattern|this way|until|for)\b/i.test(only)) {
      const b: Block & { t: 'free' } = { t: 'free', toks, lines: [l.line] };
      part!.blocks.push(b); open = undefined; return;
    }
    // what is left is said, not worked
    open = undefined;
    if (hasWork(part)) { lastNote = { line: l.line, block: { t: 'note', text: only, line: l.line } }; part!.blocks.push(lastNote.block); why.set(l.line, 'kept as a note'); return; }
    facts.push({ toks, line: l.line, section });
    why.set(l.line, section ? reason(section, only) : 'an introduction');
  }

  function blankAhead(i: number): boolean { return !lines[i + 1]?.text.trim(); }

  /** Does a round 1, or the start of a piece, follow within a few lines? */
  function partAhead(i: number): boolean {
    let seen = 0;
    for (let k = i + 1; k < lines.length && seen < 4; k++) {
      const l = lines[k];
      if (!l.text.trim()) continue;
      const f = labelAt(l, 0, 1);
      if (f) return true;
      const t = tokenize(l);
      const only = l.text.trim();
      if (SECTION.some(([re, s]) => re.test(only) && s !== 'materials')) return false;
      if (join(t).some(stitchy) && startsWork(t) && !NOTEY.test(only)) return true;
      if (headingOf(l, only, t) && !/colou?r|yarn|with|using/i.test(only) && seen > 0) return false;
      seen++;
    }
    return false;
  }

  return { title, ...(titleLine !== undefined ? { titleLine } : {}), parts, facts, why };
}

/** An entry of a list of materials: "- a little cotton", "scissors, a needle", "5 mm hook". */
const listed = (raw: string, only: string) => /^\s*[-–•*·]\s/.test(raw) || /,|\d\s*(?:mm|g|m|yds?|cm)\b|\b(?:hook|yarn|cotton|wool|needle|scissors|marker|stuffing|eyes)\b/i.test(only);

const reason = (s: Section, rest: string): string => s === 'materials' ? 'materials' : s === 'gauge' ? 'size and gauge' : s === 'abbreviations' || s === 'special' ? 'an explanation of the stitches' : s === 'notes' ? (rest ? 'a note about the pattern' : 'a heading') : s === 'junk' ? 'not part of the pattern' : 'finishing';

/** "make 2", "(make two)", "make 2 of each"; not "make two circles", which is something to do. */
export function makeOf(text: string): number | undefined {
  const m = /\b(?:make|work)\s*(\d+|two|three|four|five|six|eight)\b(?!\s+(?!of\b|for\b|in\b|more\b|total\b|pieces?\b|parts?\b|times\b|the\b|and\b|alike\b|identical\b|one\b)[a-z])/i.exec(text);
  return m ? val(m[1]) || undefined : undefined;
}

/** "EARS (make 2, grey)", "Stem - white", "LEAF (Make 2)" → name, number, the rest. */
function headingOf(l: CleanLine, only: string, toks: Tok[]): { name: string; make: number; head: Tok[] } | undefined {
  if (only.length > 60 || /[.!?]$/.test(only.replace(/\.{2,}$/, '')) && only.split(' ').length > 3) return undefined;
  toks = join(toks);
  if (/\b(?:terms?|terminology|written|level|size|finished|measures?|easy|beginner|intermediate|free|by|designed)\b/i.test(only)) return undefined;
  const words = only.replace(/\([^)]*\)/g, ' ').split(/\s+/).filter(Boolean);
  if (words.length > 7) return undefined;
  if (toks.some((t) => t.k === 'stitch' || t.k === 'tog' || t.k === 'inc' || (t.k === 'word' && (t.v === 'ch' || t.v === 'mr' || t.v === 'fo' || t.v === 'rep')))) return undefined;
  if (/^(?:with|using|in|for|work|join|change|switch)\b/i.test(only)) return undefined;
  if (/^\d/.test(only) && !/^\d+\s*(?:x|×)?\s*[a-z]/i.test(only)) return undefined;
  let make = 1;
  const said = makeOf(only);
  const mk = said ? [] : /\(?\s*(?:x|×)\s*(\d+)\b|\b(\d+)\s*(?:x|×)(?![a-z0-9])|\((\d+)\s*(?:pcs?|pieces?)?\.?\)/i.exec(only);
  if (said) make = said; else if (mk) make = val(mk[1] ?? mk[2] ?? mk[3]) || 1;
  const cut = only.search(/\s*(?:\(|\[|\s[–-]\s|:|,|\bmake\s+(?:\d|two|three|four)|\bin\s+[a-z]+$)/i);
  let name = (cut > 0 ? only.slice(0, cut) : only).replace(/^\d+\s*(?:x|×)\s*/i, '').replace(/\s+(?:x|×)\s*\d+\s*$/i, '').replace(/[^\p{L}\p{N}' &-]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!name) return undefined;
  if (/[:=]/.test(only) && !/[:]\s*$/.test(only) && !mk && !/^[^:]*:\s*(?:\(|make)/i.test(only)) return undefined;
  name = name.replace(/&/g, 'and');
  return { name, make: Math.min(50, Math.max(1, make)), head: tokenize(l).slice(1) };
}

/** A first line that is work, not a title: "Ch 4, …", "6 sc in MR", "Make a magic ring", "With color A, ch 5". */
/** Where the work starts in a line that begins with other words: a ring, or a chain of two or more. */
function startBehind(l: CleanLine): { head: number; at: number } | undefined {
  if (instructs(join(tokenize(l)))) return undefined;
  for (const m of l.text.matchAll(/(?:[.!?:;,]|\s[–-])\s+/g)) {
    const head = l.text.slice(0, m.index).trim(), at = m.index + m[0].length;
    if (!/[a-z]{2}/i.test(head)) continue;
    const before = join(tokenize(l, 0, m.index));
    // ("Bobble hat" is a name; "Bobble:" and "Shell:" explain a stitch)
    const names = before.every((x) => x.k === 'special' || x.k === 'p' || isW(x, 'st'));
    // ("Yellow: magic ring …": the colour belongs to the work)
    if (names || colourOnly(head) || before.some((x) => x.k !== 'special' && stitchy(x)) || (NOTEY.test(head) && !/^(?:i|we|this|these)\b/i.test(head)) || SECTION.some(([re]) => re.test(head)) || /^(?:if|or|next|then|repeat|rep|colou?r|abbrev|special|alternativ)|\b(?:tip|gauge|turning|throughout|means|stands? for|instead|or|counts?)\b|=/i.test(head)) return undefined;
    const r = join(tokenize(l, at)), a = r[0], b = r[1];
    if (/^,/.test(m[0]) && (head.split(/\s+/).length > 6 || /\d/.test(head))) continue;
    const ring = isW(a, 'mr') && (!b || b.k === 'p' || b.k === 'num' || isW(b, 'and', 'with', 'of'));
    const chain = instructs(r) && ((isW(a, 'ch') && b?.k === 'num' && b.n! > 1) || (a?.k === 'num' && a.n! > 1 && isW(b, 'ch')) || isW(a, 'make', 'start', 'beg', 'with', 'using', 'begin') || (a?.k === 'num' && b?.k === 'stitch'));
    if (ring || chain) return { head: m.index, at };
  }
  return undefined;
}

/** in front of a colon, but no part of the piece */
const NAMELESS = /^(?:foundation|start|starting|begin|beginning|to (?:begin|start)|base|ring|set|setup|set-up|rounds?|rnds?|rows?|note|next|first|then|step|pattern|instructions?|directions?|colou?r|with|using|repeat|rep|join|fasten|finish|(?:beg(?:inning)?\s+)?(?:picot|shell|v-?\s?st(?:itch)?|cluster|cl|bobble|popcorn|puff|fan|group|corner|spike|knot|crab|dec(?:rease)?|inc(?:rease)?|abbreviations?|special)s?)\b/i;
const colourOnly = (s: string): boolean => { const w = s.toLowerCase().replace(/\b(?:yarn|colou?r)\b/g, '').trim().split(/\s+/); return w.length <= 2 && Object.hasOwn(COLOURS, w[w.length - 1]); };

function instructs(j: Tok[]): boolean {
  let i = 0;
  // "With cream yarn, make 6 ch …"
  if (isW(j[0], 'with', 'using')) { const k = j.findIndex((x) => isP(x, ',')); if (k > 1 && k < 6 && !j.slice(0, k).some((x) => stitchy(x) || isW(x, 'hook'))) i = k + 1; }
  while (i < j.length && (isW(j[i], 'make', 'a', 'the', 'with', 'using', 'beg', 'to', 'in', 'work', 'foundation', 'color', 'then', 'form', 'create') || isP(j[i], '*') || isP(j[i], '(') || isP(j[i], ':') || isP(j[i], ',') || /^[A-Z]$/.test(j[i].raw))) i++;
  const a = j[i];
  const skip = isW(a, 'ch') && isW(j[i + 1], 'of') ? 1 : 0; // "a chain of 8 stitches"
  const b = j[i + 1 + skip], c = j[i + 2 + skip];
  if (!a) return false;
  if (isW(a, 'mr') && (!b || b.k === 'p' || isW(b, 'and', 'with'))) return true;
  if (isW(a, 'ch') && b?.k === 'num') return !c || c.k === 'p' || isW(c, 'and', 'join', 'turn', 'to', 'for', 'st') || c.k === 'stitch';
  if (a.k === 'num' && isW(b, 'ch') && (!c || c.k === 'p' || isW(c, 'and', 'join', 'turn'))) return true;
  return a.k === 'num' && b?.k === 'stitch' && isW(c, 'in');
}

/** Does this line start with something to do? "Ch 4, …", "With color A, ch 5", "Make a magic ring", "Foundation: ch 22". */
function startsWork(t: Tok[]): boolean {
  const j = join(t);
  let i = 0;
  if (j.slice(0, 10).some((x) => isP(x, ':')) && !j.slice(0, j.findIndex((x) => isP(x, ':'))).some(stitchy)) i = j.findIndex((x) => isP(x, ':')) + 1;
  for (let guard = 0; guard < 14 && i < j.length; guard++, i++) {
    const x = j[i];
    if (x.k === 'num' && (isW(j[i + 1], 'ch') || (j[i + 1]?.k === 'stitch'))) return true;
    if (x.k === 'word' && (x.v === 'mr' || x.v === 'ch' || x.v === 'fo' || x.v === 'join' || x.v === 'sk')) return true;
    if (x.k === 'stitch' || x.k === 'tog' || x.k === 'inc' || x.k === 'special') return true;
    if (isP(x, '*') || isP(x, '(') || isP(x, '[')) continue;
    if (x.k === 'p' && !isP(x, ',')) return false;
    if (x.k === 'word' && ['i', 'you', 'the2', 'this', 'when', 'if', 'it', 'is', 'my', 'we', 'for2'].includes(x.v)) return false;
  }
  return false;
}

/** "Shell = 5 dc in the same st", "Color A = coral", "Yarn A - yellow", "beg sh = ch 3, …" */
function isDefinition(t: Tok[]): boolean {
  const j = join(t);
  const eq = j.findIndex((x) => isP(x, '=') || isP(x, ':') || (isP(x, '–') || isP(x, '-')));
  if (eq < 1) return false;
  const left = j.slice(0, eq);
  if (left.length > 8) return false;
  if (left.some((x) => x.k === 'special' || x.k === 'inc') || isP(j[eq], '=')) return true;
  if (left.some((x) => isW(x, 'color', 'yarn')) || (left.length === 1 && /^[A-Z]{1,2}$/.test(left[0].raw))) return true;
  return left.every((x) => x.k === 'stitch' || (x.k === 'word' && ['ch', 'st', 'sp', 'sk', 'rnd', 'rep', 'tch', 'lp', 'blo', 'flo', 'mr', 'yo', 'beg', 'rs', 'ws', 'tog', 'fo', 'prev'].includes(x.v)));
}

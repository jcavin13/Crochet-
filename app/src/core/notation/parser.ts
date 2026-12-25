/**
 * Recursive-descent parser: `.cro` text → AST + diagnostics (notation.md sections 1, 2, 4).
 *
 * Error recovery: each round is parsed independently; inside a round an error skips to the next
 * item separator (`,` `;` `.`) at the same bracket depth, so several errors are reported in one
 * pass. Rounds containing a parse error are marked `broken` for the compiler.
 */
import type { Diagnostic, DiagnosticCode, Severity, Terms } from '../graph/types';
import type {
  BorderAst, PieceDefAst, PieceNameAst, ProjectAst, ProjectSection,
  BaseType, ChainItem, ColorItem, CountAnn, CountPart, CountUnit, CountsAs, Extent, GroupItem, Stop, HeaderAst, Item,
  LegItem, LoopModAst, PaletteEntry, PatternAst, Place, RepeatItem, RoundAst, RoundLabel, RoundRef, SkipItem, SkippedNote, Span, StitchItem, StitchSpec,
  Target, Times, Unit,
} from './ast';
import { parseForms } from '../form/shape';
import { colorLabel, COLOR_KEY_RE, paletteKey, parsePalette, parseShape, parseShapeFrom } from './headers';
import { matchHeader, matchLabel, stripComment, tokenize, type Token } from './lexer';
import { baseFromWord, tchHeight, unknownStitchHint } from './vocab';
import { JOIN_METHOD_WORDS, matchProjectLine, parseJoinMethod, StepParser } from './project';

export interface ParseResult {
  ast: PatternAst;
  diagnostics: Diagnostic[];
}

export const KNOWN_HEADERS = new Set([
  'title', 'terms', 'yarn', 'hook', 'source', 'license', 'author', 'year', 'notes', 'params', 'colors', 'shape', 'shape-from',
  'notation',
]);

/** The notation versions a file may declare with `notation: N` (notation.md 1). */
export const NOTATION_VERSIONS = [1, 2] as const;
/** The version new patterns are written in (editor templates, generators). */
export const CURRENT_NOTATION = 2;

interface Chunk {
  label: RoundLabel;
  tokens: Token[];
  firstLine: number;
  lastLine: number;
  /** projects: the piece definition or border the round belongs to */
  owner?: PieceDefAst | BorderAst;
  /** a "Fasten off." line of its own after a range label: fasten off after the label's LAST round */
  fastenAfter?: Span;
}

/** How often, in words (`repeat Rows 3-6 four times`). */
const TIMES_WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** Is this label a range of rounds ("Rnds 2-3", "Rows 2-10 (even)")? */
const isRangeLabel = (L: RoundLabel) => L.range && Math.max(L.from, L.to) > L.from;

/** Parse a whole `.cro` file. Never throws. */
export function parse(text: string): ParseResult {
  const diags: Diagnostic[] = [];
  const add = (severity: Severity, code: DiagnosticCode, message: string, s: Span) =>
    diags.push({ severity, code, message, ...s });

  const lines = text.split(/\r\n|\r|\n/);
  const headers: HeaderAst[] = [];
  const chunks: Chunk[] = [];
  let cur: Chunk | undefined;
  // projects (spec/project.md 3): sections in file order; rounds belong to the current piece / border
  const sections: ProjectSection[] = [];
  let owner: PieceDefAst | BorderAst | undefined;
  type StepLine = { kind: 'make' | 'seam' | 'assembly' | 'sew' | 'hold' | 'detail'; names?: PieceNameAst[]; what?: string; tokens: Token[]; span: Span; at: number; text: string; color?: { key: string; span: Span } };
  let step: StepLine | undefined;
  const steps: StepLine[] = [];
  let project = false;
  /** lines whose text names pieces: one may be called `A` */
  const named = (kind: StepLine['kind']) => kind === 'make' || kind === 'seam' || kind === 'assembly';

  lines.forEach((rawLine, li) => {
    const lineNo = li + 1;
    const line = stripComment(rawLine);
    if (line.trim() === '') return;
    const label = matchLabel(line);
    const pl = label ? undefined : matchProjectLine(line);
    if (pl) {
      project = true;
      cur = undefined;
      step = undefined;
      const lineSpan: Span = { line: lineNo, col: pl.start + 1, endLine: lineNo, endCol: line.trimEnd().length + 1 };
      if (pl.kind === 'piece') {
        const d: PieceDefAst = { kind: 'piece', name: pl.name, nameSpan: { line: lineNo, col: pl.nameStart + 1, endLine: lineNo, endCol: pl.nameEnd + 1 }, span: lineSpan, headers: [], rounds: [] };
        sections.push(d);
        owner = d;
      } else if (pl.kind === 'border') {
        const b: BorderAst = { kind: 'border', rounds: [], span: lineSpan };
        if (pl.color) b.color = { key: pl.color.key, span: { line: lineNo, col: pl.color.start + 1, endLine: lineNo, endCol: pl.color.end + 1 } };
        if (pl.rest.trim()) add('error', 'E_SYNTAX', `expected the border's rounds on the lines after "border:" (like "Rnd 1: …") but found "${pl.rest.trim()}" on the same line.`, lineSpan);
        sections.push(b);
        owner = b;
      } else {
        owner = undefined;
        const st = { kind: pl.kind, tokens: tokenize(line.slice(pl.restStart), lineNo, pl.restStart + 1, { keepArticles: named(pl.kind) }), span: lineSpan, at: sections.length, text: line.slice(pl.restStart) } as StepLine;
        const pc = (pl as { color?: { key: string; start: number; end: number } }).color;
        if (pl.kind === 'seam' && pc) st.color = { key: pc.key, span: { line: lineNo, col: pc.start + 1, endLine: lineNo, endCol: pc.end + 1 } };
        if (pl.kind === 'sew' || pl.kind === 'hold' || pl.kind === 'detail') {
          st.names = pl.names.map((n) => ({ name: n.name, span: { line: lineNo, col: n.start + 1, endLine: lineNo, endCol: n.end + 1 } }));
          st.what = pl.what;
        }
        steps.push(st);
        step = st;
      }
      return;
    }
    if (label) {
      step = undefined;
      const labelAst: RoundLabel = {
        kind: label.kind, word: label.word, from: label.from, to: label.to, range: label.range,
        span: { line: lineNo, col: label.start + 1, endLine: lineNo, endCol: label.labelEnd + 1 },
      };
      if (label.parity) labelAst.parity = label.parity;
      if (label.over) {
        labelAst.over = { what: label.over.what, word: label.over.word, span: { line: lineNo, col: label.over.start + 1, endLine: lineNo, endCol: label.over.end + 1 } };
      }
      if (label.color) {
        labelAst.color = {
          key: label.color.key, form: /\(\s*$/.test(line.slice(0, label.color.start)) ? 'paren' : 'in',
          span: { line: lineNo, col: label.color.start + 1, endLine: lineNo, endCol: label.color.end + 1 },
        };
      }
      cur = { label: labelAst, tokens: tokenize(line.slice(label.end), lineNo, label.end + 1), firstLine: lineNo, lastLine: lineNo, owner };
      chunks.push(cur);
      return;
    }
    const header = matchHeader(line);
    if (header) {
      const h: HeaderAst = {
        key: header.key, value: header.value,
        span: { line: lineNo, col: header.keyStart + 1, endLine: lineNo, endCol: line.trimEnd().length + 1 },
      };
      if (owner && owner.kind === 'piece') owner.headers.push(h);
      else headers.push(h);
      cur = undefined;
      step = undefined;
      return;
    }
    if (cur) {
      // "Rnds 2-3: …" then "Fasten off." on its own line ends the piece after Rnd 3; it is not part
      // of each round of the range (notation.md 2)
      if (isRangeLabel(cur.label) && isFastenOffLine(line) && !cur.fastenAfter) {
        const lead = line.length - line.trimStart().length;
        cur.fastenAfter = { line: lineNo, col: lead + 1, endLine: lineNo, endCol: line.trimEnd().length + 1 };
        return;
      }
      cur.tokens.push(...tokenize(line, lineNo, 1));
      cur.lastLine = lineNo;
      return;
    }
    if (step) {
      step.tokens.push(...tokenize(line, lineNo, 1, { keepArticles: named(step.kind) }));
      step.text += ' ' + line.trim();
      step.span = { ...step.span, endLine: lineNo, endCol: line.trimEnd().length + 1 };
      return;
    }
    // "Fasten off." on its own line after a header line that followed the rounds (notes: …):
    // it still ends the last round.
    if (chunks.length > 0 && isFastenOffLine(line)) {
      const last = chunks[chunks.length - 1];
      if (isRangeLabel(last.label)) {
        const lead = line.length - line.trimStart().length;
        if (!last.fastenAfter) last.fastenAfter = { line: lineNo, col: lead + 1, endLine: lineNo, endCol: line.trimEnd().length + 1 };
        return;
      }
      last.tokens.push(...tokenize(line, lineNo, 1));
      last.lastLine = lineNo;
      return;
    }
    const lead = line.length - line.trimStart().length;
    add('error', 'E_SYNTAX',
      `expected a header line like "title: My pattern" or a round label like "Rnd 1:" but found "${line.trim()}".`,
      { line: lineNo, col: lead + 1, endLine: lineNo, endCol: line.trimEnd().length + 1 });
  });

  // Headers: terms first, since it decides how stitch names are read.
  let terms: Terms = 'US';
  let palette: PaletteEntry[] | undefined;
  const hasShape = headers.some((h) => h.key === 'shape');
  let joinHeader: ProjectAst['join'];
  let version: 2 | undefined;
  for (const h of headers) {
    if (h.key === 'notation') {
      const v = h.value.trim();
      if (v === '2') version = 2;
      else if (v !== '1') add('error', 'E_SYNTAX', `notation must be 1 or 2 but found "${h.value}" — "notation: 2" reads "next st" after a join as the stitch after the join stitch (notation.md 3.3); without the header a file is notation 1.`, h.span);
    }
    if (h.key === 'terms') {
      const v = h.value.trim().toUpperCase();
      if (v === 'US' || v === 'UK') terms = v;
      else add('error', 'E_SYNTAX', `terms must be "US" or "UK" but found "${h.value}".`, h.span);
    }
  }
  // "(RS)" / "(WS)" after a round label are always the right / wrong side (open question 13-A)
  const reservedKeys = (entries: PaletteEntry[] | undefined, span: Span) => {
    for (const e of entries ?? []) {
      if (!/^(RS|WS)$/i.test(e.key)) continue;
      const side = e.key.toUpperCase();
      add('warning', 'W_UNKNOWN_HEADER', `colors: "${e.key}" cannot be a colour key — "(${side})" after a round label always means the ${side === 'RS' ? 'right' : 'wrong'} side, so "Rnd 3 (${side}):" would never change to this colour; give it another key (e.g. "${side[0]}").`, span);
    }
  };
  for (const h of headers) {
    if (h.key === 'terms') continue;
    if (h.key === 'colors') {
      palette = parsePalette(h.value);
      reservedKeys(palette, h.span);
    } else if (project && h.key === 'join') {
      const m = parseJoinMethod(h.value, terms);
      if (m) joinHeader = { method: m, span: h.span };
      else add('error', 'E_SYNTAX', `join: must name a join method (${JOIN_METHOD_WORDS}) but found "${h.value}".`, h.span);
    } else if (h.key === 'shape') {
      if (!parseShape(h.value)) {
        add('error', 'E_SYNTAX', `shape must be one of circle, triangle, square, pentagon, hexagon, octagon, rectangle or "polygon N" (3–12) but found "${h.value}".`, h.span);
      }
    } else if (h.key === 'shape-from') {
      if (parseShapeFrom(h.value) === undefined) add('error', 'E_SYNTAX', `shape-from must name a round, as in "shape-from: Rnd 4", but found "${h.value}".`, h.span);
      else if (!hasShape) add('warning', 'W_SHAPE', `shape-from says where the polygon starts but there is no "shape:" header — add e.g. "shape: square".`, h.span);
    } else if (h.key === 'symmetry') {
      // the symmetry a design declares (notation.md 1): kept in meta.extra, read by the symmetry check
      if (!/^[CD]\d+\b/.test(h.value.trim())) add('warning', 'W_UNKNOWN_HEADER', `symmetry: must name a group, as in "symmetry: D8" (rotation and mirror) or "symmetry: C8 (rotation only)", but found "${h.value}" — kept in meta.extra.`, h.span);
    } else if (h.key === 'form' && parseForms(h.value)) {
      // the form that stiffened lace is dried on (notation.md 1): kept in meta.extra, read by the 3D view
    } else if (!KNOWN_HEADERS.has(h.key)) {
      add('warning', 'W_UNKNOWN_HEADER',
        `unknown header "${h.key}" — kept in meta.extra. Known headers: ${[...KNOWN_HEADERS].filter((k) => k !== 'notation').join(', ')}.`, h.span);
    }
  }
  // headers inside a piece definition (spec/project.md 3): shape, shape-from, colors (additions), notes
  for (const sec of sections) {
    if (sec.kind !== 'piece') continue;
    const shaped = sec.headers.some((h) => h.key === 'shape');
    for (const h of sec.headers) {
      if (h.key === 'colors') {
        const more = parsePalette(h.value);
        if (!more) add('warning', 'W_UNKNOWN_HEADER', `colors: inside "piece ${sec.name}" must list palette entries like "D Rose #d88"; free text is ignored here.`, h.span);
        else {
          reservedKeys(more, h.span);
          palette = palette ?? [];
          for (const e of more) if (!palette.some((x) => x.key === e.key)) palette.push(e);
        }
      } else if (h.key === 'shape') {
        if (!parsePieceShape(h.value)) add('error', 'E_SYNTAX', `shape must be one of circle, triangle, square, pentagon, hexagon, octagon, rectangle, "polygon N", "half hexagon", "half square", "half octagon" or "quarter square" but found "${h.value}".`, h.span);
      } else if (h.key === 'shape-from') {
        if (parseShapeFrom(h.value) === undefined) add('error', 'E_SYNTAX', `shape-from must name a round, as in "shape-from: Rnd 4", but found "${h.value}".`, h.span);
        else if (!shaped) add('warning', 'W_SHAPE', `shape-from says where the polygon starts but "piece ${sec.name}" has no "shape:" header — add e.g. "shape: square".`, h.span);
      } else if (!['notes', 'title', 'source', 'author'].includes(h.key)) {
        add('warning', 'W_UNKNOWN_HEADER', `unknown header "${h.key}" inside "piece ${sec.name}" — a piece may have shape, shape-from, colors and notes headers; project headers (title, yarn, hook…) go at the top of the file.`, h.span);
      }
    }
  }

  const colorKey = (key: string, span: Span): string | undefined => {
    const k = paletteKey(palette, key);
    if (k) return k;
    add('error', 'E_UNKNOWN_COLOR', palette
      ? `unknown colour "${key}" — the colors: header lists ${palette.map((e) => colorLabel(palette, e.key)).join(', ')}.`
      : `colour "${key}" but there is no colors: header to say what it is — add a line like "colors: A Cream #f4f1ea; B Sage #a3b18a" before the rounds.`, span);
    return undefined;
  };
  const rounds: RoundAst[] = [];
  for (const c of chunks) {
    const before = diags.length;
    if (c.label.color) {
      const k = colorKey(c.label.color.key, c.label.color.span);
      if (k) c.label.color.key = k;
      else delete c.label.color;
    }
    const p = new RoundParser(c.tokens, terms, diags, colorKey);
    const like = p.parseLike(c.label);
    const { items, count } = like ? { items: [] as Item[], count: like.count } : p.parseRound();
    const lastTok = c.tokens[c.tokens.length - 1];
    const r: RoundAst = {
      label: c.label,
      items,
      count,
      span: {
        line: c.firstLine, col: c.label.span.col,
        endLine: lastTok ? lastTok.endLine : c.firstLine,
        endCol: lastTok ? lastTok.endCol : c.label.span.endCol + 1,
      },
    };
    if (diags.slice(before).some((d) => d.severity === 'error')) r.broken = true;
    if (like?.like) r.like = like.like;
    if (like?.fasten && !c.fastenAfter) c.fastenAfter = like.fasten;
    if (c.fastenAfter) r.fastenAfter = c.fastenAfter;
    if (c.owner) c.owner.rounds.push(r);
    else if (project) {
      add('error', 'E_SYNTAX', `a pattern with several pieces needs a "piece Name:" (or "border:") line before its rounds — "${c.label.word} ${c.label.from}" belongs to no piece.`, c.label.span);
    } else rounds.push(r);
  }
  if (!project && chunks.length === 0 && !diags.some((d) => d.severity === 'error')) {
    const last = Math.max(1, lines.length);
    add('error', 'E_SYNTAX', 'the pattern has no rounds — expected at least one line like "Rnd 1: mr, 6 sc in ring. (6)".',
      { line: last, col: 1, endLine: last, endCol: 1 });
  }

  const ast: PatternAst = { headers, terms, rounds };
  if (palette) ast.palette = palette;
  if (version) ast.version = version;
  if (project) {
    // make / seam / assembly lines, in file order among the pieces and borders
    const parsed: { at: number; sec: ProjectSection }[] = [];
    for (const st of steps) {
      const sp = new StepParser(st.tokens, terms, diags, st.span);
      let sec: ProjectSection | undefined;
      if (st.kind === 'make') sec = sp.make(st.span);
      else if (st.kind === 'seam') {
        let color = st.color;
        if (color) {
          const k = colorKey(color.key, color.span);
          color = k ? { key: k, span: color.span } : undefined;
        }
        sec = sp.seam(st.span, color);
      } else if (st.kind === 'sew') sec = sp.sew(st.span, st.names![0], st.names![1]);
      else if (st.kind === 'hold') sec = sp.hold(st.span, st.names![0]);
      else if (st.kind === 'detail') {
        sec = sp.detail(st.span, st.what!, st.names![0]);
        if (sec?.kind === 'detail' && sec.color) { const k = colorKey(sec.color.key, sec.color.span); if (k) sec.color.key = k; else delete sec.color; }
      } else sec = sp.assembly(st.span, st.text);
      if (sec) parsed.push({ at: st.at, sec });
    }
    for (const sec of sections) if (sec.kind === 'border' && sec.color) {
      const k = colorKey(sec.color.key, sec.color.span);
      if (k) sec.color.key = k;
      else delete sec.color;
    }
    const all: ProjectSection[] = [];
    let k = 0;
    sections.forEach((sec, i) => {
      while (k < parsed.length && parsed[k].at <= i) all.push(parsed[k++].sec);
      all.push(sec);
    });
    while (k < parsed.length) all.push(parsed[k++].sec);
    ast.project = { sections: all };
    if (joinHeader) ast.project.join = joinHeader;
  }
  return { ast, diagnostics: diags };
}

/**
 * A piece's `shape:` (spec/project.md 2): the shapes of notation.md 3.11, plus the half / quarter
 * motifs worked in rows ("half hexagon", "half square", "half octagon", "quarter square").
 */
export function parsePieceShape(value: string): { n: number; rect?: boolean; part?: 'half' | 'quarter' } | undefined {
  const m = /^\s*(half|quarter)\s+(.+?)\s*$/i.exec(value);
  if (m) {
    const s = parseShape(m[2]);
    if (!s || s.n < 4 || s.n % 2 || s.rect) return undefined;
    const part = m[1].toLowerCase() as 'half' | 'quarter';
    if (part === 'quarter' && s.n !== 4) return undefined;
    return { n: s.n, part };
  }
  const s = parseShape(value);
  return s ? { n: s.n, ...(s.rect ? { rect: true } : {}) } : undefined;
}

// ---------------------------------------------------------------------------------------------

interface Ctx {
  /** inside *...*: a `*` or `rep from *` ends the sequence */
  inRepeat: boolean;
  /** inside ( ) or [ ]: a closing bracket ends the sequence */
  inGroup: boolean;
}

const SEPS = new Set([',', ';', '.']);
const PREPS = new Set(['in', 'into', 'around', 'on', 'over', 'between']);
const SPACE_WORDS = new Set(['sp', 'sps', 'space', 'spaces', 'lp', 'lps', 'loop', 'loops']);
const ST_WORDS = new Set(['st', 'sts', 'stitch', 'stitches']);
const CH_WORDS = new Set(['ch', 'chs', 'chain', 'chains']);
/** words that cannot appear in a count annotation unit (they mean it is really a group) */
const NOT_COUNT_WORDS = new Set(['in', 'into', 'next', 'each', 'same', 'around', 'over', 'on', 'from', 'first', 'top']);

class ParseError extends Error {}

const FASTEN_LINE_RE = /^\s*(fasten\s+off|finish\s+off|fo)\b(\s+and\s+weave\s+in(\s+the)?\s+(yarn\s+)?ends)?[\s.;,!]*$/i;

/** A line that says nothing but "Fasten off." (optionally "…and weave in ends"). */
export function isFastenOffLine(line: string): boolean {
  return FASTEN_LINE_RE.test(line);
}

class RoundParser {
  private i = 0;
  /** the second stitch item of "sc in 2nd ch from hook and each ch across" (3.4), pushed after the first */
  private andEach?: StitchItem;
  constructor(private toks: Token[], private terms: Terms, private diags: Diagnostic[],
    private colorKey: (key: string, span: Span) => string | undefined = () => undefined) {}

  // ----- token helpers -------------------------------------------------------------------------

  private peek(k = 0): Token | undefined { return this.toks[this.i + k]; }
  private isWord(t: Token | undefined, ...words: string[]): boolean {
    return !!t && t.kind === 'word' && (words.length === 0 || words.includes(t.low));
  }
  private isPunct(t: Token | undefined, ...ps: string[]): boolean {
    return !!t && t.kind === 'punct' && ps.includes(t.low);
  }
  private isSep(t: Token | undefined): boolean { return !!t && t.kind === 'punct' && SEPS.has(t.low); }
  private isInt(t: Token | undefined): boolean { return !!t && t.kind === 'int'; }

  private spanOf(a: Token, b: Token): Span {
    return { line: a.line, col: a.col, endLine: b.endLine, endCol: b.endCol };
  }
  private spanFrom(start: number): Span {
    const a = this.toks[start];
    const b = this.toks[Math.max(start, this.i - 1)];
    return this.spanOf(a, b);
  }
  private endSpan(): Span {
    const last = this.toks[this.toks.length - 1];
    if (!last) return { line: 1, col: 1, endLine: 1, endCol: 1 };
    return { line: last.endLine, col: last.endCol, endLine: last.endLine, endCol: last.endCol };
  }
  private found(t: Token | undefined): string {
    return t ? `"${t.text}"` : 'the end of the round';
  }
  private err(code: DiagnosticCode, message: string, span: Span): void {
    this.diags.push({ severity: 'error', code, message, ...span });
  }
  private warn(code: DiagnosticCode, message: string, span: Span): void {
    this.diags.push({ severity: 'warning', code, message, ...span });
  }
  private tokSpan(t: Token | undefined): Span {
    return t ? this.spanOf(t, t) : this.endSpan();
  }
  /** The text of tokens [from, to) as written (a space only where the source has one). */
  private tokText(from: number, to: number): string {
    let s = '';
    for (let k = from; k < to; k++) {
      const t = this.toks[k];
      const p = this.toks[k - 1];
      if (k > from && p && (p.endLine !== t.line || p.endCol < t.col)) s += ' ';
      s += t.text;
    }
    return s;
  }
  /** E_SYNTAX at the current token and throw to the item-level recovery. */
  private fail(expected: string): never {
    const t = this.peek();
    this.err('E_SYNTAX', `expected ${expected} but found ${this.found(t)}.`, this.tokSpan(t));
    throw new ParseError();
  }
  private expectWord(expected: string, ...words: string[]): Token {
    const t = this.peek();
    if (!this.isWord(t, ...words)) this.fail(expected);
    this.i++;
    return t!;
  }

  private isRepFrom(k = 0): boolean {
    return this.isWord(this.peek(k), 'rep', 'repeat') && this.isWord(this.peek(k + 1), 'from');
  }
  private isStopper(t: Token | undefined, ctx: Ctx): boolean {
    if (!t) return true;
    if (ctx.inGroup && this.isPunct(t, ')', ']')) return true;
    if (ctx.inRepeat && (this.isPunct(t, '*') || this.isRepFrom())) return true;
    return false;
  }

  /** Skip to the next separator / stopper at bracket depth 0 (item-level recovery). */
  private recover(ctx: Ctx): void {
    let depth = 0;
    while (this.i < this.toks.length) {
      const t = this.toks[this.i];
      if (depth === 0 && (this.isSep(t) || this.isStopper(t, ctx))) return;
      if (this.isPunct(t, '(', '[')) depth++;
      if (this.isPunct(t, ')', ']')) {
        if (depth === 0) {
          if (ctx.inGroup) return;
          // a stray closer belongs to the broken item (e.g. "(counts as zz)"): skip it
        } else depth--;
      }
      this.i++;
    }
  }

  // ----- round ---------------------------------------------------------------------------------

  /**
   * `repeat Rows 3-6` as all a label has (notation.md 3.18), also `rep Row 4`, `repeat Rnds 3 and 4`, with an optional
   * number of times, a count (of the last row) and `fasten off`. Undefined when the text is anything else.
   */
  parseLike(L: RoundLabel): { like?: RoundAst['like']; count?: CountAnn; fasten?: Span } | undefined {
    if (!this.isWord(this.peek(), 'repeat', 'rep') || !this.isWord(this.peek(1), 'row', 'rows', 'rnd', 'rnds', 'round', 'rounds') || !this.isInt(this.peek(2))) return undefined;
    const tail = this.cutFastenTail(), count = this.extractCountBody();
    const start = this.i, from = this.peek(2)!.value!, row = this.peek(1)!.low.startsWith('row');
    this.i += 3;
    let to = from;
    if ((this.isPunct(this.peek(), '-') || this.isWord(this.peek(), 'to', 'and')) && this.isInt(this.peek(1))) { to = this.peek(1)!.value!; this.i += 2; }
    const like: NonNullable<RoundAst['like']> = { word: `${row ? 'Row' : 'Rnd'}${to > from ? 's' : ''}`, from, to, span: this.spanFrom(start) };
    const said = this.peek(), n = said?.kind === 'int' ? said.value! : said?.kind === 'word' ? TIMES_WORDS.indexOf(said.low) : -1;
    if (this.isWord(said, 'once', 'twice')) { like.times = { n: said!.low === 'once' ? 1 : 2 }; this.i++; }
    else if (n > 0) {
      const more = this.isWord(this.peek(1), 'more');
      if (this.isWord(this.peek(more ? 2 : 1), 'times', 'time')) { like.times = more ? { n, more } : { n }; this.i += more ? 3 : 2; }
    }
    while (this.isSep(this.peek())) this.i++;
    const kind = row ? 'row' : 'round', what = row ? 'Row' : 'Rnd';
    const bad = this.i < this.toks.length ? `expected nothing more after "${this.tokText(start, this.i).replace(/[,;.]$/, '')}" but found ${this.found(this.peek())}; what the rows do beyond that needs lines of its own.`
      : L.kind !== kind ? `"repeat ${what} ${from}" stands under "${L.word}": ${kind === 'row' ? 'rows repeat rows' : 'rounds repeat rounds'}.`
        : L.parity ? `"repeat ${what} ${from}" cannot stand under an ${L.parity} range: write the rows in order.` : undefined;
    if (bad) { this.err('E_SYNTAX', bad, this.i < this.toks.length ? this.tokSpan(this.peek()) : like.span); this.i = this.toks.length; return {}; }
    return { like, count, ...(tail.length ? { fasten: this.spanOf(tail[0], tail[tail.length - 1]) } : {}) };
  }

  parseRound(): { items: Item[]; count?: CountAnn } {
    const count = this.extractCount();
    const items: Item[] = [];
    const ctx: Ctx = { inRepeat: false, inGroup: false };
    while (this.i < this.toks.length) {
      items.push(...this.parseSequence(ctx));
      const t = this.peek();
      if (!t) break;
      // stray closer at top level
      if (this.isPunct(t, ')', ']')) {
        this.err('E_SYNTAX', `found "${t.text}" without a matching "${t.low === ')' ? '(' : '['}".`, this.tokSpan(t));
      } else if (this.isPunct(t, '*')) {
        this.err('E_SYNTAX', 'found "*" here but no repeat is open.', this.tokSpan(t));
      } else {
        this.err('E_SYNTAX', `expected "," between items but found ${this.found(t)}.`, this.tokSpan(t));
      }
      this.i++;
    }
    return { items, count };
  }

  /**
   * A parenthesised item at the very end of the round that matches the count grammar is a count
   * annotation (notation.md section 2). Detect it first and cut it off the token list.
   */
  private extractCount(): CountAnn | undefined {
    // "… (12) fasten off": a trailing fasten off may follow the count (notation.md section 2).
    const tail = this.cutFastenTail();
    const count = this.extractCountBody();
    if (tail.length) {
      // keep it as the last item; a separator token makes "inc x6 (12) fasten off" parse like
      // "inc x6, fasten off"
      const f = tail[0];
      this.toks.push({ ...f, kind: 'punct', text: ',', low: ',', value: undefined, endLine: f.line, endCol: f.col }, ...tail);
    }
    return count;
  }

  /**
   * Remove a trailing `fasten off` / `finish off` / `fo` (optionally followed by "and weave in
   * ends") from the token list and return its tokens.
   */
  private cutFastenTail(): Token[] {
    let end = this.toks.length;
    while (end > 0 && this.isSep(this.toks[end - 1])) end--;
    let k = end;
    // optional "and weave in (the) (yarn) ends" (articles are already dropped by the lexer)
    const w = (i: number, ...words: string[]) => i >= 0 && this.isWord(this.toks[i], ...words);
    if (w(k - 1, 'ends')) {
      let j = k - 2;
      if (w(j, 'yarn')) j--;
      if (w(j, 'in') && w(j - 1, 'weave') && w(j - 2, 'and')) k = j - 2;
    }
    let start = -1;
    if (w(k - 1, 'off') && w(k - 2, 'fasten', 'finish')) start = k - 2;
    else if (w(k - 1, 'fo')) start = k - 1;
    if (start < 0) return [];
    // not when it sits inside an unclosed group (that is a different error)
    const tail = this.toks.slice(start, k);
    let depth = 0;
    for (let i = 0; i < start; i++) {
      if (this.isPunct(this.toks[i], '(', '[')) depth++;
      else if (this.isPunct(this.toks[i], ')', ']')) depth--;
    }
    if (depth !== 0) return [];
    this.toks = this.toks.slice(0, start);
    return tail;
  }

  private extractCountBody(): CountAnn | undefined {
    let end = this.toks.length;
    while (end > 0 && this.isSep(this.toks[end - 1])) end--;
    if (end === 0 || !this.isPunct(this.toks[end - 1], ')')) return undefined;
    let depth = 0;
    let open = -1;
    for (let k = end - 1; k >= 0; k--) {
      if (this.isPunct(this.toks[k], ')')) depth++;
      else if (this.isPunct(this.toks[k], '(')) {
        depth--;
        if (depth === 0) { open = k; break; }
      }
    }
    if (open < 0) return undefined;
    // `…, ch 4, clones knot (10 wraps).`: the wraps of a Clones knot that ends the round, not a
    // count (notation.md 3.17; such a text was an unknown stitch before)
    if (open >= 2 && this.isWord(this.toks[open - 2], 'clones') && this.isWord(this.toks[open - 1], 'knot', 'knots')) return undefined;
    const inner = this.toks.slice(open + 1, end - 1);
    const parts = this.parseCountParts(inner);
    if (!parts) return undefined;
    const span = this.spanOf(this.toks[open], this.toks[end - 1]);
    this.toks = this.toks.slice(0, open);
    return { parts, span };
  }

  private parseCountParts(inner: Token[]): CountPart[] | undefined {
    if (inner.length === 0) return undefined;
    const groups: Token[][] = [[]];
    for (const t of inner) {
      if (this.isPunct(t, ',', ';')) groups.push([]);
      else groups[groups.length - 1].push(t);
    }
    const parts: CountPart[] = [];
    for (const g of groups) {
      if (g.length === 0 || g[0].kind !== 'int') return undefined;
      const rest = g.slice(1);
      for (const t of rest) {
        if (t.kind === 'word' && NOT_COUNT_WORDS.has(t.low)) return undefined;
        if (t.kind === 'punct' && t.low !== '-') return undefined;
        if (t.kind === 'bad' || t.kind === 'ordinal') return undefined;
      }
      const text = rest.map((t) => t.text).join(' ').replace(/ - /g, '-').replace(/ -|- /g, '-');
      parts.push({
        n: g[0].value!,
        unit: this.countUnit(rest),
        text,
        span: this.spanOf(g[0], g[g.length - 1]),
      });
    }
    return parts;
  }

  private countUnit(ts: Token[]): CountUnit {
    const words = ts.map((t) => t.low);
    const s = words.join(' ').replace(/ - /g, '-').replace(/ -|- /g, '-');
    if (s === '') return { kind: 'st' };
    if (ST_WORDS.has(s)) return { kind: 'st' };
    let m: RegExpExecArray | null;
    if ((m = /^ch-?\s?(\d+)[- ](sp|sps|space|spaces|lp|lps|loop|loops)$/.exec(s))) return { kind: 'spaces', chains: parseInt(m[1], 10) };
    if (/^(ch-?\s?)?(sp|sps|space|spaces|lp|lps|loop|loops)$/.test(s)) return { kind: 'spaces' };
    if (/^(cl|cls|cluster|clusters|bobble|bobbles)$/.test(s)) return { kind: 'cl' };
    if (/^(puff|puffs|puff sts|puff st|puff stitches)$/.test(s)) return { kind: 'type', type: 'puff' };
    if (/^(pc|pcs|popcorn|popcorns|pop|pops)$/.test(s)) return { kind: 'type', type: 'popcorn' };
    if (/^(picot|picots|p|ps)$/.test(s)) return { kind: 'type', type: 'picot' };
    if ((m = /^ch-?\s?(\d+)[- ](picot|picots)$/.exec(s))) return { kind: 'type', type: 'picot', chains: parseInt(m[1], 10) };
    if (/^(shell|shells)$/.test(s)) return { kind: 'group', group: 'shell' };
    if (/^(v-?\s?sts?|vsts?|v-stitch(es)?|vs)$/.test(s)) return { kind: 'group', group: 'v' };
    if (/^(sl st|sl sts|slip sts?)$/.test(s)) return { kind: 'type', type: 'slst' };
    // knot stitches and roll stitches (notation.md 3.15)
    if (/^(knots|knot|knot sts?|knot stitch(es)?)$/.test(s)) return { kind: 'tagged', tag: 'knot' };
    if (/^(roll sts?|roll stitch(es)?|rolls|bullion sts?|bullion stitch(es)?|bullions)$/.test(s)) return { kind: 'tagged', tag: 'roll' };
    // reverse sc (notation.md 3.14)
    if (this.terms === 'US' ? /^(rsc|rscs|reverse sc|reverse scs|crab sts?|crab stitch(es)?)$/.test(s) : /^(rdc|rdcs|reverse dc|reverse dcs|crab sts?|crab stitch(es)?)$/.test(s)) return { kind: 'type', type: 'rsc' };
    if (CH_WORDS.has(s)) return { kind: 'type', type: 'ch' };
    if (ts.length === 1) {
      const w = ts[0].low;
      const b = baseFromWord(w, this.terms) ?? (w.endsWith('s') ? baseFromWord(w.slice(0, -1), this.terms) : undefined);
      if (b) return { kind: 'type', type: b };
      // `3 sc2tog`, `2 dc3togs`: decreases; `6 fpdc`, `6 bpdcs`: post stitches (3.8)
      if ((m = /^([a-z]+?)(\d+)togs?$/.exec(w))) {
        const d = baseFromWord(m[1], this.terms);
        const n = parseInt(m[2], 10);
        if (d && d !== 'slst' && n >= 2) return { kind: 'type', type: d, tog: n };
      }
      if ((m = /^(fp|bp)([a-z]+?)s?$/.exec(w))) {
        const d = baseFromWord(m[2], this.terms);
        if (d && d !== 'slst') return { kind: 'type', type: d, post: m[1] as 'fp' | 'bp' };
      }
    }
    return { kind: 'unknown' };
  }

  // ----- sequences -----------------------------------------------------------------------------

  private parseSequence(ctx: Ctx): Item[] {
    const items: Item[] = [];
    for (;;) {
      while (this.isSep(this.peek())) this.i++;
      const t = this.peek();
      if (!t || this.isStopper(t, ctx)) break;
      if (this.isPunct(t, ')', ']')) break;
      const start = this.i;
      try {
        if (this.isRepFrom()) {
          this.err('E_SYNTAX', '"rep from *" but no "*" was opened earlier in this round.', this.tokSpan(t));
          throw new ParseError();
        }
        this.andEach = undefined;
        const item = this.parseItem(ctx);
        if (item) items.push(item);
        if (item && this.andEach) items.push(this.andEach);
        this.andEach = undefined;
        const n = this.peek();
        if (n && !this.isSep(n) && !this.isStopper(n, ctx)) {
          if (this.isPunct(n, ')', ']') && !ctx.inGroup) break; // reported by the caller
          this.err('E_SYNTAX', `expected "," before the next item but found ${this.found(n)}.`, this.tokSpan(n));
          throw new ParseError();
        }
      } catch (e) {
        if (!(e instanceof ParseError)) throw e;
        if (this.i === start) this.i++;
        this.recover(ctx);
      }
    }
    return items;
  }

  private parseItem(ctx: Ctx): Item | null {
    const t = this.peek()!;
    const n1 = this.peek(1);
    if (this.isPunct(t, '*')) return this.parseRepeat(ctx);
    if (this.isPunct(t, '(', '[')) return this.parseGroup(ctx);
    if (t.kind === 'int' && this.isWord(n1, 'ch', 'chain') && !this.isPunct(this.peek(2), '-') && !this.isSpaceWord(this.peek(2))) {
      // "3 ch" (vintage word order) == "ch 3"
      const start = this.i;
      this.i += 2;
      return this.finishChain(start, t.value!);
    }
    if (t.kind === 'word') {
      switch (t.low) {
        case 'ch':
        case 'chain':
          if (this.isPunct(n1, '-') && this.isInt(this.peek(2)) && this.isWord(this.peek(3), 'picot', 'p')) break;
          return this.parseChain();
        case 'sk':
        case 'skip':
        case 'miss':
          return this.parseSkip();
        case 'join':
          if (this.isColorKeyAt(1, true)) return this.parseColor('join', 1);
          return this.parseJoin();
        case 'change':
          if (this.isWord(n1, 'to') && this.isColorKeyAt(2)) return this.parseColor('change', 2);
          break;
        case 'with':
          if (this.isColorKeyAt(1)) return this.parseColor('with', 1);
          break;
        case 'colour':
        case 'color':
          if (this.isColorKeyAt(1)) return this.parseColor(t.low as 'colour' | 'color', 1);
          break;
        case 'form':
          if (this.isWord(n1, 'ring')) {
            const start = this.i;
            this.i += 2;
            return { kind: 'ringJoin', span: this.spanFrom(start) };
          }
          break;
        case 'mr':
          this.i++;
          return { kind: 'ring', span: this.tokSpan(t) };
        // a padding ring (notation.md 3.15): `pr`, `padding ring`, `pr (12 wraps)`
        case 'pr':
          return this.parsePaddingRing(1, 'pr');
        case 'padding':
          if (this.isWord(n1, 'ring')) return this.parsePaddingRing(2, 'padding ring');
          break;
        // a drop-loop join (notation.md 3.15): `drop loop through top of last dc`
        case 'drop':
          if (this.isWord(n1, 'loop', 'lp')) return this.parseDrop();
          // `drop cord` / `drop ring` (notation.md 3.17)
          if (this.cordAt(1)) return this.parseCord('drop', 1);
          break;
        // short rows (notation.md 3.15): `leave rem sts unworked`, `leaving 5 sts unworked`
        case 'leave':
        case 'leaving':
          return this.parseLeave();
        case 'magic':
          if (this.isWord(n1, 'ring', 'circle', 'loop')) {
            const start = this.i;
            this.i += 2;
            return { kind: 'ring', span: this.spanFrom(start) };
          }
          break;
        case 'turn':
          this.i++;
          return { kind: 'turn', span: this.tokSpan(t) };
        // `do not turn` / `don't turn` / `without turning` (notation.md 3.14)
        case 'do':
          if (this.isWord(n1, 'not') && this.isWord(this.peek(2), 'turn')) {
            const start = this.i;
            this.i += 3;
            return { kind: 'noTurn', form: 'do not', span: this.spanFrom(start) };
          }
          break;
        case "don't":
        case 'dont':
          if (this.isWord(n1, 'turn')) {
            const start = this.i;
            this.i += 2;
            return { kind: 'noTurn', form: "don't", span: this.spanFrom(start) };
          }
          break;
        case 'without':
          if (this.isWord(n1, 'turning')) {
            const start = this.i;
            this.i += 2;
            return { kind: 'noTurn', form: 'without', span: this.spanFrom(start) };
          }
          break;
        case 'fo':
        case 'fasten':
        case 'finish':
          if (t.low === 'fo' || this.isWord(n1, 'off')) {
            const start = this.i;
            this.i += t.low === 'fo' ? 1 : 2;
            // "fasten off and weave in (yarn) ends" anywhere (articles are dropped by the lexer)
            const k = this.isWord(this.peek(3), 'yarn') ? 1 : 0;
            if (this.isWord(this.peek(), 'and') && this.isWord(this.peek(1), 'weave') && this.isWord(this.peek(2), 'in') && this.isWord(this.peek(3 + k), 'ends')) this.i += 4 + k;
            return { kind: 'fasten', span: this.spanFrom(start) };
          }
          break;
        case 'working':
          // `working over cord` / `working over ring` (notation.md 3.17)
          if (this.isWord(n1, 'over') && this.cordAt(2)) return this.parseCord('start', 2);
          return this.parseOtherSide();
        case 'along':
          if (this.isWord(n1, 'side', 'point')) return this.parseAlong();
          break;
        case 'counts':
        case 'does':
          break;
      }
    }
    return this.parseStitch(ctx);
  }

  /**
   * "working along the other side of the chain" / "working along opposite side of foundation ch" /
   * "working in unused loops of foundation ch" (articles are already dropped by the lexer).
   */
  private parseOtherSide(): Item {
    const start = this.i;
    this.i++; // working
    const expected = '"along the other side of the chain" (or "in the unused loops of the foundation chain") after "working"';
    if (!this.isWord(this.peek(), 'along', 'across', 'in', 'into', 'on')) this.fail(expected);
    this.i++;
    if (this.isWord(this.peek(), 'unused', 'free') && this.isWord(this.peek(1), 'loops', 'loop', 'lps')) {
      this.i += 2;
    } else {
      if (this.isWord(this.peek(), 'opposite', 'other', 'back', 'underside', 'bottom')) this.i++;
      if (!this.isWord(this.peek(), 'side')) this.fail(expected);
      this.i++;
    }
    if (!this.isWord(this.peek(), 'of')) this.fail('"of the chain" to say which side');
    this.i++;
    if (this.isWord(this.peek(), 'foundation', 'beginning', 'starting')) this.i++;
    if (!this.isWord(this.peek(), 'ch', 'chain', 'chs', 'chains')) this.fail('"chain" (the side of which chain)');
    this.i++;
    return { kind: 'otherSide', span: this.spanFrom(start) };
  }

  /**
   * `cord`, `padding cord` or `ring` at offset k, ending the item (notation.md 3.17): the number of
   * words, or 0.
   */
  private cordAt(k: number): number {
    const t = this.peek(k);
    const n = this.isWord(t, 'padding') && this.isWord(this.peek(k + 1), 'cord') ? 2 : this.isWord(t, 'cord', 'ring') ? 1 : 0;
    if (!n) return 0;
    const after = this.peek(k + n);
    return !after || this.isSep(after) || this.isPunct(after, ')', ']', '*') || this.isRepFrom(k + n) ? n : 0;
  }

  /** `working over cord` / `drop ring` (notation.md 3.17); the word is at offset k. */
  private parseCord(action: 'start' | 'drop', k: number): Item {
    const start = this.i;
    const n = this.cordAt(k);
    const word = (n === 2 ? 'padding cord' : this.peek(k)!.low) as 'cord' | 'padding cord' | 'ring';
    this.i += k + n;
    return { kind: 'cord', action, what: word === 'ring' ? 'ring' : 'cord', word, span: this.spanFrom(start) };
  }

  /** `along side 2 of Motif 1` / `along point 3 of Circle 1` (spec/project.md 3). */
  private parseAlong(): Item {
    const start = this.i;
    this.i++; // along
    const sideTok = this.peek()!;
    const point = sideTok.low === 'point';
    this.i++;
    const nt = this.peek();
    if (!this.isInt(nt)) this.fail(`the number of the ${point ? 'point' : 'side'}, as in "along side 2 of Motif 1"`);
    this.i++;
    const sideSpan = this.spanOf(sideTok, nt!);
    if (!this.isWord(this.peek(), 'of')) this.fail('"of" and the piece, as in "along side 2 of Motif 1"');
    this.i++;
    const name = this.readName();
    if (!name) this.fail('the name of a piece made earlier, as in "along side 2 of Motif 1"');
    const item: Item = { kind: 'along', piece: name!.name, side: nt!.value!, sideSpan, pieceSpan: name!.span, span: this.spanFrom(start) };
    if (point) item.point = true;
    return item;
  }

  /** A piece name: the words and numbers up to the next separator or closer ("Motif 1", "Half hexagon 2"). */
  private readName(): { name: string; span: Span } | undefined {
    const start = this.i;
    while (this.i < this.toks.length) {
      const t = this.toks[this.i];
      if (t.kind === 'punct' && t.low !== '-') break;
      if (this.isRepFrom()) break;
      // an extent or a repeat count after the name ("… of Rnd 3 of Body around", "… of Body x6")
      if (this.i > start && (this.isWord(t, 'around', 'across') || this.toCornerLength() || (this.isWord(t, 'to') && this.isWord(this.peek(1), 'end')) || (this.isWord(t, 'x') && this.isInt(this.peek(1))))) break;
      this.i++;
    }
    if (this.i === start) return undefined;
    const ts = this.toks.slice(start, this.i);
    return { name: ts.map((t) => t.text).join(' ').replace(/ - /g, '-'), span: this.spanOf(ts[0], ts[ts.length - 1]) };
  }

  /**
   * A colour key at offset k that ends the item ("change to B,", "with B", "join B."). After
   * `join` the key must be written as a key (upper case: A, B, MC) so that "join with sl st" and
   * friends keep their meaning.
   */
  private isColorKeyAt(k: number, strict = false): boolean {
    const t = this.peek(k);
    if (!t || t.kind !== 'word') return false;
    if (strict && (!COLOR_KEY_RE.test(t.text) || ['with', 'to', 'into', 'in', 'on', 'form'].includes(t.low))) return false;
    const after = this.peek(k + 1);
    return !after || this.isSep(after) || this.isPunct(after, ')', ']', '*') || this.isRepFrom(k + 1);
  }

  /** `change to B` / `with B` / `join B` / `colour B` (notation.md 3.10). */
  private parseColor(form: ColorItem['form'], keyAt: number): Item | null {
    const start = this.i;
    const keyTok = this.peek(keyAt)!;
    this.i += keyAt + 1;
    const key = this.colorKey(keyTok.text, this.tokSpan(keyTok));
    if (!key) throw new ParseError();
    return { kind: 'color', key, form, span: this.spanFrom(start) };
  }

  private isSpaceWord(t: Token | undefined): boolean {
    return !!t && t.kind === 'word' && SPACE_WORDS.has(t.low);
  }

  // ----- chains, skips, joins ------------------------------------------------------------------

  private parseChain(): ChainItem {
    const start = this.i;
    this.i++; // ch
    let n = 1;
    if (this.isInt(this.peek())) {
      n = this.peek()!.value!;
      this.i++;
    } else if (this.isPunct(this.peek(), '-') && this.isInt(this.peek(1))) {
      n = this.peek(1)!.value!;
      this.i += 2;
    }
    if (n < 1) {
      this.err('E_SYNTAX', `"ch ${n}" makes no chains — expected a number of chains of at least 1.`, this.spanFrom(start));
      throw new ParseError();
    }
    return this.finishChain(start, n);
  }

  private finishChain(start: number, n: number): ChainItem {
    const item: ChainItem = { kind: 'chain', n, span: this.spanFrom(start) };
    // `ch 5 (loop)` / `ch 5 (a ch-5 sp)` / `ch 5 (ch-5 loop)`: a chain loop, not a turning chain (3.4)
    if (this.isPunct(this.peek(), '(')) {
      let k = 1;
      let len: number | undefined;
      if (this.isWord(this.peek(k), 'ch', 'chain')) {
        k++;
        if (this.isPunct(this.peek(k), '-')) k++;
        if (this.isInt(this.peek(k))) { len = this.peek(k)!.value!; k++; }
        else k = -1;
      }
      if (k > 0 && this.isWord(this.peek(k), 'loop', 'lp', 'sp', 'space', 'arch') && this.isPunct(this.peek(k + 1), ')') && (len !== undefined || this.isWord(this.peek(k), 'loop', 'lp', 'arch'))) {
        if (len !== undefined && len !== n) {
          this.err('E_SYNTAX', `"ch ${n} (ch-${len} …)" — the note names a ch-${len} loop but the instruction makes ${n} chain${n === 1 ? '' : 's'}; write "ch ${n} (loop)".`, this.spanFrom(start));
        }
        this.i += k + 2;
        item.loop = true;
        item.span = this.spanFrom(start);
        return item;
      }
    }
    if (this.isPunct(this.peek(), '(') && this.isWord(this.peek(1), 'counts', 'does', 'count')) {
      item.countsAs = this.parseCountsAs(n);
      if (item.countsAs.kind === 'counts') {
        const extra = item.countsAs.extraCh ?? 0;
        if (n - extra < 1) {
          this.err('E_SYNTAX',
            `"ch ${n}" is too short for "counts as ${item.countsAs.type}${extra ? `, ch ${extra}` : ''}" — needs at least ${extra + 1} chains.`,
            this.spanFrom(start));
        }
      }
      item.span = this.spanFrom(start);
    }
    return item;
  }

  private parseCountsAs(n: number): CountsAs {
    const open = this.peek()!;
    this.i++; // (
    let res: CountsAs;
    if (this.isWord(this.peek(), 'does')) {
      this.i++;
      this.expectWord('"not" in "(does not count as st)"', 'not');
      this.expectWord('"count" in "(does not count as st)"', 'count');
      this.expectWord('"as" in "(does not count as st)"', 'as');
      this.expectWord('"st" in "(does not count as st)"', 'st', 'stitch', 'sts', 'stitches');
      res = { kind: 'notCount' };
    } else {
      this.expectWord('"counts as"', 'counts', 'count');
      this.expectWord('"as" after "counts"', 'as');
      // `(counts as leg)` / `(counts as 1 leg)` / `(counts as first leg)` (N8): a beginning cluster
      const lg = this.isWord(this.peek(), 'leg') ? 1 : (this.isWord(this.peek(), 'first', 'one') || (this.isInt(this.peek()) && this.peek()!.value === 1)) && this.isWord(this.peek(1), 'leg') ? 2 : 0;
      if (lg) {
        this.i += lg;
        if (!this.isPunct(this.peek(), ')')) this.fail('")" to close "(counts as leg)"');
        this.i++;
        return { kind: 'leg' };
      }
      let first = false;
      if (this.isWord(this.peek(), 'first')) { first = true; this.i++; }
      const st = this.peek();
      const b = st && st.kind === 'word' ? baseFromWord(st.low, this.terms) : undefined;
      if (!b || b === 'slst') {
        if (st && st.kind === 'word') {
          this.err('E_UNKNOWN_STITCH',
            `"counts as ${st.text}" — expected a basic stitch (${this.terms === 'US' ? 'sc, hdc, dc, tr, dtr' : 'dc, htr, tr, dtr, trtr'}).${unknownStitchHint(st.text, this.terms)}`,
            this.tokSpan(st));
          throw new ParseError();
        }
        this.fail('a stitch name after "counts as"');
      }
      this.i++;
      res = { kind: 'counts', type: b as BaseType };
      if (first) res.first = true;
      // `(counts as dc, sp)`: the turning chain is also a chain space (corner-to-corner, 3.14)
      let sp = this.trySpaceTail();
      if (!sp && (this.isPunct(this.peek(), ',', '+') || this.isWord(this.peek(), 'and', 'plus')) && this.isWord(this.peek(1), 'ch', 'chain')) {
        this.i += 2;
        if (this.isPunct(this.peek(), '-')) this.i++;
        const nt = this.peek();
        if (!this.isInt(nt)) this.fail('the number of chains, as in "(counts as dc, ch 2)"');
        res.extraCh = nt!.value!;
        this.i++;
      }
      sp ??= this.trySpaceTail();
      if (sp) {
        if (res.extraCh) {
          this.err('E_SYNTAX', `"counts as ${st!.text}, ch ${res.extraCh}" and "sp" together — a counting turning chain that is also a space is written "ch ${n} (counts as ${st!.text}, sp)".`, sp.span);
          throw new ParseError();
        }
        if (sp.len !== undefined && sp.len !== n) {
          this.err('E_SYNTAX', `"ch ${n} (counts as ${st!.text}, ch-${sp.len} sp)" — the note names a ch-${sp.len} sp but the instruction makes ${n} chain${n === 1 ? '' : 's'}; write "(counts as ${st!.text}, sp)".`, sp.span);
          throw new ParseError();
        }
        res.space = true;
      }
      // tolerated filler: "here and throughout", "throughout"
      if (this.isWord(this.peek(), 'here')) {
        this.i++;
        if (this.isWord(this.peek(), 'and') && this.isWord(this.peek(1), 'throughout')) this.i += 2;
      } else if (this.isWord(this.peek(), 'throughout')) this.i++;
    }
    if (!this.isPunct(this.peek(), ')')) {
      if (!this.peek()) {
        this.err('E_UNCLOSED_GROUP', '"(" opened here is never closed — expected ")" after the counts-as note.', this.tokSpan(open));
        throw new ParseError();
      }
      this.fail('")" to close the counts-as note');
    }
    this.i++;
    return res;
  }

  /**
   * `, sp` / `and sp` / `+ ch-3 sp` / `, ch-3 space` at the cursor (counts-as notes, 3.14): consumed
   * when present. `len`: the N of `ch-N sp`.
   */
  private trySpaceTail(): { len?: number; span: Span } | undefined {
    if (!(this.isPunct(this.peek(), ',', '+') || this.isWord(this.peek(), 'and', 'plus'))) return undefined;
    let k = 1;
    let len: number | undefined;
    if (this.isWord(this.peek(k), 'ch', 'chain')) {
      k++;
      if (this.isPunct(this.peek(k), '-')) k++;
      if (!this.isInt(this.peek(k))) return undefined;
      len = this.peek(k)!.value!;
      k++;
    }
    if (!this.isWord(this.peek(k), 'sp', 'space')) return undefined;
    const start = this.i + 1;
    this.i += k + 1;
    return { len, span: this.spanFrom(start) };
  }

  /**
   * A note on the chains skipped at the hook end, after `Nth ch from hook` (notation.md 3.4, 3.14):
   *  - `(skipped ch count as dc)` — a counting turning chain; `, sp` makes it also a chain space
   *    (the ch-3 sp of a corner-to-corner tile);
   *  - `(skipped ch count as dc, ch 2)` — from the hook, a 2-chain space (the first filet mesh),
   *    then the counting turning chain (as tall as the stitch), then any chains left over as
   *    foundation chains it stands on;
   *  - `(skipped ch form a ch-4 sp)` / `(skipped ch form a sp)` / `(skipped ch as sp)` — a chain
   *    space that counts as no stitch (a hook-end loop).
   */
  private trySkippedNote(ord: number): SkippedNote | undefined {
    if (!this.isPunct(this.peek(), '(') || !this.isWord(this.peek(1), 'skipped', 'sk')) return undefined;
    const open = this.peek()!;
    this.i += 2;
    const example = `(skipped ch count as ${this.terms === 'US' ? 'dc' : 'tr'}, sp)`;
    this.expectWord(`"ch" in "${example}"`, 'ch', 'chs', 'chain', 'chains');
    const noSkip = (what: string) => {
      if (ord >= 2) return;
      this.err('E_SYNTAX', `"${ordinal(ord)} ch from hook" skips no chain — "(skipped ch ${what} …)" needs at least the 2nd ch from hook.`, this.tokSpan(open));
      throw new ParseError();
    };
    const spLen = (len: number | undefined, span: Span) => {
      if (len === undefined || len === ord - 1) return;
      this.err('E_SYNTAX', `"${ordinal(ord)} ch from hook" skips ${ord - 1} chain${ord === 2 ? '' : 's'}, but the note names a ch-${len} sp.`, span);
      throw new ParseError();
    };
    let res: SkippedNote;
    if (this.isWord(this.peek(), 'form', 'forms', 'make', 'makes') || (this.isWord(this.peek(), 'as') && !this.isWord(this.peek(1), 'count', 'counts'))) {
      // `form a ch-4 sp` / `as sp` (M4): a non-counting space
      const verb = this.peek()!.low;
      this.i++;
      if (this.isWord(this.peek(), 'a', 'an', 'one')) this.i++;
      const st = this.i;
      let len: number | undefined;
      if (this.isWord(this.peek(), 'ch', 'chain')) {
        this.i++;
        if (this.isPunct(this.peek(), '-')) this.i++;
        if (!this.isInt(this.peek())) this.fail(`the space's chain count, as in "(skipped ch ${verb} a ch-${Math.max(1, ord - 1)} sp)"`);
        len = this.peek()!.value!;
        this.i++;
      }
      if (!this.isWord(this.peek(), 'sp', 'space', 'loop', 'lp')) this.fail(`"sp" in "(skipped ch ${verb} a ch-${Math.max(1, ord - 1)} sp)"`);
      this.i++;
      noSkip(verb);
      spLen(len, this.spanFrom(st));
      res = { space: true };
    } else {
      this.expectWord(`"count as" in "${example}"`, 'count', 'counts');
      this.expectWord(`"as" in "${example}"`, 'as');
      const st = this.peek();
      const b = st && st.kind === 'word' ? baseFromWord(st.low, this.terms) : undefined;
      if (!b || b === 'slst') this.fail(`a basic stitch after "count as", as in "${example}"`);
      this.i++;
      noSkip('count as');
      res = { type: b as BaseType };
      let sp = this.trySpaceTail();
      // `, ch 2` (M3): the first chains from the hook are a space beside the turning chain
      if (!sp && (this.isPunct(this.peek(), ',', '+') || this.isWord(this.peek(), 'and', 'plus')) && this.isWord(this.peek(1), 'ch', 'chain')) {
        const at = this.i + 1;
        this.i += 2;
        if (this.isPunct(this.peek(), '-')) this.i++;
        const nt = this.peek();
        if (!this.isInt(nt)) this.fail('the number of chains, as in "(skipped ch count as dc, ch 2)"');
        res.extraCh = nt!.value!;
        this.i++;
        if (res.extraCh < 1) {
          this.err('E_SYNTAX', `"(skipped ch count as ${st!.text}, ch ${res.extraCh})" — expected at least 1 chain.`, this.spanFrom(at));
          throw new ParseError();
        }
        const tall = tchHeight(b as BaseType);
        if (res.extraCh + tall > ord - 1) {
          this.err('E_SYNTAX', `"${ordinal(ord)} ch from hook" skips ${ord - 1} chain${ord === 2 ? '' : 's'}, too few for ${res.extraCh} chain${res.extraCh === 1 ? '' : 's'} of space and a ${tall}-chain turning chain counting as ${st!.text} — expected at least the ${ordinal(res.extraCh + tall + 1)} ch from hook.`, this.spanFrom(at));
          throw new ParseError();
        }
        sp = this.trySpaceTail();
        if (sp) {
          this.err('E_SYNTAX', `"ch ${res.extraCh}" and "sp" together — the ${res.extraCh} chain${res.extraCh === 1 ? ' is' : 's are'} the space; write "(skipped ch count as ${st!.text}, ch ${res.extraCh})".`, sp.span);
          throw new ParseError();
        }
      }
      if (sp) {
        spLen(sp.len, sp.span);
        res.space = true;
      }
    }
    if (!this.isPunct(this.peek(), ')')) {
      if (!this.peek()) {
        this.err('E_UNCLOSED_GROUP', `"(" opened here is never closed — expected ")" after the note.`, this.tokSpan(open));
        throw new ParseError();
      }
      this.fail(`")" to close the note "${example}"`);
    }
    this.i++;
    return res;
  }

  private parseSkip(): Item {
    const start = this.i;
    this.i++;
    let n = 1;
    let unit: Unit = { kind: 'st' };
    let sawSomething = false;
    // "sk other side of next ch of Rnd 4" (notation.md 3.13)
    const other = this.tryOtherSide();
    // "sk corresponding ch-7 sp of Rnd 11 of First half", "sk 2 corresponding ch-7 sps of …" (notation.md 3.13)
    const many = !other && this.isInt(this.peek()) && this.isWord(this.peek(1), 'corresponding');
    if (many || (!other && this.isWord(this.peek(), 'corresponding'))) {
      if (many) { n = this.peek()!.value!; this.i++; }
      if (n < 1) this.fail('a number of at least 1 after "sk" ("sk 0" skips nothing: leave it out)');
      this.i++;
      const item: SkipItem = { kind: 'skip', n, unit: this.correspondingUnit(), corresponding: true, span: this.spanFrom(start) };
      const ref = this.tryRoundRef();
      if (ref?.kind === 'of') { this.pieceOfRound(ref, start); item.round = ref; }
      item.span = this.spanFrom(start);
      this.checkCorresponding(item.round, item.span);
      return item;
    }
    if (this.isWord(this.peek(), 'next')) { this.i++; sawSomething = true; }
    if (this.isInt(this.peek())) {
      n = this.peek()!.value!;
      if (n === 0) this.fail('a number of at least 1 after "sk" ("sk 0" skips nothing: leave it out)');
      this.i++;
      sawSomething = true;
    }
    const u = this.tryUnit();
    if (u) { unit = u; sawSomething = true; }
    if (!sawSomething) this.fail('what to skip, as in "sk 2" or "sk next ch-3 sp"');
    if (unit.kind === 'any') this.fail('a stitch, space or chain to skip');
    const item: SkipItem = { kind: 'skip', n, unit, span: this.spanFrom(start) };
    if (other) {
      if (unit.kind !== 'ch') this.fail('"ch" after "sk other side of next …", as in "sk other side of next ch of Rnd 4"');
      item.other = true;
    }
    // "sk next st of Rnd 1": on that round's own cursor (notation.md 3.13)
    const ref = this.tryRoundRef();
    if (ref?.kind === 'below') {
      this.err('E_SYNTAX', `a skip cannot go "${ref.n} ${ref.row ? 'rows' : 'rnds'} below" — name the round instead, as in "sk next st of Rnd 1".`, ref.span);
      throw new ParseError();
    }
    if (ref) {
      // "sk next 12 sts of Rnd 7 of Body": a round of another piece, as for a target
      this.pieceOfRound(ref, start);
      item.round = ref;
      item.span = this.spanFrom(start);
    }
    return item;
  }

  /** `… of Body` after `of Rnd 11`: the round belongs to another piece (notation.md 3.13, spec/project.md 3). */
  private pieceOfRound(ref: NonNullable<Target['round']>, start: number): void {
    if (ref.kind !== 'of' || !this.isWord(this.peek(), 'of') || this.isWord(this.peek(1), 'it')) return;
    const save = this.i;
    this.i++;
    const nm = this.readName();
    if (!nm) { this.i = save; this.fail('the name of a piece after "of Rnd N of", as in "sc in flo of each st of Rnd 11 of Body"'); }
    ref.piece = { name: nm!.name, span: nm!.span };
    ref.span = this.spanFrom(start);
  }

  /** ring-forming tail: "to form ring", "into ring", "to make ring". Returns tokens consumed or 0. */
  private ringFormLength(): number {
    if (this.isWord(this.peek(), 'to') && this.isWord(this.peek(1), 'form', 'make') && this.isWord(this.peek(2), 'ring')) return 3;
    if (this.isWord(this.peek(), 'into') && this.isWord(this.peek(1), 'ring')) return 2;
    if (this.isWord(this.peek(), 'form') && this.isWord(this.peek(1), 'ring')) return 2;
    return 0;
  }

  /** `pr` / `padding ring`, optionally `(12 wraps)` (notation.md 3.15). The cursor is on `pr` / `padding`. */
  private parsePaddingRing(words: number, word: 'pr' | 'padding ring'): Item {
    const start = this.i;
    this.i += words;
    const padding: { wraps?: number; word: 'pr' | 'padding ring' } = { word };
    if (this.isPunct(this.peek(), '(') && this.isInt(this.peek(1)) && this.isWord(this.peek(2), 'wraps', 'wrap', 'winds', 'turns') && this.isPunct(this.peek(3), ')')) {
      padding.wraps = this.peek(1)!.value!;
      if (padding.wraps < 1) this.fail('a number of wraps of at least 1');
      this.i += 4;
    }
    return { kind: 'ring', padding, span: this.spanFrom(start) };
  }

  /**
   * `drop loop through <place>` / `drop loop and pull through <place>` / `drop loop in <place>`
   * (notation.md 3.15). The cursor is on `drop`.
   */
  private parseDrop(): Item {
    const start = this.i;
    this.i += 2; // drop loop
    if (this.isWord(this.peek(), 'and')) this.i++;
    if (this.isWord(this.peek(), 'pull', 'draw')) {
      this.i++;
      if (this.isWord(this.peek(), 'it')) this.i++;
    }
    if (!this.isWord(this.peek(), 'through', 'in', 'into', 'to')) this.fail('"through" and the place the loop is pulled through, as in "drop loop through top of last dc"');
    const target = this.parseTarget(true);
    return { kind: 'join', target, drop: 'drop', span: this.spanFrom(start) };
  }

  /** `leave rem sts unworked` / `leave 5 sts unworked` / `leaving rem sts unworked` (3.15). */
  private parseLeave(): Item {
    const start = this.i;
    const form = this.peek()!.low === 'leaving' ? 'leaving' : 'leave';
    this.i++;
    let n: number | undefined;
    if (this.isInt(this.peek())) { n = this.peek()!.value!; this.i++; }
    else if (this.isWord(this.peek(), 'rem', 'remaining', 'rest')) { this.i++; if (this.isWord(this.peek(), 'of')) this.i++; }
    else this.fail('"rem sts unworked" or a number, as in "leave rem sts unworked" or "leave 5 sts unworked"');
    const unit = this.tryUnit() ?? { kind: 'st' as const };
    if (unit.kind !== 'st') this.fail('"sts", as in "leave rem sts unworked" — a short row leaves the stitches of the row below');
    if (!this.isWord(this.peek(), 'unworked')) this.fail('"unworked", as in "leave rem sts unworked"');
    this.i++;
    if (n !== undefined && n < 1) this.fail('a number of at least 1');
    const item: Item = { kind: 'leave', unit, form, span: this.spanFrom(start) };
    if (n !== undefined) item.n = n;
    return item;
  }

  private parseJoin(): Item {
    const start = this.i;
    this.i++; // join
    // `join with drop loop [through <place>]` (notation.md 3.15)
    if (this.isWord(this.peek(), 'with') && this.isWord(this.peek(1), 'drop') && this.isWord(this.peek(2), 'loop', 'lp')) {
      this.i += 3;
      let target: Target | undefined;
      if (this.isWord(this.peek(), 'through', 'in', 'into', 'to', 'on')) target = this.parseTarget(true);
      const item: Item = { kind: 'join', drop: 'join', span: this.spanFrom(start) };
      if (target) item.target = target;
      return item;
    }
    if (this.isWord(this.peek(), 'with')) {
      this.i++;
      const nm = this.matchName();
      if (!nm || nm.spec.kind !== 'basic' || nm.spec.type !== 'slst') this.fail('"sl st" after "join with"');
      this.i = nm!.end;
    }
    let k = this.ringFormLength();
    if (k) {
      this.i += k;
      return { kind: 'ringJoin', span: this.spanFrom(start) };
    }
    let target: Target | undefined;
    if (this.isWord(this.peek(), 'in', 'into', 'to', 'on')) {
      target = this.parseTarget(true);
      k = this.ringFormLength();
      if (k && target.place.kind === 'first' && target.place.unit.kind === 'ch') {
        this.i += k;
        return { kind: 'ringJoin', span: this.spanFrom(start) };
      }
      // "join in 8th ch from hook to form ring" (N1)
      if (k && target.place.kind === 'fromHook' && !target.place.skipped) {
        this.i += k;
        return { kind: 'ringJoin', fromHook: target.place.ordinal, span: this.spanFrom(start) };
      }
    }
    return { kind: 'join', target, span: this.spanFrom(start) };
  }

  // ----- stitches ------------------------------------------------------------------------------

  /**
   * Try to read a stitch name at the cursor without consuming. Returns the spec and the index
   * just after the name.
   */
  private matchName(at = this.i): { spec: StitchSpec; end: number; name: string } | null {
    const t = this.toks[at];
    if (!t) return null;
    const t1 = this.toks[at + 1];
    const t2 = this.toks[at + 2];
    const t3 = this.toks[at + 3];
    const text = (end: number) => this.toks.slice(at, end).map((x) => x.text).join(' ').replace(/ - /g, '-');
    const terms = this.terms;

    // N-dc cl, N-dc pc, N-dc shell, N-loop puff
    if (t.kind === 'int' && this.isPunct(t1, '-') && t2 && t2.kind === 'word') {
      const n = t.value!;
      if (t2.low === 'loop' && this.isWord(t3, 'puff')) {
        let end = at + 4;
        if (this.isWord(this.toks[end], 'st', 'stitch')) end++;
        return { spec: { kind: 'puff', loops: n, explicit: true }, end, name: text(end) };
      }
      // `15-wrap roll st` / `15-wrap bullion st` (notation.md 3.15)
      const t4 = this.toks[at + 4];
      if ((t2.low === 'wrap' || t2.low === 'wraps') && this.isWord(t3, 'roll', 'bullion') && this.isWord(t4, 'st', 'sts', 'stitch', 'stitches')) {
        const spec: StitchSpec = t3!.low === 'bullion' ? { kind: 'roll', wraps: n, alias: 'bullion', form: 'prefix' } : { kind: 'roll', wraps: n, form: 'prefix' };
        return { spec, end: at + 5, name: text(at + 5) };
      }
      const b = baseFromWord(t2.low, terms);
      if (b && b !== 'slst' && t3 && t3.kind === 'word') {
        const w = t3.low;
        if (['cl', 'cluster', 'bobble'].includes(w)) return { spec: { kind: 'cluster', base: b, n }, end: at + 4, name: text(at + 4) };
        if (['pc', 'popcorn', 'pop'].includes(w)) return { spec: { kind: 'popcorn', legs: n, base: b, explicit: true }, end: at + 4, name: text(at + 4) };
        if (w === 'shell') return { spec: { kind: 'shell', base: b, n, explicit: true }, end: at + 4, name: text(at + 4) };
      }
      return null;
    }
    if (t.kind !== 'word') return null;
    const w = t.low;
    // ch-N picot
    if (w === 'ch' && this.isPunct(t1, '-') && t2?.kind === 'int' && this.isWord(t3, 'picot', 'p')) {
      return { spec: { kind: 'picot', chains: t2.value! }, end: at + 4, name: text(at + 4) };
    }
    // sl st
    if (w === 'sl' && this.isWord(t1, 'st')) return { spec: { kind: 'basic', type: 'slst' }, end: at + 2, name: text(at + 2) };
    if (w === 'slip' && this.isWord(t1, 'st', 'stitch')) return { spec: { kind: 'basic', type: 'slst' }, end: at + 2, name: text(at + 2) };
    // reverse sc / crab stitch (notation.md 3.14): rsc, reverse sc, crab st(itch); UK rdc, reverse dc
    if (w === (terms === 'US' ? 'rsc' : 'rdc')) return { spec: { kind: 'rsc' }, end: at + 1, name: t.text };
    if (w === 'reverse' && this.isWord(t1, terms === 'US' ? 'sc' : 'dc')) return { spec: { kind: 'rsc', alias: 'reverse' }, end: at + 2, name: text(at + 2) };
    if (w === 'crab' && this.isWord(t1, 'st', 'stitch')) {
      return { spec: { kind: 'rsc', alias: t1!.low === 'st' ? 'crab st' : 'crab stitch' }, end: at + 2, name: text(at + 2) };
    }
    const base = baseFromWord(w, terms);
    if (base) {
      if (base !== 'slst' && this.isWord(t1, 'inc')) return { spec: { kind: 'inc', base }, end: at + 2, name: text(at + 2) };
      return { spec: { kind: 'basic', type: base }, end: at + 1, name: t.text };
    }
    if (w === 'inc') return { spec: { kind: 'inc', base: 'sc' }, end: at + 1, name: t.text };
    if (w === 'dec') return { spec: { kind: 'tog', base: 'sc', n: 2, alias: 'dec' }, end: at + 1, name: t.text };
    if (w === 'invdec') return { spec: { kind: 'tog', base: 'sc', n: 2, alias: 'invdec' }, end: at + 1, name: t.text };
    let m = /^(fp|bp)?([a-z]+?)(\d+)tog$/.exec(w);
    if (m) {
      const b = baseFromWord(m[2], terms);
      if (b && b !== 'slst') {
        const spec: StitchSpec = { kind: 'tog', base: b, n: parseInt(m[3], 10) };
        if (m[1]) spec.post = m[1] as 'fp' | 'bp';
        return { spec, end: at + 1, name: t.text };
      }
      return null;
    }
    m = /^(fp|bp)([a-z]+)$/.exec(w);
    if (m) {
      const b = baseFromWord(m[2], terms);
      if (b && b !== 'slst') return { spec: { kind: 'basic', type: b, post: m[1] as 'fp' | 'bp' }, end: at + 1, name: t.text };
    }
    if (w === 'cl' || w === 'cluster') return { spec: { kind: 'cluster', base: 'dc', n: 3, alias: 'cl' }, end: at + 1, name: t.text };
    if (w === 'bobble') return { spec: { kind: 'cluster', base: 'dc', n: 5, alias: 'bobble' }, end: at + 1, name: t.text };
    if (w === 'puff') {
      const end = this.isWord(t1, 'st', 'stitch') ? at + 2 : at + 1;
      return { spec: { kind: 'puff', loops: 3, explicit: false }, end, name: text(end) };
    }
    if (w === 'pc' || w === 'popcorn' || w === 'pop') return { spec: { kind: 'popcorn', legs: 5, base: 'dc', explicit: false }, end: at + 1, name: t.text };
    if (w === 'picot' || w === 'p') return { spec: { kind: 'picot', chains: 3 }, end: at + 1, name: t.text };
    // knot stitch / Solomon's knot (notation.md 3.15)
    if (w === 'knot' || w === 'knots') {
      if (this.isWord(t1, 'st', 'sts')) return { spec: { kind: 'knot' }, end: at + 2, name: text(at + 2) };
      if (this.isWord(t1, 'stitch', 'stitches')) return { spec: { kind: 'knot', alias: 'knot stitch' }, end: at + 2, name: text(at + 2) };
      return { spec: { kind: 'knot', alias: 'knot' }, end: at + 1, name: t.text };
    }
    if ((w === "solomon's" || w === 'solomon' || w === 'solomons') && this.isWord(t1, 'knot', 'knots')) return { spec: { kind: 'knot', alias: "solomon's knot" }, end: at + 2, name: text(at + 2) };
    // Clones knot (notation.md 3.17): clones knot
    if (w === 'clones' && this.isWord(t1, 'knot', 'knots')) return { spec: { kind: 'clones' }, end: at + 2, name: text(at + 2) };
    // roll / bullion stitch (notation.md 3.15): roll st, bullion st
    if ((w === 'roll' || w === 'bullion') && this.isWord(t1, 'st', 'sts', 'stitch', 'stitches')) {
      const spec: StitchSpec = w === 'bullion' ? { kind: 'roll', alias: 'bullion' } : { kind: 'roll' };
      return { spec, end: at + 2, name: text(at + 2) };
    }

    if (w === 'shell') return { spec: { kind: 'shell', base: 'dc', n: 5, explicit: false }, end: at + 1, name: t.text };
    if (w === 'vst') return { spec: { kind: 'v' }, end: at + 1, name: t.text };
    if (w === 'v') {
      if (this.isPunct(t1, '-') && this.isWord(t2, 'st', 'stitch')) return { spec: { kind: 'v' }, end: at + 3, name: text(at + 3) };
      if (this.isWord(t1, 'st', 'stitch')) return { spec: { kind: 'v' }, end: at + 2, name: text(at + 2) };
      return { spec: { kind: 'v' }, end: at + 1, name: t.text };
    }
    return null;
  }

  private tryLoopMod(): LoopModAst | undefined {
    const t = this.peek();
    if (this.isWord(t, 'flo', 'blo')) {
      this.i++;
      return t!.low as LoopModAst;
    }
    return undefined;
  }

  private parseStitch(ctx: Ctx): Item {
    const start = this.i;
    let count: number | undefined;
    let nm = this.matchName();
    let loop: LoopModAst | undefined;
    if (!nm) {
      if (this.isInt(this.peek())) {
        count = this.peek()!.value!;
        this.i++;
      }
      loop = this.tryLoopMod();
      nm = this.matchName();
    }
    if (!nm) {
      const t = this.peek();
      if (t && t.kind === 'word' && !this.isStopper(t, ctx)) {
        // Unknown word in stitch position.
        let end = this.i + 1;
        // swallow "-st" style suffixes into the reported name (e.g. "x-st")
        while (this.isPunct(this.toks[end], '-') && this.toks[end + 1]?.kind === 'word') end += 2;
        const name = this.toks.slice(this.i, end).map((x) => x.text).join('').replace(/\s/g, '');
        const span = this.spanOf(this.toks[this.i], this.toks[end - 1]);
        if (t.low === 'counts' || t.low === 'does') {
          this.err('E_SYNTAX', '"(counts as …)" must come right after a chain, as in "ch 3 (counts as dc)".', span);
        } else if (t.low === 'rep' || t.low === 'repeat') {
          this.err('E_SYNTAX', 'expected "rep from *" but found "' + t.text + '" without "from *".', span);
        } else {
          this.err('E_UNKNOWN_STITCH', `unknown stitch "${name}".${unknownStitchHint(name, this.terms)}`, span);
        }
        this.i = end;
        throw new ParseError();
      }
      if (count !== undefined && (!t || this.isSep(t) || this.isStopper(t, ctx))) {
        this.err('E_SYNTAX', `expected a stitch name after "${count}" but found ${this.found(t)}.`, this.tokSpan(t ?? this.toks[start]));
        throw new ParseError();
      }
      this.fail('a stitch, chain, skip, join or repeat');
    }
    this.i = nm!.end;
    let spec = nm!.spec;
    if (!loop) loop = this.tryLoopMod();
    // `knot st (10 mm)`: the drawn-out loop; `roll st (15 wraps)` (notation.md 3.15)
    // `knot st (10.5 mm)`: a length with a decimal point (the "." is not a separator here)
    if (spec.kind === 'knot' && this.isPunct(this.peek(), '(') && this.isInt(this.peek(1)) && this.isPunct(this.peek(2), '.') && this.isInt(this.peek(3)) &&
      this.isWord(this.peek(4), 'mm') && this.isPunct(this.peek(5), ')') && this.peek(3)!.col === this.peek(2)!.col + 1 && this.peek(2)!.col === this.peek(1)!.col + this.peek(1)!.text.length) {
      const v = parseFloat(`${this.peek(1)!.text}.${this.peek(3)!.text}`);
      if (v < 1) this.fail('a loop length of at least 1 mm');
      spec = { ...spec, length: v };
      this.i += 6;
    }
    if ((spec.kind === 'knot' || spec.kind === 'clones' || (spec.kind === 'roll' && spec.wraps === undefined)) && this.isPunct(this.peek(), '(') && this.isInt(this.peek(1)) && this.isPunct(this.peek(3), ')')) {
      const v = this.peek(1)!.value!;
      if (spec.kind === 'knot' && this.isWord(this.peek(2), 'mm')) {
        if (v < 1) this.fail('a loop length of at least 1 mm');
        spec = { ...spec, length: v };
        this.i += 4;
      } else if (spec.kind === 'roll' && this.isWord(this.peek(2), 'wraps', 'wrap', 'times')) {
        if (v < 1) this.fail('a number of wraps of at least 1');
        spec = { ...spec, wraps: v, form: 'paren' };
        this.i += 4;
      } else if (spec.kind === 'clones' && this.isWord(this.peek(2), 'wraps', 'wrap', 'times')) {
        // `clones knot (10 wraps)` (notation.md 3.17)
        if (v < 1) this.fail('a number of wraps of at least 1');
        spec = { kind: 'clones', wraps: v };
        this.i += 4;
      }
    }

    // suffix counts: "sc 5", "inc x6", "picot 4" (picot N = chains)
    let suffix: string | undefined;
    if (count === undefined) {
      const t = this.peek();
      if (this.isInt(t) && !this.isPunct(this.peek(1), '-') && !this.isWord(this.peek(1), 'times', 'time', 'more')) {
        if (spec.kind === 'picot') {
          // "ch-4 picot 5": two lengths for one picot
          if (/^ch\b|^ch-/i.test(nm!.name)) this.fail(`one length for the picot — "${nm!.name}" already says ${spec.chains} chains; write "${nm!.name}" or "picot ${t!.value!}"`);
          spec = { kind: 'picot', chains: t!.value! };
        } else count = t!.value!;
        this.i++;
      } else if (this.isWord(t, 'x') && this.isInt(this.peek(1))) {
        count = this.peek(1)!.value!;
        suffix = `${t!.text}${this.peek(1)!.text}`;
        this.i += 2;
      }
    }
    if (!loop) loop = this.tryLoopMod();
    if (count === 0) {
      this.err('E_SYNTAX', `"${nm!.name}" with a count of 0 makes nothing — expected a count of at least 1.`, this.spanFrom(start));
      throw new ParseError();
    }

    let target: Target | undefined;
    const t = this.peek();
    const tStart = this.i;
    if (this.startsWorkingOver()) {
      target = this.parseWorkingOver();
    } else if (this.isWord(t, ...PREPS)) {
      if (t!.low === 'around') {
        // "fpdc around next st" (prep) vs. "*...* around" (repeat extent): only a prep if a place follows
        const save = this.i;
        this.i++;
        const ok = this.startsPlace();
        this.i = save;
        if (ok) target = this.parseTarget(false);
      } else {
        target = this.parseTarget(false);
      }
    }
    if (target && count !== undefined) {
      // Both forms below are accepted and compile as they always did (decision 65: a text compiles
      // to the same stitches forever); they are ambiguous, so they are warned with what to write.
      // "sc x3 in next st" (open question 2-B): read as 3 sc in that one place; the count goes
      // first, "3 sc in next st"; "sc in next st x3" repeats the stitch. ("sc 6 in ring" is a plain
      // count: not warned.)
      if (suffix !== undefined) {
        const place = this.tokText(tStart, this.i);
        this.warn('W_SUFFIX_COUNT', `"${this.tokText(start, this.i)}" is ambiguous: it is read as ${count} stitches in that one place — write "${count} ${nm!.name} ${place}" to say so, or "${nm!.name} ${place} x${count}" for 1 stitch in each of ${count} places.`, this.spanFrom(start));
      }
      // "2 sc in next 8 sts" (open question 1-C): 2 in each, or 2 across? Read as 2 in each.
      const p = target.place;
      if (count > 1 && p.kind === 'next' && (p.n ?? 1) > 1) {
        const rest = this.tokText(tStart, this.i);
        const each = /\bnext\b/i.test(rest) ? rest.replace(/\bnext\b/i, 'each of next') : rest.replace(/(\d)/, 'each of next $1');
        this.warn('W_COUNT_PLACE', `"${this.tokText(start, this.i)}" is ambiguous: it is read as ${count} in each place (${count * p.n!} in all) — write "${count} ${nm!.name} ${each}" to say so, or "${nm!.name} ${rest}" for 1 in each.`, this.spanFrom(start));
      }
    }
    // "sl st in first ch to form ring" / "sl st to form ring" are ring joins (notation.md section 2)
    if (spec.kind === 'basic' && spec.type === 'slst' && count === undefined &&
        (!target || (target.place.kind === 'first' && target.place.unit.kind === 'ch') || (target.place.kind === 'fromHook' && !target.place.skipped && !target.round))) {
      const k = this.ringFormLength();
      if (k) {
        this.i += k;
        // "sl st in 8th ch from hook to form ring" (N1): a ring of the last 8 chains
        if (target?.place.kind === 'fromHook') return { kind: 'ringJoin', fromHook: target.place.ordinal, span: this.spanFrom(start) };
        return { kind: 'ringJoin', span: this.spanFrom(start) };
      }
    }
    // a leg list (M6): "dc3tog (2 legs in next st, 1 leg in next st)"
    let legs: LegItem[] | undefined;
    if (!target && (spec.kind === 'tog' || spec.kind === 'cluster') && this.isPunct(this.peek(), '(') && this.startsLegList()) {
      legs = this.parseLegList(spec.n, nm!.name);
    }
    if (spec.kind === 'picot' && target) {
      this.err('E_SYNTAX', 'a picot is not worked into anything — it sits on the previous stitch; remove the target.', target.span);
      throw new ParseError();
    }
    if (spec.kind === 'clones') {
      // a Clones knot (notation.md 3.17) is wrapped over the chain just made and caught down at its
      // base: one knot at a time, in no other place
      if (target) {
        this.err('E_SYNTAX', 'a Clones knot is wrapped over the chain just made and caught down at its base — it is not worked into anything; remove the place (write "ch 4, clones knot (10 wraps)", notation.md 3.17).', target.span);
        throw new ParseError();
      }
      if (count !== undefined || (this.isWord(this.peek(), 'x') && this.isInt(this.peek(1)))) {
        this.err('E_SYNTAX', `one Clones knot at a time — each is wrapped over a chain of its own: write "ch 4, clones knot" for each knot, or repeat them, as in "*ch 4, clones knot (10 wraps), ch 4, sc in next sp* x6" (notation.md 3.17).`, this.spanFrom(start));
        throw new ParseError();
      }
    }
    if (spec.kind === 'knot' && target) {
      this.err('E_SYNTAX', 'a knot stitch is made in the air, like a chain — it is not worked into anything; remove the target (the next stitch fastens it: "sc in next knot", notation.md 3.15).', target.span);
      throw new ParseError();
    }

    const item: StitchItem = { kind: 'stitch', spec, name: nm!.name, span: this.spanFrom(start) };
    if (count !== undefined) item.count = count;
    if (loop) item.loop = loop;
    if (target) item.target = target;
    if (legs) item.legs = legs;
    // "sc in 2nd ch from hook and each ch across" (notation.md 3.3): the commonest printed first
    // row; the same as "sc in 2nd ch from hook, sc in each ch across" — two items, one stitch on
    // the chain counted from the hook and then one in each chain left.
    if (target?.place.kind === 'fromHook' && !target.round && count === undefined && this.isWord(this.peek(), 'and')) {
      item.span = this.spanFrom(start);
      this.andEach = this.parseAndEach(item);
      return item;
    }
    // "dc in next st x3": repeat of the item
    if (this.isWord(this.peek(), 'x') && this.isInt(this.peek(1))) {
      item.times = this.peek(1)!.value!;
      this.i += 2;
    }
    item.span = this.spanFrom(start);
    return item;
  }

  /**
   * `and [in | into] each ch across` / `… to end` after `<st> in Nth ch from hook` (notation.md 3.3).
   * The cursor is on "and". Only this one continuation is read: no count, no other place, so it has
   * a single reading — the same stitch in each chain left along the foundation.
   */
  private parseAndEach(first: StitchItem): StitchItem {
    const start = this.i;
    this.i++; // and
    const tStart = this.i;
    const prep = this.isWord(this.peek(), 'in', 'into') ? this.peek()!.low as Target['prep'] : undefined;
    if (prep) this.i++;
    const what = `"each ch across" (or "each ch to end") after "and", as in "${first.name} in ${ordinal((first.target!.place as { ordinal: number }).ordinal)} ch from hook and each ch across"`;
    if (!this.isWord(this.peek(), 'each')) this.fail(what);
    const save = this.i;
    this.i++;
    const unit = this.tryUnit();
    if (!unit || unit.kind !== 'ch') { this.i = save; this.fail(what); }
    const extent = this.tryExtent();
    if (extent !== 'across' && extent !== 'end') { this.i = save; this.fail(what); }
    const target: Target = { prep: prep ?? 'in', place: { kind: 'each', unit: unit!, extent: extent! }, span: this.spanFrom(tStart) };
    const item: StitchItem = { kind: 'stitch', spec: first.spec, name: first.name, target, span: this.spanFrom(start) };
    if (first.loop) item.loop = first.loop;
    return item;
  }

  /** After a decrease or cluster name: does the "(" at the cursor open a leg list (M6)? */
  private startsLegList(): boolean {
    const a = this.peek(1), b = this.peek(2);
    if (this.isInt(a) && this.isWord(b, 'leg', 'legs')) return true;
    if (this.isWord(a, 'leg') && this.isWord(b, ...PREPS)) return true;
    // `(between same st and next st, between next 2 sts, …)`: legs in the gaps between stitches (3.13)
    if (this.isWord(a, 'between') && this.isWord(b, 'same', 'next') || this.isWord(a, 'between') && b?.kind === 'ordinal') return true;
    // (`around` / `on` / `over` too: the printer writes `dc2tog (around next st, around next st)`)
    return this.isWord(a, 'in', 'into', 'around', 'on', 'over') && !!b && !this.isPunct(b, ')');
  }

  /**
   * `(2 legs in next st, 1 leg in next st)` / `(in next st, sk next 2 sts, in next st)` (M6): the
   * places of a decrease's or cluster's legs, in working order. Called with the cursor on "(".
   */
  private parseLegList(n: number, name: string): LegItem[] {
    const open = this.peek()!;
    const start = this.i;
    this.i++;
    const legs: LegItem[] = [];
    let total = 0;
    for (;;) {
      const t = this.peek();
      if (!t) {
        this.err('E_UNCLOSED_GROUP', `"(" opened here is never closed — expected ")" after the leg list.`, this.tokSpan(open));
        throw new ParseError();
      }
      if (this.isWord(t, 'sk', 'skip', 'miss')) {
        legs.push(this.parseSkip() as SkipItem);
      } else {
        const ls = this.i;
        let k = 1;
        if (this.isInt(t) && this.isWord(this.peek(1), 'leg', 'legs')) { k = t.value!; this.i += 2; }
        else if (this.isWord(t, 'leg')) this.i++;
        if (!this.isWord(this.peek(), ...PREPS)) {
          this.fail(`a leg's place, as in "${name} (2 legs in next st, 1 leg in next st)"`);
        }
        if (k < 1) {
          this.err('E_SYNTAX', `"${k} legs" — expected at least 1.`, this.spanFrom(ls));
          throw new ParseError();
        }
        const target = this.parseTarget(false);
        legs.push({ kind: 'leg', n: k, target, span: this.spanFrom(ls) });
        total += k;
      }
      if (this.isPunct(this.peek(), ',')) { this.i++; continue; }
      if (this.isPunct(this.peek(), ')')) { this.i++; break; }
      this.fail('"," or ")" in the leg list');
    }
    if (total !== n) {
      this.err('E_SYNTAX', `"${name}" has ${n} legs but the leg list places ${total} — expected the legs to add up to ${n}.`, this.spanFrom(start));
      throw new ParseError();
    }
    if (legs[0].kind === 'skip' || legs[legs.length - 1].kind === 'skip') {
      this.err('E_SYNTAX', `a leg list starts and ends with a leg — write the skip outside it, as in "sk next st, ${name} (…)".`, this.spanFrom(start));
      throw new ParseError();
    }
    return legs;
  }

  // ----- targets -------------------------------------------------------------------------------

  /** Does the token at the cursor start a place? (used to disambiguate "around") */
  private startsPlace(): boolean {
    const t = this.peek();
    if (!t) return false;
    if (t.kind === 'ordinal' || t.kind === 'int') return true;
    if (this.isWord(t, 'flo', 'blo', 'ring', 'same', 'first', 'top', 'each', 'next', 'post', 'last', 'corresponding')) return true;
    const save = this.i;
    const u = this.tryUnit();
    this.i = save;
    return !!u;
  }

  private parseTarget(forJoin: boolean): Target {
    const start = this.i;
    const prep = this.peek()!.low as Target['prep'];
    this.i++;
    // "sl st between next 2 sts", "dc between 3rd and 4th sc" (notation.md 3.13)
    if (prep === 'between') return this.parseBetween(start);
    let loop = this.tryLoopMod();
    if (loop && this.isWord(this.peek(), 'of')) this.i++;
    let post = false;
    if (this.isWord(this.peek(), 'post')) {
      this.i++;
      post = true;
      if (this.isWord(this.peek(), 'of')) this.i++;
    }
    // "sc in other side of next 10 ch of Rnd 4" (notation.md 3.13)
    const other = this.tryOtherSide();
    let place: Place;
    this.chainOf = undefined;
    // (the item ends: a separator, a closing bracket or star, "rep from", or "x6")
    const ends = (t: Token | undefined) => !t || this.isSep(t) || this.isPunct(t, ')', ']', '*') || this.isRepFrom() || (this.isWord(t, 'x') && this.isInt(this.peek(1)));
    if (loop && !other && ends(this.peek())) {
      place = { kind: 'next', unit: { kind: 'st' } }; // "sc in blo" == "sc in blo of next st"
    } else {
      place = this.parsePlace(forJoin);
    }
    const target: Target = { prep, place, span: this.spanFrom(start) };
    if (loop) target.loop = loop;
    if (post) target.post = true;
    if (this.chainOf !== undefined) target.chain = this.chainOf;
    this.chainOf = undefined;
    if (other) {
      target.other = true;
      if (!this.otherSidePlace(place)) this.fail('"next ch", "next N ch", "each of next N ch" or "each ch across" after "other side of"');
    }
    // an earlier round (notation.md 3.13): "… of Rnd 2" / "… 2 rnds below"
    const ref = place.kind === 'fromHook' || place.kind === 'topOf' ? undefined : this.tryRoundRef();
    if (ref && place.kind === 'picotOf') this.fail(`"," — write the round after the ring or space, as in "2nd picot of next ring of Rnd 2"`);
    if (ref) {
      target.round = ref;
      // "sc in flo of each st of Rnd 11 of Body": a round of another piece (3.13, spec/project.md 3)
      this.pieceOfRound(ref, start);
      // "sc in each st of Row 1 across": the extent may follow the round
      if (place.kind === 'each' && !place.extent) {
        const ext = this.tryExtent();
        if (ext) place.extent = ext;
        if (this.stop) place.stop = this.stop;
      }
      if (place.kind === 'nth' || (place.kind === 'last' && !this.lastHere(place))) this.fail(`"of it" (or "of Motif 1") — "${place.kind === 'last' ? 'last' : ordinal(place.n)} …" names a place along another piece's side`);
      if (ref.kind === 'of' && place.kind === 'last') this.fail(`"," — "last ${'…'}" names a picot or space made in this round; it takes no "of Rnd N"`);
      if (ref.kind === 'below' && place.kind === 'ring') this.fail('a stitch or space after "in" — a ring has nothing below it');
    // explicit joins (spec/project.md 3): "sl st in next sp of it" / "… of Motif 1"
    } else if (this.isWord(this.peek(), 'of') && place.kind !== 'ring' && place.kind !== 'fromHook' && place.kind !== 'topOf') {
      this.i++;
      if (this.isWord(this.peek(), 'it')) { this.i++; target.of = { kind: 'it' }; }
      else {
        const nm = this.readName();
        if (!nm) this.fail('"it" or the name of a piece after "of", as in "sl st in next sp of it"');
        target.of = { kind: 'piece', name: nm!.name, span: nm!.span };
      }
    } else if (place.kind === 'nth' || (place.kind === 'last' && !this.lastHere(place))) {
      this.fail(`"of it" (or "of Motif 1") — "${place.kind === 'last' ? 'last' : ordinal(place.n)} ${'…'}" names a place along another piece's side`);
    }
    target.span = this.spanFrom(start);
    if (place.kind === 'next' && place.corresponding) this.checkCorresponding(target.round, target.span);
    return target;
  }

  /** The unit after `corresponding`: one stitch, chain space or picot (notation.md 3.13). */
  private correspondingUnit(): Unit {
    const u = this.tryUnit();
    if (!u || !(u.kind === 'st' || u.kind === 'space' || u.kind === 'picot' || (u.kind === 'stname' && u.type !== 'slst'))) {
      this.fail('"st", a stitch name, "ch-7 sp" or "picot" after "corresponding", as in "sl st in corresponding ch-7 sp of Rnd 11 of First half"');
    }
    return u!;
  }

  /** `corresponding …` always says which round of which piece it means. */
  private checkCorresponding(ref: RoundRef | undefined, span: Span): void {
    if (ref?.kind === 'of' && ref.piece) return;
    this.err('E_SYNTAX', '"corresponding" names the place that lies against this one when two pieces are held back to back, so it needs the round and the piece — write it as in "sl st in corresponding ch-7 sp of Rnd 11 of First half"; for a round of this piece write "next … of Rnd N".', span);
    throw new ParseError();
  }

  /**
   * `working over <place>` right after a stitch or a group (notation.md 3.17): `5 sc working over next
   * ch-7 sp of Rnd 4 of Wheel 1`. Only when a place follows (`sc, working over cord, …` is the item
   * that starts a stretch worked over a cord).
   */
  private startsWorkingOver(): boolean {
    if (!this.isWord(this.peek(), 'working') || !this.isWord(this.peek(1), 'over')) return false;
    const save = this.i;
    this.i += 2;
    const ok = this.startsPlace();
    this.i = save;
    return ok;
  }

  /**
   * The target `working over <space place>` (notation.md 3.17): the stitches enclose the chain of a
   * chain space (or chain loop), so the place must name spaces — `next ch-7 sp`, `same sp`, `each
   * ch-5 sp around`, `last ch-9 sp`, optionally `of Rnd N [of <piece>]` or `of it`.
   */
  private parseWorkingOver(): Target {
    const start = this.i;
    this.i++; // working (the cursor is now on "over", read as the preposition)
    const target = this.parseTarget(false);
    const p = target.place;
    const spaceUnit = (p.kind === 'next' || p.kind === 'same' || p.kind === 'first' || p.kind === 'each' || p.kind === 'last' || p.kind === 'nth') && p.unit.kind === 'space';
    if (!spaceUnit || target.chain !== undefined || target.other || target.loop || target.post || target.round?.kind === 'below') {
      this.err('E_SYNTAX', `"working over" names the chain a stitch encloses — a chain space or loop, as in "5 sc working over next ch-7 sp" or "… of Rnd 4 of Wheel 1"; for a stitch, a single chain or a ring write "in" (notation.md 3.17).`, this.spanFrom(start));
      throw new ParseError();
    }
    target.around = true;
    target.span = this.spanFrom(start);
    return target;
  }

  /** `other side of` / `opposite side of` (notation.md 3.13); consumes it. */
  private tryOtherSide(): boolean {
    if (this.isWord(this.peek(), 'other', 'opposite') && this.isWord(this.peek(1), 'side') && this.isWord(this.peek(2), 'of')) {
      this.i += 3;
      return true;
    }
    return false;
  }

  /** Places that may follow "other side of": chains taken in order (next / each of next N / each … across). */
  private otherSidePlace(p: Place): boolean {
    if (p.kind === 'next') return p.unit.kind === 'ch' && !p.corresponding;
    if (p.kind === 'each') return p.unit.kind === 'ch' && (p.n !== undefined || p.extent === undefined || p.extent === 'across');
    return false;
  }

  /**
   * `last picot` / `2nd last ch-5 sp` / `last dc` / `2nd last st` without "of it": a picot, chain
   * space or stitch made earlier in this round (3.13).
   */
  private lastHere(p: Extract<Place, { kind: 'last' }>): boolean {
    return lastUnitHere(p.unit) && !this.isWord(this.peek(), 'of');
  }

  /**
   * After "between": `next 2 sts` / `3rd and 4th dc` [of Rnd N] — the gap between two stitches of
   * the round worked into (notation.md 3.13). The cursor is just after "between".
   */
  private parseBetween(start: number): Target {
    const t = this.peek();
    let n: number;
    let form: 'next' | 'ord' | 'same';
    const ordAt = (k: number): number | undefined => {
      const x = this.peek(k);
      if (x?.kind === 'ordinal') return x.value;
      return this.isWord(x, 'first') ? 1 : undefined;
    };
    if (this.isWord(t, 'next') && this.isInt(this.peek(1))) {
      if (this.peek(1)!.value !== 2) {
        this.err('E_SYNTAX', `"between next ${this.peek(1)!.value}" — a gap lies between two stitches; write "between next 2 sts" (or "between 3rd and 4th sts").`, this.spanOf(t!, this.peek(1)!));
        throw new ParseError();
      }
      this.i += 2;
      n = 1;
      form = 'next';
    } else if (this.isWord(t, 'same')) {
      // "between same st and next st": the gap after the stitch just used — at the start of a
      // round, the stitch the hook sits on (notation 2: the join stitch, notation.md 3.3, 3.13)
      this.i++;
      this.tryUnit();
      if (!this.isWord(this.peek(), 'and') || !this.isWord(this.peek(1), 'next')) this.fail('"and next st" after "between same st"');
      this.i += 2;
      n = 1;
      form = 'same';
    } else if (ordAt(0) !== undefined && this.isWord(this.peek(1), 'and') && ordAt(2) !== undefined) {
      const a = ordAt(0)!, b = ordAt(2)!;
      if (b !== a + 1) {
        this.err('E_SYNTAX', `"between ${ordinal(a)} and ${ordinal(b)}" — the two stitches must be next to each other, as in "between ${ordinal(a)} and ${ordinal(a + 1)} sts".`, this.spanOf(t!, this.peek(2)!));
        throw new ParseError();
      }
      this.i += 3;
      n = a;
      form = 'ord';
    } else {
      this.fail('"next 2 sts" or "3rd and 4th sts" after "between"');
    }
    const u = this.tryUnit();
    if (!u || !(u.kind === 'st' || (u.kind === 'stname' && u.type !== 'slst'))) {
      this.fail('"sts" or a stitch name after "between …", as in "sl st between next 2 sts" or "dc between 3rd and 4th sc"');
    }
    const target: Target = { prep: 'between', place: { kind: 'between', n: n!, unit: u!, form: form! }, span: this.spanFrom(start) };
    const ref = this.tryRoundRef();
    if (ref) {
      if (ref.kind === 'below') {
        this.err('E_SYNTAX', `"between …" cannot go "${ref.n} ${ref.row ? 'rows' : 'rnds'} below" — name the round instead, as in "between next 2 sts of Rnd 1".`, ref.span);
        throw new ParseError();
      }
      target.round = ref;
    }
    target.span = this.spanFrom(start);
    return target;
  }

  /** Round words for "of Rnd 2" / "2 rnds below" (notation.md 3.13): true = rows, false = rounds. */
  private roundWord(t: Token | undefined, plural: boolean): boolean | undefined {
    if (!t || t.kind !== 'word') return undefined;
    const sing = ['rnd', 'round', 'row', 'r'];
    const pl = ['rnds', 'rounds', 'rows'];
    if (!(plural ? [...sing, ...pl] : sing).includes(t.low) || t.low === 'r' && plural) return undefined;
    return t.low.startsWith('row');
  }

  /** `of Rnd 2` / `of Row 3` / `2 rnds below` / `3 rows below` after a place (notation.md 3.13). */
  private tryRoundRef(): Target['round'] {
    const start = this.i;
    if (this.isWord(this.peek(), 'of') && this.isInt(this.peek(2))) {
      const row = this.roundWord(this.peek(1), false);
      if (row !== undefined) {
        const n = this.peek(2)!.value!;
        this.i += 3;
        return { kind: 'of', row, n, span: this.spanFrom(start) };
      }
    }
    if (this.isInt(this.peek()) && this.isWord(this.peek(2), 'below')) {
      const row = this.roundWord(this.peek(1), true);
      if (row !== undefined) {
        const n = this.peek()!.value!;
        this.i += 3;
        if (n < 1) {
          this.err('E_SYNTAX', `"${n} ${row ? 'rows' : 'rnds'} below" — expected at least 1 (1 = the ${row ? 'row' : 'round'} just finished, 2 = the one below it).`, this.spanFrom(start));
          throw new ParseError();
        }
        return { kind: 'below', row, n, span: this.spanFrom(start) };
      }
    }
    return undefined;
  }

  /**
   * After a `ch` unit: `… of next ch-5 sp` / `… of ring` makes the place one chain (or each chain)
   * of that space (notation.md 3.13). Called with the cursor on "of".
   */
  private tryChainOf(which: number | 'middle' | 'each'): Place | undefined {
    if (!this.isWord(this.peek(), 'of') || !this.isWord(this.peek(1), 'next', 'same', 'first', 'ring')) return undefined;
    this.i++;
    const inner = this.parsePlace(false);
    const ok = inner.kind === 'ring' ||
      ((inner.kind === 'next' || inner.kind === 'same' || inner.kind === 'first') && inner.unit.kind === 'space' && (inner.kind !== 'next' || (inner.n ?? 1) === 1));
    if (!ok) this.fail('a chain space or ring after "ch of", as in "dc in 3rd ch of next ch-5 sp" or "sc in each ch of ring"');
    this.chainOf = which;
    return inner;
  }

  /**
   * After `2nd picot` / `last picot` / `first picot`: `of last ring`, `of 2nd last ch-9 sp`, `of next
   * ring of Rnd 2` (N1) — the picots made on the stitches worked into that ring or space. Consumes it
   * and returns the place, or undefined (consuming nothing: `3rd picot of it` is a project place).
   */
  private tryPicotOf(n: number, fromEnd: boolean, unit: Unit): Place | undefined {
    if ((unit.kind !== 'picot' && unit.kind !== 'st') || !this.isWord(this.peek(), 'of')) return undefined;
    const a = this.peek(1);
    const ok = this.isWord(a, 'last', 'first', 'ring', 'next', 'same') || (a?.kind === 'ordinal' && this.isWord(this.peek(2), 'last'));
    if (!ok) return undefined;
    // `3rd st of next ring` (3.4): the stitches covering a ring made mid-row — rings only
    if (unit.kind === 'st') {
      const b = this.peek(2), c = this.peek(3);
      const ring = this.isWord(a, 'ring') || this.isWord(b, 'ring') || (a?.kind === 'ordinal' && this.isWord(c, 'ring'));
      if (!ring) return undefined;
    }
    this.i++;
    const inner = this.parsePlace(false);
    const spaceUnit = (u: Unit) => u.kind === 'space' || u.kind === 'ring';
    const good = inner.kind === 'ring' ||
      ((inner.kind === 'last' || inner.kind === 'first' || inner.kind === 'same') && spaceUnit(inner.unit)) ||
      (inner.kind === 'next' && spaceUnit(inner.unit) && (inner.n ?? 1) === 1);
    if (!good) this.fail('a ring or chain space after "picot of", as in "sl st in 2nd picot of last ring" or "… of 2nd last ch-9 sp"');
    const place: Place = { kind: 'picotOf', n, unit, of: inner };
    if (fromEnd) place.fromEnd = true;
    const ref = inner.kind === 'last' ? undefined : this.tryRoundRef();
    if (ref) {
      if (ref.kind === 'below') this.fail('"of Rnd N" — a picot has nothing below it');
      place.ofRound = ref;
    }
    return place;
  }

  /** set by tryChainOf for the target being parsed: the place is one chain (or each chain) of it */
  private chainOf?: number | 'middle' | 'each';

  private parsePlace(forJoin: boolean): Place {
    const t = this.peek();
    // "middle ch of next ch-7 sp" (notation.md 3.13)
    if (this.isWord(t, 'middle', 'center', 'centre') && this.isWord(this.peek(1), 'ch', 'chain') && this.isWord(this.peek(2), 'of')) {
      this.i += 2;
      const p = this.tryChainOf('middle');
      if (p) return p;
      this.fail('a chain space or ring after "middle ch of", as in "sc in middle ch of next ch-5 sp"');
    }
    if (!t) this.fail('where to work, as in "in next st" or "in ring"');
    if (this.isWord(t, 'ring')) {
      this.i++;
      // "12 sc in ring just made" (N1): the ring made most recently, as "in ring"
      if (this.isWord(this.peek(), 'just') && this.isWord(this.peek(1), 'made')) { this.i += 2; return { kind: 'ring', just: true }; }
      return { kind: 'ring' };
    }
    if (this.isWord(t, 'same')) {
      this.i++;
      const u = this.tryUnit();
      if (!u) this.fail('"st", "sp" or "place" after "same"');
      // "same st as join", "same st as sl st": the stitch the join went into (at the start of a
      // turned joined round, 3.5); elsewhere the same as "same st"
      let asJoin = false;
      // "same st as first sl st" (3.5): the stitch of the round below that the round's first slip
      // stitch went into — the closing slip stitch of a round that began with travelling slip stitches
      if (this.isWord(this.peek(), 'as') && this.isWord(this.peek(1), 'first')) {
        const k = this.isWord(this.peek(2), 'sl') && this.isWord(this.peek(3), 'st') ? 4 : this.isWord(this.peek(2), 'slst', 'ss') ? 3 : 0;
        if (!k) this.fail('"sl st" after "same st as first" (as in "sl st in same st as first sl st")');
        if (u!.kind !== 'st') this.fail('"same st as first sl st" — a slip stitch goes into a stitch: write "st"');
        this.i += k;
        return { kind: 'same', unit: u!, asFirstSlst: true };
      }
      if (this.isWord(this.peek(), 'as')) {
        if (this.isWord(this.peek(1), 'join', 'joining')) { this.i += 2; asJoin = true; }
        else if (this.isWord(this.peek(1), 'sl') && this.isWord(this.peek(2), 'st')) { this.i += 3; asJoin = true; }
        else if (this.isWord(this.peek(1), 'slst', 'ss')) { this.i += 2; asJoin = true; }
      }
      return asJoin ? { kind: 'same', unit: u!, asJoin: true } : { kind: 'same', unit: u! };
    }
    if (this.isWord(t, 'first')) {
      this.i++;
      if (this.isWord(this.peek(), 'ch') && this.isWord(this.peek(1), 'from') && this.isWord(this.peek(2), 'hook')) {
        this.i += 3;
        return { kind: 'fromHook', ordinal: 1 };
      }
      // "first ch of next ch-5 sp" = "1st ch of next ch-5 sp" (notation.md 3.13)
      if (this.isWord(this.peek(), 'ch', 'chain') && this.isWord(this.peek(1), 'of')) {
        const save0 = this.i;
        this.i++;
        const p = this.tryChainOf(1);
        if (p) return p;
        this.i = save0;
      }
      const u = this.tryUnit();
      if (!u) this.fail('"st" (or a stitch name) after "first"');
      const po = this.tryPicotOf(1, false, u!);
      if (po) return po;
      return { kind: 'first', unit: u! };
    }
    if (this.isWord(t, 'top')) {
      this.i++;
      if (this.isWord(this.peek(), 'of')) this.i++;
      return this.parseTopOf();
    }
    if (this.isWord(t, 'each', 'every')) {
      this.i++;
      if (this.isWord(this.peek(), 'of')) this.i++;
      let n: number | undefined;
      if (this.isWord(this.peek(), 'next')) {
        this.i++;
        if (!this.isInt(this.peek())) this.fail('how many, as in "each of next 3 sts"');
      }
      if (this.isInt(this.peek())) { n = this.peek()!.value!; this.i++; }
      const u = this.tryUnit();
      if (!u || u.kind === 'any') this.fail('"st", "sp" or "ch" after "each"');
      if (u!.kind === 'ch' && n === undefined) {
        const p = this.tryChainOf('each');
        if (p) return p;
      }
      const place: Place = { kind: 'each', unit: u! };
      if (n !== undefined) place.n = n;
      const ext = this.tryExtent();
      if (ext) place.extent = ext;
      if (this.stop) place.stop = this.stop;
      return place;
    }
    if (t!.kind === 'ordinal') {
      const ord = t!.value!;
      this.i++;
      if (this.isWord(this.peek(), 'ch', 'chain') && this.isWord(this.peek(1), 'from') && this.isWord(this.peek(2), 'hook')) {
        this.i += 3;
        const place: Place = { kind: 'fromHook', ordinal: ord };
        const skipped = this.trySkippedNote(ord);
        if (skipped) place.skipped = skipped;
        return place;
      }
      // "3rd ch of next ch-5 sp" (notation.md 3.13)
      if (this.isWord(this.peek(), 'ch', 'chain') && this.isWord(this.peek(1), 'of')) {
        const save0 = this.i;
        this.i++;
        const p = this.tryChainOf(ord);
        if (p) return p;
        this.i = save0;
      }
      // "2nd last picot": the picot made the 2nd most recently in this round (notation.md 3.13)
      if (this.isWord(this.peek(), 'last')) {
        this.i++;
        const u = this.tryUnit();
        if (!u || !lastUnitHere(u)) this.fail(`"st", "picot", "sp" or a stitch name after "${t!.text} last"`);
        const po = this.tryPicotOf(ord, true, u!);
        if (po) return po;
        return { kind: 'last', unit: u!, back: ord };
      }
      // "3rd sp of it" (explicit joins, spec/project.md 3)
      const save = this.i;
      const u = this.tryUnit();
      // "2nd picot of last ring" (N1): a picot made on the stitches worked into that ring or space
      if (u) {
        const po = this.tryPicotOf(ord, false, u);
        if (po) return po;
      }
      if (u && u.kind !== 'any' && this.isWord(this.peek(), 'of')) return { kind: 'nth', n: ord, unit: u };
      this.i = save;
      this.fail(`"ch from hook" after "${t!.text}"`);
    }
    if (this.isWord(t, 'last')) {
      this.i++;
      const u = this.tryUnit();
      if (!u || u.kind === 'any') this.fail('"st", "sp" or "corner" after "last"');
      const po = this.tryPicotOf(1, true, u!);
      if (po) return po;
      return { kind: 'last', unit: u! };
    }
    // "corresponding ch-7 sp of Rnd 11 of First half": two pieces held back to back (notation.md 3.13)
    if (this.isWord(t, 'corresponding')) {
      this.i++;
      return { kind: 'next', unit: this.correspondingUnit(), corresponding: true };
    }
    let explicitNext = false;
    if (this.isWord(t, 'next')) { this.i++; explicitNext = true; }
    let n: number | undefined;
    if (this.isInt(this.peek())) { n = this.peek()!.value!; this.i++; }
    const u = this.tryUnit();
    if (!u) {
      if (forJoin && !explicitNext && n === undefined) this.fail('where to join, as in "join with sl st in first st"');
      this.fail(explicitNext || n !== undefined ? '"st", "sp" or a stitch name' : 'where to work, as in "in next st" or "in ring"');
    }
    if (u!.kind === 'any') this.fail('"st" or "sp" ("place" only works with "same")');
    if (n === 0) this.fail('a number of at least 1');
    const place: Place = { kind: 'next', unit: u! };
    if (n !== undefined) place.n = n;
    return place;
  }

  private parseTopOf(): Place {
    const t = this.peek();
    // "sl st in top of last dc" (a stitch made earlier in this round, notation.md 3.13)
    if (this.isWord(t, 'last') || (t?.kind === 'ordinal' && this.isWord(this.peek(1), 'last'))) {
      const p = this.parsePlace(false);
      if (p.kind !== 'last' || (p.unit.kind !== 'st' && p.unit.kind !== 'stname')) this.fail('a stitch after "top of last", as in "sl st in top of last dc"');
      return { ...(p as Extract<Place, { kind: 'last' }>), top: true };
    }
    if (this.isWord(t, 'tch')) { this.i++; return { kind: 'topOf', what: 'tch' }; }
    if (this.isWord(t, 'turning', 'turn') && this.isWord(this.peek(1), 'ch', 'chain')) { this.i += 2; return { kind: 'topOf', what: 'tch' }; }
    if (this.isWord(t, 'beg', 'beginning', 'starting')) {
      this.i++;
      if (!this.isWord(this.peek(), 'ch', 'chain')) this.fail('"ch" after "top of beg"');
      this.i++;
      const place: Place = { kind: 'topOf', what: 'beg ch' };
      const c = this.tryDashInt();
      if (c !== undefined) place.chains = c;
      return place;
    }
    if (this.isWord(t, 'ch', 'chain')) {
      this.i++;
      const c = this.tryDashInt();
      const place: Place = { kind: 'topOf', what: 'beg ch' };
      if (c !== undefined) place.chains = c;
      return place;
    }
    this.fail('"tch", "beg ch" or "ch-3" after "top of"');
  }

  private tryDashInt(): number | undefined {
    if (this.isPunct(this.peek(), '-') && this.isInt(this.peek(1))) {
      const v = this.peek(1)!.value!;
      this.i += 2;
      return v;
    }
    if (this.isInt(this.peek()) && !this.isWord(this.peek(1), 'times', 'time', 'more')) {
      const v = this.peek()!.value!;
      this.i++;
      return v;
    }
    return undefined;
  }

  /** around | across | to end | [across] to [next] corner (notation.md 3.9) */
  private stop: Stop | undefined;
  private tryExtent(): Extent | undefined {
    this.stop = undefined;
    // "to next ch-2 sp", "across to last 2 sts" (notation.md 3.18)
    const across = this.isWord(this.peek(), 'across') ? 1 : 0;
    if (this.isWord(this.peek(across), 'to') && this.isWord(this.peek(across + 1), 'next', 'last') && !this.isWord(this.peek(across + 2), 'corner')) {
      const save = this.i, last = this.isWord(this.peek(across + 1), 'last');
      this.i += across + 2;
      const n = last && this.isInt(this.peek()) ? this.peek()!.value! : 1;
      if (last && this.isInt(this.peek())) this.i++;
      const unit = this.tryUnit();
      if (unit && n >= 1 && (last ? unit.kind === 'st' : unit.kind === 'space' || unit.kind === 'st' || unit.kind === 'stname' || unit.kind === 'picot')) {
        this.stop = last ? { kind: 'last', n } : { kind: 'before', unit };
        return 'stop';
      }
      this.i = save;
    }
    if (this.isWord(this.peek(), 'around')) { this.i++; return 'around'; }
    if (this.isWord(this.peek(), 'across')) {
      this.i++;
      const k = this.toCornerLength();
      if (k) { this.i += k; return 'corner'; }
      return 'across';
    }
    const k = this.toCornerLength();
    if (k) { this.i += k; return 'corner'; }
    if (this.isWord(this.peek(), 'to') && this.isWord(this.peek(1), 'end')) { this.i += 2; return 'end'; }
    return undefined;
  }

  /** "to corner" / "to next corner": number of tokens, or 0. */
  private toCornerLength(): number {
    if (!this.isWord(this.peek(), 'to')) return 0;
    if (this.isWord(this.peek(1), 'corner')) return 2;
    if (this.isWord(this.peek(1), 'next') && this.isWord(this.peek(2), 'corner')) return 3;
    return 0;
  }

  /** Read a unit if one is at the cursor (consumes it), else undefined (consumes nothing). */
  private tryUnit(): Unit | undefined {
    const t = this.peek();
    if (!t || t.kind !== 'word') return undefined;
    const w = t.low;
    if (ST_WORDS.has(w) && !(this.isWord(this.peek(1), 'and') && SPACE_WORDS.has(this.peek(2)?.low ?? ''))) { this.i++; return { kind: 'st' }; }
    if (w === 'place' || w === 'places') { this.i++; return { kind: 'any' }; }
    // row end / row ends / row-end / end of row / ends of rows (notation.md 3.9)
    if (w === 'row' || w === 'rows') {
      if (this.isWord(this.peek(1), 'end', 'ends')) { this.i += 2; return { kind: 'rowEnd' }; }
      if (this.isPunct(this.peek(1), '-') && this.isWord(this.peek(2), 'end', 'ends')) { this.i += 3; return { kind: 'rowEnd' }; }
      return undefined;
    }
    if ((w === 'end' || w === 'ends') && this.isWord(this.peek(1), 'of') && this.isWord(this.peek(2), 'row', 'rows')) {
      this.i += 3;
      return { kind: 'rowEnd' };
    }
    if (w === 'corner' || w === 'corners') { this.i++; return { kind: 'corner' }; }
    // assembly borders (spec/project.md 3): "inner corner", "next join", "each st and sp"
    if ((w === 'inner' || w === 'inward') && this.isWord(this.peek(1), 'corner', 'corners')) { this.i += 2; return { kind: 'innerCorner' }; }
    if (w === 'join' || w === 'joins') { this.i++; return { kind: 'join' }; }
    if ((ST_WORDS.has(w) || SPACE_WORDS.has(w)) && this.isWord(this.peek(1), 'and') &&
        (ST_WORDS.has(this.peek(2)?.low ?? '') || SPACE_WORDS.has(this.peek(2)?.low ?? '')) && ST_WORDS.has(w) !== ST_WORDS.has(this.peek(2)!.low)) {
      this.i += 3;
      return { kind: 'all' };
    }
    if (SPACE_WORDS.has(w)) { this.i++; return { kind: 'space', word: w.startsWith('l') ? 'loop' : 'sp' }; }
    // picots as targets (notation.md 3.13): "next picot", "next ch-5 picot", "each picot around"
    if (w === 'picot' || w === 'picots') { this.i++; return { kind: 'picot' }; }
    // knot stitches as targets (notation.md 3.15): "sc in next knot", "sk next knot"
    if (w === 'knot' || w === 'knots') { this.i++; if (this.isWord(this.peek(), 'st', 'sts')) this.i++; return { kind: 'knot' }; }
    // rings made by closing a chain (notation.md 3.13, N1): "next ring of Rnd 2", "last ring"
    if (w === 'ring' || w === 'rings') { this.i++; return { kind: 'ring' }; }
    if (CH_WORDS.has(w)) {
      const t1 = this.peek(1);
      const t2 = this.peek(2);
      const t3 = this.peek(3);
      if (this.isPunct(t1, '-') && this.isInt(t2) && this.isWord(t3, 'picot', 'picots')) {
        this.i += 4;
        return { kind: 'picot', chains: t2!.value! };
      }
      if (this.isPunct(t1, '-') && this.isInt(t2) && this.isSpaceWord(t3)) {
        this.i += 4;
        return { kind: 'space', chains: t2!.value!, word: t3!.low.startsWith('l') ? 'loop' : 'sp' };
      }
      if (this.isPunct(t1, '-') && this.isSpaceWord(t2)) {
        this.i += 3;
        return { kind: 'space', word: t2!.low.startsWith('l') ? 'loop' : 'sp' };
      }
      if (this.isInt(t1) && this.isSpaceWord(t2)) {
        this.i += 3;
        return { kind: 'space', chains: t1!.value!, word: t2!.low.startsWith('l') ? 'loop' : 'sp' };
      }
      if (this.isSpaceWord(t1)) {
        this.i += 2;
        return { kind: 'space', word: t1!.low.startsWith('l') ? 'loop' : 'sp' };
      }
      this.i++;
      return { kind: 'ch' };
    }
    if (w === 'puff' || w === 'puffs') { this.i++; return { kind: 'stname', type: 'puff' }; }
    if (['pc', 'pcs', 'popcorn', 'popcorns'].includes(w)) { this.i++; return { kind: 'stname', type: 'popcorn' }; }
    if (['cl', 'cls', 'cluster', 'clusters'].includes(w)) { this.i++; return { kind: 'stname', type: 'cl' }; }
    if (w === 'sl' && this.isWord(this.peek(1), 'st', 'sts')) { this.i += 2; return { kind: 'stname', type: 'slst' }; }
    const b = baseFromWord(w, this.terms) ?? (w.length > 2 && w.endsWith('s') ? baseFromWord(w.slice(0, -1), this.terms) : undefined);
    if (b) { this.i++; return { kind: 'stname', type: b }; }
    return undefined;
  }

  private tryTimes(): Times | undefined {
    const t = this.peek();
    if (this.isWord(t, 'x') && this.isInt(this.peek(1))) {
      const n = this.peek(1)!.value!;
      this.i += 2;
      return { kind: 'n', n };
    }
    if (this.isInt(t) && this.isWord(this.peek(1), 'times', 'time')) {
      this.i += 2;
      return { kind: 'n', n: t!.value! };
    }
    const ext = this.tryExtent();
    if (ext) return this.stop ? { kind: ext, stop: this.stop } : { kind: ext };
    return undefined;
  }

  // ----- groups and repeats --------------------------------------------------------------------

  private parseGroup(ctx: Ctx): GroupItem {
    const start = this.i;
    const open = this.peek()!;
    const closer = open.low === '(' ? ')' : ']';
    if (open.low === '(') {
      // "(6)" / "(12 sts)" can never be a group: it is a count annotation in the wrong place
      let close = -1;
      for (let k = this.i + 1; k < this.toks.length; k++) {
        if (this.isPunct(this.toks[k], '(', '[')) break;
        if (this.isPunct(this.toks[k], ')')) { close = k; break; }
      }
      if (close > 0) {
        const parts = this.parseCountParts(this.toks.slice(this.i + 1, close));
        if (parts && parts.every((p) => p.unit.kind === 'st')) {
          this.err('E_SYNTAX', `a count annotation like "${this.toks.slice(this.i, close + 1).map((t) => t.text).join('').replace(/(\d)([a-z])/gi, '$1 $2')}" must come last in the round (only "fasten off" may follow it).`,
            this.spanOf(open, this.toks[close]));
          this.i = close + 1;
          throw new ParseError();
        }
      }
    }
    this.i++;
    const items = this.parseSequence({ inRepeat: ctx.inRepeat, inGroup: true });
    const t = this.peek();
    if (this.isPunct(t, ')', ']')) {
      if (t!.low !== closer) {
        this.err('E_SYNTAX', `"${open.text}" opened at col ${open.col} must be closed with "${closer}" but found "${t!.text}".`, this.tokSpan(t));
      }
      this.i++;
    } else {
      this.err('E_UNCLOSED_GROUP',
        `group "${open.text}" opened here is never closed — expected "${closer}" before ${this.found(t)}.`, this.tokSpan(open));
      throw new ParseError();
    }
    if (items.length === 0) {
      this.err('E_SYNTAX', `empty group "${open.text}${closer}" — expected stitches inside.`, this.spanFrom(start));
      throw new ParseError();
    }
    const g: GroupItem = { kind: 'group', bracket: open.low as '(' | '[', items, span: this.spanFrom(start) };
    if (this.startsWorkingOver()) {
      g.target = this.parseWorkingOver();
    } else if (this.isWord(this.peek(), ...PREPS)) {
      const tt = this.peek()!;
      let isPrep = true;
      if (tt.low === 'around') {
        const save = this.i;
        this.i++;
        isPrep = this.startsPlace();
        this.i = save;
      }
      if (isPrep) g.target = this.parseTarget(false);
    }
    const times = this.tryTimes();
    if (times) g.times = times;
    g.span = this.spanFrom(start);
    return g;
  }

  private parseRepeat(ctx: Ctx): RepeatItem {
    const start = this.i;
    const open = this.peek()!;
    const openSpan = this.tokSpan(open);
    if (ctx.inRepeat) {
      // unreachable: a '*' inside a repeat is a stopper
      this.fail('no nested "*" repeat (use a group "( … ) xN" inside "* … *")');
    }
    this.i++;
    const items = this.parseSequence({ inRepeat: true, inGroup: ctx.inGroup });
    const t = this.peek();
    let times: Times | undefined;
    let form: 'star' | 'rep' = 'star';
    if (this.isPunct(t, '*')) {
      this.i++;
      times = this.tryTimes();
      if (!times) {
        const n = this.peek();
        this.err('E_SYNTAX',
          `expected how many times to work the repeat (e.g. "x6" or "around") after the closing "*" but found ${this.found(n)}.`,
          this.tokSpan(n ?? this.toks[this.i - 1]));
        throw new ParseError();
      }
    } else if (this.isRepFrom()) {
      form = 'rep';
      this.i += 2;
      if (!this.isPunct(this.peek(), '*')) this.fail('"*" after "rep from"');
      this.i++;
      const a = this.peek();
      if (this.isInt(a) && this.isWord(this.peek(1), 'more') && this.isWord(this.peek(2), 'times', 'time')) {
        times = { kind: 'n', n: a!.value! + 1 };
        this.i += 3;
      } else if (this.isInt(a) && this.isWord(this.peek(1), 'times', 'time') && this.isWord(this.peek(2), 'more')) {
        times = { kind: 'n', n: a!.value! + 1 }; // "rep from * 4 times more"
        this.i += 3;
      } else if (this.isInt(a) && this.isWord(this.peek(1), 'times', 'time')) {
        times = { kind: 'n', n: a!.value! };
        this.i += 2;
      } else {
        const ext = this.tryExtent();
        if (!ext) this.fail('"N more times", "N times", "around", "across", "to end" or "to corner" after "rep from *"');
        times = this.stop ? { kind: ext!, stop: this.stop } : { kind: ext! };
      }
    } else {
      this.err('E_UNCLOSED_REPEAT',
        `repeat "*" opened here is never closed — expected a closing "*" (as in "*sc, inc* x6") or "rep from *" before ${this.found(t)}.`,
        openSpan);
      throw new ParseError();
    }
    if (items.length === 0) {
      this.err('E_SYNTAX', 'empty repeat "* *" — expected stitches between the stars.', this.spanFrom(start));
      throw new ParseError();
    }
    if (times.kind === 'n' && times.n < 1) {
      this.err('E_SYNTAX', 'a repeat must be worked at least once.', this.spanFrom(start));
      throw new ParseError();
    }
    return { kind: 'repeat', items, times, form, span: this.spanFrom(start), openSpan };
  }
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
}

/** Units `last …` takes without "of it" (a picot, chain space or stitch of this round, notation.md 3.13). */
function lastUnitHere(u: Unit): boolean {
  return u.kind === 'picot' || u.kind === 'space' || u.kind === 'st' || u.kind === 'stname' || u.kind === 'ring';
}

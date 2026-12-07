/**
 * Project lines of a `.cro` file (spec/project.md 3): `piece Name:`, `make …`, `seam …`,
 * `assembly: …`, `border (C):` and the `join:` header. Line classification and the small
 * token parsers for make / seam / assembly lines. Rounds inside pieces and borders are parsed by
 * the ordinary round parser (parser.ts).
 */
import type { Diagnostic, JoinMethod, Terms } from '../graph/types';
import type {
  AssemblyAst, ColourMapAst, JoinClauseAst, MakeAst, PlaceAst, SeamAst, SideRefAst, Span,
} from './ast';
import type { Token } from './lexer';

export type ProjectLine =
  | { kind: 'piece'; name: string; nameStart: number; nameEnd: number; start: number }
  | { kind: 'border'; color?: { key: string; start: number; end: number }; rest: string; restStart: number; start: number }
  | { kind: 'make' | 'seam' | 'assembly'; restStart: number; start: number; color?: { key: string; start: number; end: number } };

const PIECE_RE = /^(\s*)piece\s+([^:]+?)\s*:\s*$/i;
const MAKE_RE = /^(\s*)make\s+(?=\S)/i;
const SEAM_RE = /^(\s*)seam\s*(?:\(\s*([A-Za-z][A-Za-z0-9]*)\s*\)\s*)?:/i;
const ASSEMBLY_RE = /^(\s*)assembly\s*:/i;
const BORDER_RE = /^(\s*)border\s*(?:\(\s*([A-Za-z][A-Za-z0-9]*)\s*\)\s*|\s+in\s+([A-Za-z][A-Za-z0-9]*)\s*)?:(.*)$/i;

/** Classify a (comment-stripped) line as a project line, or undefined. */
export function matchProjectLine(line: string): ProjectLine | undefined {
  let m = PIECE_RE.exec(line);
  if (m) {
    const nameStart = line.indexOf(m[2], m[1].length + 5);
    return { kind: 'piece', name: m[2].replace(/\s+/g, ' '), nameStart, nameEnd: nameStart + m[2].length, start: m[1].length };
  }
  m = BORDER_RE.exec(line);
  if (m) {
    const key = m[2] ?? m[3];
    const out: ProjectLine = { kind: 'border', rest: m[4], restStart: line.length - m[4].length, start: m[1].length };
    if (key) { const k = line.indexOf(key, m[1].length + 6); out.color = { key, start: k, end: k + key.length }; }
    return out;
  }
  m = SEAM_RE.exec(line);
  if (m) {
    const out: ProjectLine = { kind: 'seam', restStart: m[0].length, start: m[1].length };
    if (m[2]) { const k = line.indexOf(m[2], m[1].length + 4); out.color = { key: m[2], start: k, end: k + m[2].length }; }
    return out;
  }
  m = ASSEMBLY_RE.exec(line);
  if (m) return { kind: 'assembly', restStart: m[0].length, start: m[1].length };
  m = MAKE_RE.exec(line);
  if (m && line.includes(':')) return { kind: 'make', restStart: m[1].length + 4, start: m[1].length };
  return undefined;
}

/* ------------------------------------------------------------------ join methods */

const METHODS: [RegExp, JoinMethod][] = [
  [/^(joined |join )?as you go$|^jayg$|^join-as-you-go$/, 'as you go'],
  [/^(sc|single crochet)( seam| join)?$/, 'sc seam'],
  [/^(sl st|slip stitch|slst|ss)( seam| join)?$/, 'sl st seam'],
  [/^whip ?stitch( seam)?$|^whip$/, 'whip stitch'],
  [/^mattress( stitch)?( seam)?$/, 'mattress'],
];

/** "as you go", "sc seam", "sl st seam", "whip stitch", "mattress" (UK: "dc seam", "ss seam"). */
export function parseJoinMethod(text: string, terms: Terms = 'US'): JoinMethod | undefined {
  let t = text.trim().toLowerCase().replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  if (terms === 'UK') t = t.replace(/^dc\b/, 'sc').replace(/^double crochet\b/, 'single crochet');
  for (const [re, m] of METHODS) if (re.test(t)) return m;
  return undefined;
}

/** The method as written in notation (US or UK terms). */
export function joinMethodText(m: JoinMethod, terms: Terms = 'US'): string {
  if (terms === 'UK') {
    if (m === 'sc seam') return 'dc seam';
    if (m === 'sl st seam') return 'ss seam';
  }
  return m;
}

export const JOIN_METHOD_WORDS = 'as you go, sc seam, sl st seam, whip stitch or mattress';

/* ------------------------------------------------------------------ token parser */

class Fail extends Error {}

/** Parser for one make / seam / assembly line (tokens after the keyword). */
export class StepParser {
  private i = 0;
  constructor(private toks: Token[], private terms: Terms, private diags: Diagnostic[], private lineSpan: Span) {}

  private peek(k = 0) { return this.toks[this.i + k]; }
  private word(t: Token | undefined, ...ws: string[]) { return !!t && t.kind === 'word' && (ws.length === 0 || ws.includes(t.low)); }
  private punct(t: Token | undefined, ...ps: string[]) { return !!t && (t.kind === 'punct' || t.kind === 'bad') && ps.includes(t.low); }
  private span(a: Token, b: Token): Span { return { line: a.line, col: a.col, endLine: b.endLine, endCol: b.endCol }; }
  private spanFrom(start: number): Span { return this.span(this.toks[start], this.toks[Math.max(start, this.i - 1)]); }
  private here(): Span {
    const t = this.peek() ?? this.toks[this.toks.length - 1];
    return t ? this.span(t, t) : this.lineSpan;
  }
  private fail(expected: string, example: string): never {
    const t = this.peek();
    this.diags.push({ severity: 'error', code: 'E_SYNTAX', message: `expected ${expected} but found ${t ? `"${t.text}"` : 'the end of the line'} — e.g. "${example}".`, ...this.here() });
    throw new Fail();
  }
  private atEnd(): boolean {
    let k = this.i;
    while (k < this.toks.length && this.punct(this.toks[k], '.', ',', ';')) k++;
    return k >= this.toks.length;
  }
  private skipSeps() { while (this.punct(this.peek(), ',', ';')) this.i++; }
  private int(what: string, example: string): number {
    const t = this.peek();
    if (!t || t.kind !== 'int') this.fail(what, example);
    this.i++;
    return t!.value!;
  }
  /** words up to a stop word or punctuation */
  private name(stop: string[] = []): { name: string; span: Span } | undefined {
    const start = this.i;
    while (this.i < this.toks.length) {
      const t = this.toks[this.i];
      if (t.kind === 'punct' && t.low !== '-') break;
      if (t.kind === 'bad') break;
      if (t.kind === 'word' && stop.includes(t.low) && this.i > start) break;
      this.i++;
    }
    if (this.i === start) return undefined;
    const ts = this.toks.slice(start, this.i);
    return { name: ts.map((t) => t.text).join(' ').replace(/ - /g, '-'), span: this.span(ts[0], ts[ts.length - 1]) };
  }

  private sideRef(example: string): SideRefAst {
    const start = this.i;
    const t = this.peek();
    if (!this.word(t, 'side', 'point')) this.fail('"side N of <piece>"', example);
    const point = t!.low === 'point';
    this.i++;
    const n = this.int(`the ${point ? 'point' : 'side'} number`, example);
    const sideSpan = this.spanFrom(start);
    if (!this.word(this.peek(), 'of')) this.fail('"of <piece>"', example);
    this.i++;
    const nm = this.name(['to', 'and', 'with', 'at']);
    if (!nm) this.fail('the name of a piece', example);
    const r: SideRefAst = { side: n, piece: nm!.name, sideSpan, pieceSpan: nm!.span, span: this.spanFrom(start) };
    if (point) r.point = true;
    return r;
  }

  /** `make [N] name: Def[, colours A=C B=A][, joining side a to side b of P [and …]][, easing].` */
  make(lineSpan: Span): MakeAst | undefined {
    const ex = 'make Motif 2: Square, joining side 4 to side 2 of Motif 1.';
    try {
      let count: number | undefined;
      if (this.peek()?.kind === 'int' && this.peek(1)?.kind === 'word') { count = this.peek()!.value!; this.i++; }
      const nm = this.name();
      if (!nm) this.fail('the name of the piece to make', ex);
      if (!this.punct(this.peek(), ':')) this.fail('":" after the name', ex);
      this.i++;
      const def = this.name(['colours', 'colors', 'colourway', 'joining', 'easing']);
      if (!def) this.fail('the name of a piece definition after ":"', ex);
      const out: MakeAst = { kind: 'make', name: nm!.name, nameSpan: nm!.span, def: def!.name, defSpan: def!.span, joins: [], span: lineSpan };
      if (count !== undefined) {
        if (count < 1) { this.diags.push({ severity: 'error', code: 'E_SYNTAX', message: `"make ${count} …" makes nothing — expected at least 1.`, ...lineSpan }); return undefined; }
        out.count = count;
      }
      for (;;) {
        this.skipSeps();
        if (this.atEnd()) break;
        const t = this.peek();
        if (this.word(t, 'colours', 'colors', 'colourway')) {
          this.i++;
          out.colours = out.colours ?? [];
          while (this.peek()?.kind === 'word' && this.punct(this.peek(1), '=') && this.peek(2)?.kind === 'word') {
            const a = this.peek()!, b = this.peek(2)!;
            out.colours.push({ from: a.text, to: b.text, span: this.span(a, b) } as ColourMapAst);
            this.i += 3;
          }
          if (!out.colours.length) this.fail('a colour mapping like "A=C"', 'make Motif 3: Square, colours A=C B=A.');
        } else if (this.word(t, 'joining', 'joined')) {
          this.i++;
          for (;;) {
            const start = this.i;
            const st = this.peek();
            if (!this.word(st, 'side', 'point', 'picot', 'loop', 'lp')) this.fail('"side N to side M of <piece>"', ex);
            const point = st!.low === 'point';
            const unit = st!.low === 'picot' ? 'picot' : st!.low === 'loop' || st!.low === 'lp' ? 'loop' : undefined;
            this.i++;
            const side = this.int(unit ? `a ${unit} number` : 'a side number', ex);
            const sideSpan = this.spanFrom(start);
            if (!this.word(this.peek(), 'to')) this.fail(unit ? `"to ${unit} M of <piece>"` : '"to side M of <piece>"', ex);
            this.i++;
            let to: SideRefAst;
            if (unit) {
              // `picot 3 to picot 8 of Flower 1` (spec/project.md 4)
              const s0 = this.i;
              if (!this.word(this.peek(), unit, unit === 'loop' ? 'lp' : unit)) this.fail(`"${unit} M of <piece>" (a ${unit} joins a ${unit})`, 'make Flower 2: Flower, joining picot 3 to picot 8 of Flower 1.');
              this.i++;
              const n = this.int(`the ${unit} number`, ex);
              const nSpan = this.spanFrom(s0);
              if (!this.word(this.peek(), 'of')) this.fail('"of <piece>"', ex);
              this.i++;
              const nm = this.name(['to', 'and', 'with', 'at']);
              if (!nm) this.fail('the name of a piece', ex);
              to = { side: n, piece: nm!.name, sideSpan: nSpan, pieceSpan: nm!.span, span: this.spanFrom(s0) };
            } else to = this.sideRef(ex);
            const j: JoinClauseAst = { side, sideSpan, to, span: this.spanFrom(start) };
            if (point) j.point = true;
            if (unit) j.unit = unit;
            // `at loops` / `at picots` (spec/project.md 4): join only at the side's chain loops or picots
            if (!unit && this.word(this.peek(), 'at')) {
              this.i++;
              const w = this.peek();
              if (this.word(w, 'loops', 'loop', 'lps', 'spaces', 'sps')) j.at = 'loops';
              else if (this.word(w, 'picots', 'picot')) j.at = 'picots';
              else this.fail('"at loops" or "at picots"', 'make Motif 2: Flower, joining side 4 to side 2 of Motif 1 at picots.');
              this.i++;
              j.span = this.spanFrom(start);
            }
            out.joins.push(j);
            if (this.word(this.peek(), 'and')) { this.i++; continue; }
            break;
          }
        } else if (this.word(t, 'easing', 'eased')) {
          this.i++;
          out.easing = true;
        } else this.fail('", colours …", ", joining …" or ", easing"', ex);
      }
      return out;
    } catch (e) {
      if (e instanceof Fail) return undefined;
      throw e;
    }
  }

  /** `side a of P to side b of Q[, with <method>][, blo][, easing].` */
  seam(lineSpan: Span, color?: { key: string; span: Span }): SeamAst | undefined {
    const ex = 'seam: side 2 of Motif 1 to side 4 of Motif 2, with sc seam.';
    try {
      const a = this.sideRef(ex);
      if (!this.word(this.peek(), 'to')) this.fail('"to side M of <piece>"', ex);
      this.i++;
      const b = this.sideRef(ex);
      const out: SeamAst = { kind: 'seam', a, b, span: lineSpan };
      if (color) out.color = color;
      for (;;) {
        this.skipSeps();
        if (this.atEnd()) break;
        const t = this.peek();
        if (this.word(t, 'with', 'by', 'using')) {
          this.i++;
          const start = this.i;
          const nm = this.name(['blo', 'through', 'easing']);
          const m = nm && parseJoinMethod(nm.name, this.terms);
          if (!m) { this.i = start; this.fail(`a join method (${JOIN_METHOD_WORDS})`, ex); }
          out.method = m!;
          out.methodSpan = nm!.span;
          if (this.word(this.peek(), 'through') && this.word(this.peek(1), 'back') && this.word(this.peek(2), 'loops', 'loop')) { this.i += 3; out.blo = true; }
        } else if (this.word(t, 'blo')) { this.i++; out.blo = true; }
        else if (this.word(t, 'through') && this.word(this.peek(1), 'back')) { this.i += 3; out.blo = true; }
        else if (this.word(t, 'easing', 'eased')) { this.i++; out.easing = true; }
        else this.fail('", with <method>", ", blo" or ", easing"', ex);
      }
      return out;
    } catch (e) {
      if (e instanceof Fail) return undefined;
      throw e;
    }
  }

  /** A signed decimal number ("-12.5"); '.' only counts as a decimal point when no space surrounds it. */
  private num(what: string, example: string): number {
    let sign = 1;
    if (this.punct(this.peek(), '-')) { sign = -1; this.i++; }
    const a = this.peek();
    if (!a || a.kind !== 'int') this.fail(what, example);
    this.i++;
    let v = a!.value!;
    const dot = this.peek(), frac = this.peek(1);
    if (this.punct(dot, '.') && frac?.kind === 'int' && dot!.col === a!.endCol && frac.col === dot!.endCol) {
      v = parseFloat(`${a!.text}.${frac.text}`);
      this.i += 2;
    }
    return sign * v;
  }

  /** `grid C x R of Def[ as Name][, joined as you go | ; seams <method> [(K)]]`, honeycomb, strip, place … */
  assembly(lineSpan: Span, text: string): AssemblyAst | undefined {
    const ex = 'assembly: grid 3 x 4 of Square, joined as you go.';
    try {
      const t = this.peek();
      const out: AssemblyAst = { kind: 'assembly', form: 'grid', text: text.trim().replace(/\.$/, ''), span: lineSpan };
      if (this.word(t, 'place')) {
        out.form = 'place';
        this.i++;
        out.places = [];
        const pex = 'assembly: place Motif 1 at 0,0; Motif 2 at 80,0,90.';
        for (;;) {
          this.skipSeps();
          if (this.atEnd()) break;
          const start = this.i;
          const nm = this.name(['at']);
          if (!nm) this.fail('a piece name', pex);
          if (!this.word(this.peek(), 'at')) this.fail('"at x,y"', pex);
          this.i++;
          const x = this.num('the x position (mm)', pex);
          if (!this.punct(this.peek(), ',')) this.fail('"," and the y position', pex);
          this.i++;
          const y = this.num('the y position (mm)', pex);
          const p: PlaceAst = { piece: nm!.name, x, y, span: lineSpan, pieceSpan: nm!.span };
          if (this.punct(this.peek(), ',') && (this.peek(1)?.kind === 'int' || (this.punct(this.peek(1), '-') && this.peek(2)?.kind === 'int'))) {
            this.i++;
            p.rot = this.num('the rotation (degrees)', pex);
          }
          p.span = this.spanFrom(start);
          out.places.push(p);
        }
        return out;
      }
      if (!this.word(t, 'grid', 'honeycomb', 'strip')) this.fail('"grid C x R of <piece>", "honeycomb C x R of <piece>", "strip N of <piece>" or "place …"', ex);
      out.form = t!.low as AssemblyAst['form'];
      this.i++;
      out.cols = this.int('a number', ex);
      if (out.form === 'strip') out.rows = 1;
      else {
        if (!this.word(this.peek(), 'x', 'by')) this.fail('"x" between the numbers of columns and rows', ex);
        this.i++;
        out.rows = this.int('the number of rows', ex);
      }
      if (!this.word(this.peek(), 'of')) this.fail('"of <piece definition>"', ex);
      this.i++;
      const def = this.name(['as', 'joined']);
      if (!def) this.fail('the name of a piece definition', ex);
      out.def = def!.name;
      out.defSpan = def!.span;
      if (this.word(this.peek(), 'as')) {
        this.i++;
        const p = this.name(['joined']);
        if (!p) this.fail('the name of the motifs, as in "as Block"', ex);
        out.prefix = p!.name;
      }
      for (;;) {
        this.skipSeps();
        if (this.atEnd()) break;
        const w = this.peek();
        if (this.word(w, 'joined', 'join') && this.word(this.peek(1), 'as') && this.word(this.peek(2), 'you') && this.word(this.peek(3), 'go')) {
          this.i += 4;
          out.join = { kind: 'jayg' };
        } else if (this.word(w, 'seams', 'seam', 'seamed', 'joined')) {
          this.i++;
          if (this.word(this.peek(), 'with')) this.i++;
          const nm = this.name(['blo']);
          const m = nm && parseJoinMethod(nm.name, this.terms) || (nm && parseJoinMethod(`${nm.name} seam`, this.terms));
          if (!m || m === 'as you go') this.fail(`a seam method (sc, sl st, whip stitch, mattress)`, 'assembly: grid 3 x 4 of Square; seams sc (B).');
          const j: AssemblyAst['join'] = { kind: 'seam', method: m! };
          if (this.punct(this.peek(), '(') && this.peek(1)?.kind === 'word' && this.punct(this.peek(2), ')')) {
            j.color = this.peek(1)!.text;
            this.i += 3;
          }
          if (this.word(this.peek(), 'blo')) { this.i++; j.blo = true; }
          out.join = j;
        } else this.fail('", joined as you go" or "; seams <method>"', ex);
      }
      return out;
    } catch (e) {
      if (e instanceof Fail) return undefined;
      throw e;
    }
  }
}

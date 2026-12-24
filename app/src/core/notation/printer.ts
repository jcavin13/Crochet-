/**
 * Printer: AST → canonical notation text in US or UK terms.
 *
 * Canonical form: one line per round, items separated by ", ", a final "." and the count
 * annotation; counts always as prefixes ("6 inc", never "inc x6"); repeats always as
 * "*…* xN" / "*…* around". Comments are not in the AST: `rewrite` (rewrite.ts) puts them back.
 *
 * Round-trip property (tested): parse(print(parse(x))) compiles to the same graph as x.
 */
import type { Terms } from '../graph/types';
import type {
  DetailAst, HoldAst, SewAst, SpotAst, TurnAst,
  CountAnn, CountPart, Extent, Item, PatternAst, Place, RoundAst, RoundRef, StitchSpec, Stop, Target, Times, Unit,
} from './ast';
import { nameOf, skipWord } from './vocab';
import { joinMethodText, parseJoinMethod } from './project';

export interface PrintOptions {
  terms?: Terms;
}

/** One line of the canonical text (a round with "Fasten off." below it: two), and the source lines it was read from. */
export interface Part {
  text: string;
  /** an empty line goes before it */
  gap?: boolean;
  /** absent: not in the source (the `terms:` line that the printer puts in) */
  from?: number;
  to?: number;
  round?: RoundAst;
}

export function print(ast: PatternAst, opts: PrintOptions = {}): string {
  const { heads, body } = partsOf(ast, opts.terms ?? ast.terms), lines = heads.map((p) => p.text);
  if (lines.length) lines.push('');
  for (const p of body) {
    if (p.gap && lines.length && lines[lines.length - 1] !== '') lines.push('');
    lines.push(p.text);
  }
  return lines.join('\n') + '\n';
}

/** The canonical lines, one by one: the header, then the rounds and the lines of a project. */
export function partsOf(ast: PatternAst, terms: Terms): { heads: Part[]; body: Part[] } {
  const P = new Printer(terms);
  const heads: Part[] = [], body: Part[] = [];
  const at = (s: { line: number; endLine: number }) => ({ from: s.line, to: s.endLine });
  const round = (r: RoundAst): Part => ({ text: P.round(r), from: r.span.line, to: Math.max(r.span.endLine, r.fastenAfter?.line ?? 0), round: r });
  let sawTerms = false;
  for (const h of ast.headers) {
    if (h.key === 'terms') {
      if (sawTerms) continue;
      sawTerms = true;
      heads.push({ text: `terms: ${terms}`, ...at(h.span) });
    } else if (h.key === 'join' && ast.project) {
      const m = parseJoinMethod(h.value, ast.terms);
      heads.push({ text: `join: ${m ? joinMethodText(m, terms) : h.value}`, ...at(h.span) });
    } else {
      heads.push({ text: `${h.key}: ${h.value}`, ...at(h.span) });
    }
  }
  if (!sawTerms && terms !== 'US') {
    const title = heads.findIndex((l) => l.text.startsWith('title:'));
    heads.splice(title + 1, 0, { text: `terms: ${terms}` });
  }
  for (const r of ast.rounds) body.push(round(r));
  if (ast.project) {
    const same = terms === ast.terms;
    for (const sec of ast.project.sections) {
      const line = (text: string) => body.push({ text, gap: true, ...at(sec.span) });
      switch (sec.kind) {
        case 'piece':
          line(`piece ${sec.name}:`);
          for (const h of sec.headers) body.push({ text: `${h.key}: ${h.value}`, ...at(h.span) });
          for (const r of sec.rounds) body.push(round(r));
          break;
        case 'border':
          line(`border${sec.color ? ` (${sec.color.key})` : ''}:`);
          for (const r of sec.rounds) body.push(round(r));
          break;
        case 'make': {
          let s = `make ${sec.count !== undefined ? `${sec.count} ` : ''}${sec.name}: ${sec.def}`;
          if (sec.colours?.length) s += `, colours ${sec.colours.map((c) => `${c.from}=${c.to}`).join(' ')}`;
          if (sec.joins.length) {
            s += ', joining ' + sec.joins.map((j) => `${j.unit ?? (j.point ? 'point' : 'side')} ${j.side} to ${j.unit ?? (j.to.point ? 'point' : 'side')} ${j.to.side} of ${j.to.piece}${j.at ? ` at ${j.at}` : ''}`).join(' and ');
          }
          if (sec.easing) s += ', easing';
          line(`${s}.`);
          break;
        }
        case 'seam': {
          let s = `seam${sec.color ? ` (${sec.color.key})` : ''}: side ${sec.a.side} of ${sec.a.piece} to side ${sec.b.side} of ${sec.b.piece}`;
          if (sec.method) s += `, with ${joinMethodText(sec.method, terms)}`;
          if (sec.blo) s += ', blo';
          if (sec.easing) s += ', easing';
          line(`${s}.`);
          break;
        }
        case 'assembly':
          line(`assembly: ${same ? sec.text : assemblyText(sec, terms)}.`);
          break;
        case 'sew': case 'hold': case 'detail': {
          // sewing up stands together, without a line between
          const k = ast.project.sections.indexOf(sec), before = ast.project.sections[k - 1]?.kind;
          body.push({ text: sewingText(sec), gap: !(before === 'sew' || before === 'hold' || before === 'detail'), ...at(sec.span) });
          break;
        }
      }
    }
  }
  return { heads, body };
}

/** One round, its steps one by one: `label:`, each step without its comma, and the count. For a round that keeps notes between its steps. */
export function roundPieces(r: RoundAst, terms: Terms): { label: string; steps: string[]; count?: string } {
  const P = new Printer(terms);
  return { label: `${P.label(r)}:`, steps: r.items.map((i) => P.item(i)), ...(r.count ? { count: P.count(r.count) } : {}) };
}

const spotText = (s: SpotAst) => {
  const a = Math.floor(s.st);
  return s.st === a ? `st ${a} of Rnd ${s.round}` : `between sts ${a} and ${s.wrap ? 1 : a + 1} of Rnd ${s.round}`;
};
const turnText = (t: TurnAst) => `${spotText(t.spot)} at the ${t.side}`;
/** `sew …`, `hold …`, `eyes on …` (spec/project.md 3): the same in US and UK terms, since they name no stitch. */
export function sewingText(s: SewAst | HoldAst | DetailAst): string {
  if (s.kind === 'hold') return `hold ${s.piece.name}: Rnd 1 at the ${s.first}${s.turn ? `, ${turnText(s.turn)}` : ''}.`;
  if (s.kind === 'sew') {
    const centred = () => { const t = spotText(s.at!); return t.startsWith('between') ? `centred ${t}` : `centred on ${t}`; };
    const [a, b] = s.over ?? [0, 0];
    const where = s.how === 'flat' || s.how === 'shut' ? `${s.how === 'flat' ? 'flat' : 'edge shut'}, from ${spotText(s.from!)} to ${spotText(s.until!)}` : s.how === 'laid' ? `laid flat, ${centred()}`
      : s.how === 'round' ? (s.over ? `all round Rnd ${a}` : 'edge to edge') : `over ${a === b ? `Rnd ${a}` : `Rnds ${a}-${b}`}, ${centred()}`;
    return `sew ${s.piece.name} to ${s.to.name}: ${[where, ...(s.cupped ? ['cupped'] : []), ...(s.ways ? [`pointing ${s.ways.join(' and ')}`] : []), ...(s.turn ? [turnText(s.turn)] : [])].join(', ')}.`;
  }
  const line = (l: DetailAst['lines'][number]) => l.map((x) => (x === 'ring' ? 'the ring' : spotText(x))).join(' to ');
  const head = `${s.what} on ${s.piece.name}: `;
  if (s.look !== 'eye') return `${head}${[`in ${s.color?.key}`, ...(s.look === 'filled' ? ['filled'] : []), s.lines.map((l) => `from ${line(l)}`).join(' and ')].join(', ')}.`;
  const [p, q] = s.lines.map((l) => l[0]);
  const where = p === 'ring' ? 'in the ring' : s.between && q && q !== 'ring' ? `between Rnds ${p.round} and ${p.round + 1}, either side of sts ${p.st + 0.5}${q.st - 0.5 > p.st + 0.5 ? `-${q.st - 0.5}` : ''}` : `at ${s.lines.map(line).join(' and ')}`;
  return `${head}${[`${s.mm} mm`, ...(s.stitched ? [`stitched in ${s.color?.key}`] : []), where].join(', ')}.`;
}

/** Canonical text of an assembly line (after "assembly: "). */
export function assemblyText(a: import('./ast').AssemblyAst, terms: Terms = 'US'): string {
  if (a.form === 'place') return `place ${(a.places ?? []).map((p) => `${p.piece} at ${p.x},${p.y}${p.rot !== undefined ? `,${p.rot}` : ''}`).join('; ')}`;
  let s = a.form === 'strip' ? `strip ${a.cols} of ${a.def}` : `${a.form} ${a.cols} x ${a.rows} of ${a.def}`;
  if (a.prefix) s += ` as ${a.prefix}`;
  if (a.join?.kind === 'jayg') s += ', joined as you go';
  else if (a.join?.kind === 'seam') s += `; seams ${joinMethodText(a.join.method, terms).replace(/ seam$/, '')}${a.join.color ? ` (${a.join.color})` : ''}${a.join.blo ? ' blo' : ''}`;
  return s;
}

class Printer {
  constructor(private terms: Terms) {}

  n(t: Parameters<typeof nameOf>[0]): string {
    return nameOf(t, this.terms);
  }

  /** the note on the chains skipped at the hook end (notation.md 3.4, 3.14) */
  skippedNote(k: { type?: Parameters<typeof nameOf>[0]; space?: boolean; extraCh?: number }): string {
    if (!k.type) return 'skipped ch form a sp';
    return `skipped ch count as ${this.n(k.type)}${k.extraCh ? `, ch ${k.extraCh}` : k.space ? ', sp' : ''}`;
  }

  label(r: RoundAst): string {
    const L = r.label;
    let label: string;
    if (L.kind === 'foundation') label = 'Foundation';
    else if (L.range) label = `${L.kind === 'row' ? 'Rows' : 'Rnds'} ${L.from}-${L.to}${L.parity ? ` (${L.parity})` : ''}`;
    else label = `${L.kind === 'row' ? 'Row' : 'Rnd'} ${L.from}`;
    if (L.color) label += L.color.form === 'in' ? ` in ${L.color.key}` : ` (${L.color.key})`;
    // "Rnd 5 (over cord):" (notation.md 3.17)
    if (L.over) label += ` (over ${L.over.word})`;
    return label;
  }

  round(r: RoundAst): string {
    let s = `${this.label(r)}: ${r.like ? this.like(r.like) : this.items(r.items)}.`;
    if (r.count) s += ` ${this.count(r.count)}`;
    // "Rnds 2-3: …" then "Fasten off." on its own line: after the range's last round only
    if (r.fastenAfter) s += '\nFasten off.';
    return s;
  }

  /** `repeat Rows 3-6 4 times` (notation.md 3.18) */
  like(l: NonNullable<RoundAst['like']>): string {
    return `repeat ${l.word} ${l.from}${l.to > l.from ? `-${l.to}` : ''}${l.times ? ` ${l.times.n} ${l.times.more ? 'more ' : ''}${l.times.n === 1 ? 'time' : 'times'}` : ''}`;
  }

  items(items: Item[]): string {
    return items.map((i) => this.item(i)).join(', ');
  }

  item(it: Item): string {
    switch (it.kind) {
      case 'along':
        return `along ${it.point ? 'point' : 'side'} ${it.side} of ${it.piece}`;
      case 'stitch': {
        let s = it.count !== undefined && it.count !== 1 ? `${it.count} ` : '';
        s += this.stitchName(it.spec);
        if (it.loop && !it.target?.loop) s += ` ${it.loop}`;
        if (it.target) s += ` ${this.target(it.target)}`;
        // a leg list (M6): "dc3tog (2 legs in next st, 1 leg in next st)"
        if (it.legs) s += ` (${it.legs.map((l) => (l.kind === 'leg' ? `${l.n === 1 ? '' : `${l.n} legs `}${this.target(l.target)}` : this.item(l))).join(', ')})`;
        if (it.times !== undefined && it.times !== 1) s += ` x${it.times}`;
        return s;
      }
      case 'chain': {
        let s = `ch ${it.n}`;
        const c = it.countsAs;
        // `, sp`: the turning chain is also a chain space (corner-to-corner tiles, notation.md 3.14)
        if (c?.kind === 'counts') s += ` (counts as ${c.first ? 'first ' : ''}${this.n(c.type)}${c.extraCh ? `, ch ${c.extraCh}` : ''}${c.space ? ', sp' : ''})`;
        else if (c?.kind === 'notCount') s += ' (does not count as st)';
        // a beginning cluster: the chain is the first leg of the next decrease or cluster (N8)
        else if (c?.kind === 'leg') s += ' (counts as leg)';
        // the note that makes these chains a loop of the round, not a turning chain (notation.md 3.4)
        if (it.loop) s += ' (loop)';
        return s;
      }
      case 'skip':
        // "sk corresponding ch-7 sp of Rnd 11 of First half" (notation.md 3.13)
        if (it.corresponding && it.round?.kind === 'of') return `${skipWord(this.terms)} ${it.n === 1 ? '' : `${it.n} `}corresponding ${this.unit(it.unit, it.n)}${this.ofRound(it.round)}`;
        return `${skipWord(this.terms)} ${it.other ? 'other side of ' : ''}${it.n} ${this.unit(it.unit, it.n)}${it.round?.kind === 'of' ? this.ofRound(it.round) : ''}`;
      case 'join':
        // a drop-loop join (notation.md 3.15)
        if (it.drop === 'drop' && it.target) return `drop loop ${this.target(it.target)}`;
        if (it.drop) return `join with drop loop${it.target ? ` ${this.target(it.target)}` : ''}`;
        return it.target ? `join with ${this.n('slst')} ${this.target(it.target)}` : 'join';
      case 'leave':
        // short rows (notation.md 3.15)
        return `${it.form} ${it.n !== undefined ? it.n : 'rem'} ${this.unit(it.unit, it.n ?? 2)} unworked`;
      case 'ringJoin':
        // "sl st in 8th ch from hook to form ring" (N1): a ring of the last 8 chains
        return it.fromHook !== undefined ? `${this.n('slst')} in ${ordinal(it.fromHook)} ch from hook to form ring` : 'join to form ring';
      case 'ring':
        // a padding ring (notation.md 3.15)
        if (it.padding) return `${it.padding.word}${it.padding.wraps !== undefined ? ` (${it.padding.wraps} wraps)` : ''}`;
        return 'mr';
      case 'turn':
        return 'turn';
      case 'noTurn':
        return it.form === 'without' ? 'without turning' : `${it.form} turn`;
      case 'otherSide':
        return 'working along the other side of the chain';
      case 'fasten':
        return 'fasten off';
      case 'cord':
        // a padding cord or a ring held along the round (notation.md 3.17)
        return it.action === 'start' ? `working over ${it.word}` : `drop ${it.word}`;
      case 'color':
        return it.form === 'change' ? `change to ${it.key}` : `${it.form} ${it.key}`;
      case 'group': {
        const close = it.bracket === '(' ? ')' : ']';
        let s = `${it.bracket}${this.items(it.items)}${close}`;
        if (it.target) s += ` ${this.target(it.target)}`;
        if (it.times) s += ` ${this.times(it.times)}`;
        return s;
      }
      case 'repeat':
        return `*${this.items(it.items)}* ${this.times(it.times)}`;
    }
  }

  times(t: Times): string {
    if (t.kind === 'n') return `x${t.n}`;
    return this.extent(t.kind, t.stop);
  }

  extent(e: Extent, stop?: Stop): string {
    if (e === 'stop' && stop) return stop.kind === 'last' ? `to last ${stop.n === 1 ? 'st' : `${stop.n} sts`}` : `to next ${this.unit(stop.unit, 1)}`;
    return extentText(e);
  }

  stitchName(s: StitchSpec): string {
    switch (s.kind) {
      case 'basic':
        return s.post ? `${s.post}${this.n(s.type)}` : this.n(s.type);
      case 'inc':
        return s.base === 'sc' ? 'inc' : `${this.n(s.base)} inc`;
      case 'tog':
        if (s.alias && s.base === 'sc' && s.n === 2 && !s.post) return s.alias;
        return `${s.post ?? ''}${this.n(s.base)}${s.n}tog`;
      case 'cluster':
        if (s.alias === 'bobble' && s.base === 'dc' && s.n === 5) return 'bobble';
        if (s.alias === 'cl' && s.base === 'dc' && s.n === 3) return 'cl';
        return `${s.n}-${this.n(s.base)} cl`;
      case 'puff':
        return s.explicit || s.loops !== 3 ? `${s.loops}-loop puff` : 'puff';
      case 'popcorn':
        return s.explicit || s.legs !== 5 ? `${s.legs}-${this.n(s.base)} pc` : 'pc';
      case 'picot':
        return s.chains === 3 ? 'picot' : `ch-${s.chains} picot`;
      case 'shell':
        return s.explicit || s.n !== 5 || s.base !== 'dc' ? `${s.n}-${this.n(s.base)} shell` : 'shell';
      case 'v':
        return 'v-st';
      case 'rsc':
        // notation.md 3.14: `crab st` / `crab stitch` print as written; `reverse sc` / UK `reverse dc`
        if (s.alias === 'crab st' || s.alias === 'crab stitch') return s.alias;
        if (s.alias === 'reverse') return `reverse ${this.n('sc')}`;
        return this.n('rsc');
      case 'knot': {
        // knot stitch / Solomon's knot (notation.md 3.15)
        const w = s.alias === 'knot stitch' ? 'knot stitch' : s.alias === 'knot' ? 'knot' : s.alias ?? 'knot st';
        return s.length !== undefined ? `${w} (${s.length} mm)` : w;
      }
      case 'roll': {
        // roll / bullion stitch (notation.md 3.15)
        const w = s.alias === 'bullion' ? 'bullion st' : 'roll st';
        if (s.wraps === undefined) return w;
        return s.form === 'paren' ? `${w} (${s.wraps} wraps)` : `${s.wraps}-wrap ${w}`;
      }
      case 'clones':
        // Clones knot (notation.md 3.17)
        return s.wraps !== undefined ? `clones knot (${s.wraps} wraps)` : 'clones knot';
    }
  }

  /** ` of Rnd 11 of First half` */
  ofRound(r: Extract<RoundRef, { kind: 'of' }>): string {
    return ` of ${r.row ? 'Row' : 'Rnd'} ${r.n}${r.piece ? ` of ${r.piece.name}` : ''}`;
  }

  target(t: Target): string {
    const of = t.of ? (t.of.kind === 'it' ? ' of it' : ` of ${t.of.name}`) : '';
    // an earlier round (notation.md 3.13)
    const r = t.round;
    const ref = !r ? '' : r.kind === 'of' ? this.ofRound(r) : ` ${r.n} ${r.row ? 'row' : 'rnd'}${r.n === 1 ? '' : 's'} below`;
    const w = t.chain;
    const ch = w === undefined ? '' : `${w === 'each' ? 'each' : w === 'middle' ? 'middle' : ordinal(w)} ch of `;
    // "each st of Row 1 across": the extent after the round
    const p = t.place;
    // `working over next ch-7 sp` (notation.md 3.17)
    const prep = t.around ? 'working over' : t.prep;
    if (r && p.kind === 'each' && p.extent) {
      return `${prep} ${t.loop ? `${t.loop} of ` : ''}${t.post ? 'post of ' : ''}${t.other ? 'other side of ' : ''}${ch}${this.place({ ...p, extent: undefined })}${of}${ref} ${this.extent(p.extent, p.stop)}`;
    }
    const side = t.other ? 'other side of ' : '';
    return `${prep} ${t.loop ? `${t.loop} of ` : ''}${t.post ? 'post of ' : ''}${side}${ch}${this.place(t.place)}${of}${ref}`;
  }

  place(p: Place): string {
    switch (p.kind) {
      case 'ring':
        return p.just ? 'ring just made' : 'ring';
      case 'picotOf': {
        // "2nd picot of last ring", "last picot of 2nd last ch-9 sp" (N1)
        const which = p.fromEnd ? `${p.n !== 1 ? `${ordinal(p.n)} ` : ''}last` : p.n === 1 ? 'first' : ordinal(p.n);
        const r = p.ofRound;
        return `${which} ${this.unit(p.unit, 1)} of ${this.place(p.of)}${r ? ` of ${r.row ? 'Row' : 'Rnd'} ${r.n}` : ''}`;
      }
      case 'same':
        return `same ${this.unit(p.unit, 1)}${p.asJoin ? ' as join' : p.asFirstSlst ? ` as first ${this.terms === 'UK' ? 'ss' : 'sl st'}` : ''}`;
      case 'first':
        return `first ${this.unit(p.unit, 1)}`;
      case 'topOf':
        return p.what === 'tch' ? 'top of tch' : `top of beg ch${p.chains !== undefined ? `-${p.chains}` : ''}`;
      case 'next':
        // "3 sc in corner": the corner is always the next one
        if (p.unit.kind === 'corner' && (p.n ?? 1) === 1) return 'corner';
        // two pieces held back to back (notation.md 3.13)
        if (p.corresponding) return `corresponding ${this.unit(p.unit, 1)}`;
        return `next ${p.n !== undefined && p.n !== 1 ? `${p.n} ` : ''}${this.unit(p.unit, p.n ?? 1)}`;
      case 'each': {
        let s = 'each ';
        if (p.n !== undefined) s += `of next ${p.n} `;
        s += this.unit(p.unit, 1);
        if (p.extent) s += ` ${this.extent(p.extent, p.stop)}`;
        return s;
      }
      case 'fromHook':
        // `(skipped ch count as dc, sp)`: the chains skipped at the hook end (notation.md 3.14)
        return `${ordinal(p.ordinal)} ch from hook${p.skipped ? ` (${this.skippedNote(p.skipped)})` : ''}`;
      case 'nth':
        return `${ordinal(p.n)} ${this.unit(p.unit, 1)}`;
      case 'last':
        return `${p.top ? 'top of ' : ''}${p.back !== undefined && p.back !== 1 ? `${ordinal(p.back)} ` : ''}last ${this.unit(p.unit, 1)}`;
      case 'between':
        // "between next 2 sts" / "between 3rd and 4th sts" (notation.md 3.13; the prep is "between")
        if (p.form === 'same') return `same ${this.unit(p.unit, 1)} and next ${this.unit(p.unit, 1)}`;
        return p.form === 'next' && p.n === 1 ? `next 2 ${this.unit(p.unit, 2)}` : `${ordinal(p.n)} and ${ordinal(p.n + 1)} ${this.unit(p.unit, 2)}`;
    }
  }

  unit(u: Unit, n: number): string {
    const pl = n !== 1;
    switch (u.kind) {
      case 'st':
        return pl ? 'sts' : 'st';
      case 'any':
        return 'place';
      case 'stname':
        if (u.type === 'cl') return 'cl';
        if (u.type === 'popcorn') return 'pc';
        return this.n(u.type);
      case 'space': {
        const w = u.word === 'loop' ? (pl ? 'loops' : 'loop') : pl ? 'sps' : 'sp';
        return u.chains !== undefined ? `ch-${u.chains} ${w}` : w;
      }
      case 'ch':
        return pl ? 'chs' : 'ch';
      case 'rowEnd':
        return pl ? 'row ends' : 'row end';
      case 'corner':
        return pl ? 'corners' : 'corner';
      case 'innerCorner':
        return pl ? 'inner corners' : 'inner corner';
      case 'join':
        return pl ? 'joins' : 'join';
      case 'all':
        return pl ? 'sts and sps' : 'st and sp';
      case 'picot': {
        const w = pl ? 'picots' : 'picot';
        return u.chains !== undefined ? `ch-${u.chains} ${w}` : w;
      }
      case 'ring':
        return pl ? 'rings' : 'ring';
      case 'knot':
        return pl ? 'knots' : 'knot';
    }
  }

  count(c: CountAnn): string {
    return `(${c.parts.map((p) => this.countPart(p)).join(', ')})`;
  }

  countPart(p: CountPart): string {
    const u = p.unit;
    switch (u.kind) {
      case 'st':
        return p.text === '' ? `${p.n}` : `${p.n} sts`;
      case 'type':
        if (u.type === 'picot' && u.chains !== undefined) return `${p.n} ch-${u.chains} picot`;
        if (u.tog !== undefined) return `${p.n} ${this.n(u.type)}${u.tog}tog`;
        if (u.post !== undefined) return `${p.n} ${u.post}${this.n(u.type)}`;
        return `${p.n} ${u.type === 'popcorn' ? 'pc' : this.n(u.type)}`;
      case 'cl':
        return `${p.n} cl`;
      case 'spaces':
        return u.chains !== undefined ? `${p.n} ch-${u.chains} sps` : `${p.n} ch-sps`;
      case 'group':
        return `${p.n} ${u.group === 'shell' ? 'shells' : 'v-sts'}`;
      case 'tagged':
        return `${p.n} ${u.tag === 'knot' ? (p.n === 1 ? 'knot' : 'knots') : p.n === 1 ? 'roll st' : 'roll sts'}`;

      case 'unknown':
        return `${p.n} ${p.text}`;
    }
  }
}

function extentText(e: Extent): string {
  return e === 'end' ? 'to end' : e === 'corner' ? 'across to corner' : e;
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
}

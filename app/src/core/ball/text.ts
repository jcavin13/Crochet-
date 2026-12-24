/** The written pattern of a lace ball. */
import { countAnnotation, sectorEntries, stitchName } from '../generate/emit';
import type { Entry, Item, Op, Stitch } from '../generate/types';
import { copyIn, parse, print } from '../notation';
import { paramSetById } from '../params';
import { inkOf } from './ink';
import { apart, mirrorOf } from './model';
import { bandEvery, short } from './spiral';
import type { BallColor, BallDesign, BallPlan, BallRound, Ink } from './types';

const nth = (n: number) => ['', '', '2nd ', '3rd '][n] ?? `${n}th `;
const r1 = (x: number) => String(Math.round(x * 10) / 10);

const TURN: Readonly<Record<string, number>> = { sc: 1, hdc: 2, dc: 3, tr: 4, dtr: 5, trtr: 6 };
const nameOf = (s: Stitch) => stitchName(s, 'US');
const itemText = (x: Item) => (x.k === 'ch' ? `ch ${x.n}` : x.k === 'picot' ? (x.n === 3 ? 'picot' : `ch-${x.n} picot`) : x.k === 'st' ? (x.n === 1 ? nameOf(x.s) : `${x.n} ${nameOf(x.s)}`) : '');
const group = (xs: Item[], where: string) => (xs.length === 1 && xs[0].k === 'st' ? `${itemText(xs[0])} in ${where}` : `(${xs.map(itemText).join(', ')}) in ${where}`);
const sts = (n: number) => (n === 1 ? 'next st' : `next ${n} sts`);
/** Stitches passed on the way to a chain space go without saying. */
const plain = (ops: readonly Op[]) => ops.filter((o, k) => { if (o.k !== 'skipSt') return true; const n = ops.slice(k + 1).find((x) => x.k !== 'ch' && x.k !== 'skipSt'); return !(n?.k === 'into' && n.place.to === 'sp'); });

function opText(o: Op): string {
  switch (o.k) {
    case 'ch': return `ch ${o.n}`;
    case 'picot': return itemText(o);
    case 'skipSt': return `sk ${sts(o.n)}`;
    case 'skipSp': return (o.n ?? 1) > 1 ? `sk next ${o.n} ch-${o.len} sps` : `sk next ch-${o.len} sp`;
    case 'each': return `${nameOf(o.s)} in ${sts(o.count)}`;
    case 'tog': return `${o.s}${o.legs}tog`;
    case 'into': return group(o.items, o.place.to === 'sp' ? `next ch-${o.place.len} sp` : o.place.to === 'same' ? 'same sp' : o.place.to === 'ring' ? 'ring' : 'next st');
    default: throw new Error(`a ball has no "${o.k}"`);
  }
}

/** Ops one after another; a stitch pair in each of several stitches side by side is written once. `from`: the colour in hand, where a round has two. */
function opsText(ops: readonly Op[], from?: Ink): string[] {
  const out: string[] = []; let ink = from;
  for (let k = 0; k < ops.length; k++) {
    const o = ops[k], t = opText(o); let n = 1;
    if (inkOf(o) && inkOf(o) !== ink) { ink = inkOf(o); out.push(`change to ${ink}`); }
    while (o.k === 'into' && o.place.to === 'st' && o.items.length === 1 && ops[k + n] && opText(ops[k + n]) === t && inkOf(ops[k + n]) === inkOf(o)) n++;
    out.push(n > 1 ? `${itemText((o as { items: Item[] }).items[0])} in each of ${sts(n)}` : t);
    k += n - 1;
  }
  return out;
}

/** The same step three times or more, one after another, in brackets: `[sc in next ch-5 sp, ch 5] x3`. */
function stepsText(ops: readonly Op[], from?: Ink): string[] {
  const steps = opsText(ops, from).reduce<string[]>((out, t) => { if (/^ch \d+$/.test(t) && out.length && !/, ch \d+$|^change/.test(out[out.length - 1])) out[out.length - 1] += `, ${t}`; else out.push(t); return out; }, []), out: string[] = [];
  for (let k = 0; k < steps.length;) { let n = 1; while (steps[k + n] === steps[k]) n++; if (n > 2) out.push(`[${steps[k]}] x${n}`); else for (let q = 0; q < n; q++) out.push(steps[k]); k += n; }
  return out;
}
/** The shortest stretch that the repeat is made of. */
function unitOf(ops: Op[]): Op[] {
  const key = ops.map((o) => JSON.stringify(o));
  for (let n = 1; n <= ops.length / 2; n++) if (ops.length % n === 0 && key.every((x, i) => x === key[i % n])) return ops.slice(0, n);
  return ops;
}

/** The first stitch of a round and what is worked in the same place after it. `each`: that many more follow, one in a stitch. */
function opening(items: Item[], where: string): string[] {
  const [a, ...more] = items;
  if (a.k !== 'st') throw new Error('a round of a ball starts with a stitch');
  const rest: Item[] = a.n > 1 ? [{ ...a, n: a.n - 1 }, ...more] : more, s = a.s;
  const after = (xs: Item[]) => { const out: string[] = []; let run: Item[] = []; const flush = () => { if (run.length) out.push(group(run, where)); run = []; }; for (const x of xs) if (x.k === 'ch' && !xs.some((y) => y.k === 'picot')) { flush(); out.push(`ch ${x.n}`); } else run.push(x); flush(); return out; };
  if (s.t === 'cl') return [`ch ${TURN[s.base]} (counts as leg)`, `${nameOf({ ...s, legs: s.legs - 1 })} in ${where}`, ...after(rest)];
  if (s.t === 'puff' || s.t === 'pc') return [`ch ${s.t === 'puff' ? 2 : 3}`, `${nameOf(s)} in ${where}`, ...after(rest)];
  if (s.t === 'sc' || s.t === 'hdc') return [`ch ${TURN[s.t]}`, group(items, where)];
  return [`ch ${TURN[s.t]} (counts as ${s.t})`, ...after(rest)];
}

/** A round and its count, in notation 2: after a join the hook is on the first stitch of the round below. */
export function roundText(ops: Op[], order: number, below: Op[] | null): { text: string; counted: string; count: number } {
  const e = sectorEntries(ops), whole = order;
  // a repeat made of several alike is written as the shorter one, more often
  if (below) { const unit = unitOf(ops); order *= ops.length / unit.length; ops = unit; }
  // spaces passed one after another are passed in one go; stitches left after the last space are passed together with those before the next one
  ops = ops.reduce<Op[]>((out, o) => { const p = out[out.length - 1]; if (o.k === 'skipSp' && p?.k === 'skipSp' && p.len === o.len) out[out.length - 1] = { ...p, n: (p.n ?? 1) + (o.n ?? 1) }; else out.push(o); return out; }, []);
  const end = ops[ops.length - 1], head = ops[0];
  if (below && end.k === 'skipSt' && head.k === 'into' && head.place.to === 'sp') { const len = head.place.len; ops = [...ops.slice(0, -1), { ...end, n: end.n + sectorEntries(below).findIndex((x) => x.kind === 'sp' && x.len === len) }]; }
  const start = ops.findIndex((o) => o.k === 'into' || o.k === 'each' || o.k === 'tog'), o = ops[start], parts: string[] = [];
  const rest = [...ops.slice(start + 1)], before = below ? sectorEntries(below) : [];
  if (!below) {
    const it = (o as Extract<Op, { k: 'into' }>).items;
    // the ring takes all its stitches in one go
    if (ops.length === 1 && it.length === 1 && it[0].k === 'st') parts.push('mr', ...opening([{ ...it[0], n: it[0].n * order }], 'ring'));
    else parts.push('mr', ...opening(it, 'ring'), ...opsText(rest, inkOf(o)), `${rest.length ? `*${opsText([o, ...rest], inkOf(rest[rest.length - 1])).join(', ')}*` : group(it, 'ring')} x${order - 1}`);
  } else {
    // travel: slip stitches over what is left before the first place (the hook is on the first stitch), and into it when it is a space
    let k = 0, passed = 0;
    const slip = (n: number) => { if (n > 0) parts.push(`sl st in ${sts(n)}`); };
    let run = -1;
    const over = (stop: (x: Entry) => boolean) => { for (; k < before.length && !stop(before[k]); k++) { if (before[k].kind === 'st') run++; else { slip(run); run = 0; parts.push(`sl st in next ch-${(before[k] as { len: number }).len} sp`); } } };
    for (const x of ops.slice(0, start)) if (x.k === 'skipSp') { for (let q = 0; q < (x.n ?? 1); q++) { over((e) => e.kind === 'sp' && e.len === x.len); if (before[k]) { slip(run); run = 0; parts.push(`sl st in next ch-${x.len} sp`); k++; } } }
      else if (x.k === 'skipSt') for (let q = 0; q < x.n; q++) { over((e) => e.kind === 'st'); run++; k++; }
    if (o.k === 'into' && o.place.to === 'sp') {
      const len = o.place.len; over((e) => e.kind === 'sp' && e.len === len); slip(run);
      parts.push(`sl st in next ch-${len} sp`, ...opening(o.items, 'same sp'));
    } else {
      passed = ++run; slip(run);
      // (the chain stands for the first leg, but a stitch of one leg is no stitch taken together)
      if (o.k === 'tog') parts.push(...(o.legs === 2 ? [`ch ${TURN[o.s] - 1}`, `${o.s}2tog (in same st, in next st)`] : [`ch ${TURN[o.s]} (counts as leg)`, `${o.s}${o.legs - 1}tog`]));
      else if (o.k === 'each') { parts.push(...opening([{ k: 'st', s: o.s, n: 1 }], 'same st')); if (o.count > 1) rest.unshift({ ...o, count: o.count - 1 }); }
      else parts.push(...opening((o as Extract<Op, { k: 'into' }>).items, 'same st'));
    }
    parts.push(...stepsText(plain(rest), inkOf(o)), `*${stepsText(plain(ops), inkOf(ops[ops.length - 1])).join(', ')}* x${order - 1}`);
    // the stitches travelled over at the start: only the one of the join is still there, and a loop goes over it
    const worked = [...ops].reverse().find((x) => x.k === 'into' || x.k === 'each' || x.k === 'tog');
    // (stitches named one by one after the last loop: that one has to be named too)
    if (passed && (!(worked?.k === 'into' && worked.place.to === 'sp') || ops[ops.length - 1].k === 'skipSt')) parts.push('sk next st');
  }
  return { text: [...parts, 'join'].join(', '), counted: countAnnotation(e, whole, 'US', picots(ops) * (order / whole)), count: e.filter((x) => x.kind === 'st').length * whole };
}
/** A turn of a spiral and its count: a stitch, then the chains after it, all the way round. */
export function turnText(ops: Op[]): { text: string; counted: string; count: number } {
  const e = sectorEntries(ops), count = e.filter((x) => x.kind === 'st').length, steps: string[] = [];
  for (let k = 0; k < ops.length; k++) {
    const o = ops[k];
    if (o.k === 'into' && o.place.to === 'ring') return { text: `mr, ${group(o.items, 'ring')}`, counted: `(${count})`, count };
    const t = o.k === 'into' && o.place.to === 'sp' ? group(o.items, 'next loop') : opText(o), n = ops[k + 1];
    if (n?.k === 'ch') { steps.push(`${t}, ${opText(n)}`); k++; } else steps.push(t);
  }
  return { text: short(steps), counted: `(${count}${e.some((x) => x.kind === 'sp') ? ' sts' : ''})`, count };
}
const picots = (ops: Op[]) => ops.reduce((n, o) => n + (o.k === 'picot' ? 1 : o.k === 'into' ? o.items.filter((x) => x.k === 'picot').length : 0), 0);

/** The second half's last round: every loop is caught into the loop of the first half that lies against it. */
export function joining(text: string, len: number, round: number, pass: number): string {
  const a = Math.floor((len - 1) / 2), b = len - 1 - a, there = (n: number) => `corresponding ch-${len} sp${n === 1 ? '' : 's'} of Rnd ${round} of First half`;
  return (pass ? `sk ${pass === 1 ? '' : `${pass} `}${there(pass)}, ` : '') + text.replace(new RegExp(`\\bch ${len}\\b`, 'g'), `ch ${a}, sl st in ${there(1)}, ch ${b}`);
}

/**
 * Loops of the first half to pass before the first join, so that the two halves mirror each other: their blocks meet
 * block to block. The second half's loop at x lies against the first half's loop at the mirrored place.
 */
export function loopsToPass(p: Pick<BallPlan, 'rounds'>): number {
  const xs = p.rounds[p.rounds.length - 1].tier.spots.filter((x) => x.e.kind === 'sp').map((x) => x.x), twin = mirrorOf(p.rounds.map((r) => r.tier)) - xs[0];
  let j = 0; xs.forEach((x, k) => { if (apart(x, twin) < apart(xs[j], twin) - 1e-9) j = k; });
  return (xs.length - j) % xs.length;
}

/** Chains of the loops the halves are joined in: those of the last round. */
export const joinLength = (last: BallRound): number => Math.max(...last.tier.spots.map((x) => (x.e.kind === 'sp' ? x.e.len : 0)));

/** The same pattern under the design's name and in its colours: only the header lines that name them are touched, letter by letter. */
export function dressText(text: string, d: BallDesign): string {
  const inks: Readonly<Record<string, BallColor | undefined>> = { A: d.color, B: d.second };
  return text.replace(/^title: .*$/m, () => `title: ${d.title}`)
    .replace(/^colors: (.*)$/m, (_, line: string) => `colors: ${line.split('; ').map((x) => { const c = inks[x[0]]; return c ? `${x[0]} ${c.name} ${c.hex}` : x; }).join('; ')}`);
}

/** The colour a round is begun in, and the one it ends in. */
const begun = (r: BallRound): Ink => r.ink ?? r.ops.map(inkOf).find((x) => x) ?? 'A', ended = (r: BallRound): Ink => inkOf(r.ops[r.ops.length - 1]) ?? begun(r);
/** Whether a ball is worked in two colours, and whether both are in one round. */
const colours = (p: BallPlan): 0 | 1 | 2 => (p.rounds.some((r) => begun(r) !== ended(r)) ? 2 : p.rounds.some((r) => begun(r) === 'B') ? 1 : 0);
const COLOURS: Readonly<Record<1 | 2, string>> = {
  1: 'Two colours: (A) or (B) after the number of a round is the thread it is worked with, and so are the rounds after it up to the next letter. Close the join with the new thread; where the round begins with slip stitches you can join it where they end instead. Let the other one wait inside and take it up again when its turn comes, or cut it where it would run past more than three rounds.',
  2: 'Two colours in every round: both threads are in work all the time, and a letter after the number is the one the round begins with, where another was in hand. Draw the last loop before a change through with the new thread. Lay the thread that rests along the tops of the stitches below and work over it; behind the chains between two stripes it runs loose.',
};

export function ballText(p: BallPlan): string {
  const d = p.design, whole = d.construction !== 'halves', spiral = d.construction === 'spiral', lines: string[] = [], size = r1(p.finishedCm), two = colours(p);
  const head: [string, string][] = [
    ['title', d.title], ['terms', 'US'], ['notation', '2'], ['yarn', p.params.yarn_weight], ['hook', `${d.hookMm ?? p.params.hook_mm}mm`],
    ...(paramSetById(p.params.id) ? [['params', p.params.id] as [string, string]] : []),
    ['colors', `A ${d.color.name} ${d.color.hex}${two && d.second ? `; B ${d.second.name} ${d.second.hex}` : ''}`], ['source', 'generated (lace ball designer)'], ['license', 'CC0-1.0'],
    ['notes', `A stiffened lace ball, about ${size} cm across, for hanging up. ${spiral ? `Worked in one unbroken spiral from one end of the ball to the other, ${d.order} loops to a turn.` : `${d.order} repeats round. ${whole ? 'Worked in one piece from one end of the ball to the other.' : 'Two halves; the second is joined to the first in its last round.'}`} About ${Math.ceil(p.threadM)} m of thread (an estimate)${two && d.second && p.secondM ? `, ${Math.ceil(p.secondM)} m of it in colour B` : ''}. Stitch sizes are estimates too: what counts is that the balloon is blown up until the lace is taut. Not a toy.`],
  ];
  for (const [k, v] of head) lines.push(`${k}: ${v}`);
  const pass = whole ? 0 : loopsToPass(p), hint = two ? [`# ${COLOURS[two]}`] : [];
  /** The letter after the number: in the first round, and where the colour in hand is another. */
  const letter = (r: BallRound, k: number) => (!k || begun(r) !== ended(p.rounds[k - 1]) ? ` (${begun(r)})` : '');
  const rounds = (join: boolean) => p.rounds.map((r, k) => {
    const last = k === p.rounds.length - 1, t = join && last ? joining(r.text, joinLength(r), r.n, pass) : r.text;
    // a joined loop is two loops: the stitches are counted, the loops no longer
    const counted = join && last ? `(${r.count} ${r.counted.match(/^\(\d+ ([a-z]+)/)?.[1] ?? 'sts'})` : r.counted;
    return `Rnd ${r.n}${letter(r, k)}: ${t}${last ? ', fasten off' : ''}. ${counted}`;
  });
  if (spiral) {
    lines.push('', '# Work round and round without joining. The numbers only count the turns; keep a marker in the first stitch.',
      ...(d.idea === 'ribbon' ? [`# Groups of dc begin in Rnd ${firstGroup(p)}: 2 dc at first, later ${d.form === 1 ? 5 : 3}, and fewer again towards the end. They come again after every ${bandEvery(d.order)} loops. That does not fit into a turn of ${d.order}, so each turn they come one loop earlier, right beside the group below, and the band winds round the ball.`] : ['# The loops grow a little at a time, and never all at the marker: that is why no turn shows.']), ...rounds(false));
  } else if (whole) lines.push('', '# Right side facing you all the time; do not turn.', ...hint, ...rounds(false));
  else {
    lines.push('', '# Right side facing you all the time; do not turn.', ...hint, 'piece First half:', ...rounds(false), '',
      `# The second half is the same but for its last round, which joins it on. Hold the two halves with their wrong sides together, so that both right sides are outside. The first half is then met backwards: the first join goes into ${pass ? `the ${nth(pass)}last loop` : 'the first loop'} of its last round, the next one into the loop before that, and so on back round.${pass ? ' That way the two patterns meet.' : ''}`,
      'piece Second half:', ...rounds(true), '', 'make First half: First half.', 'make Second half: Second half.');
  }
  lines.push('');
  for (const c of finishing(p)) lines.push(`# ${c}`);
  return lines.join('\n') + '\n';
}

/** For the chart: a ball in halves as its first half alone (the second is the same but for the joins); any other ball as it is. */
export function chartText(p: BallPlan): string {
  if (p.design.construction !== 'halves') return p.text;
  const lines = p.text.split('\n'), a = lines.indexOf('piece First half:'), b = lines.indexOf('piece Second half:');
  return [...lines.slice(0, a), ...lines.slice(a + 1, b).filter((l) => !l.startsWith('#'))].join('\n').trimEnd() + '\n';
}

/** The turn of a spiral in which its band begins. */
const firstGroup = (p: BallPlan): number => p.rounds.findIndex((r, k) => k > 0 && r.ops.some((o) => o.k === 'into' && o.items.some((x) => x.k === 'st' && x.s.t === 'dc'))) + 1;

/** What to do with the lace when the last round is done. */
export interface Making { close: string; loop: string; /** the stiffening, step by step */ stiffen: string[] }
export function makingUp(p: Pick<BallPlan, 'design' | 'finishedCm' | 'balloon'>): Making {
  const size = r1(p.finishedCm), whole = p.design.construction !== 'halves';
  return {
    close: whole ? 'Cut the thread, draw it through the tops of the last round and pull them together. Weave the end in.' : 'Weave the ends in. Close the two rings in the middle with their starting ends.',
    loop: 'Hanging loop: join the thread to a stitch of Rnd 1, ch 40, sl st in the same stitch, fasten off.',
    stiffen: [
      'Wet the lace with fabric stiffener, or with starch boiled thick, and press out what drips.', 'Push an empty round balloon through one of the holes, with its neck outside.',
      `Blow it up slowly until the lace is taut all round, at about ${size} cm across${p.balloon?.toCm && p.balloon.toCm > p.finishedCm ? ` (not beyond ${r1(p.balloon.toCm)} cm)` : ''}, and tie it.`,
      'Pull the pattern straight, both ends of the ball in line, and hang the ball up to dry for a day.', 'When the lace is hard, loosen the balloon from it all round with a blunt needle or a finger, prick it beside the knot, let the air out slowly and draw it out through the hole.',
    ],
  };
}
/** The same as lines of the written pattern. */
export function finishing(p: BallPlan): string[] {
  const m = makingUp(p);
  return [m.close, m.loop, `Stiffening: ${m.stiffen.map((s, k) => `${k + 1}. ${s}`).join(' ')}`, BALLOON_WARNING];
}

export const BALLOON_WARNING = 'Balloons are dangerous for small children: a balloon that is not blown up, or a piece of a burst one, can choke a child under 8. Blow it up yourself, keep balloons away from children, and throw every piece away at once.';

/**
 * The written pattern in UK terms. The printer leaves notes (`#`) out, and here they carry the starching steps and the balloon
 * warning: they stay where they are, their stitch names changed too. (`rewrite` in core/notation does this for any text, but puts
 * an empty line between the two `make` lines; this keeps the lines of the pattern exactly as `planBall` wrote them.)
 */
export function inTerms(text: string, terms: 'US' | 'UK'): string {
  if (terms === 'US') return text;
  const plain = (l: string) => l.trim() !== '' && !l.startsWith('#'), lines = text.split('\n'), made = print(parse(text).ast, { terms }).split('\n').filter(plain);
  if (made.length !== lines.filter(plain).length) throw new Error('This pattern cannot be written in UK terms.');
  let k = 0;
  return lines.map((l) => (plain(l) ? made[k++] : copyIn(l, terms))).join('\n');
}

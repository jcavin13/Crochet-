/** The written pattern of a design on a form: its rounds, how the form is made, and how the lace is stiffened, taken off and used. */
import { paramSetById, type ParamSet } from '../params';
import { cardOf, formText, scaled, type FormSpec } from './shape';
import type { Edge, FormDesign, FormPiece, FormPlan, FormRound, Shape } from './types';
import { inkOf } from '../ball/ink';

const mm = (v: number) => String(Math.round(v)), cm = (v: number) => String(Math.round(v) / 10);
export const SHAPE_WORDS: Readonly<Record<Shape, string>> = { bell: 'bell', egg: 'egg', icicle: 'icicle', tree: 'tree', angel: 'angel', lantern: 'lantern cover' };

/** The rounds as lines: the letter after a round's number in the first round, and where the colour in hand is another; rounds that are word for word the same in one line. */
export function lettered(rs: readonly FormRound[]): string[] {
  const begun = (r: FormRound) => r.ink ?? r.ops.map(inkOf).find((x) => x) ?? 'A', ended = (r: FormRound) => (r.ops.length ? inkOf(r.ops[r.ops.length - 1]) : undefined) ?? begun(r);
  const letter = (k: number) => (!k || begun(rs[k]) !== ended(rs[k - 1]) ? ` (${begun(rs[k])})` : ''), out: string[] = [];
  for (let k = 0; k < rs.length; k++) {
    const r = rs[k]; let to = k;
    while (to + 2 < rs.length && !letter(k) && !letter(to + 1) && !rs[to + 1].before && !rs[to + 1].edge && rs[to + 1].text === r.text && rs[to + 1].counted === r.counted) to++;
    out.push(...(r.before ?? []).map((x) => `# ${x}`), `${to > k ? `Rnds ${r.n}-${rs[to].n}` : `Rnd ${r.n}`}${letter(k)}: ${r.text}${k === rs.length - 1 ? ', fasten off' : ''}. ${r.counted}`);
    k = to;
  }
  return out;
}
/** 0: one colour; 1: whole rounds take turns; 2: both in one round. */
const colours = (rs: readonly FormRound[]): 0 | 1 | 2 => (rs.some((r) => r.ops.some((o) => inkOf(o) === 'B')) ? 2 : rs.some((r) => r.ink === 'B') ? 1 : 0);
const COLOURS: Readonly<Record<1 | 2, string>> = {
  1: 'Two colours: the letter after the number of a round is the thread it is worked with, and so are the rounds after it up to the next letter. Close the join with the new thread. Let the other one wait inside, or cut it where it would run past more than three rounds. Slip stitches at the start of such a round may be left out: draw the new thread up where they lead to.',
  2: 'Two colours in every round: both threads are in work all the time, and a letter after the number is the one the round begins with, where another was in hand. Draw the last loop before a change through with the new thread. Lay the thread that rests along the tops of the stitches below and work over it.',
};

export function headOf(d: FormDesign, params: ParamSet): string[] {
  return [`title: ${d.title}`, 'terms: US', 'notation: 2', `yarn: ${params.yarn_weight}`, `hook: ${d.hookMm ?? params.hook_mm}mm`, ...(paramSetById(params.id) ? [`params: ${params.id}`] : []), `colors: A ${d.color.name} ${d.color.hex}${d.second ? `; B ${d.second.name} ${d.second.hex}` : ''}`];
}

/** A pattern in other colours, or under another name: its header lines change, no stitch. */
export function dressForm(text: string, d: FormDesign): string {
  const head = headOf(d, paramSetById(d.threadId)!), of = (k: string) => head.find((l) => l.startsWith(`${k}: `))!;
  return text.replace(/^title: .*$/m, () => of('title')).replace(/^colors: .*$/m, () => of('colors'));
}
/** The rounds of one piece as a pattern of its own, for its chart: without the flounces, which hang over the others. */
export function pieceText(p: FormPlan, k = 0): string {
  const x = p.pieces[k], n = x.rounds.findIndex((r) => r.flounce);
  return [...headOf(p.design, p.params), '', ...lettered(n < 0 ? x.rounds : x.rounds.slice(0, n))].join('\n') + '\n';
}

/** How the form is made, in the sizes that the lace came out at. */
export function makingForm(d: FormDesign, p: Pick<FormPlan, 'pieces'>): string[] {
  const f = fitted(p.pieces[0]), cut = cardOf(f, 10), z = d.size;
  // (a thing one buys is named in the size asked for: the thread takes up the few per cent between that and the lace)
  const near = 'The thread takes up a few per cent more or less.';
  const card = cut ? `Draw two arcs from one point on thin card, ${mm(cut.inner)} and ${mm(cut.outer)} mm from it, and cut out ${mm(cut.angle)} degrees of the ring between them and 10 mm more along one side for the glue. The cone is then 10 mm longer than the lace, to hold it by: draw a line round it 10 mm above its foot.` : '';
  switch (d.shape) {
    case 'tree': case 'icicle': return [`The form: a paper cone. ${card} Glue it into a cone ${cm(f.wide!)} cm wide at the line, with a small hole at the tip.${d.shape === 'icicle' ? ' A metal cream horn mould of about that size does as well.' : ''} Cover it with cling film.`];
    case 'bell': return [`The form: a ball in a paper cone. ${card} Glue it, and push a ball ${cm(z.ball!)} cm across up into it from below until it sits tight and rounds off the top. ${near} Cover it all with cling film and stand it on a board: below the line there is room for the edge to turn out.`];
    case 'angel': return [`The form: a paper cone for the skirt. ${card} Glue it and cover it with cling film. The head has a ball ${cm(z.ball!)} cm across in it, of cotton wool or wood, which stays there.`];
    case 'egg': return [`The form: a plastic or polystyrene egg ${cm(z.wide!)} cm across and ${cm(z.high!)} cm long, in cling film. ${near} Draw a line round it where it is widest.`];
    default: return [`The form: the jar itself, straight and ${cm(f.around!)} cm round, in cling film. Measure yours with a tape first: up to 3 % more or less is taken up by the thread.`];
  }
}
/** The form as large as the lace takes it. */
export const fitted = (p: FormPiece): FormSpec => scaled(p.spec, p.size);

/** What it is not for: in every pattern, on the page and on paper. */
export const NOT_A_TOY = 'A small ornament, with parts that can come off: not a toy, and not within reach of children under 3.';
export const LED_ONLY = 'Only for an LED light, inside the glass. Never over or beside a flame, a real tealight or a hot bulb: starched cotton burns fast.';
/** What the edge of a design is pinned out by. */
const EDGE: Readonly<Record<Edge, string>> = { plain: 'loop', loops: 'loop', scallops: 'scallop', points: 'point', fans: 'fan', picots: 'point', flounce: 'point' };

/** What to do when the last round is done, step by step. */
export function makingUp(d: FormDesign, p: Pick<FormPlan, 'pieces'>): { finish: string; steps: string[]; use: string[] } {
  const wet = 'Wet the lace with fabric stiffener, or with starch boiled thick, and press out what drips.', dry = 'Let it dry for a day.';
  const foot = p.pieces.map((x) => x.spec.to ?? x.rounds.length), past = p.pieces[0].rounds.some((r) => r.edge && r.n > foot[0]);
  const pins = (out: string) => `Draw it down until it lies taut all round, its rounds level, and pin Rnd ${foot[0]} to the line above the foot of the form.${past ? ` ${out}` : ''}`;
  const small = NOT_A_TOY;
  switch (d.shape) {
    case 'tree': return { finish: 'Weave the ends in.', steps: [wet, 'Stand the form on a board under cling film and slip the lace over it from above, its beginning on the tip.', pins(`Pull the edge out, a pin in every ${EDGE[d.edge]}.${d.edge === 'flounce' ? ' Tuck crumpled cling film under each flounce, so that it dries standing away from the form.' : ''}`), dry, 'Take the pins out, loosen the lace all round with a blunt needle and lift it off upwards. The cone comes out below.'], use: ['The tree stands by itself. To hang it up: join the thread to Rnd 1, ch 40, sl st in the same stitch, fasten off.', small] };
    case 'icicle': return { finish: 'Weave the ends in. For hanging: join the thread to the edge, ch 30, sl st in the edge a third of the way round, ch 15, sl st in the middle of the chain, ch 15, sl st in the edge another third on, fasten off.', steps: [wet, 'Slip the lace onto the form, its beginning on the tip.', `${pins('Leave the edge free.')} A rubber band does in place of the pins.`, 'Stand the form tip up in a glass or on a board. ' + dry, 'Loosen the lace with a blunt needle and draw the form out at the wide end.'], use: [small] };
    case 'bell': return { finish: 'Weave the ends in.', steps: [wet, 'Slip the lace over the form from above, its beginning on the top of the ball.', pins(`Pull the edge out and down to the board all round, a pin in every ${EDGE[d.edge]}, so that it turns out like the lip of a bell.`), dry, 'Take the pins out, loosen the lace with a blunt needle and lift it off upwards.'], use: ['For hanging: join the thread to Rnd 1, ch 40, sl st in the same stitch, fasten off. A bead on a thread, tied inside to the top, makes a clapper.', small] };
    case 'angel': return { finish: 'Weave the ends in.', steps: [wet, 'Slip the skirt over the form from above, up to the neck.', `${pins(`Pull the edge out, a pin in every ${EDGE[d.edge]}.`)} Pin the wings and the halo out flat beside it.`, dry, 'Take the pins out, loosen the skirt with a blunt needle and lift the angel off upwards. The cone comes out below; the ball stays in the head.', 'Sew the wings side by side to the back of the neck, their beginnings together, and the halo to the back of the head with two or three stitches.'], use: ['The angel stands by itself, or on the tip of a tree.', small] };
    case 'egg': return { finish: 'Weave the ends in. The two halves are not joined: closed for good round a hard egg, the lace could not come off again.', steps: [wet, 'Slip each half over its own end of the egg, one after the other or on two eggs, and pin its last loops along the line round the middle.', dry, 'Take the pins out, loosen the lace with a blunt needle and draw each half off over its own end.', 'Hold the halves edge to edge and thread a narrow ribbon to and fro through the loops of both; tie it in a bow. Untied, the egg opens for something small to go in.'], use: [small] };
    default: return { finish: 'Weave the ends in.', steps: [wet, 'Slip the lace over the jar, its first round at the top, and pull its rounds level.', ...(past ? [`Pull the edge out over the board round the foot of the jar, a pin in every ${EDGE[d.edge]}.`] : []), dry, 'Take the pins out, loosen the lace with a blunt needle and draw it off over the top.'], use: [LED_ONLY, 'Leave the jar in it: the glass keeps lace and light apart.'] };
  }
}

const SIZE: Readonly<Record<Shape, (d: FormDesign, f: FormSpec, p: FormPiece) => string>> = {
  tree: (_d, f) => `${cm(f.high!)} cm high on a cone ${cm(f.wide!)} cm wide at its foot`, bell: (_d, f) => `${cm(f.high!)} cm high and ${cm(f.wide!)} cm wide without its edge`, angel: (_d, f) => `${cm(f.high!)} cm high, the skirt ${cm(f.wide!)} cm wide at its foot`,
  icicle: (_d, f) => `${cm(f.high!)} cm long and ${cm(f.wide!)} cm wide at the top`, egg: (d, f, p) => `${cm(d.size.high! * p.size)} cm long and ${cm(f.wide!)} cm across`, lantern: (_d, f, p) => `for a straight jar ${cm(f.around!)} cm round; it covers about ${cm(p.tall!)} cm of its height`,
};
export const sizeWords = (p: Pick<FormPlan, 'design' | 'pieces'>): string => SIZE[p.design.shape](p.design, fitted(p.pieces[0]), p.pieces[0]);

const WAY: Readonly<Record<Shape, string>> = {
  tree: 'Worked in one piece from the tip down.', bell: 'Worked in one piece from the top down.', icicle: 'Worked in one piece from the tip up.', angel: 'Head and skirt are one piece, worked from the top down; two wings and a halo are sewn on.',
  egg: 'Two halves, a blunt one and a pointed one, each worked from its end to the middle and tied together with a ribbon.', lantern: 'A sleeve, open above and below, worked from the top edge down.',
};

export function formPatternText(p: FormPlan, extra: string[] = []): string {
  const d = p.design, lines = headOf(d, p.params), all = p.pieces.flatMap((x) => x.rounds), two = colours(all), many = p.pieces.length > 1 || extra.length > 0;
  const forms = p.pieces.map((x) => ({ ...rounded(fitted(x)), ...(many ? { piece: x.name } : {}) }));
  lines.push(`form: ${[formText(forms), ...(d.shape === 'angel' ? ['Left wing: flat', 'Right wing: flat', 'Halo: flat'] : [])].join('; ')}`, 'source: generated (stiffened lace designer)', 'license: CC0-1.0');
  lines.push(`notes: A stiffened lace ${SHAPE_WORDS[d.shape]}, ${sizeWords(p)}. ${WAY[d.shape]} ${d.order} repeats round. About ${Math.ceil(p.threadM)} m of thread (an estimate)${d.second && p.secondM ? `, ${Math.ceil(p.secondM)} m of it in colour B` : ''}. Stitch sizes are estimates too: what counts is that the lace lies taut on its form.${d.shape === 'lantern' ? ' For LED lights only, never over a flame.' : ' Not a toy.'}`);
  lines.push('', '# Right side facing you all the time; do not turn.', ...(two ? [`# ${COLOURS[two]}`] : []));
  for (const x of p.pieces) {
    if (many) lines.push(...(x === p.pieces[0] ? [] : ['']), `piece ${x.name}:`);
    lines.push(...lettered(x.rounds));
  }
  lines.push(...extra);
  if (p.pieces.length > 1) lines.push('', ...p.pieces.map((x) => `make ${x.name}: ${x.name}.`));
  const m = makingUp(d, p);
  lines.push('');
  for (const c of [m.finish, ...makingForm(d, p), `Stiffening: ${m.steps.map((s, k) => `${k + 1}. ${s}`).join(' ')}`, ...m.use]) lines.push(`# ${c}`);
  return lines.join('\n') + '\n';
}
const rounded = (f: FormSpec): FormSpec => ({ ...f, ...Object.fromEntries((['wide', 'high', 'around', 'tip', 'ball'] as const).flatMap((q) => (f[q] === undefined ? [] : [[q, Math.round(f[q]! * 10) / 10]]))) });

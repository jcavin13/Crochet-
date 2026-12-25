// Wording of the 3D page's verdicts (kept apart from the page so it can be tested in node).
import { plainFlatness, type RoundClass } from '@/core/flatness';
import type { Graph } from '@/core/graph';
import { simConfig } from '@/core/params';
import { blockingConfig, type FlatBlockSummary } from '@/core/sim';

/**
 * Why the two models disagree. Review R1/R2: the sim is not the arbiter. The two models have
 * different sensitivity (the sim reacts to mismatches of a few percent, the count rule tolerates
 * ±tol), and the sim has no stuffing, collision or gravity, so its shape is a tendency, not a
 * verdict. Never tell the user to trust one over the other.
 */
export const SENSITIVITY_NOTE =
  `The two models have different sensitivity: the simulation already reacts to a mismatch of a few percent, while the stitch-count check allows ±${Math.round(simConfig.flatness.tol * 100)} %, and the simulation has no stuffing, no gravity and no self-collision. Read the 3D shape as a tendency, not a verdict.`;

export function explainDisagreement(sim: 'flat' | 'cup' | 'ruffle', analytic: RoundClass): string | null {
  if (analytic === 'n/a') return 'The stitch-count check does not apply here (rows, or a round with nothing to measure); the simulation is the only check, and it shows a tendency, not a verdict.';
  if (sim === analytic) return null;
  if (analytic === 'cup' && sim === 'ruffle') {
    return `The stitch-count check sees too few stitches; in the simulation the short edge can first pull the piece out of plane so the edge waves before a cup forms. ${SENSITIVITY_NOTE}`;
  }
  if (analytic === 'ruffle' && sim === 'cup') {
    return `The stitch-count check sees too many stitches. The simulation's shape measure calls a strongly ruffled piece that is deeper than it is wavy a cup, so look at the edge in the 3D view. ${SENSITIVITY_NOTE}`;
  }
  if (analytic === 'flat') {
    return `Each round is within the stitch-count check's flat band, but the simulation adds stitch heights and lean, and lets small mismatches add up over rounds, enough to make the piece ${sim === 'cup' ? 'cup' : 'wave'} a little. ${SENSITIVITY_NOTE} Blocking usually removes a gentle ${sim === 'cup' ? 'cup' : 'ruffle'}.`;
  }
  if (sim === 'flat') {
    return `The stitch-count check flags this round, but in the simulation the neighbouring rounds absorb the difference (or the piece is still small), so its depth and edge wave both stay under ${Math.round(simConfig.tau_flat * 100)} % of its size, which the simulation counts as flat. ${SENSITIVITY_NOTE}`;
  }
  return `The stitch-count check looks at one round at a time, the simulation at the whole piece. ${SENSITIVITY_NOTE}`;
}

/** The shape is closed or closing (an amigurumi-style 3D form): it relaxes like an empty bag without stuffing. */
export function closedShapeNote(rounds: { closing?: boolean; class: RoundClass }[], upto: number): string | null {
  const shown = rounds.slice(0, upto + 1);
  if (!shown.some((r) => r.closing)) return null;
  return 'This is a closed 3D form. The simulation has no stuffing, so the piece relaxes like an empty bag (flattened or bell-shaped), not into the stuffed shape. Choose Stuffed for an estimate of that.';
}


/** What the Stuffed view is called: a hat is worn, not stuffed. */
export const stuffedWord = (k: PieceKind): string => (k.hat ? 'Filled out' : 'Stuffed');

/** The words for a region's verdict ("waves", "puckers", "cups", "ruffles", "curls"). */
const REGION_VERB: Record<string, string> = { waves: 'waves', puckers: 'puckers', cup: 'cups', ruffle: 'ruffles', curling: 'curls' };

/**
 * One line for the per-region report of a piece with rows, a border or a polygon (core/sim
 * regionShape): "Lies flat: body, 4 sides and 4 corners." or "Left side waves · Top left corner
 * cups; the rest lies flat."
 */
export function regionsSentence(rep: { overall: string; body: { class: string }; sides: { label: string; class: string }[]; corners: { label: string; class: string }[] }): string {
  const parts = rep.sides.length || rep.corners.length;
  if (rep.overall === 'flat') {
    return parts ? `Lies flat: body, ${rep.sides.length} sides and ${rep.corners.length} corners.` : 'The rows lie flat.';
  }
  const bad: string[] = [];
  if (rep.body.class !== 'flat') bad.push(`the body ${REGION_VERB[rep.body.class] ?? rep.body.class}`);
  for (const s of rep.sides) if (s.class !== 'flat') bad.push(`${s.label} ${REGION_VERB[s.class] ?? s.class}`);
  for (const c of rep.corners) if (c.class !== 'flat') bad.push(`${c.label} corner ${REGION_VERB[c.class] ?? c.class}`);
  const s = bad.join(' · ');
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}; the rest lies flat.`;
}


/** The three things the 3D view can show. */
export type SimMode = 'blocked' | 'table' | 'free' | 'stuffed' | 'ball' | 'form';

/**
 * Is the piece meant to lie flat (so the viewer opens Blocked)? Not when any round closes the shape
 * (amigurumi, spheres); yes for lace (chain spaces), thread, multi-piece projects, pieces worked in
 * rows, and anything the count rule calls flat in its last round.
 */
export function flatIntended(graph: Graph, flat: { rounds: { closing?: boolean }[]; final: RoundClass }, paramsId?: string): boolean {
  // pieces sewn together into one object
  if (graph.sewing || flat.rounds.some((r) => r.closing)) return false;
  return graph.spaces.some((s) => s.kind === 'chsp') || !!paramsId?.startsWith('thread') || !!graph.pieces?.length
    || graph.rounds.some((r) => r.kind === 'row') || flat.final === 'flat';
}

/** What each mode shows, in one plain sentence. */
export const MODE_TEXT: Record<SimMode, string> = {
  blocked: 'Blocked: pinned flat at its points, as you would on a blocking board — starts from a flat layout of its stitches, not from a loose, unblocked piece.',
  table: 'On a table: laid out flat and let go under a light weight — loose loops relax, cups and ruffles lift.',
  free: 'Free: grown round by round and let go in space, with nothing to hold it — a tendency, not a verdict; lace crumples here because thread has almost no stiffness.',
  ball: 'On a ball: the finished lace on the balloon that fits it, as it is stiffened. Earlier rounds are shown as they lie on it.',
  form: 'On a form: the finished lace on the cone, bell, egg or jar that it is stiffened on, in the size that fits it. Earlier rounds are shown as they lie on it.',
  stuffed: 'Stuffed: the finished piece filled until its stitches are stretched a little (light) or more (firm). Earlier rounds are shown as they sit in it.',
};

/**
 * (A4, A6, 2026-12-10) What kind of piece the view shows, for its wording only (no physics):
 * `rows` — worked in rows (`border`: rows with border rounds round them); `closed` — a 3D form (a
 * round closes the shape: amigurumi, spheres); `lace` — chain spaces (open work); `thread` — worked
 * in crochet cotton, where the free state's crumpling is the thread's lack of stiffness (a moss-stitch
 * throw in worsted has chain spaces but is not thread).
 */
export interface PieceKind { rows: boolean; border: boolean; closed: boolean; lace: boolean; thread?: boolean; /** its pieces are sewn together into one object */ sewn?: boolean; /** a hat of the designer (hat.tsx) */ hat?: boolean }

export function pieceKind(graph: Graph, flat: { rounds: { closing?: boolean }[] } | null, paramsId?: string): PieceKind {
  const kinds = graph.rounds.map((r) => r.kind);
  const nRows = kinds.filter((k) => k === 'row').length;
  return {
    rows: nRows > 0 && nRows * 2 >= kinds.length,
    border: nRows > 0 && nRows < kinds.length,
    closed: !!graph.sewing || !!flat?.rounds.some((r) => r.closing),
    lace: graph.spaces.some((s) => s.kind === 'chsp') || !!paramsId?.startsWith('thread'),
    thread: !!paramsId?.startsWith('thread'),
    ...(graph.sewing ? { sewn: true } : {}),
  };
}

/** Under the picture of a hollow piece "On a table" (decision 128): how much a real one slumps has not been measured. */
export const STANDING_NOTE = "Free shape, set on a table. The app doesn't know yet how much it would slump.";
const STANDING_TEXT = 'On a table: a hollow piece, drawn in the shape it has in Free and set down on the table — solved empty and with no weight on it.';

/** The mode's sentence, in the piece's own words (rows or rounds; the lace note only for lace). `hollow`: "On a table" shows it standing. */
/**
 * Whether the finished picture is turned in its plane so that the rows run across: flat work in rows. Not a piece that is filled out:
 * it stands on its own axis, and a hat with two long earflaps has more rows than rounds.
 */
export const turnedByRows = (k: PieceKind, filled: boolean) => k.rows && !filled;

const SEWN_TEXT = 'Stuffed: every part filled and sewn on where the pattern says. Move the slider to see it put together, part by part.';
const HAT_TEXT = 'Filled out: the hat the right way up, filled evenly from inside until its stitches are stretched a little. Move the slider to see it grow from the crown.';
export function modeText(mode: SimMode, k: PieceKind, hollow = false): string {
  if (mode === 'blocked') {
    return k.closed
      ? 'Blocked: pinned out flat, as you would on a blocking board — a 3D form is not meant to lie flat, so read this as how its pieces open out, not as a verdict.'
      : k.rows
        ? 'Blocked: pinned flat round its edge, as you would on a blocking board — starts from a flat layout of its stitches, not from a loose, unblocked piece.'
        : MODE_TEXT.blocked;
  }
  if (mode === 'table') return hollow ? STANDING_TEXT : MODE_TEXT.table;
  if (mode === 'stuffed' && k.sewn) return SEWN_TEXT;
  if (mode === 'stuffed' && k.hat) return HAT_TEXT;
  if (mode === 'stuffed' || mode === 'ball' || mode === 'form') return MODE_TEXT[mode];
  const grown = k.rows ? (k.border ? 'grown row by row, then its border' : 'grown row by row') : 'grown round by round';
  const why = k.closed
    ? 'it has no stuffing, so a closed form relaxes like an empty bag'
    : k.thread ? 'lace crumples here because thread has almost no stiffness'
      : k.lace ? 'open work may crumple here' : 'a flat piece may crumple a little here';
  return `Free: ${grown} and let go in space, with nothing to hold it — a tendency, not a verdict; ${why}.`;
}

/** The choice in a few words, always in view under it; the whole story (`modeText`) is below the picture. */
export const MODE_SHORT: Readonly<Record<SimMode, string>> = {
  blocked: 'Blocked: wetted, pinned out flat and dried.', table: 'On a table: as it comes off the hook, laid down.', free: 'Free: let go in the air, with nothing to hold it.',
  stuffed: 'Stuffed: filled, as a toy.', ball: 'On a ball: stiffened over a balloon.', form: 'On a form: stiffened over a cone, an egg or a jar.',
};
/** The same for this piece: a hat is not a toy. */
export const modeShort = (mode: SimMode, k: PieceKind): string => (mode === 'stuffed' && k.hat ? 'Filled out: as when it is worn.' : MODE_SHORT[mode]);

/** Where the blocked piece is pinned, in the piece's words ("8 pins round the edge" for rows). */
export function pinsSentence(f: Pick<FlatBlockSummary, 'pins' | 'repeats' | 'valleys' | 'symmetric' | 'wire'>, k: PieceKind): string {
  // a shawl (physics.md 7.9)
  if (f.wire) return `${f.pins.length - f.wire} pins along the lower edge, the wings alike, and a wire through the ${f.wire} row ends of the long edge.`;
  const sym = f.symmetric ? ', placed symmetrically' : '';
  if (k.rows) return `${f.pins.length} pins round the edge${sym}.`;
  const where = f.repeats
    ? ` at the ${f.repeats} points${f.valleys ? ' and the valleys between them' : ''}${f.pins.length > f.repeats * (f.valleys ? 2 : 1) ? ' and along the sides' : ''}`
    : ' evenly round the edge';
  return `${f.pins.length} pins${where}${sym}.`;
}

/** "rows" or "rounds" for the legend and the strain list. */
export const unitWord = (k: PieceKind) => (k.rows ? 'rows' : 'rounds');

/** Words for the blocking verdict badge. */
export const VERDICT_WORD: Record<'blocks flat' | 'firm pinning' | 'will not block flat' | 'not judged', string> = {
  'blocks flat': 'should block flat', 'firm pinning': 'should block flat with firm pinning', 'will not block flat': 'may not block flat', 'not judged': 'not judged',
};

/**
 * (A1, 2026-12-10) Above this many stitches (graph nodes) the 3D view does not start the simulation
 * on its own: it says how big the piece is and offers "Run anyway". Chosen from timings measured in
 * node on a desktop CPU (2026-12-10, A1), each piece in the mode the view opens it in. Budget: one
 * minute on a phone, taken as 4 × a desktop CPU (Chrome's mid-tier mobile CPU throttling), so 15 s
 * on the desktop. The blanket presets and sizes measured: up to 9,039 stitches all finished inside it
 * (moss rows 9,039: 11 s; hexagon 8,630: 11.4 s); the next size up that overran was the giant granny
 * square, 11,656 stitches, 143 s (the mandala blanket, 14,556: 218 s; moss rows 17,221: 25 s; the
 * default throw, 49,349: 99 s). 10,000 is the round number in that gap. Held back above it but
 * measured inside the budget: circle-to-square 12,594 and 15,830 (11–13 s) and edge-fit 15,772
 * (12.7 s): one tap. Every built-in doily and corpus piece is below it (the largest, 8,078); lace
 * costs more per stitch (Priscilla plate doily, 5,768: 40 s), so such pieces still run on their
 * own, with progress, off the main thread.
 */
export const SIM_AUTO_MAX_NODES = 10_000;

/** The notice in place of the 3D stage for a piece held back (SIM_AUTO_MAX_NODES). */
export function largePieceText(stitches: number, blocked: boolean): string {
  return `This piece has ${stitches.toLocaleString('en')} stitches; the ${blocked ? 'blocked' : '3D'} simulation would take a long time (minutes on a computer, longer on a phone), so it has not been started.`;
}

/** Why a blocked verdict cannot be relied on (verdictReliability). */
export type Unreliable = 'floor' | 'ceiling' | 'unjudged';

/** The words shown in place of the verdict when it cannot be relied on. */
export const CANT_JUDGE = 'can’t judge this piece';

type ReliabilityInput = Pick<FlatBlockSummary, 'verdict' | 's' | 'shownS' | 'natural' | 'naturalBound' | 'notJudged' | 'rounds'> & { byLength?: true };

/**
 * (A2, 2026-12-10) Can the blocked verdict be relied on? Display only: the solver's verdict, its
 * message and the lab are unchanged. It cannot when one of these holds (each read from what the
 * solver reports; t2 from spec/sim_config.json, no other threshold):
 *
 * - **floor**: the verdict says the piece blocks ("blocks flat" or "firm pinning") and the shown state
 *   is the smallest pin-out size tried, where the pins were already taut (`naturalBound` "min" and
 *   s = natural). The natural size then lies below the range, so the stretch from it is known only
 *   from below, and a verdict that it is small enough is not supported.
 * - **ceiling**: the verdict says it will not block because a round stays too full at the largest
 *   size tried (s null: shown at s_max), and that size is no more than t2 beyond the natural size
 *   (shownS / natural − 1 ≤ t2). The stretch it needs is then known only to exceed a value inside the
 *   firm-pinning range, so "will not" is not supported. (Beyond t2 it is: any size that takes the
 *   fullness out lies further out still.)
 * - **unjudged**: the verdict says the piece blocks and no round is fully judged: every round with
 *   stitches is not judged or only partly judged (`notJudged`: worked into a ring, loop length, taut
 *   chains, …). The verdict would rest on partial readings only. (The solver's own "not judged" is
 *   the limit case: no round judged at all.) Not for a shawl (`byLength`).
 */
export function verdictReliability(f: ReliabilityInput, t2 = blockingConfig(simConfig).t2): { why: Unreliable; note: string } | null {
  const positive = f.verdict === 'blocks flat' || f.verdict === 'firm pinning';
  const p = (x: number) => `${Math.round(x * 100)} %`;
  if (positive && f.naturalBound === 'min' && f.s !== null && Math.abs(f.s - f.natural) < 1e-9) {
    return { why: 'floor', note: `The pins already pull at the smallest size the solver tries (${p(f.s)} of the chart size), so this piece’s natural size is not known, nor how much it would have to stretch to lie flat.` };
  }
  if (f.verdict === 'will not block flat' && f.s === null && f.shownS / f.natural - 1 <= t2 + 1e-12) {
    return { why: 'ceiling', note: `A round is still too full at the largest size the solver tries (${p(f.shownS)} of the chart size, ${p(f.shownS / f.natural - 1)} beyond its natural size), so it cannot tell whether firm pinning would take the fullness out.` };
  }
  // (a shawl's rows are judged by their length too, physics.md 7.9)
  if (positive && !f.byLength) {
    const partly = new Set((f.notJudged ?? []).map((x) => x.round));
    if (!f.rounds.some((r) => r.judged && !partly.has(r.round))) {
      return { why: 'unjudged', note: 'No round of this piece can be fully judged blocked (see “Not judged” below), so the verdict would rest on partial readings only.' };
    }
  }
  return null;
}

/**
 * (S5, 2026-12-10) The Shape card in a crocheter's words. The measures A (depth) and W (edge wave)
 * are fractions of the piece's size (its radius of gyration, Rg); they are shown as percentages,
 * and the raw numbers stay in the tooltip. Display only.
 */
export function shapeMeasures(m: { A: number; W: number }): { text: string; title: string } {
  const p = (x: number) => `${Math.round(x * 100)} %`;
  return {
    text: `depth ${p(m.A)} · edge wave ${p(m.W)} of its size`,
    title: `Simulated shape measures: A (depth) ${m.A.toFixed(2)}, W (edge wave) ${m.W.toFixed(2)}, each relative to the piece’s size (radius of gyration). Both under ${simConfig.tau_flat} counts as flat.`,
  };
}

/** The simulated piece's size: "about 6.2 cm across"; the radius of gyration and edge radius in the tooltip. */
export function sizeWords(m: { Rg: number; outer_radius: number }): { text: string; title: string } {
  return {
    text: `about ${((2 * m.outer_radius) / 10).toFixed(1)} cm across (simulated)`,
    title: `Rg (radius of gyration) ${(m.Rg / 10).toFixed(1)} cm · edge radius ${(m.outer_radius / 10).toFixed(1)} cm`,
  };
}

/** The badge for a solve that is only approximate: the solver stopped at its cap, or a large piece's quicker solve. */
export const APPROX_UNSETTLED = 'rough — did not fully settle';
export const APPROX_FAST = 'rough — large piece, quicker solve';
export const APPROX_FAST_TITLE = 'This large piece was solved to a looser tolerance (a fast solve), so the shape and its measures are approximate.';

/** (S6) The Shape card's row for the simulated shape, by mode. Blocked solves only the pinned piece. */
export const shapeRowLabel = (mode: SimMode, hollow = false) => (mode === 'table' && hollow ? 'Free shape' : mode === 'table' ? 'On a table' : mode === 'free' ? 'Free, in space' : 'Unpinned shape');
/** …and what that row says in Blocked, where it has nothing to show. */
export const BLOCKED_SHAPE_NOTE = 'not solved while pinned; choose Free or On a table to see it';

/** The stitch-count check's name on the Shape card, by the rule that judged the round (core/flatness). */
export function checkName(shape: string | undefined): string {
  return shape === 'polygon' ? 'Stitch count (corners)' : shape === 'border' ? 'Edge fit' : shape === 'rows' ? 'Rows' : 'Stitch count';
}

/** "The stitch-count check points the same way." in the words of the check that judged the round. */
export function checkAgrees(shape: string | undefined, approximate: boolean): string {
  const who = shape === 'polygon' ? 'The corner stitch count' : shape === 'border' ? 'The edge-fit check' : shape === 'rows' ? 'The rows check' : 'The stitch-count check';
  return approximate ? `${who} points the same way, but this state is approximate.` : `${who} points the same way.`;
}

/**
 * The solver's message as shown beside the verdict. Under "can't judge this piece" the parts that
 * state a verdict ("Blocks flat.", "Rnd 7 stretches 13 %") are left out: what remains is which rounds
 * could not be judged and what the stitch-count rule reads. The solver's message itself is unchanged.
 */
export function blockedMessage(f: ReliabilityInput & Pick<FlatBlockSummary, 'message'>): string {
  if (!verdictReliability(f)) return plainFlatness(f.message);
  const count = f.message.indexOf('The stitch-count rule reads ');
  const from = f.message.indexOf('Not judged: ');
  const parts: string[] = [];
  if (from >= 0) parts.push(f.message.slice(from, count > from ? count : undefined).trim());
  if (count >= 0) parts.push(`${f.message.slice(count).split(/; the simulation /)[0]}.`);
  return plainFlatness(parts.join(' '));
}

/** The pin-out readout (physics.md §7.3): size relative to the chart's reference layout and where the pins come taut. */
export function pinnedOut(s: number, natural: number, bound: 'min' | 'ref' | null): string {
  const p = (x: number) => `${Math.round(x * 100)} %`;
  if (bound === 'ref') return `pinned out to ${p(s)} of the chart size; the pins never pull`;
  if (Math.abs(s - natural) < 1e-9) {
    return bound === 'min'
      ? `pinned out to ${p(s)} of the chart size, the smallest tried; it comes taut smaller still`
      : `pinned out to ${p(s)} of the chart size, where the pins come taut`;
  }
  return `pinned out to ${p(s)} of the chart size; taut at ${bound === 'min' ? '≤ ' : ''}${p(natural)}`;
}

/** "2 of 3 joins flat", and the joins held at one point apart: their length is not tested. */
export function joinCount(joins: { verdict: string; onePoint?: boolean }[]): string {
  const one = joins.filter((j) => j.onePoint && j.verdict === 'flat').length, n = joins.length - one;
  const tested = n ? `${joins.filter((j) => j.verdict === 'flat').length - one} of ${n} joins flat` : '';
  const held = one ? `${one} ${one === 1 ? 'join' : 'joins'} at one point, length not tested` : '';
  return [tested, held].filter(Boolean).join(' · ') || '0 of 0 joins flat';
}

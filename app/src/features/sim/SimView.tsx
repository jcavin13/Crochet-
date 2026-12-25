/**
 * 3D view of the spring simulation of a pattern. Other features embed the 3D view only through
 * this component and these props (designer, counter, amigurumi).
 *
 * The sim runs in a Web Worker (main-thread fallback), grows the piece round by round and keeps
 * per-round snapshots. Rendering: three.js (lazy chunk) in one of two looks (look.ts): the stitches
 * drawn as yarn, or the stitch map (instanced posts, course yarn and stitch tops, which carries the
 * round / strain / flatness colouring); a 2D projected SVG of the map when WebGL is unavailable.
 */
import { Component, Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Graph, Pattern } from '@/core/graph';
import { analyzeFlatness, type RoundClass } from '@/core/flatness';
import { paramsFor, simConfig, type ParamSet } from '@/core/params';
import { ballOf, closedParts, outlinePins, projectPins, formParts, type BallReport, type BlockPin, type BlockSummary, type FormReport, type Network, type PinMode, type ProjectReport, type RegionReport, type SimPhase, type StuffReport } from '@/core/sim';
import { useSettings } from '@/store';
import { SegmentedControl, ShapeBadge, Slider, buttonClass } from '@/ui';
import type { MetricSummary, SimFrame } from './protocol';
import { stuffedWord,
  blockedMessage, APPROX_FAST, APPROX_FAST_TITLE, APPROX_UNSETTLED, CANT_JUDGE, flatIntended, largePieceText, modeText, STANDING_NOTE, pieceKind, regionsSentence, shapeMeasures, SIM_AUTO_MAX_NODES, turnedByRows, VERDICT_WORD,
  type SimMode as ViewMode,
} from './explain';
import { chartStepLabel } from '@/features/chart/stepLabel';
import { reliabilityOf, SEWN_NOTE } from './BlockVerdict';
import type { Inside } from './Filling';
import { HAT_FILLED, HAT_LABEL, hatView } from './hat';
import { formLabel, formColor, formNotes, formOptions, formSize, FormToggle, NotOnAForm } from './onForm';
import { BALL_LABEL, BALLOON, ballNotes, ballOptions, BalloonToggle, balloonSize, NotABall } from './onBall';
import { SvgView } from './SvgView';
import { buildTopology, coveredRounds, tierOffset, hexRgb, readPalette, rotationToY, strainScale, uprightRows, type ColorBy, type ColorInputs, type Palette } from './topology';
import { colorOf, hasColors } from '@/core/graph';
import { roundProgressLabel } from '@/core/project';
import { useSimulation, type SimMode } from './useSimulation';
import { FirmnessControl, NotStuffable, STUFF0, STUFFED_LABEL, stuffedNotes, stuffedSize, stuffOptions, type StuffChoice } from './stuffed';
import { LOOK_OPTIONS, useLook, type Look } from './look';
import { GrowButton } from '@/features/film/GrowButton';
import './sim.css';

const Scene3D = lazy(() => import('./Scene3D'));

export type { ColorBy } from './topology';

export interface SimStatus {
  /** 'held': a large piece not started until the person asks (SIM_AUTO_MAX_NODES) */
  phase: SimPhase | 'starting' | 'error' | 'held';
  nRounds: number;
  roundsGrown: number;
  shownRound: number;
  metric?: MetricSummary;
  block?: BlockSummary;
  error?: string;
  mode: SimMode;
  renderer: 'webgl' | 'svg';
  nNodes: number;
  accuracy?: 'reference' | 'fast';
  /** the shown state settled to the solver tolerance (undefined while solving) */
  converged?: boolean;
  /** strain shown at full colour in 'strain' colouring */
  strainScale: number;
  /**
   * Per-region shape (body / each side / each corner) of a piece with rows, a border or polygon
   * rounds — core/sim `regionShape` of the relaxed full piece; undefined for other pieces.
   */
  regions?: RegionReport;
  /** A project (several pieces): pieces' shapes, join verdicts, the border (core/sim projectReport). */
  project?: ProjectReport;
  /** The stuffed state's size and stretch (Stuffed view). */
  stuffed?: StuffReport;
  /** On a ball: the balloon that fits and the pull on the lace. */
  ball?: BallReport;
  /** the piece can be shown on a ball (core/sim ballOf) */
  isBall?: boolean;
  /** On a form: the forms that fit and the pull on the lace. */
  form?: FormReport;
  /** the pattern names the form it is stiffened on (header `form:`), and its stitches go on it */
  hasForm?: boolean;
  /** "On a table" shows this piece standing, in its free shape (useSimulation) */
  hollow?: boolean;
}

/**
 * Segments of the reference outline of a piece with rows / a border / polygon rounds, in the frame
 * of `outlinePins` (shown faintly under the blocked piece): the outermost outline curve.
 */
export function outlineOverlay(net: Network): number[][] | null {
  const o = net.outline;
  if (!o) return null;
  const rounds = [...o.courses.keys()].sort((a, b) => a - b);
  const poly = rounds.length ? o.courses.get(rounds[rounds.length - 1])!.poly : o.body;
  if (!poly) return null;
  return poly.V.map((v, j) => { const w = poly.V[(j + 1) % poly.V.length]; return [v[0], v[1], w[0], w[1]]; });
}

export interface SimViewProps {
  pattern: Pattern;
  params?: ParamSet;
  /** Simulate only rounds 0..uptoRound. Default: all. */
  uptoRound?: number;
  /** Blocked (pinned flat) instead of relaxed. Default false. */
  blocked?: boolean;
  /** Node to emphasise. */
  highlightNode?: number;
  /** Nodes to emphasise together (a tapped join of a project); the rest is dimmed. */
  focusNodes?: number[];
  /** Show the built-in controls (round slider, relaxed/blocked toggle). Default false: bare canvas. */
  controls?: boolean;
  className?: string;
  style?: React.CSSProperties;
  /** Draw as yarn or as a stitch map. Default: the person's choice, shared by every 3D view. */
  look?: Look;
  /** Colouring of the stitch map (optional). Default 'round'. */
  colorBy?: ColorBy;
  /** Called whenever the solve state changes (optional). */
  onStatus?: (s: SimStatus) => void;
  /** Change this value to reset the camera (optional). */
  resetViewKey?: number | string;
  /** Force the 2D projected rendering (optional; also used when WebGL is unavailable). */
  forceSvg?: boolean;
  /**
   * Relaxed state "resting on a table": grown flat, then let go on a table under a weak weight
   * (core/sim/table.ts). A viewer option for pieces meant to lie flat; it never changes the shape
   * classification of the plain sim. Default false.
   */
  table?: boolean;
  /** Stuffed (a viewer option, core/sim/stuff.ts): how firm. Default: not stuffed. */
  stuff?: StuffChoice;
  /** With `stuff`: what the gaps between the stitches show. Default the stuffing; 'dark' for a piece that is worn hollow. */
  inside?: Inside;
  /** With `stuff`, for a hat whose design says so: its first brim round (0-based). The filling ends at the round before (core/sim/brim.ts). */
  brim?: number;
  /** Degrees round the piece from which the 3D view first shows it; default 0. A hat of the designer shows its right side at 0, its front at 95. */
  turn?: number;
  /** On a ball (a viewer option, core/sim/onBall.ts): ball lace on the balloon that fits it. A piece that is no ball gets a sentence instead. */
  ball?: boolean;
  /** With `ball`: the balloon's colour, or false for the lace alone. Default a quiet dusty rose. */
  balloon?: string | false;
  /** On a form (a viewer option, core/sim/onForm.ts): stiffened lace on the forms its pattern names. */
  form?: boolean;
  /** With `form`: only the picture, not how much smaller or larger the form may be, which takes several times as long. */
  formQuick?: boolean;
  /** With `form`: the form's colour, or false for the lace alone. */
  formColor?: string | false;
  /** The person asks for an open piece to be shown sewn onto something flat (needed with `stuff`). */
  onStuff?: (c: StuffChoice) => void;
  /** Explicit pins `{node, x, y}` (mm, any rigid frame) for the blocked state. Default: physics.md §6. */
  pins?: BlockPin[];
  /**
   * Line segments [x1, y1, x2, y2] in the pins' frame (e.g. the blocking template's outline), drawn
   * faintly under the blocked piece, placed by the same rigid fit as the pins. Shown when blocked.
   */
  overlay?: number[][];
  /** Which pins a blocker uses when no explicit pins are given (core/sim PinMode). Default 'auto'. */
  pinMode?: PinMode;
  /** Draw the pins of the blocked state. Default true. */
  showPins?: boolean;
  /** The whole piece, solved elsewhere (useSimulation): shown as it is, however large. */
  solved?: SimFrame;
  /** How far off the camera stands, times the usual: less than 1 for a wide piece on a wide stage. */
  distance?: number;
}

/** Pin marks: a small cross and a short pin shaft at every pinned node (plane z = 0), as line segments. */
export function pinMarks(nodes: number[], positions: ArrayLike<number>, size: number): Float32Array {
  const out: number[] = [];
  for (const p of nodes) {
    const x = positions[3 * p], y = positions[3 * p + 1], z = positions[3 * p + 2];
    if (!Number.isFinite(x)) continue;
    out.push(x - size, y, z, x + size, y, z, x, y - size, z, x, y + size, z, x, y, z, x, y, z + 2 * size);
  }
  return Float32Array.from(out);
}

/** The wire through these stitches, from one end of the long edge to the other, as line segments. */
export function wireLine(nodes: readonly number[], positions: ArrayLike<number>): Float32Array {
  const at = [...nodes].sort((a, b) => positions[3 * a] - positions[3 * b]), out = new Float32Array(6 * Math.max(0, at.length - 1));
  for (let k = 1; k < at.length; k++) for (let c = 0; c < 3; c++) { out[6 * (k - 1) + c] = positions[3 * at[k - 1] + c]; out[6 * (k - 1) + 3 + c] = positions[3 * at[k] + c]; }
  return out;
}

/**
 * Map the pins' frame onto the blocked piece: the 3D positions of the pinned nodes are an exact
 * rigid image of the pins (the solver fixes them there), so p = c + x·a + y·b by least squares.
 */
export function overlayToPiece(pins: BlockPin[], positions: ArrayLike<number>, segs: number[][]): Float32Array | null {
  const P = pins.filter((p) => Number.isFinite(positions[3 * p.node]));
  if (P.length < 3) return null;
  // normal equations of [1 x y] → xyz
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], Y = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of P) {
    const r = [1, p.x, p.y];
    for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) M[i][j] += r[i] * r[j]; for (let d = 0; d < 3; d++) Y[i][d] += r[i] * positions[3 * p.node + d]; }
  }
  const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(M);
  if (Math.abs(D) < 1e-9) return null;
  const sol = [0, 1, 2].map((d) => [0, 1, 2].map((i) => det(M.map((row, r) => row.map((v, c) => (c === i ? Y[r][d] : v)))) / D));
  const out = new Float32Array(segs.length * 6);
  segs.forEach((sg, k) => {
    for (let e = 0; e < 2; e++) for (let d = 0; d < 3; d++) out[6 * k + 3 * e + d] = sol[d][0] + sol[d][1] * sg[2 * e] + sol[d][2] * sg[2 * e + 1];
  });
  return out;
}

let webglCache: boolean | null = null;
export function webglAvailable(): boolean {
  if (webglCache !== null) return webglCache;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    webglCache = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webglCache = false;
  }
  return webglCache;
}

class GlBoundary extends Component<{ fallback: ReactNode; onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/** Theme-aware palette, re-read when the theme setting or the system scheme changes. */
export function usePalette(): Palette {
  const theme = useSettings((s) => s.theme);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const on = () => setTick((t) => t + 1);
    mq?.addEventListener?.('change', on);
    const mo = new MutationObserver(on);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
    return () => { mq?.removeEventListener?.('change', on); mo.disconnect(); };
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => readPalette(), [theme, tick]);
}

export function SimView(props: SimViewProps) {
  const { pattern, controls = false, className, style, highlightNode, colorBy = 'round', onStatus, resetViewKey, forceSvg, focusNodes } = props;
  const params = props.params ?? paramsFor(pattern);
  const nRounds = pattern.graph.rounds.length;
  // built-in controls own their state, seeded from the props
  const [ownRound, setOwnRound] = useState<number>(props.uptoRound ?? nRounds - 1);
  // the count rule's reading of the piece (once: it walks every stitch)
  const flatness = useMemo(() => {
    try { return analyzeFlatness(pattern.graph, params, { rule: 'v0.4.4' }); } catch { return null; }
  }, [pattern.graph, params]);
  // built-in controls: a piece meant to lie flat opens Blocked, anything else Free (unless the props say)
  // (a hat of the designer opens filled out, as on its own page)
  const hat = useMemo(() => hatView(pattern, params), [pattern, params]);
  const intended = useMemo(() => !hat && !!flatness && flatIntended(pattern.graph, flatness, params.id), [hat, pattern.graph, flatness, params.id]);
  const kind = useMemo(() => ({ ...pieceKind(pattern.graph, flatness, params.id), ...(hat ? { hat: true } : {}) }), [hat, pattern.graph, flatness, params.id]);
  const propMode: ViewMode | undefined = props.blocked !== undefined || props.table !== undefined ? (props.blocked ? 'blocked' : props.table ? 'table' : 'free') : undefined;
  // (pieces sewn together into one object open stuffed)
  const opensAs: ViewMode = propMode ?? (intended ? 'blocked' : hat || pattern.graph.sewing ? 'stuffed' : 'free');
  const [ownMode, setOwnMode] = useState<ViewMode>(opensAs);
  useEffect(() => { setOwnRound(props.uptoRound ?? nRounds - 1); }, [props.uptoRound, nRounds]);
  useEffect(() => { setOwnMode(opensAs); }, [opensAs]);
  const upto = Math.max(0, Math.min(nRounds - 1, controls ? ownRound : (props.uptoRound ?? nRounds - 1)));
  const blocked = controls ? ownMode === 'blocked' : !!props.blocked;
  const table = controls ? ownMode === 'table' : !!props.table;
  const [ownStuff, setOwnStuff] = useState<StuffChoice>(STUFF0);
  const onBall = controls ? ownMode === 'ball' : !!props.ball;
  const [ownBalloon, setOwnBalloon] = useState(true), onForm = controls ? ownMode === 'form' : !!props.form, forms = useMemo(() => formOptions(pattern, params), [pattern, params]), [ownForm, setOwnForm] = useState(true);
  const stuff = controls ? (ownMode === 'stuffed' ? (hat ? HAT_FILLED : ownStuff) : undefined) : props.stuff;
  const brim = props.brim ?? (stuff ? hat?.brim : undefined), inside = props.inside ?? (stuff && hat ? 'dark' : undefined), turn = props.turn ?? (stuff ? hat?.turn : undefined);

  // (A1, 2026-12-10) a piece too big to simulate in reasonable time on a phone is not started until
  // the person asks; the choice holds for this pattern while the page is open
  const nStitches = pattern.graph.nodes.length;
  const [runAnyway, setRunAnyway] = useState(() => allowedLarge.has(pattern.graph));
  const held = !props.solved && nStitches > SIM_AUTO_MAX_NODES && !runAnyway && !allowedLarge.has(pattern.graph);
  const allowLarge = () => { allowedLarge.add(pattern.graph); setRunAnyway(true); };
  const { network, error, frame, mode, standing, hollow } = useSimulation(pattern, params, upto, blocked, { table, pins: props.pins, pinMode: props.pinMode, stuff: stuff && { ...stuffOptions(stuff, pattern.meta.source), ...(brim ? { brim } : {}) }, ball: onBall ? ballOptions(params) : undefined, form: onForm ? { ...(forms ?? { forms: [] }), ...(props.formQuick ? { quick: true } : {}) } : undefined, enabled: !held, solved: props.solved });
  const closed = useMemo(() => (stuff && network ? closedParts(network, stuff.sewn, simConfig, brim) : null), [!!stuff, stuff?.sewn, network, brim]); // eslint-disable-line react-hooks/exhaustive-deps
  const filling = useMemo(() => (closed?.ok ? closed.surfaces.map((c) => c.surface) : null), [closed]);
  const round = useMemo(() => (network ? ballOf(network) : null), [network]);
  const fits = useMemo(() => (network && (forms || onForm) ? formParts(network, forms?.forms) : null), [network, forms, onForm]);
  // built-in controls: ball lace opens on a ball, unless the props or the person say otherwise
  const chosen = useRef(false);
  useEffect(() => { if (controls && propMode === undefined && !chosen.current) { if (fits?.ok) setOwnMode('form'); else if (round?.ok) setOwnMode('ball'); } }, [controls, round, fits, propMode]);
  const topology = useMemo(() => (network ? buildTopology(network) : null), [network]);
  const palette = usePalette();
  const [glFailed, setGlFailed] = useState(false);
  const useGl = !forceSvg && !glFailed && webglAvailable();
  const [chosenLook, setLook] = useLook();
  const look = props.look ?? chosenLook;
  const asYarn = useGl && look === 'yarn';

  const roundClass = useMemo<RoundClass[]>(() => flatness?.rounds.map((r) => r.class) ?? [], [flatness]);

  // orientation: the full piece's axis once known (kept while scrubbing rounds), else +z
  const [axis, setAxis] = useState<[number, number, number]>([0, 0, 1]);
  useEffect(() => { setAxis([0, 0, 1]); }, [network]);
  const fm = frame?.metric;
  useEffect(() => {
    // on a table the table's normal (+z) is up; the shape metric's axis of a piece that lies flat
    // can point anywhere in its plane
    if (fm && frame && frame.step.shownRound === nRounds - 1 && !blocked && !table) setAxis(fm.axis);
  }, [fm, frame, nRounds, blocked, table]);
  const stuffedAxis = frame?.stuffed?.axis;
  // (again when the network has been built anew and the picture was solved before: the way up was forgotten with the old one just above)
  useEffect(() => { if (stuffedAxis) setAxis(stuffedAxis); }, [stuffedAxis, network]);
  // (A4) blocked and on a table the piece lies in the plane z = 0, whatever the free state's axis was
  // (kept from Free, that axis tilted a blocked piece into perspective)
  // (a hollow piece on a table stands there in its free shape, already turned upright; until that is solved the picture is Free's)
  const flatView = blocked || (table && standing !== 'solving');
  const baseRotation = useMemo(() => rotationToY(flatView ? [0, 0, 1] : axis), [flatView, axis]);
  // (A4) a piece in rows is turned in its plane so its rows run across and Row 1 is at the bottom
  // (from its finished state; kept while scrubbing rows)
  const [upright, setUpright] = useState<number[] | null>(null);
  useEffect(() => { setUpright(null); }, [network, baseRotation]);
  useEffect(() => {
    // (a shawl hangs from its long edge: that stays on top, physics.md 7.9)
    if (turnedByRows(kind, !!stuff) && !network?.shawl && frame?.step.done && frame.step.shownRound === nRounds - 1) setUpright(uprightRows(pattern.graph.rounds, frame.positions, baseRotation));
  }, [kind.rows, !!stuff, frame, nRounds, pattern.graph.rounds, baseRotation, network]); // eslint-disable-line react-hooks/exhaustive-deps
  const rotation = upright ?? baseRotation;
  // flat pieces (and blocked ones) are best seen from well above, 3D shapes from the side
  const [elevation, setElevation] = useState(55);
  // a flat piece with an outline (rows, a border, a polygon) is shown from straight above
  // (an outlined piece that waves or puckers somewhere: from an angle, so the waves show)
  // a flat assembly of pieces is shown from straight above too
  const outlined = !!network?.outline || !!network?.project;
  const regionsFlat = frame?.regions ? frame.regions.overall === 'flat' : frame?.project ? frame.project.assembly.class === 'flat' : true;
  useEffect(() => {
    if (fm && frame && frame.step.shownRound === nRounds - 1) setElevation(fm.class === 'flat' ? (outlined ? (regionsFlat ? 88 : 38) : 58) : 28);
  }, [fm, frame, nRounds, outlined, regionsFlat]);
  const elev = blocked ? 86 : stuff ? 18 : onBall ? 24 : onForm ? 14 : standing === true ? 28 : table && !standing ? 80 : elevation;

  const [strain, setStrain] = useState<Float32Array | undefined>(undefined);
  useEffect(() => { if (frame?.strain) setStrain(frame.strain); }, [frame]);
  const sScale = useMemo(() => strainScale(strain, network?.slack), [strain, network]);
  // yarn colours (notation.md 3.10): each node in the colour it is worked in
  const yarn = useMemo(() => {
    if ((colorBy !== 'yarn' && !asYarn) || !hasColors(pattern.graph)) return undefined;
    const pal = pattern.meta.palette ?? [];
    const rgb = new Map(pal.map((e) => [e.key, hexRgb(e.hex)] as const));
    return pattern.graph.nodes.map((n) => { const k = colorOf(pattern.graph, n.id); return k ? rgb.get(k) ?? null : null; });
  }, [colorBy, asYarn, pattern]);
  // a stuffed animal's eyes and embroidery, once all of it is shown
  const toy = stuff && frame?.step.done && frame.step.shownRound === nRounds - 1 ? frame.stuffed?.toy : undefined;
  const details = useMemo(() => (toy?.details.length ? { list: toy.details, colours: new Map((pattern.meta.palette ?? []).flatMap((e) => (e.hex ? [[e.key, e.hex] as const] : []))) } : null), [toy, pattern.meta.palette]);
  const focusKey = focusNodes?.join(',') ?? '';
  const focus = useMemo(() => (focusKey ? new Set(focusKey.split(',').map(Number)) : undefined), [focusKey]);
  // a blocked layered piece: the tiers behind are drawn a little below the front one (display only);
  // rings under a row (N52) also on a table, where they lie flat beneath it just the same
  const solved = frame?.positions ?? null;
  const positions = useMemo(() => (solved && (blocked || (table && topology?.ringLayer)) && topology && topology.nLayers > 1 ? tierOffset(solved, topology, rotation) : solved), [solved, blocked, table, topology, rotation]);
  // … and the rounds a tier in front covers are faded (once the blocked state is solved)
  const doneNow = !!frame?.step.done;
  const covered = useMemo(() => (doneNow && solved && blocked && topology && topology.nLayers > 1 ? coveredRounds(solved, topology, rotation) : null), [doneNow, solved, blocked, topology, rotation]);
  const colors = useMemo<ColorInputs>(() => ({
    by: colorBy, palette, strain: colorBy === 'strain' ? strain : undefined, slack: network?.slack, roundClass, strainScale: sScale, border: topology?.border, yarn,
    piece: topology?.piece, focus, layer: covered ?? undefined,
  }), [colorBy, palette, strain, network, roundClass, sScale, topology, yarn, focus, covered]);

  const done = !!frame?.step.done;
  const phase: SimStatus['phase'] = held ? 'held' : error ? 'error' : frame ? frame.step.phase : 'starting';
  useEffect(() => {
    onStatus?.({
      phase, nRounds, roundsGrown: frame?.step.roundsGrown ?? 0, shownRound: frame?.step.shownRound ?? upto,
      metric: frame?.metric, block: frame?.block, error: error ?? undefined, mode, renderer: useGl ? 'webgl' : 'svg',
      nNodes: network?.nNodes ?? nStitches, accuracy: frame?.accuracy, converged: frame?.converged, strainScale: sScale, regions: frame?.regions,
      project: frame?.project, hollow, stuffed: frame?.stuffed, ball: frame?.ball, isBall: !!round?.ok, form: frame?.form, hasForm: !!fits?.ok,
    });
  }, [hollow, phase, frame?.step.roundsGrown, frame?.step.shownRound, frame?.metric, frame?.block, frame?.converged, frame?.regions, frame?.project, frame?.stuffed, frame?.ball, frame?.form, fits, round, error, mode, useGl, nRounds, upto, network, onStatus, sScale]); // eslint-disable-line react-hooks/exhaustive-deps

  const fitKey = `${network ? network.nNodes : 0}|${resetViewKey ?? ''}|${blocked}|${stuff ? `${stuff.firm} ${stuff.sewn}` : onBall ? 'ball' : onForm ? 'form' : ''}|${done ? 'done' : 'live'}|${standing === true ? 'stands' : axis.join(',')}|${elev}|${upright ? 'upright' : ''}`;
  // a piece with an outline blocks to its reference outline (core/sim createSim); draw that outline
  // legacy blocking of outline pieces and projects (when not blocked from the reference): their reference outline
  const autoPins = useMemo(() => (network && !props.pins?.length && !frame?.block?.flat ? (network.project ? projectPins(network) : outlinePins(network)) : null), [network, props.pins, frame?.block?.flat]);
  const pinsShown = props.pins?.length ? props.pins : autoPins;
  const overlaySegs = useMemo(() => props.overlay ?? (autoPins && network ? outlineOverlay(network) : null), [props.overlay, autoPins, network]);
  const overlay3 = useMemo(() => (blocked && done && positions && overlaySegs?.length && pinsShown?.length ? overlayToPiece(pinsShown, positions, overlaySegs) : null), [blocked, done, positions, overlaySegs, pinsShown]);
  // the pins of a blocked state from the reference (physics.md §7.2)
  const pinned = blocked && done && props.showPins !== false ? frame?.block?.flat : undefined, onWire = pinned?.wire ?? 0;
  // (7.9: the row ends of a shawl hang on a wire, which is drawn in place of a pin at each)
  const pinNodes = useMemo(() => pinned?.pins.slice(0, pinned.pins.length - onWire).map((p) => p.node), [pinned, onWire]);
  const wire = useMemo(() => (pinned && onWire && positions ? wireLine(pinned.pins.slice(-onWire).map((p) => p.node), positions) : null), [pinned, onWire, positions]);
  const markSize = useMemo(() => (network ? 0.9 * Array.from(network.width).reduce((a, b) => a + b, 0) / Math.max(1, network.nNodes) : 1), [network]);
  const marks = useMemo(() => (pinNodes?.length && positions ? pinMarks(pinNodes, positions, markSize) : null), [pinNodes, positions, markSize]);
  const svg = topology && <SvgView topology={topology} positions={positions} rotation={rotation} colors={colors} highlightNode={highlightNode} elevation={elev} overlay={overlay3 ?? wire} marks={marks} />;
  const notClosed = closed && !closed.ok ? closed : null;
  const notRound = onBall && round && !round.ok ? round : null;
  const balloon = onBall && done && frame?.ball && (controls ? ownBalloon : props.balloon !== false) ? { radius: frame.ball.diameter / 2, color: props.balloon || BALLOON } : null;
  const noForm = onForm && fits && !fits.ok ? fits : null;
  const shapes = onForm && done && frame?.form && (controls ? ownForm : props.formColor !== false) ? { report: frame.form, names: (pattern.graph.pieces ?? []).map((q) => q.name), color: props.formColor || formColor(pattern) } : null;
  const solving = !held && !error && !done && !notClosed && !notRound && !noForm;
  const prog = frame?.step.progress;
  const label = phase === 'blocking' ? `Pinning out…${prog !== undefined ? ` ${Math.round(prog * 100)} %` : ''}` : stuff ? 'Filling…' : onBall ? 'Finding the balloon that fits…' : onForm ? 'Drawing it over the form…' : phase === 'relaxing' ? 'Relaxing…' : 'Solving…';

  return (
    <div className={['sim-view', controls && 'sim-view--controls', className].filter(Boolean).join(' ')} style={style}>
      <div className="sim-stage" data-state={done ? 'ready' : 'solving'} data-renderer={useGl ? 'webgl' : 'svg'}>
        {held ? (
          <LargePieceNotice stitches={nStitches} blocked={blocked} onRun={allowLarge} />
        ) : error ? (
          <div className="sim-msg" role="alert">The simulation could not run: {error}</div>
        ) : notClosed ? (
          <NotStuffable reason={notClosed.reason} stitches={notClosed.stitches} onSewn={() => (controls ? setOwnStuff : props.onStuff)?.({ ...stuff!, sewn: true })} />
        ) : notRound ? (
          <NotABall reason={notRound.reason} open={notRound.open} />
        ) : noForm ? (
          <NotOnAForm reason={noForm.reason} />
        ) : topology ? (
          useGl ? (
            <GlBoundary fallback={svg} onError={() => setGlFailed(true)}>
              <Suspense fallback={svg}>
                <Scene3D topology={topology} look={look} network={network ?? undefined} settled={done} positions={positions} rotation={rotation} colors={colors} highlightNode={highlightNode}
                  fitKey={fitKey} autoFit elevation={elev} turn={turn} distance={standing === true ? 1.2 : stuff || onBall ? 1.12 : onForm ? 1.08 : props.distance ?? 1} onContextLost={() => setGlFailed(true)} overlay={overlay3 ?? wire} marks={marks} filling={filling} inside={inside} balloon={balloon} details={details} tight={!!pattern.graph.sewing} forms={shapes} tip={onForm && done ? (frame?.form?.parts.find((q) => q.fits.kind === 'cone')?.fits.tip ?? 0) / 2 : 0} />
              </Suspense>
            </GlBoundary>
          ) : svg
        ) : null}
        {(!useGl || stuff || onBall || onForm) && !notClosed && !notRound && !noForm && !error && !held && (
          <p className="sim-note small">
            {!useGl && '3D needs WebGL, which this browser does not offer — showing a flat projection. '}
            {stuff && <span data-testid="sim-stuffed-label">{hat ? HAT_LABEL : STUFFED_LABEL}</span>}
            {onBall && <span data-testid="sim-ball-label">{BALL_LABEL}</span>}
            {onForm && <span data-testid="sim-form-label">{formLabel(forms?.forms.every((f) => f.kind === 'jar'))}</span>}
          </p>
        )}
        {solving && (
          <div className="sim-busy" role="status" aria-live="polite">
            <span className="sim-busy__spin" aria-hidden="true" />
            {label} {frame && phase === 'growing' ? stepLabel(pattern.graph, Math.min(frame.step.roundsGrown, nRounds - 1)) : ''}
          </div>
        )}
      </div>
      {standing === true && done && <p className="sim-standing small" role="note" data-testid="sim-standing">{STANDING_NOTE}</p>}
      {controls && (
        <div className="sim-controls">
          {nRounds > 1 && (
            <Slider label={sliderLabel(pattern.graph.rounds)} min={0} max={nRounds - 1} value={ownRound} onChange={setOwnRound}
              format={(v) => stepLabel(pattern.graph, v)} />
          )}
          <div className="sim-controls__row">
            <SegmentedControl<ViewMode> label="Show" value={ownMode} onChange={(m) => { chosen.current = true; setOwnMode(m); }}
              options={[{ value: 'blocked', label: 'Blocked', title: modeText('blocked', kind) }, { value: 'table', label: 'On a table', title: modeText('table', kind, hollow) }, { value: 'free', label: 'Free', title: modeText('free', kind) }, ...(intended ? [] : [{ value: 'stuffed' as const, label: stuffedWord(kind), title: modeText('stuffed', kind) }]), ...(fits?.ok ? [{ value: 'form' as const, label: 'On a form', title: modeText('form', kind) }] : []), ...(round?.ok ? [{ value: 'ball' as const, label: 'On a ball', title: modeText('ball', kind) }] : [])]} />
            {ownMode === 'form' && <FormToggle shown={ownForm} onChange={setOwnForm} />}
            {ownMode === 'ball' && <BalloonToggle shown={ownBalloon} onChange={setOwnBalloon} />}
            {ownMode === 'stuffed' && !hat && <FirmnessControl choice={ownStuff} onChange={setOwnStuff} />}
            {useGl && !held && done && <GrowButton size="sm" pattern={pattern} params={props.params} />}
            {useGl && !props.look && <SegmentedControl<Look> label="Style" value={look} onChange={setLook} options={LOOK_OPTIONS} />}
            {ownMode === 'blocked' && frame?.block?.flat && (
              <span className="sim-readout small" data-verdict={frame.block.flat.verdict}>
                {reliabilityOf(frame.block.flat)
                  ? <em>{CANT_JUDGE}</em>
                  : frame.block.flat.verdict === 'not judged'
                  ? <em>{VERDICT_WORD['not judged']}</em>
                  : <ShapeBadge shape={frame.block.flat.verdict === 'blocks flat' ? 'flat' : frame.block.flat.verdict === 'firm pinning' ? 'cup' : 'ruffle'} qualifier="tendency">{VERDICT_WORD[frame.block.flat.verdict]}</ShapeBadge>}{!reliabilityOf(frame.block.flat) && frame.block.flat.disagrees?.length ? ' (the stitch-count check disagrees)' : ''}{frame.block.flat.convergence?.converged === false ? <em data-testid="sim-block-unsettled"> (the solve did not settle; treat this verdict as uncertain)</em> : ''} {[reliabilityOf(frame.block.flat)?.note, blockedMessage(frame.block.flat)].filter(Boolean).join(' ')}
              </span>
            )}
            {frame?.metric && ownMode === 'free' && frame.regions && (
              <span className="sim-readout small" data-regions={frame.regions.overall}>
                <ShapeBadge shape={frame.regions.overall === 'flat' ? 'flat' : 'ruffle'} qualifier="tendency">{frame.regions.overall === 'flat' ? 'tends to lie flat' : 'tends not to lie flat'}</ShapeBadge> {regionsSentence(frame.regions)}
              </span>
            )}
            {frame?.metric && ownMode === 'free' && !frame.regions && (
              <span className="sim-readout small">
                <ShapeBadge shape={frame.metric.class} qualifier="tendency">{`tends to ${frame.metric.class === 'flat' ? 'lie flat' : frame.metric.class}`}</ShapeBadge> <span title={shapeMeasures(frame.metric).title}>{shapeMeasures(frame.metric).text}</span>
                {(frame.converged === false || frame.accuracy === 'fast') && <> · <em title={frame.converged === false ? undefined : APPROX_FAST_TITLE}>{frame.converged === false ? APPROX_UNSETTLED : APPROX_FAST}</em></>}
              </span>
            )}
            {ownMode === 'stuffed' && frame?.stuffed && <span className="sim-readout small">{[stuffedSize(frame.stuffed), ...stuffedNotes(frame.stuffed)].join(' · ')}</span>}
            {ownMode === 'ball' && frame?.ball && <span className="sim-readout small">{[balloonSize(frame.ball), ...ballNotes(frame.ball, pattern.graph)].join(' ')}</span>}
            {ownMode === 'form' && frame?.form && <span className="sim-readout small">{[formSize(frame.form), ...formNotes(frame.form, pattern.graph)].join(' ')}</span>}
            {ownMode === 'blocked' && frame?.block && !frame.block.flat && <span className="sim-readout small">{frame.block.message}</span>}
          </div>
          <p className="sim-mode-note small muted">{modeText(ownMode, kind, hollow)}</p>
          {ownMode === 'blocked' && done && frame?.block?.flat?.sewnEnds && <p className="sim-mode-note small" role="note" data-testid="sim-block-sewn">{SEWN_NOTE}</p>}
        </div>
      )}
    </div>
  );
}

export default SimView;

/** Graphs the person chose to simulate although they are large ("Run anyway"), while the page is open. */
const allowedLarge = new WeakSet<object>();

/**
 * (A1, 2026-12-10) In place of the 3D stage for a piece above SIM_AUTO_MAX_NODES: its size, why the
 * simulation is not started, and a button that starts it.
 */
export function LargePieceNotice({ stitches, blocked, onRun }: { stitches: number; blocked: boolean; onRun: () => void }) {
  return (
    <div className="sim-large" role="note" data-testid="sim-large">
      <p>{largePieceText(stitches, blocked)}</p>
      <button type="button" className={buttonClass('primary')} onClick={onRun}>Run anyway</button>
    </div>
  );
}

/**
 * The progress slider's step: a project names the piece ("Motif 3 of 9 · Rnd 2 of 5"); a single
 * piece reads as the chart slider does (C5: a blanket's body rows and border rounds counted apart,
 * "Row 4 of 250", "Border round 4 of 4", not "Rnd 4 of 254").
 */
function stepLabel(graph: Graph, v: number): string {
  return graph.pieces?.length ? roundProgressLabel(graph, v) : chartStepLabel(graph.rounds, Math.max(0, Math.min(graph.rounds.length - 1, v)));
}

/** The progress slider's name: Rows for a piece worked in rows, Rounds for rounds, both for a mix
 *  (a row piece with a border round). */
function sliderLabel(rounds: readonly { kind: string }[]): string {
  const rows = rounds.filter((r) => r.kind === 'row').length;
  return rows === 0 ? 'Rounds' : rows === rounds.length ? 'Rows' : 'Rows and rounds';
}

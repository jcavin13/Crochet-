// 3D page: the spring simulation of a pattern — watch it grow round by round, relaxed or blocked,
// and compare the simulated shape with the analytic flatness check.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { NoPatternYet } from '@/app/NoPatternYet';
import { PatternPicker, patternHref, useCurrentPattern, useStitchParams } from '@/app';
import type { Pattern } from '@/core/graph';
import { analyzeFlatness, plainFlatness, verdictLabel, type RoundClass } from '@/core/flatness';
import { paramSetById, paramsFile, simConfig, type ParamSet } from '@/core/params';
import { usePersistentState } from '@/store';
import {
  Badge, Button, Card, EmptyState, Icon, IconButton, Page, PageHeader, SegmentedControl, Select, ShapeBadge, Slider, buttonClass,
} from '@/ui';
import { SimView, usePalette, type ColorBy, type SimStatus } from './SimView';
import { BlockExplain, BlockVerdict } from './BlockVerdict';
import { ClosedAssembly } from './ClosedAssembly';
import {
  APPROX_FAST, APPROX_FAST_TITLE, APPROX_UNSETTLED, BLOCKED_SHAPE_NOTE, checkAgrees, checkName, closedShapeNote, explainDisagreement, flatIntended, modeShort, modeText, pieceKind, stuffedWord,
  joinCount, regionsSentence, shapeMeasures, shapeRowLabel, sizeWords, unitWord, verdictReliability, type PieceKind, type SimMode,
} from './explain';
import { chartStepLabel } from '@/features/chart/stepLabel';
import type { PinMode } from '@/core/sim';
import { pieceColor, roundColor, toCss, type Palette } from './topology';
import { LOOK_OPTIONS, useLook, type Look } from './look';
import { BallCard } from './onBall';
import { FormCard } from './onForm';
import { MathsInSim, mathsOf } from '@/features/maths/InSim';
import { HAT_FILLED, HAT_FREE, HatCard, hatView } from './hat';
import { STUFF0, StuffedCard, type StuffChoice } from './stuffed';
import { GrowButton } from '@/features/film/GrowButton';
import { atGrowLink } from '@/features/film/link';
import './sim.css';

/** A piece of the tiny village on its card form (features/village/Laid.tsx); known by its `source:` line and its stitches. */
const Laid = lazy(() => import('@/features/village/Laid.tsx'));

type Prefs = { colorBy: ColorBy; paramsId: string; pinMode: PinMode; showPins: boolean };
const DEFAULT_PREFS: Prefs = { colorBy: 'round', paramsId: '', pinMode: 'auto', showPins: true };

export default function SimPage() {
  const cur = useCurrentPattern();
  const params = useParams();
  const navigate = useNavigate();
  useEffect(() => {
    if (!params.id && cur.chosen && cur.id && cur.status === 'ready') navigate(patternHref('sim', cur.id), { replace: true });
  }, [params.id, cur.id, cur.chosen, cur.status, navigate]);

  if (!cur.chosen) return <NoPatternYet />;
  if (cur.status === 'loading') return <div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>;
  if (cur.status === 'missing' || !cur.record) {
    return (
      <Page>
        <EmptyState title="Pattern not found" actions={<Link className={buttonClass()} to="/library">My patterns</Link>}>
          It may have been deleted, or it lives in another browser.
        </EmptyState>
      </Page>
    );
  }
  if (!cur.pattern) {
    return (
      <Page wide className="sim-page">
        <PageHeader title={cur.record.title} actions={<PatternPicker value={cur.id} />} />
        <EmptyState
          title={cur.pending ? 'Checking the pattern…' : 'This pattern has errors'}
          actions={<Link className={buttonClass('primary')} to={patternHref('editor', cur.id!)}>Fix it in the Editor</Link>}
        >
          {cur.pending ? 'One moment.' : 'The simulation runs on the checked pattern. Fix the errors in the Editor first.'}
        </EmptyState>
      </Page>
    );
  }
  // a mathematical piece closes, twists or passes through itself in ways the views here do not know
  const maths = mathsOf(cur.pattern);
  if (maths) return <MathsInSim key={cur.id} id={cur.id!} pattern={cur.pattern} title={cur.record.title} design={maths} />;
  const screen = <SimScreen key={cur.id} id={cur.id!} pattern={cur.pattern} title={cur.record.title} />;
  return /^generated \(tiny village: /.test(cur.pattern.meta.source ?? '') && !('sewing' in cur.pattern.graph) ? <Suspense fallback={<div className="shell-loading" role="progressbar" aria-label="Loading"><span /></div>}><Laid key={cur.id} id={cur.id!} pattern={cur.pattern} title={cur.record.title}>{screen}</Laid></Suspense> : screen;
}

const CLASS_WORD: Record<'flat' | 'cup' | 'ruffle', string> = { flat: 'tends to lie flat', cup: 'tends to cup', ruffle: 'tends to ruffle' };

function SimScreen({ id, pattern, title }: { id: string; pattern: Pattern; title: string }) {
  const auto = useStitchParams(pattern);
  // (a link to the time-lapse: the view below begins when that is closed, not both at once)
  const [search, setSearch] = useSearchParams(), [alone, setAlone] = useState(() => search.has('grow'));
  const [stored, setPrefs] = usePersistentState<Prefs>('sim:prefs', DEFAULT_PREFS);
  const prefs = { ...DEFAULT_PREFS, ...stored };
  const params = ((prefs.paramsId && paramSetById(prefs.paramsId)) || auto.selected) as unknown as ParamSet;
  const nRounds = pattern.graph.rounds.length;
  // (C5) a blanket's body rows and border rounds are counted apart, as on the chart slider
  const rowsAndRounds = pattern.graph.rounds.some((r) => r.kind === 'row') && pattern.graph.rounds.some((r) => r.kind === 'round');
  const [round, setRound] = useState(nRounds - 1);
  // a project (several pieces): the progress slider steps through the pieces (the blanket assembles
  // piece by piece); each step shows everything up to that piece's last round
  const pieceSteps = useMemo(() => (pattern.graph.pieces ?? []).filter((p) => p.firstNode >= 0), [pattern.graph]);
  const isProject = pieceSteps.length > 0;
  const pieceStep = isProject ? Math.max(0, pieceSteps.findIndex((p) => round <= p.lastRound)) : 0;
  const [focusJoin, setFocusJoin] = useState<number | null>(null);
  // a piece meant to lie flat opens Blocked (pinned out from its reference embedding, physics.md §7 — the sim’s own flat layout, not the Chart tab’s); a 3D
  // form opens Free. The verdict on each piece of an assembled project is taken resting on a table
  // in Free (core/sim rest.ts, lab/SPEC_NOTES.md P12)
  const flat = useMemo(() => analyzeFlatness(pattern.graph, params, { rule: 'v0.4.4' }), [pattern.graph, params]);
  // (a hat of the designer opens filled out, as on its own page)
  const hat = useMemo(() => hatView(pattern, params), [pattern, params]);
  const intended = useMemo(() => !hat && flatIntended(pattern.graph, flat, params.id), [hat, pattern.graph, flat, params.id]);
  // (A4, A6) rows or rounds, a 3D form or lace: the view's wording follows the piece
  const kind = useMemo(() => ({ ...pieceKind(pattern.graph, flat, params.id), ...(hat ? { hat: true } : {}) }), [hat, pattern.graph, flat, params.id]);
  const [mode, setMode] = useState<SimMode>(intended ? 'blocked' : hat || pattern.graph.sewing ? 'stuffed' : 'free');
  const blocked = mode === 'blocked';
  const table = mode === 'table';
  const [stuff, setStuff] = useState<StuffChoice>(STUFF0);
  const [playing, setPlaying] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [status, setStatus] = useState<SimStatus | null>(null);
  // ball lace opens on a ball, unless the person has chosen another view
  const chosen = useRef(false), [balloon, setBalloon] = useState(true), [form, setForm] = useState(true);
  useEffect(() => { if (chosen.current) return; if (status?.hasForm) setMode('form'); else if (status?.isBall) setMode('ball'); }, [status?.isBall, status?.hasForm]);
  const onStatus = useCallback((s: SimStatus) => setStatus(s), []);

  const analyticRound = flat.rounds[round];
  // the rule core/flatness judged this round by: the circle rule, the n-gon corner rule, the border's edge fit
  const ruleName = checkName(analyticRound?.shape);
  const ready = status?.phase === 'ready' && status.shownRound === round;

  // play: step through the rounds (a project: the pieces), waiting for each one to be solved
  useEffect(() => {
    if (!playing) return;
    if (!ready) return;
    if (round >= nRounds - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setRound((r) => {
      if (!isProject) return Math.min(nRounds - 1, r + 1);
      const k = pieceSteps.findIndex((p) => r <= p.lastRound);
      return pieceSteps[Math.min(pieceSteps.length - 1, k + 1)].lastRound;
    }), 450);
    return () => clearTimeout(t);
  }, [playing, ready, round, nRounds, isProject, pieceSteps]);
  const play = () => {
    if (playing) { setPlaying(false); return; }
    if (round >= nRounds - 1) setRound(isProject ? pieceSteps[0].lastRound : 0);
    setPlaying(true);
  };
  const proj = status?.project;
  const focusNodes = useMemo(() => {
    const J = focusJoin !== null ? proj?.joins[focusJoin] : undefined;
    return J ? [...J.nodes, ...J.edgeA, ...J.edgeB] : undefined;
  }, [focusJoin, proj]);

  const m = status?.metric;
  const blk = status?.block;
  const explanation = m && analyticRound ? explainDisagreement(m.class, analyticRound.class) : null;
  // approximate: the solve stopped at its iteration cap, or used the looser fast tolerances
  const unsettled = !!m && status?.converged === false;
  const approximate = !!m && (unsettled || status?.accuracy === 'fast');
  const closedNote = hat ? HAT_FREE : closedShapeNote(flat.rounds, round);
  const held = status?.phase === 'held';
  const reliability = blk?.flat ? verdictReliability(blk.flat) : null;
  const palette = usePalette();
  const [look, setLook] = useLook();
  // without WebGL the flat projection is always the stitch map
  const asYarn = look === 'yarn' && status?.renderer !== 'svg';

  return (
    <Page wide className="sim-page">
      <PageHeader title={title} actions={<PatternPicker value={id} />} />
      <div className="sim-layout">
        <div className="sim-main">
          <div className="sim-toolbar">
            <SegmentedControl<SimMode> label="Show" value={mode}
              onChange={(v) => { setPlaying(false); chosen.current = true; setMode(v); }}
              options={[{ value: 'blocked', label: 'Blocked', title: modeText('blocked', kind) }, { value: 'table', label: 'On a table', title: modeText('table', kind, status?.hollow) }, { value: 'free', label: 'Free', title: modeText('free', kind) }, ...(intended ? [] : [{ value: 'stuffed' as const, label: stuffedWord(kind), title: modeText('stuffed', kind) }]), ...(status?.hasForm ? [{ value: 'form' as const, label: 'On a form', title: modeText('form', kind) }] : []), ...(status?.isBall ? [{ value: 'ball' as const, label: 'On a ball', title: modeText('ball', kind) }] : [])]} />
            {status?.renderer !== 'svg' && <SegmentedControl<Look> label="Style" value={look} onChange={setLook} options={LOOK_OPTIONS} />}
            <span className="spacer" />
            <GrowButton pattern={pattern} params={prefs.paramsId ? params : undefined} title={title} badge opened={alone} waits={!alone && !held && status?.phase !== 'ready' && status?.phase !== 'error'} onClosed={() => { setAlone(false); if (atGrowLink(id, window.location.hash)) setSearch({}, { replace: true }); }} />
            <IconButton icon="cube" label="Reset view" onClick={() => setResetKey((k) => k + 1)} />
          </div>
          <p className="sim-mode-short small" data-testid="sim-mode-short">{modeShort(mode, kind)}{mode === 'blocked' && <> <Link to="/help/notation?at=blocked">More</Link></>}</p>
          {alone ? <div className="sim-view"><div className="sim-stage" /></div> : <SimView pattern={pattern} params={params} uptoRound={round} blocked={blocked} colorBy={prefs.colorBy === 'piece' && !isProject ? 'round' : prefs.colorBy}
            onStatus={onStatus} resetViewKey={resetKey} table={table} stuff={mode === 'stuffed' ? (hat ? HAT_FILLED : stuff) : undefined} onStuff={setStuff} ball={mode === 'ball'} balloon={balloon ? undefined : false} form={mode === 'form'} formColor={form ? undefined : false} focusNodes={focusNodes} pinMode={prefs.pinMode} showPins={prefs.showPins} />}
          <p className="sim-mode-note small muted" data-testid="sim-mode-note">{modeText(mode, kind, status?.hollow)}</p>
          <div className="sim-roundbar">
            <Button className="sim-play" variant={playing ? 'default' : 'primary'} onClick={play} aria-pressed={playing}
              disabled={nRounds < 2}>{playing ? 'Pause' : 'Play'}</Button>
            {isProject ? (
              <Slider label="Assemble up to" min={0} max={pieceSteps.length - 1} value={pieceStep}
                onChange={(v) => { setPlaying(false); setFocusJoin(null); setRound(pieceSteps[v].lastRound); }}
                format={(v) => `${pieceSteps[v]?.name ?? ''} (${v + 1} of ${pieceSteps.length})`} />
            ) : (
              <Slider label="Show up to" min={0} max={Math.max(0, nRounds - 1)} value={round}
                onChange={(v) => { setPlaying(false); setRound(v); }}
                format={(v) => (rowsAndRounds ? chartStepLabel(pattern.graph.rounds, v) : `${pattern.graph.rounds[v]?.label ?? v + 1} (${v + 1} of ${nRounds})`)} />
            )}
          </div>
          <Legend by={asYarn ? 'yarn' : prefs.colorBy} asYarn={asYarn} nRounds={nRounds} kind={kind} palette={palette} scale={status?.strainScale ?? 0.1} yarn={pattern.meta.palette}
            pieces={isProject ? pattern.graph.pieces!.map((p) => p.name) : undefined}
            border={pattern.graph.rounds.some((r, i) => r.kind === 'round' && pattern.graph.rounds[i - 1]?.kind === 'row')} />
        </div>

        <aside className="sim-side">
          {/* (stuffed, on a ball or on a form nothing is judged as an assembly) */}
          {isProject && (proj || !(mode === 'stuffed' || mode === 'ball' || mode === 'form')) && (
            <Card className="sim-project">
              <h2 className="ui-card__title">Assembly</h2>
              {proj && kind.closed ? <ClosedAssembly proj={proj} focusJoin={focusJoin} setFocusJoin={setFocusJoin} /> : proj ? (
                <>
                  <p className="sim-explain">
                    <ShapeBadge shape={proj.overall === 'flat' ? 'flat' : 'ruffle'} qualifier="tendency">{proj.overall === 'flat' ? 'tends to lie flat' : 'tends not to lie flat'}</ShapeBadge>{' '}
                    {proj.pieces.filter((p) => p.role === 'piece').length} pieces · {proj.pieces.filter((p) => p.role === 'piece' && p.metric.class === 'flat').length} lie flat
                    {' · '}{joinCount(proj.joins)}
                  </p>
                  {proj.joins.length > 0 && <h3 className="sim-subtitle small">Joins and seams — tap one to show it</h3>}
                  <ul className="sim-joins">
                    {proj.joins.map((j, k) => (
                      <li key={k}>
                        <button type="button" className="sim-join" aria-pressed={focusJoin === k} data-verdict={j.verdict}
                          onClick={() => setFocusJoin(focusJoin === k ? null : k)}>
                          {j.onePoint && j.verdict === 'flat' ? null : <ShapeBadge shape={j.verdict === 'flat' ? 'flat' : j.verdict === 'puckers' ? 'cup' : 'ruffle'} qualifier="tendency">{j.verdict === 'flat' ? 'flat' : j.verdict}</ShapeBadge>}
                          <span>{j.message}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {proj.pieces.some((p) => p.metric.class !== 'flat') && (
                    <p className="small muted">Not flat: {proj.pieces.filter((p) => p.metric.class !== 'flat').map((p) => `${p.name} (${p.metric.class})`).join(', ')}.</p>
                  )}
                  {proj.border && <p className="small muted">Border: {regionsSentence(proj.border)}</p>}
                </>
              ) : <p className="small muted">Assembling…</p>}
            </Card>
          )}
          <Card className="sim-blocking">
            <h2 className="ui-card__title">Blocking</h2>
            {blocked ? (
              blk ? (
                blk.flat ? (
                  <>
                    <BlockVerdict flat={blk.flat} />
                    <BlockExplain flat={blk.flat} kind={kind} />
                    {!reliability && blk.flat.verdict !== 'not judged' && <RoundStrains rounds={blk.flat.rounds} labels={pattern.graph.rounds.map((r) => r.label)} kind={kind} />}
                  </>
                ) : (
                  <>
                    <p className="sim-verdict" data-verdict={blk.verdict}><Icon name={blk.verdict === 'impossible' || blk.verdict === 'unjudged' ? 'alert' : 'check'} size={18} />{blk.message}</p>
                    <p className="small muted">
                      Mean strain {(blk.meanAbsStrain * 100).toFixed(1)} %, max {(blk.maxAbsStrain * 100).toFixed(0)} %;
                      {' '}{(blk.buckleFraction * 100).toFixed(1)} % of the course compressed more than {(simConfig.block_buckle_strain * 100).toFixed(0)} %.
                    </p>
                  </>
                )
              ) : <p className="small muted">{held ? 'Not started: this piece is large. Use “Run anyway” on the view to pin it out.' : 'Pinning it out…'}</p>
            ) : (
              <p className="small muted">Switch to <strong>Blocked</strong> to pin the piece out from a flat layout of its stitches and see whether it can be blocked flat and how hard it has to be stretched.</p>
            )}
            <Select label="Pins" value={prefs.pinMode} onChange={(e) => setPrefs({ ...prefs, pinMode: e.target.value as PinMode })}>
              <option value="auto">Auto (points; valleys too on a deep scallop)</option>
              <option value="points">Points only</option>
              <option value="valleys">Points and valleys</option>
              <option value="every">Every loop and picot</option>
            </Select>
            <label className="sim-check small"><input type="checkbox" checked={prefs.showPins} onChange={(e) => setPrefs({ ...prefs, showPins: e.target.checked })} /> Show the pins</label>
          </Card>

          {mode === 'stuffed' && hat ? <HatCard hat={hat} report={status?.stuffed} /> : mode === 'stuffed' ? <StuffedCard choice={stuff} onChange={setStuff} report={status?.stuffed} /> : mode === 'ball' ? <BallCard report={status?.ball} graph={pattern.graph} shown={balloon} onShown={setBalloon} /> : mode === 'form' ? <FormCard report={status?.form} graph={pattern.graph} shown={form} onShown={setForm} /> : <Card>
            <h2 className="ui-card__title">Shape</h2>
            <dl className="sim-shape">
              <dt>{shapeRowLabel(mode, status?.hollow)}</dt>
              <dd>
                {m ? <><ShapeBadge shape={m.class} qualifier="tendency">{`tends to ${m.class === 'flat' ? 'lie flat' : m.class}`}</ShapeBadge><span className="small" title={shapeMeasures(m).title} data-testid="sim-shape-measures">{shapeMeasures(m).text}</span>
                  {approximate && <Badge tone="warning" title={unsettled ? undefined : APPROX_FAST_TITLE}>{unsettled ? APPROX_UNSETTLED : APPROX_FAST}</Badge>}</>
                  : <span className="small muted">{status?.phase === 'error' ? 'failed' : blocked ? BLOCKED_SHAPE_NOTE : held ? 'not started (large piece)' : 'solving…'}</span>}
              </dd>
              <dt>{ruleName}</dt>
              <dd>
                {analyticRound && analyticRound.class !== 'n/a'
                  ? <><ShapeBadge shape={analyticRound.class}>{analyticRound.class === 'flat' && verdictLabel(analyticRound) !== 'flat' ? verdictLabel(analyticRound) : undefined}</ShapeBadge>{analyticRound.shape === 'circle' && <span className="small">{pct(analyticRound.e)}</span>}</>
                  : <Badge>n/a</Badge>}
              </dd>
              {m && <><dt>Size</dt><dd className="small" title={sizeWords(m).title}>{sizeWords(m).text}</dd></>}
            </dl>
            {status?.regions && round === nRounds - 1 && (
              <div className="sim-regions" data-overall={status.regions.overall}>
                <p className="sim-explain">{regionsSentence(status.regions)}</p>
                <ul className="sim-regions__list">
                  <li><ShapeBadge shape={status.regions.body.class === 'flat' ? 'flat' : 'cup'} qualifier="tendency">{status.regions.body.class === 'flat' ? 'flat' : 'curls'}</ShapeBadge> {status.regions.kind === 'rows' ? 'Body (rows)' : 'Body'}</li>
                  {status.regions.sides.map((sd) => (
                    <li key={`s${sd.index}`}><ShapeBadge shape={sd.class === 'flat' ? 'flat' : sd.class === 'waves' ? 'ruffle' : 'cup'} qualifier="tendency">{sd.class}</ShapeBadge> {sd.label}
                      <span className="small muted"> {sd.excess >= 0 ? '+' : '−'}{Math.abs(sd.excess * 100).toFixed(0)} % edge length</span></li>
                  ))}
                  {status.regions.corners.map((c) => (
                    <li key={`c${c.index}`}><ShapeBadge shape={c.class === 'flat' ? 'flat' : c.class === 'ruffle' ? 'ruffle' : 'cup'} qualifier="tendency">{c.class}</ShapeBadge> {c.label} corner
                      <span className="small muted"> {c.perCorner >= 0 ? '+' : '−'}{Math.abs(c.perCorner).toFixed(1)} st</span></li>
                  ))}
                </ul>
              </div>
            )}
            {m && (
              <p className="sim-explain">
                {pattern.graph.rounds[round]?.label ?? 'This round'}: the simulated piece {CLASS_WORD[m.class]}
                {m.class === 'flat' ? '' : m.class === 'cup' ? ` (about ${Math.round(m.A * 100)} % as deep as its size)` : ` (the edge waves by about ${Math.round(m.W * 100)} % of its size)`}.
                {' '}{explanation ?? checkAgrees(analyticRound?.shape, approximate)}
              </p>
            )}
            {approximate && (
              <p className="sim-explain sim-approx" role="note">
                <Icon name="alert" size={16} />{' '}
                {unsettled
                  ? 'Approximate — the solver did not fully settle (it hit its iteration limit), so the shape and its depth and edge-wave measures may still change. Treat them as a rough tendency.'
                  : 'Approximate — this large piece was solved to a looser tolerance, so its depth and edge-wave measures are rough and a shape with several stable forms may settle differently.'}
              </p>
            )}
            {closedNote && <p className="sim-explain muted">{closedNote}</p>}
            {analyticRound && analyticRound.class !== 'n/a' && (analyticRound.class !== 'flat' || analyticRound.slackOnly || analyticRound.afterBlocking || analyticRound.shape !== 'circle') && (
              <p className="sim-explain muted">{plainFlatness(analyticRound.message)}</p>
            )}
          </Card>}

          <Card>
            <h2 className="ui-card__title">Display</h2>
            {!asYarn && <Select label="Colour" value={prefs.colorBy} onChange={(e) => setPrefs({ ...prefs, colorBy: e.target.value as ColorBy })}>
              <option value="round">By round</option>
              <option value="strain">By strain (stretched / compressed)</option>
              <option value="flatness">By flatness check of each round</option>
              {pattern.graph.nodes.some((n) => n.color !== undefined) && <option value="yarn">By yarn colour</option>}
              {isProject && <option value="piece">By piece</option>}
            </Select>}
            <Select label="Yarn & hook" value={prefs.paramsId} onChange={(e) => setPrefs({ ...prefs, paramsId: e.target.value })}>
              <option value="">Auto ({auto.selected.label})</option>
              {paramsFile.sets.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </Select>
          </Card>

          <Card>
            <h2 className="ui-card__title">How to read this</h2>
            <p className="small">{asYarn
              ? 'The stitches are drawn as yarn at the places the simulation gives them. For colours by round, strain or flatness, choose Stitch map.'
              : 'Each stitch is a post from where it was worked to its top; the yarn runs through the tops. Thin grey arcs are chain loops.'} Drag to turn, pinch or scroll to zoom, two fingers to pan.</p>
            <ul className="sim-limits">
              <li>{asYarn ? 'Only the places of the stitches are calculated; the yarn is drawn on them. Its thickness is typical for the yarn, and it does not push back where stitches crowd.' : 'Stitch-level springs, not yarn: it shows the shape, not the drape or the texture.'}</li>
              <li>Typical stitch sizes for the chosen yarn and hook (estimated, not measured); your tension will differ.</li>
              <li>{mode === 'ball'
                ? 'No gravity and no self-collision. The balloon only holds the stitches out: they slide over it freely, and neither starch nor the rubber giving way is part of it.'
                : mode === 'form'
                ? 'No gravity and no self-collision. The lace slides over its form freely; only its last round there is held, at the foot, and on a jar not even that. Starch is not part of it. The edge past the foot is not held up by anything.'
                : mode === 'stuffed'
                ? 'No gravity and no self-collision. The filling pushes evenly, like air: it does not clump, and it cannot be packed tighter in one place.'
                : 'No gravity, no stuffing, and no self-collision: strong ruffles may pass through themselves, and closed shapes relax like an empty bag.'}</li>
              {intended && <li>There is no Stuffed view: this piece is meant to lie flat, so it has no inside to stuff.</li>}
              {mode !== 'stuffed' && mode !== 'ball' && mode !== 'form' && <><li>It reacts to mismatches of a few percent; the stitch-count check allows ±{Math.round(simConfig.flatness.tol * 100)} %. When they differ, neither is the final word: the 3D shape is a tendency, not a verdict.</li>
              <li>Ruffled and closed shapes have several stable forms; the one shown is one of them.</li></>}
            </ul>
            {status && (
              <p className="small muted">
                {status.nNodes} stitches · {status.renderer === 'webgl' ? '3D' : 'flat projection'}
                {status.accuracy === 'fast' && mode !== 'stuffed' && mode !== 'ball' && mode !== 'form' && ' · large piece: solved to a looser tolerance, so the shape measures are approximate'}
                {status.converged === false && ' · did not fully settle'}
              </p>
            )}
          </Card>
        </aside>
      </div>
    </Page>
  );
}

/** Per-round strain of the blocked piece: where it is too full (compressed) or stretched. */
function RoundStrains({ rounds, labels, kind }: { rounds: { round: number; course: number | null; wale: number | null; judged: boolean }[]; labels: string[]; kind: PieceKind }) {
  const shown = rounds.filter((r) => r.course !== null && Math.abs(r.course) >= 0.03);
  if (!shown.length) return <p className="small muted">Every {kind.rows ? 'row' : 'round'} lies at its own length when pinned (within 3 %).</p>;
  return (
    <ul className="sim-roundstrain small" aria-label="Strain per round when pinned">
      {shown.map((r) => (
        <li key={r.round} data-sign={r.course! < 0 ? 'compressed' : 'stretched'}>
          <span>{labels[r.round] ?? `Rnd ${r.round + 1}`}</span>
          <span className="sim-roundstrain__bar"><span style={{ width: `${Math.min(100, Math.abs(r.course!) * 400)}%` }} /></span>
          <span>{r.course! < 0 ? `${Math.round(-r.course! * 100)} % too full` : `stretched ${Math.round(r.course! * 100)} %`}{r.judged ? '' : ' (round into the ring: not judged)'}</span>
        </li>
      ))}
    </ul>
  );
}

const fmtPct = (x: number) => `${x < 0.1 ? (x * 100).toFixed(1) : Math.round(x * 100)} %`;
const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)} % length`;

function Legend({ by, asYarn, nRounds, kind, palette, scale, border, yarn, pieces }: { by: ColorBy; asYarn?: boolean; nRounds: number; kind: PieceKind; palette: Palette; scale: number; border?: boolean; yarn?: { key: string; name: string; hex?: string }[]; pieces?: string[] }) {
  const joins = pieces ? <li><span className="sim-swatch" style={{ background: toCss(palette.join) }} />joins and seams</li> : null;
  if (by === 'piece' && pieces) {
    return (
      <ul className="sim-legend" aria-label="Legend">
        {pieces.slice(0, 12).map((n, k) => <li key={k}><span className="sim-swatch" style={{ background: toCss(pieceColor(k, palette)) }} />{n}</li>)}
        {pieces.length > 12 && <li>…</li>}
        {joins}
      </ul>
    );
  }
  if (by === 'yarn' && yarn?.length) {
    return (
      <ul className="sim-legend" aria-label="Legend">
        {yarn.map((e) => <li key={e.key}><span className="sim-swatch" style={{ background: e.hex ?? '#b9b2a6' }} />{e.key} {e.name}</li>)}
      </ul>
    );
  }
  if (asYarn) return null;   // one plain yarn: nothing to explain
  if (by === 'strain') {
    const grad = `linear-gradient(90deg, ${toCss(palette.compression)}, ${toCss(palette.neutral)}, ${toCss(palette.tension)})`;
    return (
      <ul className="sim-legend" aria-label="Legend">
        <li>compressed −{fmtPct(scale)}<span className="sim-ramp" style={{ background: grad }} />stretched +{fmtPct(scale)}</li>
      </ul>
    );
  }
  if (by === 'flatness') {
    return (
      <ul className="sim-legend" aria-label="Legend">
        <li><span className="sim-swatch" style={{ background: 'var(--shape-flat)' }} />round lies flat</li>
        <li><span className="sim-swatch" style={{ background: 'var(--shape-cup)' }} />too few stitches (cups)</li>
        <li><span className="sim-swatch" style={{ background: 'var(--shape-ruffle)' }} />too many (ruffles)</li>
      </ul>
    );
  }
  return (
    <ul className="sim-legend" aria-label="Legend">
      <li><span className="sim-swatch" style={{ background: toCss(roundColor(0, nRounds, palette)) }} />odd {unitWord(kind)}</li>
      <li><span className="sim-swatch" style={{ background: toCss(roundColor(1, nRounds, palette)) }} />even {unitWord(kind)}</li>
      {border && <li><span className="sim-swatch" style={{ background: toCss(roundColor(0, nRounds, palette, true)) }} />border rounds</li>}
      <li><span className="sim-swatch" style={{ background: toCss(palette.chain) }} />chain loops, slip stitches</li>
      {joins}
    </ul>
  );
}

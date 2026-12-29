/** What the blanket comes to: the picture, the written pattern, the chart, the yarn and the time, how it lies in 3D, and the sheets to print. */
import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PatternPanel } from '@/app/PatternToRead';
import { usePageWords, useDesignText } from '@/app/pageTerms';
import { MOTIF_JOINS, type BlanketDesign, type BlanketSpec } from '@/core/blanket';
import { plainFlatness } from '@/core/flatness';
import type { RegionReport } from '@/core/sim';
import { ChartSheet } from '@/features/chart/ChartSheet';
import { ChartView } from '@/features/chart/ChartView';
import type { SimStatus } from '@/features/sim/SimView';
import { YarnPanel } from '@/features/yarn/YarnPanel';
import type { Terms } from '@/store';
import { Badge, Button, Icon, ShapeBadge, Slider, toast } from '@/ui';
import type { Edit } from './Controls';
import { motifsMake } from './motifSize';
import { BlanketPreview } from './Preview';
import { readBlanket } from './read';
import type { Units } from './state';
import { askedFor, finished, isTooBig, madeOf, many, timeWords, TOO_BIG_TEXT, type BlanketYarn } from './words';
import { sectionsIn, stitchCounts } from './withProject';

const SimView = lazy(() => import('@/features/sim/SimView').then((m) => ({ default: m.SimView })));

export type BlanketTab = 'change' | 'pattern' | 'chart' | 'yarn' | 'sim';
export const Wait = () => <p className="ds-small" role="status">Working it out…</p>;
/** A blanket that is shown: always the one the settings ask for, or, while that is worked out, the one before with its own settings. */
export interface Shown { design: BlanketDesign; spec: BlanketSpec; /** in the terms of the page, as it is saved and copied */ text: string; terms: Terms; units: Units; yarn: BlanketYarn; title: string }

/* ---- the piece ---- */
export const Picture = ({ design, spec, label }: { design: BlanketDesign; spec: BlanketSpec; label: string }) => <div className="bk-stage"><BlanketPreview design={design} spec={spec} label={label} /></div>;

const usedColours = (design: BlanketDesign, spec: BlanketSpec) => spec.palette.filter((c) => design.counts.byColor[c.key] || design.motif?.joinColor === c.key || design.motif?.colorways.some((w) => w.rounds.includes(c.key)));

/* ---- the pattern ---- */
/** The letters mean nothing until somebody has said so. */
const lettersIn = (d: BlanketDesign, spec: BlanketSpec) => (usedColours(d, spec).length < 2 ? undefined
  : d.motif ? 'The letter after the number of a round stands for a colour. It is not the same for every one: “Each one” says which colour to take.'
    : `The letter after the number of a ${spec.construction === 'rect' ? 'row or round' : 'round'} is its colour. It stays until the next letter.`);
/** Good to know before it is begun: what the designer says of this stitch, this border, this size. */
const Know = ({ design }: { design: BlanketDesign }) => {
  const say = usePageWords('blanket'); // (what a blanket of squares says there of itself stands with the colourways)
  return design.checks.notes.length > 0 && !design.motif ? <ul className="bk-notes">{design.checks.notes.map((n) => <li key={n}>{say(plainFlatness(n))}</li>)}</ul> : null;
};
export const BeforeYouStart = ({ design, spec, units }: Shown) => {
  const letters = lettersIn(design, spec);
  return (<>
    <p><strong>Estimated:</strong> {finished(design, units)}, in {design.params.label}. The size comes from {spec.gauge?.sts && spec.gauge.rows ? 'your own gauge' : 'usual stitch sizes; yours may differ, so make a swatch first'}.</p>
    <p>Colours: {usedColours(design, spec).map((c) => `${c.name} (${c.key})`).join(', ')}.{letters && ` ${letters}`}</p>
    <Know design={design} />
  </>);
};

/** Of a blanket from squares: which colours each kind takes, and how many of it. */
export function Colourways({ design, spec }: { design: BlanketDesign; spec: BlanketSpec }) {
  const m = design.motif!, name = (k: string) => spec.palette.find((p) => p.key === k);
  return (
    <section aria-label="Colourways">
      <h3 className="ds-h2">Colourways</h3>
      <p className="ds-small">{design.checks.notes[0]?.replace(/motifs?/, (w) => (m.shape === 'hexagon' ? 'hexagon' : 'square') + (w.endsWith('s') ? 's' : ''))}</p>
      <table className="bk-table">
        <thead><tr><th>Colourway</th><th>Rounds, from the centre out</th><th className="bk-num-col">How many</th></tr></thead>
        <tbody>{m.colorways.map((cw) => (
          <tr key={cw.index}><td>{cw.index + 1}</td>
            <td><span className="bk-cw">{cw.rounds.map((k, i) => <i key={i} title={name(k)?.name} style={{ background: name(k)?.hex }}><span>{k}</span></i>)}</span></td>
            <td className="bk-num-col">{m.totals[cw.index]}</td></tr>))}</tbody>
      </table>
    </section>
  );
}

/** The compiled project of a blanket from squares: that its joins are checked, and how each one joins. */
function Joined({ design, spec }: { design: BlanketDesign; spec: BlanketSpec }) {
  const say = usePageWords('blanket'), project = design.project;
  if (!project) return <p className="ds-small">{say(MOTIF_JOINS.find((j) => j.id === spec.motif.join)?.text ?? '')}</p>;
  return (
    <div className="bk-project-note">
      <p className="ds-small bk-joins" data-ok={project.tone === 'ok' || undefined}><Icon name={project.tone === 'ok' ? 'check' : 'alert'} size={16} /> <span>{say(project.badge)}</span></p>
      {project.errors.map((e, i) => <p key={i} className="small bk-warn">{e}</p>)}
      {project.words.length > 0 && (
        <div className="bk-written">
          <p className="small"><Badge tone="warning">Written instructions only</Badge> not charted or checked: these joins are in words, not in the compiled pattern, chart, counter or 3D view.</p>
          <ul className="small">{project.words.map((e, i) => <li key={`w${i}`}>{e}</li>)}</ul>
        </div>
      )}
      {project.guide.length > 0 && (
        <details className="ptr-fold">
          <summary><b>How each one joins</b> <span>{project.guide[0].label}</span></summary>
          <ol className="bk-guide">{project.guide.map((g, i) => <li key={i}><b>{g.label}</b> <span className="muted">({g.names})</span>{g.text && <p className="bk-guide__rnd">{say(g.text)}</p>}</li>)}</ol>
        </details>
      )}
    </div>
  );
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const copyText = (text: string) => { void navigator.clipboard.writeText(text).then(() => toast('Pattern copied'), () => toast('Copy failed', { tone: 'error' })); };
/** What the check has covered. */
const checkedWords = (d: BlanketDesign, spec: BlanketSpec) => (d.warnings.some((w) => w.startsWith('Pattern check')) ? 'Not every line adds up' : d.project?.status === 'ok' ? 'Checked: every round and join counts out'
  : d.compiled === 'full' ? `Checked: every ${spec.construction === 'rect' ? 'row and round' : 'round'} counts out` : 'Checked on a small piece of it');
/** The stitches in words, with what else is worked. */
function stitchWords(d: BlanketDesign, say: (t: string) => string): string {
  const c = stitchCounts(d); return `${many(c.stitches, 'stitch', 'stitches')}${c.joins === undefined ? '' : ` (${c.joins.toLocaleString('en')} of them join the ${d.motif?.shape ?? 'square'}s)`}, ${c.nodes.toLocaleString('en')} with chains and ${say('sl sts')}`;
}
/** The size with the joins, as a blanket from squares says it. */
const withJoins = ({ design: d, units }: Shown) => (d.motif ? `${motifsMake({ shape: d.motif.shape, rounds: d.motif.lines.length, cols: d.motif.grid[0].length, rows: d.motif.grid.length, acrossCm: d.motif.acrossMm / 10, ...d.size.achieved }, units)}, with the joins.` : '');
/** The text by itself says one square and no joins where the whole could not be put together. */
const joining = ({ design, terms }: Shown) => (design.motif && design.project?.status !== 'ok' ? sectionsIn(design, terms).find((s) => s.kind === 'joining')?.text : undefined);

export function Written({ shown, now, earlier }: { shown: Shown; /** it is the pattern of the settings */ now: boolean; /** the one of the settings could not be made */ earlier: boolean }) {
  const { design, spec, text, terms, units, yarn } = shown, say = usePageWords('blanket'), read = useMemo(() => readBlanket(text), [text]), letters = lettersIn(design, spec), used = usedColours(design, spec), big = isTooBig(design), words = useMemo(() => blanketWords(say), [say]);
  const to = (name: string) => { const el = [...document.querySelectorAll('.bk-page .ptr section')].find((s) => s.getAttribute('aria-label') === name); if (!el) return; const fold = el.querySelector<HTMLDetailsElement>('details.ptr-part'); if (fold) fold.open = true; el.scrollIntoView({ block: 'start' }); };
  return (
    <PatternPanel text={text} read={read} words={words} ready={now} checked={checkedWords(design, spec)} terms={terms} termsPage="blanket" onCopy={() => copyText(text)}
      draft={earlier ? { badge: 'An earlier design', note: 'This is not the pattern of your settings: that one could not be made.' } : { badge: 'Working it out…', note: 'This is not yet the pattern of your settings: the new one is being worked out.' }}
      threads={used.map((c) => ({ mark: c.key, name: c.name, hex: c.hex }))}
      needs={{ now: `${yarn.value}, ${finished(design, units)}`, body: <Facts shown={shown} /> }}
      safety={<div className="bk-before">
        {design.motif && <><Colourways design={design} spec={spec} /><Joined design={design} spec={spec} /></>}
        {joining(shown) && <p className="ds-small">{joining(shown)}</p>}
        <Know design={design} />
        {letters && <p className="ds-small">{letters}</p>}
        {big && <p className="ds-small">{TOO_BIG_TEXT} <Link to="/counter/tally">Open the tally counter</Link>.</p>}
        {read.parts.length > 1 && <p className="bk-goto">Go to {read.parts.map((p, i) => <button key={i} type="button" className="ds-link" onClick={() => to(p.name!)}>{p.name}</button>)}</p>}
      </div>}>
      <p className="ds-small">{design.project?.status === 'ok' ? `The whole blanket stands in one pattern: ${say(`${stitchCounts(design).nodes.toLocaleString('en')} stitches, chains and sl sts`)} with the joins${design.project.scaled ? ', checked on pieces of it that stand for the rest' : ', all of them checked'}.`
        : design.compiled === 'full' ? `${design.counts.nodes.toLocaleString('en')} stitches and chains, all of them checked.` : 'The text is whole. It was checked on a small piece, because the blanket is too large to be built stitch by stitch here.'}</p>
    </PatternPanel>
  );
}
/** Short words of blankets that the shared list does not have. */
export const blanketWords = (say: (t: string) => string): [string, string][] => [['v-st', `V-stitch: ${say('1 dc, ch 1 and 1 dc in the same place')}`], [say('rsc'), say('reverse single crochet: worked backwards, without turning')], ['row', 'a “row end” is the side of the first or last stitch of a row']];

function Facts({ shown }: { shown: Shown }) {
  const { design, spec, units, yarn } = shown, say = usePageWords('blanket'), asked = spec.construction === 'motif' && spec.size.widthCm === design.size.achieved.widthCm ? undefined : askedFor(design, spec, units);
  return (
    <dl className="ds-facts">
      <dt>Size</dt><dd><strong>{finished(design, units)}</strong>{asked && ` (asked for: ${asked} ${units})`}. Estimated, not measured. {withJoins(shown)}</dd>
      <dt>Yarn</dt><dd>{design.params.label}. {cap(yarn.value)}, without spare yarn. How much of each colour, and how many balls with some to spare, is under “Yarn”.</dd>
      <dt>Work</dt><dd>{madeOf(design, spec)}, {stitchWords(design, say)}</dd>
      <dt>Time</dt><dd>{timeWords(design)} at {spec.spm ?? 20} stitches a minute, which is a guess: set yours under “Yarn”.</dd>
    </dl>
  );
}

/* ---- the chart, and the piece in 3D: of a small piece, except for a blanket of few squares ---- */
const viewOf = (d: BlanketDesign) => d.project?.view ?? d.swatch;
/** "Swatch: the first 6 rounds of the hexagon — not the whole blanket." beside words that say the rest. */
const pieceNote = (d: BlanketDesign) => d.swatchNote.replace(' — not the whole blanket', '').replace(/^Swatch: (.)/, (_, c: string) => c.toUpperCase());
function WhichPiece({ design }: { design: BlanketDesign }) {
  const say = usePageWords('blanket'), whole = design.project?.view && !design.project.viewPatch;
  return <p className="ds-small"><Badge tone={whole ? 'ok' : 'info'}>{whole ? 'the whole blanket' : design.project?.view ? 'a corner of the blanket' : 'a small piece, not the whole blanket'}</Badge>{' '}
    {design.project?.view ? `The ${design.motif?.shape ?? 'square'}s as they are joined${whole ? '' : ': the corner of the blanket'}.` : say(pieceNote(design))} It shows the way it is made; how the whole will look is in the picture of the blanket.</p>;
}
function PieceInWords({ design, terms }: { design: BlanketDesign; terms: Terms }) {
  const text = useDesignText(design.swatchText, terms);
  return <details className="ptr-fold"><summary><b>{design.motif ? `One ${design.motif.shape}` : 'This piece'}, written out</b> <span>to try it first</span></summary><pre className="bk-code" tabIndex={0}>{text}</pre></details>;
}
export function Chart({ shown: { design, spec, terms } }: { shown: Shown }) {
  const p = viewOf(design);
  return (<>
    <WhichPiece design={design} />
    {p ? <div className="bk-chart"><ChartView pattern={p} params={design.params} terms={terms} showFlatness={spec.construction !== 'rect'} /></div> : <p className="ds-small">There is no chart of this one.</p>}
    <PieceInWords design={design} terms={terms} />
  </>);
}
export function InSpace({ shown: { design, terms } }: { shown: Shown }) {
  // the 3D view's verdict on the body, each side and each corner, read from its status (B4)
  const [sim, setSim] = useState<{ regions?: RegionReport; phase?: string; approx?: boolean } | undefined>();
  // "Check how it lies" asks the view for the relaxed (free) state, where the regions are judged; the
  // view's own Blocked / On a table / Free control still works
  const [relaxed, setRelaxed] = useState(false), p = viewOf(design);
  const onStatus = useCallback((st: SimStatus) => {
    setSim((cur) => {
      const regions = st.regions ?? st.project?.border ?? undefined, next = { regions, phase: st.phase, approx: st.converged === false || st.accuracy === 'fast' };
      return cur && cur.regions === next.regions && cur.phase === next.phase && cur.approx === next.approx ? cur : next;
    });
  }, []);
  useEffect(() => { setSim(undefined); }, [design]);
  return (<>
    <WhichPiece design={design} />
    {p ? <div className="bk-sim"><Suspense fallback={<Wait />}><SimView pattern={p} params={design.params} controls onStatus={onStatus} {...(relaxed ? { blocked: false } : {})} /></Suspense></div> : <p className="ds-small">There is no 3D view of this one.</p>}
    {p && <Regions sim={sim} relaxed={relaxed} onRelax={() => setRelaxed(true)} whole={!!design.project?.view && !design.project.viewPatch} />}
    <PieceInWords design={design} terms={terms} />
  </>);
}

/** "+3", "−0.5", "±0" (no "−0.0"). */
const signed = (x: number, d: number) => { const t = Math.abs(x).toFixed(d); return Number(t) === 0 ? '±0' : `${x > 0 ? '+' : '−'}${t}`; };
const SIDE_WORD: Record<string, string> = { flat: 'flat', waves: 'waves', puckers: 'puckers' };
const CORNER_WORD: Record<string, string> = { flat: 'flat', cup: 'cups', ruffle: 'ruffles' };
/** The 3D view's verdict per region, body, each side, each corner (core/sim regionShape, via the SimView status): issue B4. */
function Regions({ sim, relaxed, onRelax, whole }: { sim?: { regions?: RegionReport | null; phase?: string; approx?: boolean }; relaxed: boolean; onRelax: () => void; whole: boolean }) {
  const r = sim?.regions, what = whole ? 'blanket' : 'piece';
  const badge = (cls: string) => (cls === 'flat' ? 'flat' : cls === 'waves' || cls === 'ruffle' ? 'ruffle' : 'cup') as 'flat' | 'cup' | 'ruffle';
  return (
    <section className="bk-regions" aria-label="How it lies, side by side">
      <div className="bk-regions__head">
        <h3 className="ds-h2">How it lies, side by side</h3>
        {r && <ShapeBadge shape={r.overall === 'flat' ? 'flat' : 'ruffle'}>{r.overall === 'flat' ? 'lies flat' : 'not flat'}</ShapeBadge>}
        {r && sim?.approx && <Badge tone="outline">approximate</Badge>}
      </div>
      {!r && (
        <div className="bk-regions__cta">
          <p className="ds-small">{relaxed && sim?.phase !== 'ready' && sim?.phase !== 'error' ? 'Working out the 3D view…' : relaxed ? 'Nothing to tell by sides for what is shown: that is told of the piece left free (“Free” in the 3D view), and a piece without sides and corners has none.'
            : `Let the ${what} lie free, as it comes off the hook, and the body, each side and each corner are looked at by themselves. It shows what it tends to do, no more.`}</p>
          {(!relaxed || sim?.phase === 'ready') && <Button size="sm" icon="cube" onClick={onRelax}>Check how it lies</Button>}
        </div>
      )}
      {r && (
        <ul className="bk-regions__list">
          <li><ShapeBadge shape={r.body.class === 'flat' ? 'flat' : 'cup'}>{r.body.class === 'flat' ? 'flat' : 'curls'}</ShapeBadge><span>{r.kind === 'rows' ? 'Body (the rows)' : 'Body'}</span></li>
          {r.sides.map((sd) => <li key={`s${sd.index}`}><ShapeBadge shape={badge(sd.class)}>{SIDE_WORD[sd.class] ?? sd.class}</ShapeBadge><span>{sd.label}</span><span className="small muted">{signed(sd.excess * 100, 0)} % edge length</span></li>)}
          {r.corners.map((c) => <li key={`c${c.index}`}><ShapeBadge shape={badge(c.class)}>{CORNER_WORD[c.class] ?? c.class}</ShapeBadge><span>{c.label} corner</span><span className="small muted">{signed(c.perCorner, 1)} st</span></li>)}
        </ul>
      )}
      {r && <p className="ds-small">From the 3D view of the {whole ? 'whole blanket' : 'small piece'}, left free. It is a second way of looking, with its own errors; the checks under “Border” count the stitches of the edge instead.</p>}
    </section>
  );
}

/* ---- yarn and time ---- */
export function YarnAndTime({ shown, edit, spm }: { shown: Shown; edit: Edit; spm: number }) {
  const { design, spec, yarn } = shown, labels = useMemo(() => Object.fromEntries(spec.palette.map((c) => [c.key, { label: `${c.key} · ${c.name}`, css: c.hex }])), [spec.palette]);
  return (<>
    <YarnPanel estimate={yarn.est} params={design.params} title={null} colorLabels={labels} />
    <section className="bk-time" aria-label="Time">
      <h3 className="ds-h2">Time</h3>
      <p>{timeWords(design)} <span className="ds-small">for {many(stitchCounts(design).stitches, 'stitch', 'stitches')}, breaks not counted</span></p>
      <Slider label="My speed" min={5} max={60} value={spm} onChange={(v) => edit({ spm: v })} format={(v) => `${v} stitches a minute`} hint="Only the time goes by it." />
    </section>
  </>);
}

/* ---- on paper ---- */
export function PrintSheet({ shown }: { shown: Shown }) {
  const { design, spec, text, terms, units, yarn, title } = shown, say = usePageWords('blanket'), r = useMemo(() => readBlanket(text), [text]), used = usedColours(design, spec), many1 = used.length > 1, letters = lettersIn(design, spec), of = (k: string) => used.find((c) => c.key === k);
  const checks = [...design.checks.edges.map((e) => e.message), ...design.checks.polygon.filter((e) => e.class !== 'flat' && !e.intended).map((e) => e.message)];
  const inkOf = (k: string): ReactNode => <>({k}){of(k) && !design.motif && ` ${of(k)!.name}`}</>;
  return (
    <div className="bk-sheet"><style>{'@page { margin: 14mm; }'}</style>
      <div className="bk-sheet__top"><div className="bk-sheet__pic"><BlanketPreview design={design} spec={spec} label={`${title}, as it will look`} /></div>
        <div><h1>{title}</h1>
          <p><strong>{finished(design, units)}</strong>, {madeOf(design, spec)}, {stitchWords(design, say)}. {withJoins(shown)}</p>
          <p>{design.params.label}. {cap(yarn.value)}, without spare yarn. Size and yarn are estimated from {spec.gauge?.sts && spec.gauge.rows ? 'your gauge' : 'usual stitch sizes'}, not measured.</p>
          <table><thead><tr><th>Colour</th><th>Yarn</th><th>Balls, with some to spare</th></tr></thead><tbody>
            {used.map((c) => { const y = yarn.byColor.find((x) => x.key === c.key); return <tr key={c.key}><td><b>{c.key}</b> {c.name}</td><td>{y ? `${y.length}, ${y.weight}` : ''}</td><td>{y?.balls}</td></tr>; })}
          </tbody></table>
          <p>Written in {terms} terms.{many1 && letters && ` ${letters}`}</p></div></div>
      <Know design={design} />
      {design.motif && <div className="bk-sheet__ways"><h2>Colourways</h2><p>{design.motif.colorways.map((cw) => `${cw.index + 1}: ${many(design.motif!.totals[cw.index], 'piece')}, from the centre out ${cw.rounds.join(' ')}`).join('. ')}.</p>{joining(shown) && <p>{joining(shown)}</p>}</div>}
      {design.project && design.project.words.map((w) => <p key={w}>{w}</p>)}
      {r.before.map((t) => <p key={t} className="bk-sheet__note">{t}</p>)}
      {r.parts.map((p, i) => <section key={i} className={p.steps.length > 0 && p.steps.every((s) => /^(Motif|Seam) /.test(s.label ?? '') || s.kind === 'note') ? 'bk-sheet__list' : undefined}>
        <h2>{p.name}{p.make > 1 && `, make ${p.make}`}</h2>{p.lead.map((t) => <p key={t} className="bk-sheet__note">{t}</p>)}
        <div>{p.steps.map((s, k) => (s.kind === 'round' ? <p key={k} className="bk-sheet__rnd"><strong>{s.label}</strong>{many1 && s.thread && <> {inkOf(s.thread)}</>}<strong>:</strong> {s.text}{s.count && ` ${s.count}`}</p> : <p key={k} className="bk-sheet__note">{s.text}</p>))}</div></section>)}
      {r.after.map((s, k) => <p key={k}>{s.text}</p>)}
{checks.length > 0 && <p className="bk-sheet__note">How the edge fits: {checks.map((t) => say(plainFlatness(t))).join(' ')}</p>}
    </div>
  );
}
export const ChartPaper = ({ shown: { design, terms, title } }: { shown: Shown }) => {
  const p = viewOf(design), say = usePageWords('blanket');
  return p ? <><style>{'@page { margin: 14mm; }'}</style><ChartSheet className="bk-sheet" pattern={p} params={design.params} terms={terms} title={title} note={say(design.project?.view ? `The ${design.motif?.shape ?? 'square'}s as they are joined${design.project.viewPatch ? ', a corner of the blanket' : ''}.` : design.swatchNote)} /></> : null;
};

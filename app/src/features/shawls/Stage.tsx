/** The shawl itself: the picture, its measures, and whether it lies flat. */
import { lazy, Suspense, useId, useState } from 'react';
import { hash64 } from '@/app/frozen/key';
import { blockingPlan, planWords, type ShawlDesign, type ShawlSheet } from '@/core/shawl';
import { Button, Icon, Toggle } from '@/ui';
import { GrowButton } from '@/features/film/GrowButton';
import { ShawlPicture } from './ShawlPicture';
import type { Units } from './state';
import type { Known, Near, Shown } from './useShawl';
import { across, BORDER_WORDS, ideaWord, long, metres, SHAPE_WORDS, yards, yarnLine, YARN_WORDS } from './words';

const OnBoard = lazy(() => import('./OnBoard'));
/** Tells one shawl from another by its rows, for the pictures of the designs (scripts/shawl-cards.mjs). */
export const markOf = (s: Pick<ShawlSheet, 'text'>): string => hash64(s.text.split('\n').filter((l) => /^Rows? /.test(l)).join('\n'));

/** Drawing very many stitches in yarn holds a phone up for some seconds: there the person is asked first. (Trying it on the board does not, that is done aside.) */
export const asksFirst = (stitches: number, phone: boolean): boolean => phone && stitches > 16_000;
const onPhone = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

/** What the picture shows, and what is going on. The wire and the pins can be taken away from it. */
export function useStage(shown: Shown) {
  const { one } = shown, [drawn, setDrawn] = useState<Known['frame'] | null>(null), [pins, setPins] = useState(true), [asked, setAsked] = useState<Known['frame'] | null>(null);
  const ready = shown.now ? one?.frame : undefined, waits = !!ready && asked !== ready && asksFirst(one!.sheet.stitches, onPhone()), solved = waits ? undefined : ready, up = !!solved && drawn === solved;
  const state = shown.error ? 'error' as const : up ? 'ready' as const : waits ? 'waits' as const : shown.untried ? 'untried' as const : 'busy' as const;
  // while something is worked on: what it is
  const words = state !== 'busy' ? undefined : !shown.now ? 'Counting the rows…' : one?.frame ? 'Drawing the yarn…' : `Pinning it out…${shown.progress === undefined ? '' : ` ${Math.round(shown.progress * 100)}\u00a0%`}`;
  return { solved, up, state, words, /** it is on the board: this can be stopped */ pinning: state === 'busy' && shown.now && !one?.frame, pins, setPins, setDrawn, draw: () => setAsked(ready ?? null) };
}
export type At = ReturnType<typeof useStage>;

/** The picture. It fills the place it is given; what stands on it stays above the shawl (shawls.css). */
export function Stage({ shown, design, units, at }: { shown: Shown; design: ShawlDesign; units: Units; at: At }) {
  const { one } = shown, { solved, up, state } = at;
  return (
    <div className="lb-stage sh-stage" data-shawl={one ? markOf(one.sheet) : undefined} data-state={state} data-now={shown.now || undefined} role="group" aria-label={up ? 'The shawl, pinned out. Drag to turn it.' : 'The shawl'}>
      {solved && one && <Suspense fallback={null}><OnBoard key={markOf(one.sheet)} one={one} colors={design.colors} pins={at.pins} onDrawn={at.setDrawn} /></Suspense>}
      {!up && <div className="lb-stage__sketch sh-sketch" data-old={!shown.now || undefined}>{one && <ShawlPicture sketch={one.sketch} colors={one.sheet.design.colors} label={`${design.title}: ${SHAPE_WORDS[one.sheet.design.shape].label.toLowerCase()}, ${across(one.sheet.size.span, one.sheet.size.depth, units, false)}, drawn quickly`} />}</div>}
      {state === 'busy' && shown.progress !== undefined && <span className="sh-bar" aria-hidden="true"><span style={{ width: `${Math.max(3, Math.round(shown.progress * 100))}%` }} /></span>}
    </div>
  );
}
/** What stands on the picture, above the shawl: what one can do with it, or why it is only a drawing. */
export function Corner({ shown, design, at }: { shown: Shown; design: ShawlDesign; at: At }) {
  const { one } = shown;
  if (at.up && one) return (<>
    <GrowButton size="sm" className="ds-grow" pattern={{ ...one.pattern, meta: { ...one.pattern.meta, palette: (one.pattern.meta.palette ?? []).map((p, k) => ({ ...p, ...design.colors[k] })) } }} params={one.params} title={design.title} solved={{ kind: 'flat', positions: at.solved!.positions }} />
    <Toggle label="Wire and pins" checked={at.pins} onChange={at.setPins} />
  </>);
  if (!one || !shown.now) return null;
  return <p className="sh-say">{at.state === 'waits' ? `${one.sheet.stitches.toLocaleString('en')} stitches: slow to draw on a phone.` : shown.untried === 'failed' ? 'The 3D picture could not be made here.' : shown.untried ? 'A quick drawing. Not pinned out yet.' : 'A quick drawing, before it is pinned out.'}</p>;
}
/** Size, whether it lies flat and how much yarn, in one line under the picture; and where the work on the board was stopped, the way to go on, in the place where "Stop" was. */
export function Line({ shown, units, at, onAgain }: { shown: Shown; units: Units; at: At; onAgain: () => void }) {
  const s = shown.now ? shown.one?.sheet : undefined; if (!s) return shown.error ? <>This shawl</> : null;
  const v = s.verdict && IN_LINE[s.verdict.verdict], go = at.state === 'waits' ? { label: 'Draw it in 3D', onClick: at.draw } : at.state === 'untried' ? { label: shown.untried === 'stopped' ? 'Pin it out' : 'Try again', onClick: onAgain } : undefined;
  return <>{across(s.size.span, s.size.depth, units, false)}{at.state !== 'busy' && v && ` · ${v}`}{at.state !== 'busy' && !go && v !== '' && ` · ${units === 'in' ? `${yards(meters(s))}\u00a0yd` : `${meters(s)}\u00a0m`} of yarn`}{go && <Button size="sm" className="sh-go" onClick={go.onClick}>{go.label}</Button>}</>;
}
/** (that it does not lie flat is said by the page's own link to the notes, and has to have room) */
const IN_LINE = { 'blocks flat': 'lies flat', 'firm pinning': 'needs firm pinning', 'will not block flat': '', 'not judged': undefined } as const;

const meters = (s: ShawlSheet): number => Math.ceil(s.yarn.total.meters / 10) * 10;
/** "51 rows and a border. About 780 m (860 yd) of DK, 295 g." */
export const yarnWords = (s: ShawlSheet): string => { const g = Math.ceil((s.yarn.total.grams ?? 0) / 5) * 5; return `About ${metres(meters(s))} of ${YARN_WORDS[s.design.yarn].label === 'DK' ? 'DK' : YARN_WORDS[s.design.yarn].label.toLowerCase()} yarn, ${g}\u00a0g`; };
export const rowWords = (s: ShawlSheet): string => `${s.rows - s.borderRows} rows and a border of ${BORDER_WORDS[s.design.border].toLowerCase()}${s.borderRows > 1 ? ` (${s.borderRows} rows)` : ''}`;

/** What it takes, and what comes out. */
export function Facts({ shown, units }: { shown: Shown; units: Units }) {
  const s = shown.one?.sheet; if (!s) return null;
  return (<>
    <dl className="ds-facts">
      <dt>Size</dt><dd><strong>{across(s.size.span, s.size.depth, units)}</strong> pinned out. {s.design.shape === 'crescent' ? 'From tip to tip, and deep at the middle' : 'Wide, and deep at the middle'}. As it comes off the hook perhaps {across(s.loose.span, s.loose.depth, units, false)}.</dd>
      <dt>Yarn</dt><dd>{yarnWords(s)}, a tenth to spare. {yarnLine(s.design.yarn)}.</dd>
      <dt>Work</dt><dd>{rowWords(s)}.</dd>
      <dt>Blocking</dt><dd><Verdict shown={shown} /></dd>
    </dl>
    <p className="ds-small"><strong>Estimated.</strong> Size and yarn are worked out from usual stitch sizes. Yours may differ by a fifth: crochet a small piece first, pin it out and measure it.</p>
  </>);
}
const VERDICT = { 'blocks flat': 'Lies flat easily.', 'firm pinning': 'Needs firm pinning.', 'will not block flat': 'Does not lie flat.', 'not judged': 'Not judged.' } as const;
/** Whether it lies flat, in whole sentences. */
export function Verdict({ shown }: { shown: Shown }) {
  const v = shown.one?.sheet.verdict;
  return v ? <><strong>{VERDICT[v.verdict]}</strong> {v.words}</> : <>{shown.untried === 'stopped' ? 'It has not been tried on the blocking board.' : shown.untried ? 'It could not be tried on the blocking board in this browser.' : 'Being tried on the blocking board.'}</>;
}

/** What is not as it should be, or needs care, with a way to the nearest that lies flat. */
export function Notes({ shown, near, design, units, onTake, onUndo }: { shown: Shown; near?: Near; design: ShawlDesign; units: Units; onTake: (d: ShawlDesign) => void; onUndo?: () => void }) {
  const v = shown.now ? shown.one?.sheet.verdict : undefined, bad = !!shown.error || v?.verdict === 'will not block flat' || near !== undefined;
  if (!bad && (!v || v.verdict === 'blocks flat')) return null;
  return (
    <div className={`lb-notes${bad ? ' lb-notes--bad' : ''}`} role={bad ? 'alert' : 'status'}>
      {shown.error ? <p><Icon name="alert" size={16} /> <span><strong>This shawl cannot be made.</strong> {shown.error}</span></p> : v && <p><Icon name={bad ? 'alert' : 'info'} size={16} /> <span><Verdict shown={shown} /></span></p>}
      {near === 'looking' && <p role="status">Looking for the nearest that lies flat…</p>}
      {near === null && <p>None that lies flat was found near this one. Another size, border or filling may do better.</p>}
      {near && near !== 'looking' && <div className="lb-notes__near"><Button size="sm" variant="primary" onClick={() => onTake(near.sheet.design)}>Change to {difference(design, near.sheet, units)}</Button> <span>The nearest that lies flat.</span></div>}
      {shown.error && onUndo && <Button size="sm" className="ht-left" onClick={onUndo}>Undo the last change</Button>}
    </div>
  );
}
/** What is different, for a button: "138 cm wide, a border of shells". */
export function difference(a: ShawlDesign, near: Pick<ShawlSheet, 'design' | 'size'>, units: Units): string {
  const b = near.design;
  return [...(a.cm === b.cm ? [] : [`${long(near.size.span, units)} wide`]), ...(a.border === b.border ? [] : [`a border of ${BORDER_WORDS[b.border].toLowerCase()}`]), ...(a.idea === b.idea ? [] : [ideaWord(b.idea).toLowerCase()]), ...(a.form === b.form || a.idea !== b.idea ? [] : ['the other variant'])].join(', ') || 'that shawl';
}

/** The blocking plan as a drawing: core/shawl drawing.ts writes it, there is nothing of the person's in it but the title, which it escapes. */
export function Plan({ sheet, className, narrow }: { sheet: ShawlSheet; className?: string; /** with large lettering, for a phone */ narrow?: boolean }) {
  // (an arrowhead of its own: where another plan on the page is hidden, its arrowheads cannot be borrowed)
  const mark = `sp${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return <div className={className} dangerouslySetInnerHTML={{ __html: blockingPlan(sheet, { narrow, mark }) }} />;
}
/** The plan on the page: on a wide screen as it is printed, on a phone the whole shawl with large numbers and the words below it (shawls.css shows one of the two). */
export function PlanOnPage({ sheet }: { sheet: ShawlSheet }) {
  const say = planWords(sheet);
  return (<>
    <Plan sheet={sheet} className="sh-plan sh-plan--wide" />
    <div className="sh-plan--narrow">
      <Plan sheet={sheet} narrow className="sh-plan" />
      <ul className="sh-plan__key"><li data-key="wire">{say.wire}.</li><li data-key="pins">{say.pins}.</li><li data-key="rows">{say.lines}. {say.square}.</li></ul>
    </div>
  </>);
}

/** The shawl itself: the picture, its measures, and whether it lies flat. */
import { lazy, Suspense, useId, useState, type ReactNode } from 'react';
import { hash64 } from '@/app/frozen/key';
import { blockingPlan, planWords, type ShawlDesign, type ShawlSheet } from '@/core/shawl';
import { Button, Icon, Toggle } from '@/ui';
import { GrowButton } from '@/features/film/GrowButton';
import { ShawlPicture } from './ShawlPicture';
import type { Units } from './state';
import type { Known, Near, Shown } from './useShawl';
import { across, BORDER_WORDS, ideaWord, long, metres, SHAPE_WORDS, YARN_WORDS } from './words';

const OnBoard = lazy(() => import('./OnBoard'));
/** Tells one shawl from another by its rows, for the pictures of the designs (scripts/shawl-cards.mjs). */
export const markOf = (s: Pick<ShawlSheet, 'text'>): string => hash64(s.text.split('\n').filter((l) => /^Rows? /.test(l)).join('\n'));

/** Drawing very many stitches in yarn holds a phone up for some seconds: there the person is asked first. (Trying it on the board does not, that is done aside.) */
export const asksFirst = (stitches: number, phone: boolean): boolean => phone && stitches > 16_000;
const onPhone = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

export function Stage({ shown, design, units, onStop, onAgain }: { shown: Shown; design: ShawlDesign; units: Units; onStop: () => void; onAgain: () => void }) {
  const { one } = shown, [drawn, setDrawn] = useState<Known['frame'] | null>(null), [pins, setPins] = useState(true), [asked, setAsked] = useState<Known['frame'] | null>(null);
  const ready = shown.now ? one?.frame : undefined, waits = !!ready && asked !== ready && asksFirst(one!.sheet.stitches, onPhone()), solved = waits ? undefined : ready, up = !!solved && drawn === solved;
  const state = shown.error ? 'error' : up ? 'ready' : waits ? 'waits' : shown.untried ? 'untried' : 'busy';
  return (<figure className="lb-figure">
    <div className="lb-stage sh-stage" data-shawl={one ? markOf(one.sheet) : undefined} data-state={state} data-now={shown.now || undefined} role="group" aria-label="The shawl">
      {solved && one && <Suspense fallback={null}><OnBoard key={markOf(one.sheet)} one={one} colors={design.colors} pins={pins} onDrawn={setDrawn} /></Suspense>}
      {!up && <div className="lb-stage__sketch sh-sketch" data-old={!shown.now || undefined}>{one && <ShawlPicture sketch={one.sketch} colors={one.sheet.design.colors} label={`${design.title}: ${SHAPE_WORDS[one.sheet.design.shape].label.toLowerCase()}, ${across(one.sheet.size.span, one.sheet.size.depth, units, false)}, drawn quickly`} />}</div>}
      {state === 'busy' && <Going shown={shown} onStop={onStop} />}
      {state === 'waits' && <div className="lb-stage__busy sh-going"><p>{one!.sheet.stitches.toLocaleString('en')} stitches: slow to draw on a phone.</p><button type="button" className="or-stop" onClick={() => setAsked(ready)}>Draw it in 3D</button></div>}
      {state === 'untried' && <div className="lb-stage__busy sh-going"><p>{shown.untried === 'stopped' ? 'Not pinned out yet.' : 'The 3D picture could not be made here.'}</p><button type="button" className="or-stop" onClick={onAgain}>{shown.untried === 'stopped' ? 'Pin it out' : 'Try again'}</button></div>}
    </div>
    <figcaption className="ht-note sh-caption"><span>{up ? 'Pinned out, in 3D. Drag to turn it.' : 'A quick drawing from the stitch sizes, before it is pinned out.'}</span>{up && <Toggle label="Wire and pins" checked={pins} onChange={setPins} />}</figcaption>
    {up && one && <GrowButton size="sm" className="film-beside" pattern={{ ...one.pattern, meta: { ...one.pattern.meta, palette: (one.pattern.meta.palette ?? []).map((p, k) => ({ ...p, ...design.colors[k] })) } }} params={one.params} title={design.title} solved={{ kind: 'flat', positions: solved!.positions }} />}
  </figure>);
}
function Going({ shown, onStop }: { shown: Shown; onStop: () => void }) {
  const share = shown.progress, words = !shown.now ? 'Counting the rows…' : shown.one?.frame ? 'Drawing the yarn…' : share === undefined ? 'Pinning it out…' : `Pinning it out… ${Math.round(share * 100)}\u00a0%`;
  return (
    <div className="lb-stage__busy sh-going">
      <p role="status"><span className="sim-busy__spin" aria-hidden="true" /> {words}</p>
      {share !== undefined && <><span className="sh-bar" aria-hidden="true"><span style={{ width: `${Math.max(3, Math.round(share * 100))}%` }} /></span><button type="button" className="or-stop" onClick={onStop} aria-label="Stop pinning it out">Stop</button></>}
    </div>
  );
}

/** "51 rows and a border. About 780 m (860 yd) of DK, 295 g." */
export const yarnWords = (s: ShawlSheet): string => { const m = Math.ceil(s.yarn.total.meters / 10) * 10, g = Math.ceil((s.yarn.total.grams ?? 0) / 5) * 5; return `About ${metres(m)} of ${YARN_WORDS[s.design.yarn].label === 'DK' ? 'DK' : YARN_WORDS[s.design.yarn].label.toLowerCase()} yarn, ${g}\u00a0g`; };
export const rowWords = (s: ShawlSheet): string => `${s.rows - s.borderRows} rows and a border of ${BORDER_WORDS[s.design.border].toLowerCase()}${s.borderRows > 1 ? ` (${s.borderRows} rows)` : ''}`;

export function Facts({ shown, units, children }: { shown: Shown; units: Units; children?: ReactNode }) {
  const s = shown.now ? shown.one?.sheet : undefined, v = s?.verdict;
  return (
    <div className="lb-facts" aria-busy={!s || undefined}>
      <p className="lb-facts__size"><strong>{s ? across(s.size.span, s.size.depth, units) : 'Working it out…'}</strong> <span>{s ? 'pinned out' : ''}</span></p>
      <p className="lb-facts__line">{s ? `${s.design.shape === 'crescent' ? 'From tip to tip, and deep at the middle' : 'Wide, and deep at the middle'}. As it comes off the hook perhaps ${across(s.loose.span, s.loose.depth, units, false)}.` : '\u00a0'}</p>
      <p className="lb-facts__line">{s ? `${rowWords(s)}. ${yarnWords(s)}, a tenth to spare.` : '\u00a0'}</p>
      <p className="sh-verdict" data-verdict={v?.verdict ?? 'none'} role="status">{!s ? '\u00a0' : v ? <><Icon name={v.verdict === 'blocks flat' || v.verdict === 'firm pinning' ? 'check' : 'info'} size={16} /> <span><strong>{VERDICT[v.verdict]}</strong> {v.words}</span></> : shown.untried ? <span>{shown.untried === 'stopped' ? 'It has not been tried on the blocking board.' : 'It could not be tried on the blocking board in this browser.'}</span> : <span>Being tried on the blocking board.</span>}</p>
      <p className="lb-facts__est"><strong>Estimated.</strong> Size and yarn are worked out from usual stitch sizes. Yours may differ by a fifth: crochet a small piece first, pin it out and measure it.</p>
      {children}
    </div>
  );
}
const VERDICT = { 'blocks flat': 'Lies flat easily.', 'firm pinning': 'Needs firm pinning.', 'will not block flat': 'Does not lie flat.', 'not judged': 'Not judged.' } as const;

/** What is not as it should be, with a way to the nearest that lies flat. */
export function Notes({ shown, near, design, units, onTake, onUndo }: { shown: Shown; near?: Near; design: ShawlDesign; units: Units; onTake: (d: ShawlDesign) => void; onUndo?: () => void }) {
  if (!shown.error && near === undefined) return null;
  return (
    <div className="lb-notes lb-notes--bad" role="alert">
      {shown.error && <p><Icon name="alert" size={16} /> <span><strong>This shawl cannot be made.</strong> {shown.error}</span></p>}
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

/** The ornament itself: the picture, the form it takes, and what to know about it. */
import { lazy, Suspense, useMemo, useState } from 'react';
import { hash64 } from '@/app/frozen/key';
import { compilePattern } from '@/core/notation';
import { fitted, LED_ONLY, NOT_A_TOY, type FormDesign, type FormPlan, type Shape } from '@/core/form';
import type { Laid } from '@/features/balls/OnBall';
import { Button, Icon } from '@/ui';
import { FormPicture } from './FormPicture';
import { keyOf, type Units } from './state';
import { dressed, type Near, type Shown } from './useForm';
import { both, EDGE_WORDS, ITS_FORM, long, THING } from './words';

const OnForm = lazy(() => import('./OnForm'));
const PLAIN = { name: 'White', hex: '#ffffff' };

/** Compiled once for a design, whatever its name and colours. */
export const laidOf = (p: FormPlan): Laid | null => { const { seed: _s, ...d } = p.design, c = compilePattern(dressed(p, { ...d, title: 'Lace', color: PLAIN, ...(d.second ? { second: PLAIN } : {}) }).text); return c.pattern ? { key: keyOf(p.design), pattern: c.pattern, params: p.params } : null; };
/** Tells one ornament from another by its rounds, for the pictures of the designs (scripts/form-cards.mjs). */
export const markOf = (p: Pick<FormPlan, 'text'>): string => hash64(p.text.split('\n').filter((l) => /^(Rnd|Rnds|Row) /.test(l)).join('\n'));
export const inksOf = (d: FormDesign) => [{ mark: 'A', color: d.color }, ...(d.second ? [{ mark: 'B', color: d.second }] : [])];

/** What the picture shows: the last one that has been on its form, and whether another is on its way. */
export function useStage(shown: Shown, tried: FormPlan | null, design: FormDesign) {
  const laid = useMemo(() => (tried ? laidOf(tried) : null), [tried?.pieces]); // eslint-disable-line react-hooks/exhaustive-deps
  const [drawn, setDrawn] = useState<string | null>(null), behind = !laid || drawn !== keyOf(design), halted = !shown.busy && shown.stage !== 'tried';
  const words = !behind || shown.error || halted ? undefined : !shown.plan || shown.stage === 'last' ? 'Working it out…' : shown.busy ? trying(design.shape, shown.tried) : `Drawing the ${THING[design.shape]}…`;
  return { laid, behind, first: drawn === null, words, setDrawn };
}

/** The picture. It fills the place it is given. */
export function Stage({ shown, tried, design, paint, units, bare, at }: { shown: Shown; /** the last one that has been on its form */ tried: FormPlan | null; design: FormDesign; paint: string; units: Units; /** the lace without its form */ bare: boolean; at: ReturnType<typeof useStage> }) {
  const { laid, behind, first, setDrawn } = at, plan = shown.plan, words = plan ? `${design.title}: ${sizeLine(plan, units)}, drawn quickly` : undefined;
  // the quick drawing: over the whole stage until there is a first one, small in the corner while the next is on its way
  return (
    <div className="lb-stage" data-ball={tried ? markOf(tried) : undefined} data-state={shown.error ? 'error' : behind ? 'busy' : 'ready'} role="group" aria-label={`The ${THING[design.shape]}. Drag to turn it.`}>
      {laid && <Suspense fallback={null}><OnForm laid={laid} paint={paint} bare={bare} inks={inksOf(design)} onSettled={setDrawn} /></Suspense>}
      {first && <div className="lb-stage__sketch">{plan && <FormPicture plan={plan} paint={paint} label={words} />}</div>}
      {!first && behind && plan && shown.stage !== 'last' && <div className="lb-stage__next"><FormPicture plan={plan} paint={paint} label={words} /></div>}
    </div>
  );
}
/** "Trying it on its cone: 3 drafts so far…" */
export const trying = (shape: Shape, tried: number): string => `Trying it on its ${ITS_FORM[shape]}${tried ? `: ${tried} ${tried === 1 ? 'draft' : 'drafts'} so far` : ''}…`;

/** The size in one line, for a picture's words: "12.5 cm high". */
export function sizeLine(p: FormPlan, units: Units): string {
  const f = fitted(p.pieces[0]);
  return f.kind === 'jar' ? `for a jar ${long(f.around!, units)} round` : p.design.shape === 'egg' ? `${long(f.high!, units)} long` : p.design.shape === 'icicle' ? `${long(f.high!, units)} long` : `${long(f.high!, units)} high`;
}
/** Its size and thread in one line, for under the picture: "12.5 cm high · 30 m of thread". */
export const inShort = (p: FormPlan | null, tried: boolean, units: Units): string => (p ? `${tried ? '' : 'About '}${sizeLine(p, units)}${tried ? ` · ${Math.ceil(p.threadM)}\u00a0m of thread` : ''}` : '');
/** "About 53 m (58 yd) of thread, 25 m (28 yd) of it Holly red": the same on the page and on paper. */
export const thread = (p: FormPlan): string => { const len = (m: number) => `${Math.ceil(m)}\u00a0m (${Math.ceil(m * 1.0936)}\u00a0yd)`; return `About ${len(p.threadM)} of thread${p.secondM && p.design.second ? `, ${len(p.secondM)} of it ${p.design.second.name}` : ''}`; };

/** What it goes on, in words a maker can measure. */
export function formLine(p: FormPlan, units: Units): string {
  const f = fitted(p.pieces[0]), z = p.design.size, l = (v: number) => long(v, units);
  switch (p.design.shape) {
    case 'tree': case 'icicle': return `Dried on a paper cone ${l(f.wide!)} wide where the lace ends. The card for it can be printed.`;
    case 'bell': return `Dried on a ball ${l(z.ball!)} across in a paper cone. The card for the cone can be printed.`;
    case 'angel': return `Dried on a paper cone ${l(f.wide!)} wide at its foot, with a ball ${l(z.ball!)} across in the head. The card for the cone can be printed.`;
    case 'egg': return `Dried on a plastic or polystyrene egg ${l(z.high!)} long and ${l(z.wide!)} across.`;
    default: return `Dried on the jar itself. It covers ${l(p.pieces[0].tall ?? z.high!)} of its height. For an LED light only.`;
  }
}
/** What it takes. */
export function Facts({ shown, units }: { shown: Shown; units: Units }) {
  const p = shown.plan, on = shown.stage === 'tried'; if (!p) return null;
  const f = fitted(p.pieces[0]), jar = f.kind === 'jar', egg = p.design.shape === 'egg';
  return (<>
    <dl className="ds-facts">
      <dt>Size</dt><dd><strong>{on ? '' : 'About '}{both(jar ? f.around! : f.high!, units)}</strong> {jar ? 'round' : egg || p.design.shape === 'icicle' ? 'long' : 'high'}</dd>
      <dt>{jar ? 'Jar' : 'Form'}</dt><dd>{on ? formLine(p, units) : shown.stopped ? 'This is a first draft. It was not tried on.' : `Being tried on its ${ITS_FORM[p.design.shape]}. The size may still change a little.`}</dd>
      <dt>Thread</dt><dd>{thread(p)}, some to spare. {p.params.label}.</dd>
      <dt>Work</dt><dd>{egg ? 'Two halves, tied together with a ribbon. ' : `Edge: ${EDGE_WORDS[p.design.edge].toLowerCase()}. `}{p.stitches} stitches.</dd>
    </dl>
    <p className="ds-small"><strong>Estimated.</strong> The stitch sizes are usual ones, and how far your thread stretches is not measured. Go by the lace: it should be taut all round.</p>
  </>);
}

/** What is not as it should be, in plain words, with a way to the nearest that lies well. */
export function Notes({ shown, near, design, units, onTake, onStop, onResume }: { shown: Shown; near: Near | undefined; design: FormDesign; units: Units; onTake: (d: FormDesign) => void; onStop?: () => void; onResume?: () => void }) {
  const p = shown.stage === 'tried' ? shown.plan : null, bad = !!shown.error || (!!p && near !== undefined), list = p?.warnings ?? [];
  if (shown.stopped && shown.stage !== 'tried' && !shown.error) return <div className="lb-notes" role="status"><p><Icon name="info" size={16} /> <span>Stopped. The stitches of a first draft may still change, so it cannot be saved or printed yet.</span></p>{onResume && <div className="lb-notes__near"><Button size="sm" variant="primary" onClick={onResume}>Go on</Button></div>}</div>;
  if (!shown.error && !list.length) return null;
  return (
    <div className={`lb-notes${bad ? ' lb-notes--bad' : ''}`} role={bad ? 'alert' : 'status'}>
      {shown.error ? <p><Icon name="alert" size={16} /> <span><strong>This {THING[design.shape]} cannot be made.</strong> {shown.error}</span></p> : list.map((w) => <p key={w}><Icon name={bad ? 'alert' : 'info'} size={16} /> <span>{w}</span></p>)}
      {near === 'looking' && <p className="lb-notes__near" role="status">Looking for the nearest that lies well{shown.tried ? `: ${shown.tried} ${shown.tried === 1 ? 'draft' : 'drafts'} tried so far` : ''}… {onStop && <Button size="sm" onClick={onStop}>Stop</Button>}</p>}
      {near === null && <p className="lb-notes__near">{shown.stopped ? 'Stopped looking for one that lies better.' : 'None that lies well was found near this one. Other repeats or another idea may do better.'}</p>}
      {near && near !== 'looking' && near.sure && <p className="lb-notes__near">{shown.stopped ? 'Stopped looking for one nearer to this.' : 'None that lies well was found near this one in time.'}</p>}
      {near && near !== 'looking' && <div className="lb-notes__near"><Button size="sm" variant="primary" onClick={() => onTake(near.design)}>Change to {difference(design, near.design, units)}</Button> <span>{near.sure ? 'This one lies well.' : 'The nearest that lies well.'}</span></div>}
    </div>
  );
}

/** What is different, for a button: "13 cm high", "7 repeats". */
export function difference(a: FormDesign, b: FormDesign, units: Units): string {
  const main = a.shape === 'lantern' ? 'around' : a.shape === 'bell' ? 'ball' : 'high', after = { around: ' round', ball: ' across the ball', high: a.shape === 'egg' || a.shape === 'icicle' ? ' long' : ' high' }[main], mm = (v: number) => (long(v, units) === long(a.size[main]!, units) ? `${v} mm` : long(v, units));
  const out = [...(a.size[main] === b.size[main] ? [] : [`${mm(b.size[main]!)}${after}`]), ...(main !== 'high' || a.size.wide === b.size.wide || a.shape === 'egg' || a.shape === 'angel' ? [] : [`${long(b.size.wide!, units)} wide`]), ...(a.order === b.order ? [] : [`${b.order} repeats`]), ...((a.form ?? 0) === (b.form ?? 0) ? [] : ['another variant']), ...(a.edge === b.edge ? [] : [b.edge === 'plain' ? 'a plain edge' : `an edge of ${EDGE_WORDS[b.edge].toLowerCase()}`])];
  return out.join(', ') || `that ${THING[a.shape]}`;
}

/** Always in sight above the pattern, and on paper: what it is not for. */
export const safetyOf = (shape: Shape): string => (shape === 'lantern' ? LED_ONLY : NOT_A_TOY);
export const Safety = ({ shape }: { shape: Shape }) => <p className="lb-warning"><Icon name="alert" size={18} /> <span>{safetyOf(shape)}</span></p>;
/** The same in a few words, for under the picture. */
export const safetyShort = (shape: Shape): string => (shape === 'lantern' ? 'For an LED light only, never a flame.' : 'Not a toy: not for children under 3.');

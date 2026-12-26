/** The ball itself: the picture, how large a balloon it takes, and what to know about it. */
import { lazy, Suspense, useMemo, useState } from 'react';
import { BALLOON_WARNING, formsOf, type BallDesign, type BallPlan } from '@/core/ball';
import { hash64 } from '@/app/frozen/key';
import { compilePattern } from '@/core/notation';
import { Button, Icon } from '@/ui';
import { BallPicture } from './BallPicture';
import type { Laid } from './OnBall';
import type { Units } from './state';
import { eachColor, inksOf } from './threads';
import { dressed, keyOf, type Shown } from './useBall';
import { across, oneUnit, WAY_WORDS } from './words';

const OnBall = lazy(() => import('./OnBall'));

/** Compiled once for a ball, whatever its name and colours. */
export const laidOf = (p: BallPlan): Laid | null => { const c = compilePattern(dressed(p, { ...eachColor(p.design, () => ({ name: 'White', hex: '#ffffff' })), title: 'Lace ball' }).text); return c.pattern ? { key: keyOf(p.design), pattern: c.pattern, params: p.params } : null; };

/** Tells one ball from another by its rounds, for the pictures of the designs (scripts/ball-cards.mjs). */
export const markOf = (p: BallPlan): string => hash64(p.text.split('\n').filter((l) => l.startsWith('Rnd ')).join('\n'));

/** What the picture shows: the last ball that has been on its balloon, and whether another one is on its way. */
export function useStage(shown: Shown, tried: BallPlan | null, design: BallDesign) {
  const laid = useMemo(() => (tried ? laidOf(tried) : null), [tried?.rounds, tried?.finishedCm]); // eslint-disable-line react-hooks/exhaustive-deps
  const [drawn, setDrawn] = useState<string | null>(null), behind = !laid || drawn !== keyOf(design);
  // while something is worked on: what it is
  const words = !behind || shown.error ? undefined : !shown.plan || shown.stage === 'last' ? 'Working it out…' : shown.busy ? 'Trying it on its balloon…' : 'Drawing the ball…';
  return { laid, behind, first: drawn === null, words, setDrawn };
}

/** The picture. It fills the place it is given. */
export function Stage({ shown, tried, design, balloon, units, at }: { shown: Shown; /** the last ball that has been on its balloon */ tried: BallPlan | null; design: BallDesign; balloon: string; units: Units; at: ReturnType<typeof useStage> }) {
  const { laid, behind, first, setDrawn } = at, plan = shown.plan, words = plan ? `${design.title}: ${oneUnit(plan.finishedCm, units)} across, drawn quickly` : undefined;
  // the quick drawing: over the whole stage until there is a first ball, small in the corner while the next is on its way
  return (
    <div className="lb-stage" data-ball={tried ? markOf(tried) : undefined} data-state={shown.error ? 'error' : behind ? 'busy' : 'ready'} role="group" aria-label="The ball. Drag to turn it.">
      {laid && <Suspense fallback={null}><OnBall laid={laid} balloon={balloon} inks={inksOf(design)} onSettled={setDrawn} /></Suspense>}
      {first && <div className="lb-stage__sketch">{plan && <BallPicture plan={plan} balloon={balloon} label={words} />}</div>}
      {!first && behind && plan && shown.stage !== 'last' && <div className="lb-stage__next"><BallPicture plan={plan} balloon={balloon} label={words} /></div>}
    </div>
  );
}

/** "About 53 m (58 yd) of thread, 25 m (28 yd) of it Holly red": the same on the page and on paper. */
export const thread = (p: BallPlan): string => { const len = (m: number) => `${Math.ceil(m)}\u00a0m (${Math.ceil(m * 1.0936)}\u00a0yd)`; return `About ${len(p.threadM)} of thread${p.secondM && p.design.second ? `, ${len(p.secondM)} of it ${p.design.second.name}` : ''}`; };

/** Name and size of the ball in one line, for under the picture: "9.1 cm across · 53 m of thread". */
export const inShort = (p: BallPlan | null, tried: boolean, units: Units): string => (p ? `${tried ? '' : 'About '}${oneUnit(p.finishedCm, units)} across${tried ? ` · ${Math.ceil(p.threadM)}\u00a0m of thread` : ''}` : '');

/** What it takes: "Blow the balloon up to 8 cm (3.1 in)", and what it may be. */
export function Facts({ shown, units }: { shown: Shown; units: Units }) {
  const p = shown.plan, on = shown.stage === 'tried', b = p?.balloon; if (!p) return null;
  return (<>
    <dl className="ds-facts">
      <dt>Size</dt><dd><strong>{on ? '' : 'About '}{across(p.finishedCm, units)}</strong> across</dd>
      <dt>Balloon</dt><dd>{b && on ? <>Blow the balloon up to that size. The lace is taut from {oneUnit(b.fromCm, units)}{b.toCm ? <>; do not go beyond {oneUnit(b.toCm, units)}</> : null}.</> : 'Being tried on its balloon. The size may still change a little.'}</dd>
      <dt>Thread</dt><dd>{thread(p)}, some to spare. {p.params.label}.</dd>
      <dt>Work</dt><dd>{WAY_WORDS[p.design.construction].label}. {p.stitches} stitches.</dd>
    </dl>
    <p className="ds-small"><strong>Estimated.</strong> The stitch sizes are usual ones, and how far your thread stretches is not measured. Go by the lace: it should be taut all round.</p>
  </>);
}

/** What is not as it should be, in plain words, with a way to the nearest ball that lies well. */
export function Notes({ shown, near, design, units, onTake }: { shown: Shown; near: 'looking' | BallPlan | null | undefined; design: BallDesign; units: Units; onTake: (d: BallDesign) => void }) {
  const p = shown.stage === 'tried' ? shown.plan : null, bad = !!shown.error || (!!p && near !== undefined), list = p?.warnings ?? [];
  if (!shown.error && !list.length) return null;
  return (
    <div className={`lb-notes${bad ? ' lb-notes--bad' : ''}`} role={bad ? 'alert' : 'status'}>
      {shown.error ? <p><Icon name="alert" size={16} /> <span><strong>This ball cannot be made.</strong> {shown.error}</span></p> : list.map((w) => <p key={w}><Icon name={bad ? 'alert' : 'info'} size={16} /> <span>{w}</span></p>)}
      {near === 'looking' && <p className="lb-notes__near" role="status">Looking for the nearest ball that lies well…</p>}
      {near === null && <p className="lb-notes__near">No ball that lies well was found near this one. Other repeats or another idea may do better.</p>}
      {near && near !== 'looking' && <div className="lb-notes__near"><Button size="sm" variant="primary" onClick={() => onTake(near.design)}>Change to {difference(design, near.design, units)}</Button> <span>The nearest that lies well.</span></div>}
    </div>
  );
}

/** What is different, for a button: "8.5 cm", "7 repeats". */
export function difference(a: BallDesign, b: BallDesign, units: Units): string {
  const out = [...(a.diameterCm === b.diameterCm ? [] : [oneUnit(b.diameterCm, units) === oneUnit(a.diameterCm, units) ? `${b.diameterCm} cm` : oneUnit(b.diameterCm, units)]), ...(a.order === b.order ? [] : [`${b.order} ${b.construction === 'spiral' ? 'loops a turn' : 'repeats'}`]), ...((a.form ?? 0) === (b.form ?? 0) ? [] : [formsOf(b.idea).length > 2 ? 'another variant' : 'the other variant'])];
  return out.join(', ') || 'that ball';
}

export const Warning = () => <p className="lb-warning"><Icon name="alert" size={18} /> <span>{BALLOON_WARNING}</span></p>;
/** The same in a few words, for under the picture. */
export const WARNING_SHORT = 'Balloons: not for children under 8.';

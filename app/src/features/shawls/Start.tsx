/** The choice of shape at the top of the page, and the designs to start from, as cards. */
import { useEffect, useRef, useState } from 'react';
import { SHAPES, STYLES, type Shape, type ShawlDesign } from '@/core/shawl';
import { Picks } from '@/features/hats/parts';
import { ShawlPicture } from './ShawlPicture';
import { pictureOf } from './pictures';
import { change, styleShown, type ShawlsState } from './state';
import { ideaWord, SHAPE_WORDS } from './words';
import { room, type Quick, type Room } from './work';

/** The design that stands for its shape. */
export const FACE: Readonly<Record<Shape, string>> = { triangle: 'bramble', 'half circle': 'tree-rings', crescent: 'dune-grass' };
/** The shapes in outline: the same drawing at any size, in the colours of the page. */
const OUTLINE: Readonly<Record<Shape, string>> = { triangle: 'M3 8H93L48 46Z', 'half circle': 'M6 6H90A42 42 0 0 1 6 6Z', crescent: 'M3 4C18 20 34 25 48 22C62 25 78 20 93 4C88 32 70 47 48 47C26 47 8 32 3 4Z' };

export function ShapeBar({ state, commit }: { state: ShawlsState; commit: (s: ShawlsState) => void }) {
  return (
    <section className="sh-shapes" aria-label="Shape">
      <Picks<Shape> label="Shape of the shawl" className="sh-shapes__row" value={state.design.shape} onChange={(shape) => commit(change(state, { shape }))}
        options={SHAPES.map((value) => ({ value, name: `${SHAPE_WORDS[value].label}: ${SHAPE_WORDS[value].blurb.toLowerCase()}`, className: 'sh-shape', label: <><svg viewBox="0 0 96 52" aria-hidden="true"><path d={OUTLINE[value]} /></svg><strong>{SHAPE_WORDS[value].label}</strong><span>{SHAPE_WORDS[value].blurb}</span></> }))} />
    </section>
  );
}

export function Cards({ state, onPick, idle }: { state: ShawlsState; onPick: (s: ShawlDesign) => void; idle: boolean }) {
  const drawn = useSketches(STYLES.filter((s) => !pictureOf(s.id!)), idle), now = state.seed === undefined ? styleShown(state.design) : undefined, [all, setAll] = useState(false);
  return (
    <section className="lb-start" aria-labelledby="sh-start">
      <div className="lb-start__head"><h2 id="sh-start" className="ht-h2">Start from a design</h2></div>
      <ul className="lb-cards sh-cards" data-all={all || undefined}>
        {STYLES.map((s) => { const pic = pictureOf(s.id!), sketch = drawn.get(s.id!); return (
          <li key={s.id}><button type="button" className="lb-card" data-id={s.id} aria-pressed={now === s.id} onClick={() => onPick(s)}>
            <span className="lb-card__pic">{pic ? <img src={pic} alt="" width={320} height={180} loading="lazy" decoding="async" /> : sketch ? <ShawlPicture sketch={sketch.sketch} colors={s.colors} /> : null}</span>
            <span className="lb-card__name">{s.title}</span><span className="lb-card__way">{SHAPE_WORDS[s.shape].label}, {ideaWord(s.idea).toLowerCase()}</span>
          </button></li>); })}
      </ul>
      <button type="button" className="lb-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show them in one row' : `Show all ${STYLES.length} at once`}</button>
    </section>
  );
}
/** Quick drawings of designs that have no picture yet, one after the other, once the page is idle. */
function useSketches(designs: readonly ShawlDesign[], idle: boolean): ReadonlyMap<string, Quick> {
  const work = useRef<Room | null>(null), [made, setMade] = useState<ReadonlyMap<string, Quick>>(new Map()), have = useRef(made), ids = designs.map((d) => d.id).join(' ');
  have.current = made;
  useEffect(() => () => { work.current?.close(); work.current = null; }, []);
  useEffect(() => {
    if (!idle) return;
    let on = true;
    void (async () => { for (const design of designs) { if (have.current.has(design.id!)) continue; const a = await (work.current ??= room()).ask({ kind: 'plan', design }); if (!on) return; if (a.ok && a.plan) { const p = a.plan; setMade((m) => new Map(m).set(design.id!, p)); } } })();
    return () => { on = false; work.current?.drop(); };
  }, [ids, idle]); // eslint-disable-line react-hooks/exhaustive-deps
  return made;
}

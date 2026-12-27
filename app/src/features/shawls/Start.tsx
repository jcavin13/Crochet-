/** The choice of shape at the top of the page, the designs to start from, and what "Surprise me" keeps. */
import { useEffect, useRef, useState } from 'react';
import { DesignRow, KindRow, type DesignFilter } from '@/app/DesignerShell';
import { SHAPES, STYLES, type Shape, type ShawlDesign } from '@/core/shawl';
import { ShawlPicture } from './ShawlPicture';
import { pictureOf } from './pictures';
import { change, SETTLED, settle, styleShown, type Settled, type ShawlsState } from './state';
import { BORDER_WORDS, ideaWord, long, SHAPE_WORDS, SIZE_WORDS, YARN_WORDS } from './words';
import { room, type Quick, type Room } from './work';

/** The design that stands for its shape: in colours that can be seen on a light and on a dark page. */
export const FACE: Readonly<Record<Shape, string>> = { triangle: 'low-tide', 'half circle': 'tree-rings', crescent: 'dune-grass' };

export const ShapeBar = ({ state, commit }: { state: ShawlsState; commit: (s: ShawlsState) => void }) => (
  <KindRow label="Shape of the shawl" now={state.design.shape} onPick={(k) => commit(change(state, { shape: k as Shape }))} items={SHAPES.map((key) => ({ key, label: SHAPE_WORDS[key].label, pic: pictureOf(FACE[key]) }))} />
);

/** Which of the designs, by shape, each with what the shape is like. */
export const FILTERS: readonly DesignFilter[] = [
  { value: 'all', label: 'All', say: 'Size, yarn and colours that you have chosen stay as they are.', has: () => true },
  ...SHAPES.map((shape) => ({ value: shape, label: SHAPE_WORDS[shape].label, say: `${SHAPE_WORDS[shape].blurb}.`, has: (id: string) => STYLES.find((s) => s.id === id)?.shape === shape })),
];
const NO_PICTURE = STYLES.filter((s) => !pictureOf(s.id!));
export function Designs({ state, onPick, idle }: { state: ShawlsState; onPick: (s: ShawlDesign) => void; idle: boolean }) {
  const drawn = useSketches(NO_PICTURE, idle), now = state.seed === undefined ? styleShown(state.design) : undefined;
  return <DesignRow now={now} filters={FILTERS} onPick={(id) => onPick(STYLES.find((s) => s.id === id)!)} designs={STYLES.map((s) => { const pic = pictureOf(s.id!), sketch = drawn.get(s.id!), sub = `${SHAPE_WORDS[s.shape].label}, ${ideaWord(s.idea).toLowerCase()}`; return {
    id: s.id!, label: s.title, sub, title: sub, picture: pic ? <img src={pic} alt="" width={320} height={180} loading="lazy" decoding="async" /> : sketch ? <ShawlPicture sketch={sketch.sketch} colors={s.colors} /> : null }; })} />;
}

export interface Lucky { onNext: () => void; /** one is being drawn */ busy: boolean; onStop?: () => void }
const keptWord = ({ design: d, units }: ShawlsState, k: Settled): string => {
  switch (k) {
    case 'shape': return SHAPE_WORDS[d.shape].label;
    case 'idea': return ideaWord(d.idea);
    case 'border': return `border: ${BORDER_WORDS[d.border].toLowerCase()}`;
    case 'size': return d.cm === undefined ? SIZE_WORDS[d.size].split(',')[0] : `${long(d.cm, units)} wide`;
    case 'yarn': return YARN_WORDS[d.yarn].label;
    default: return d.colors.map((c) => c.name).join(' and ');
  }
};
/** What "Surprise me" keeps, each with a way to let it go. */
export const keptOf = (s: ShawlsState, onState: (s: ShawlsState) => void) => SETTLED.filter((k) => s.mine[k]).map((k) => ({ key: k, word: keptWord(s, k), let: () => onState(settle(s, k, false)) }));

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

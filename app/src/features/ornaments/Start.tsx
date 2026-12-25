/** The designs of a shape to start from. */
import { DesignRow } from '@/app/DesignerShell';
import type { FormStyle } from '@/core/form';
import { FormPicture } from './FormPicture';
import { pictureOf } from './pictures';
import { styleShown, stylesOf, type ShapeState } from './state';
import { useSketches } from './useForm';
import { ideaWord, paintOf } from './words';

export function Designs({ state, onPick, idle }: { state: ShapeState; onPick: (s: FormStyle) => void; idle: boolean }) {
  const all = stylesOf(state.design.shape), drawn = useSketches(all.filter((s) => !pictureOf(s.id)), idle), now = state.seed === undefined ? styleShown(state.design) : undefined;
  return <DesignRow now={now} onPick={(id) => onPick(all.find((s) => s.id === id)!)} designs={all.map((s) => { const pic = pictureOf(s.id), sketch = drawn.get(s.id); return {
    id: s.id, label: s.label, sub: ideaWord(s.design.idea), title: s.blurb, picture: pic ? <img src={pic} alt="" width={240} height={240} loading="lazy" decoding="async" /> : sketch ? <FormPicture plan={sketch} paint={paintOf(s)} /> : null }; })} />;
}

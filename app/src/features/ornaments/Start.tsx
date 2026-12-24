/** The designs of a shape to start from, as cards. */
import { START_WORDS } from '@/app/DesignerHeader';
import type { FormStyle } from '@/core/form';
import { FormPicture } from './FormPicture';
import { pictureOf } from './pictures';
import { styleShown, stylesOf, type ShapeState } from './state';
import { useSketches } from './useForm';
import { ideaWord, paintOf } from './words';

export function Cards({ state, onPick, idle }: { state: ShapeState; onPick: (s: FormStyle) => void; idle: boolean }) {
  const all = stylesOf(state.design.shape), drawn = useSketches(all.filter((s) => !pictureOf(s.id)), idle), now = state.seed === undefined ? styleShown(state.design) : undefined;
  return (
    <section className="lb-start" aria-labelledby="lb-start">
      <div className="lb-start__head"><h2 id="lb-start" className="ht-h2">{START_WORDS}</h2></div>
      <ul className="lb-cards or-cards">
        {all.map((s) => { const pic = pictureOf(s.id), sketch = drawn.get(s.id); return (
          <li key={s.id}><button type="button" className="lb-card" data-id={s.id} aria-pressed={now === s.id} title={s.blurb} onClick={() => onPick(s)}>
            <span className="lb-card__pic" style={pic ? undefined : { background: 'var(--surface-2)' }}>{pic ? <img src={pic} alt="" width={240} height={240} loading="lazy" decoding="async" /> : sketch ? <FormPicture plan={sketch} paint={paintOf(s)} /> : null}</span>
            <span className="lb-card__name">{s.label}</span><span className="lb-card__way">{ideaWord(s.design.idea)}</span>
          </button></li>); })}
      </ul>
    </section>
  );
}

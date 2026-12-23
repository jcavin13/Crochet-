/** Small controls of the hat designer: a radio group of pictures, colour swatches, a stepper. */
import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { HatColor } from '@/core/hat';
import { inkOn } from '@/features/designer/mandala/ink';

/** Why some choices are barred: "Rib, Folded rib: there is no room for it…", one sentence for each reason. */
export function whyNot(barred: readonly { name: string; why: string }[]): string {
  return [...new Set(barred.map((b) => b.why))].map((why) => `${barred.filter((b) => b.why === why).map((b) => b.name).join(', ')}: ${why[0].toLowerCase()}${why.slice(1)}`).join(' ');
}

export interface Pick<T extends string> { value: T; label: ReactNode; /** read out in place of the label */ name?: string; /** why it cannot be chosen now */ why?: string | null; className?: string; style?: React.CSSProperties }

/** One choice out of a few, as buttons: one tab stop, the arrow keys move and choose (WAI-ARIA radio group). */
export function Picks<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: Pick<T>[]; onChange: (v: T) => void; className?: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]), id = useId();
  const current = Math.max(0, options.findIndex((o) => o.value === value));
  const onKey = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    for (let n = 1; n <= options.length; n++) {
      const j = (i + d * n + n * options.length) % options.length;
      if (options[j].why) continue;
      onChange(options[j].value); refs.current[j]?.focus();
      return;
    }
  };
  const barred = options.filter((o) => o.why && o.value !== value);
  return (
    <div className="ht-picks">
      <div className={className} role="radiogroup" aria-label={label}>
        {options.map((o, i) => (
          <button key={o.value} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={o.value === value} aria-label={o.name} title={o.why ?? o.name}
            tabIndex={i === current ? 0 : -1} disabled={!!o.why && o.value !== value} aria-describedby={o.why && o.value !== value ? `${id}why` : undefined}
            className={o.className} style={o.style} onClick={() => onChange(o.value)} onKeyDown={(e) => onKey(e, i)}>{o.label}</button>
        ))}
      </div>
      {barred.length > 0 && <p id={`${id}why`} className="ht-why">{barred.every((o) => o.name) ? whyNot(barred.map((o) => ({ name: o.name!, why: o.why! }))) : barred[0].why}</p>}
    </div>
  );
}

/** The hat's colours to choose from; `none` adds a first choice such as "As the hat". */
export function Swatches({ label, colors, value, none, onChange }: { label: string; colors: HatColor[]; value: string | undefined; none?: string; onChange: (key: string | undefined) => void }) {
  return (
    <div className="ui-field">
      <span className="ui-field__label"><span>{label}</span><span className="ht-colname">{value ? colors.find((c) => c.key === value)?.name : none}</span></span>
      <Picks<string> label={label} className="ht-swatches" value={value ?? ''} onChange={(v) => onChange(v || undefined)}
        options={[
          ...(none ? [{ value: '', label: <span aria-hidden="true">–</span>, name: none, className: 'ht-swatch ht-swatch--none' }] : []),
          ...colors.map((c) => ({ value: c.key, label: <span aria-hidden="true">{c.key}</span>, name: c.name, className: 'ht-swatch', style: { background: c.hex, color: inkOn(c.hex) } })),
        ]} />
    </div>
  );
}

export function Stepper({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit?: (n: number) => string; onChange: (n: number) => void }) {
  return (
    <div className="ht-stepper" role="group" aria-label={label}>
      <span className="ht-stepper__k">{label}</span>
      <span className="ht-stepper__box">
        <button type="button" aria-label={`${label}: one fewer`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
        <output aria-live="polite">{unit ? unit(value) : value}</output>
        <button type="button" aria-label={`${label}: one more`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
      </span>
    </div>
  );
}

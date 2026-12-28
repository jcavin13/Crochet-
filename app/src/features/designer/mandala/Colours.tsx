// Colour controls of the mandala mode: the palette editor (swatch, name, remove, add), the ready
// palettes, the colour planners, "recolour", and the per-layer swatch picker.
import { inkOn } from './ink';
import { Button, IconButton } from '@/ui';
import { useCopy } from '@/store';
import {
  COLOR_PLANS, KEYS, MANDALA_PALETTES, paletteOf, type ColorPlanKind, type MandalaColor, type MandalaColorPlan,
} from '@/core/generate/mandala';

export const MAX_COLOURS = 8;

const NEW_COLOURS = ['#7a5c99', '#d9822b', '#3f8f6b', '#c94f6d', '#e8c547', '#36689c', '#9b6b4a', '#5b5b5b'];

export function PaletteEditor({ palette, onChange }: { palette: MandalaColor[]; onChange: (p: MandalaColor[]) => void }) {
  const set = (i: number, c: Partial<MandalaColor>) => onChange(palette.map((x, j) => (j === i ? { ...x, ...c } : x)));
  const remove = (i: number) => onChange(palette.filter((_, j) => j !== i).map((c, j) => ({ ...c, key: KEYS[j] })));
  const add = () => onChange([...palette, { key: KEYS[palette.length], name: `Colour ${KEYS[palette.length]}`, hex: NEW_COLOURS[palette.length % NEW_COLOURS.length] }]);
  return (
    <div className="mz-palette">
      <ul className="mz-swatches" aria-label="Your colours">
        {palette.map((c, i) => (
          <li key={c.key} className="mz-swatch">
            <label className="mz-swatch__chip" style={{ background: c.hex, color: inkOn(c.hex) }} title={`Change ${c.name}`}>
              <span aria-hidden="true">{c.key}</span>
              <input type="color" value={c.hex} aria-label={`Colour ${c.key}: ${c.name}`} onChange={(e) => set(i, { hex: e.target.value.toLowerCase() })} />
            </label>
            <input className="ui-input mz-swatch__name" value={c.name} aria-label={`Name of colour ${c.key}`} onChange={(e) => set(i, { name: e.target.value.replace(/[;#\n]/g, '') || c.key })} />
            <IconButton icon="trash" label={`Remove colour ${c.key}`} disabled={palette.length <= 1} onClick={() => remove(i)} />
          </li>
        ))}
      </ul>
      {palette.length < MAX_COLOURS && <Button size="sm" icon="plus" className="mz-left" onClick={add}>Add a colour</Button>}
    </div>
  );
}

/** Whole sets of colours, in one row. */
export function ReadyPalettes({ now, onPick }: { now?: string; onPick: (p: MandalaColor[], id: string) => void }) {
  return (
    <ul className="mz-ready" aria-label="Ready palettes">
      {MANDALA_PALETTES.map((p) => (
        <li key={p.id}><button type="button" className="mz-ready__btn" aria-pressed={now === p.id} onClick={() => onPick(paletteOf(p.colors), p.id)}>
          <span className="mz-ready__bar" aria-hidden="true">{p.colors.map((c) => <i key={c.hex} style={{ background: c.hex }} />)}</span>
          <span className="mz-ready__name">{p.name}</span>
        </button></li>
      ))}
    </ul>
  );
}

export function PlanPicker({ plan, keys, onChange }: { plan: MandalaColorPlan; keys: number; onChange: (p: MandalaColorPlan) => void }) {
  const copy = useCopy();
  const info = COLOR_PLANS.find((p) => p.kind === plan.kind);
  return (
    <div className="mz-plans">
      <div className="mz-chips" role="radiogroup" aria-label="Colour plan">
        {COLOR_PLANS.map((p) => (
          <button key={p.kind} type="button" role="radio" aria-checked={plan.kind === p.kind} className="dz-toggle" title={copy(p.blurb)}
            onClick={() => onChange({ kind: p.kind as ColorPlanKind, ...(p.kind === 'bands' ? { band: plan.band ?? 2 } : {}), ...(p.kind === 'random' ? { seed: plan.seed ?? 1 } : {}) })}>
            {p.name}
          </button>
        ))}
      </div>
      <p className="small muted mz-p">{copy(info?.blurb ?? "")}</p>
      {plan.kind === 'bands' && (
        <div className="mz-chips" role="radiogroup" aria-label="Rounds per band">
          {[2, 3].map((b) => <button key={b} type="button" role="radio" aria-checked={(plan.band ?? 2) === b} className="dz-toggle" onClick={() => onChange({ ...plan, band: b })}>{b} rounds per colour</button>)}
        </div>
      )}
      {(plan.kind === 'cycle' || plan.kind === 'bands' || plan.kind === 'mirror') && keys > 1 && (
        <div className="mz-chips" role="group" aria-label="Start colour">
          <span className="small muted">Centre in</span>
          {Array.from({ length: keys }, (_, i) => (
            <button key={i} type="button" className="dz-toggle" aria-pressed={(plan.offset ?? 0) % keys === i} onClick={() => onChange({ ...plan, offset: i })}>{KEYS[i]}</button>
          ))}
        </div>
      )}
      {plan.kind === 'random' && (
        <Button size="sm" icon="sparkle" onClick={() => onChange({ ...plan, seed: ((plan.seed ?? 1) * 48271) % 2147483647 })}>Shuffle colours (variation {plan.seed ?? 1})</Button>
      )}
    </div>
  );
}

/** The swatch picker opened from a layer's number disc. */
export function SwatchPicker({ palette, value, onPick, onClose }: { palette: MandalaColor[]; value?: string; onPick: (key: string | undefined) => void; onClose: () => void }) {
  return (
    <div className="mz-pick" role="group" aria-label="Colour of this round">
      {palette.map((c) => (
        <button key={c.key} type="button" className="mz-pick__sw" aria-pressed={value === c.key} style={{ background: c.hex, color: inkOn(c.hex) }}
          onClick={() => { onPick(c.key); onClose(); }} aria-label={`${c.key} ${c.name}`} title={c.name}>{c.key}</button>
      ))}
      <Button size="sm" variant="ghost" onClick={() => { onPick(undefined); onClose(); }} disabled={value === undefined}>Use the colour plan</Button>
    </div>
  );
}

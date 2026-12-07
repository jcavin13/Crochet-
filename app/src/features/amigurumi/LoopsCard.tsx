// Front / back loop rounds: folds for sharp edges, ridges for attached parts, texture bands.
// Built for one thumb: big steppers and segmented choices, no drag, no small targets.
import { Badge, Button, Card, IconButton, Input, SegmentedControl, Slider, Toggle } from '@/ui';
import { loopOnly, partName, type LoopChoice, type LoopMark, type LoopUse, type RevolveResult } from '@/core/amigurumi';

export interface LoopDraft { from: number; to: number; use: LoopUse; loop: LoopChoice; for: string }
export const DRAFT0: LoopDraft = { from: 2, to: 2, use: 'fold', loop: 'blo', for: '' };

const USE_LABEL: Record<LoopUse, string> = { fold: 'Edge fold', ridge: 'Ridge', texture: 'Texture' };
const rangeText = (a: number, b: number) => (a === b ? `Rnd ${a}` : `Rnds ${a}–${b}`);

export function markText(m: LoopMark): string {
  const b = m.to ?? m.from;
  const what = m.use === 'ridge' ? `ridge for ${partName(m.for)}` : m.use === 'texture' ? 'texture' : 'edge fold';
  return `${rangeText(m.from, b)} · ${loopOnly(m.loop)} · ${what}`;
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div className="ami-stepper" role="group" aria-label={label}>
      <span className="ami-stepper__label small">{label}</span>
      <div className="ami-stepper__row">
        <Button aria-label={`${label}: one round earlier`} onClick={() => onChange(clamp(value - 1))} disabled={value <= min}>−</Button>
        <output className="ami-stepper__value" aria-live="polite">Rnd {value}</output>
        <Button aria-label={`${label}: one round later`} onClick={() => onChange(clamp(value + 1))} disabled={value >= max}>+</Button>
      </div>
    </div>
  );
}

export function LoopsCard({
  result, marks, onMarks, draft, onDraft, loopHeight, onLoopHeight, crisp, onCrisp, cornerDeg, onCornerDeg, onHover,
}: {
  result: RevolveResult;
  marks: LoopMark[];
  onMarks: (m: LoopMark[]) => void;
  draft: LoopDraft;
  onDraft: (d: LoopDraft) => void;
  loopHeight: number;
  onLoopHeight: (v: number) => void;
  crisp: boolean;
  onCrisp: (v: boolean) => void;
  cornerDeg: number;
  onCornerDeg: (v: number) => void;
  onHover?: (n: number | null) => void;
}) {
  const N = result.rounds.length;
  const from = Math.max(2, Math.min(draft.from, N));
  const to = draft.use === 'texture' ? Math.max(from, Math.min(draft.to, N)) : from;
  const set = (p: Partial<LoopDraft>) => onDraft({ ...draft, ...p });
  const add = () => {
    const m: LoopMark = { from, loop: draft.loop, use: draft.use };
    if (to !== from) m.to = to;
    if (draft.use === 'ridge') m.for = partName(draft.for);
    // a new mark replaces any it overlaps
    const keep = marks.filter((x) => (x.to ?? x.from) < from || x.from > to);
    onMarks([...keep, m].sort((a, b) => a.from - b.from));
  };
  const corners = result.rounds.filter((r) => r.loopUse === 'corner');
  const below = result.rounds[from - 2];
  return (
    <Card className="ami-loops">
      <h2 className="ui-card__title">Front &amp; back loops</h2>
      <p className="small muted">
        A round worked in <b>back loops only</b> leaves the front loops of the round below free on the outside, and the
        fabric folds along it: a crisp edge (base of a cup, a flat foot), or a ridge to crochet a skirt, brim or hair into
        later. <b>Front loops only</b> leaves the back loops free on the inside and folds the other way.
      </p>

      <div className="ami-loops__auto">
        <Toggle label="Fold sharp corners automatically" checked={crisp} onChange={onCrisp} />
        {crisp && (
          <Slider label="Corner sharper than" value={cornerDeg} min={20} max={120} step={5} onChange={onCornerDeg}
            format={(v) => `${v}°`} hint={corners.length ? `Auto: ${corners.map((r) => `Rnd ${r.n}`).join(', ')} in back loops (the first even round after the corner).` : 'No automatic fold: no corner this sharp is followed by a round that keeps its count.'} />
        )}
        {result.loopProposals.map((p) => (
          <div key={p.round} className="ami-loops__row">
            <span className="small">Corner of {p.angleDeg}° at <b>Rnd {p.round}</b> ({p.change > 0 ? `+${p.change}` : `−${-p.change}`}): not folded, it changes count.</span>
            <Button size="sm" onClick={() => onMarks([...marks.filter((x) => x.from > p.round || (x.to ?? x.from) < p.round), { from: p.round, loop: 'blo', use: 'fold' }])}>Fold here</Button>
          </div>
        ))}
      </div>

      {marks.length > 0 && (
        <ul className="ami-loops__list" aria-label="Marked rounds">
          {marks.map((m, i) => (
            <li key={`${m.from}-${i}`} onPointerEnter={() => onHover?.(m.from)} onPointerLeave={() => onHover?.(null)}>
              <Badge tone={m.use === 'fold' ? 'accent' : m.use === 'ridge' ? 'info' : 'outline'}>{m.loop.toUpperCase()}</Badge>
              <span className="small">{markText(m)}{m.from > N ? ' (past the last round)' : ''}</span>
              <IconButton icon="trash" label={`Remove ${rangeText(m.from, m.to ?? m.from)}`} onClick={() => onMarks(marks.filter((_, j) => j !== i))} />
            </li>
          ))}
        </ul>
      )}

      <div className="ami-loops__form">
        <SegmentedControl<LoopUse> label="Use" value={draft.use} onChange={(v) => set({ use: v, loop: v === 'texture' ? draft.loop : 'blo' })}
          options={(['fold', 'ridge', 'texture'] as const).map((v) => ({ value: v, label: USE_LABEL[v] }))} />
        <SegmentedControl<LoopChoice> label="Loop" value={draft.loop} onChange={(v) => set({ loop: v })}
          options={[{ value: 'blo', label: 'Back loops', title: 'BLO: front loops of the round below stay free on the outside' }, { value: 'flo', label: 'Front loops', title: 'FLO: back loops stay free on the inside' }]} />
        <div className="ami-loops__steps">
          <Stepper label={draft.use === 'texture' ? 'From' : 'Round'} value={from} min={2} max={N} onChange={(v) => { set({ from: v, to: Math.max(v, draft.to) }); onHover?.(v); }} />
          {draft.use === 'texture' && <Stepper label="To" value={to} min={from} max={N} onChange={(v) => { set({ to: v }); onHover?.(v); }} />}
        </div>
        {draft.use === 'ridge' && (
          <label className="ui-field">
            <span className="ui-field__label">What goes on the ridge</span>
            <Input value={draft.for} maxLength={40} placeholder="skirt, brim, hair…" onChange={(e) => set({ for: e.target.value })} />
            <span className="ui-field__hint">{below ? `${below.count} free ${draft.loop === 'flo' ? 'back' : 'front'} loops on Rnd ${from - 1}. Only the ridge and a note are written; the part itself is not generated.` : ''}</span>
          </label>
        )}
        <Button variant="primary" block onClick={add}>Mark {rangeText(from, to)}</Button>
      </div>

      <Slider label="Height of a one-loop round" value={loopHeight} min={0.9} max={1.3} step={0.01} onChange={onLoopHeight}
        format={(v) => `×${v.toFixed(2)}`}
        hint="×1.00 = no adjustment (the default). Nominal, not measured. One-loop rounds are said to come out a little taller and looser; there is no measured figure here, so the default is no adjustment. Set it from your own swatch: it moves only the rounds you mark." />
    </Card>
  );
}

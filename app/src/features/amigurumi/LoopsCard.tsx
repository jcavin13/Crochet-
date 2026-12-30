// Folds, ridges and texture: rounds worked through the front or back loop only, placed on the
// outline (a point of the drawing), plus the skirt or brim worked into a ridge's free loops.
// Built for one thumb: tap a point in the drawing, then one big button; no drag, no small targets.
import { usePageWords } from '@/app/pageTerms';
import { Badge, Button, IconButton, Input, SegmentedControl, Slider, Toggle } from '@/ui';
import {
  SKIRT0, loopOnly, partName,
  type LoopChoice, type LoopMark, type LoopUse, type OutlineAnchor, type PartSpec, type ProfilePoint, type RevolveResult,
} from '@/core/amigurumi';
import { insertRoundMark } from './shapeState';

export interface LoopDraft { from: number; to: number; use: LoopUse; loop: LoopChoice; for: string }
export const DRAFT0: LoopDraft = { from: 2, to: 2, use: 'fold', loop: 'blo', for: '' };

const USE_LABEL: Record<LoopUse, string> = { fold: 'Edge fold', ridge: 'Ridge', texture: 'Texture' };
const rangeText = (a: number, b: number) => (a === b ? `Rnd ${a}` : `Rnds ${a}–${b}`);
const cm = (mm: number) => (mm / 10).toFixed(1);

/** "the point at r 3.0 · z 0.0 cm" / "60 % along the outline". */
export function anchorText(a: OutlineAnchor, points: ProfilePoint[]): string {
  if ('point' in a) {
    const p = points[a.point];
    return p ? `the point ${cm(p.r)} cm out from the middle, ${cm(p.z)} cm up` : 'a point no longer in the drawing';
  }
  return `${Math.round(a.t * 100)} % along the outline`;
}

/** What a loop round does, in plain words, with the rounds it landed on. */
export function loopText(m: LoopMark, points: ProfilePoint[], rounds: { from: number; to: number } | null | undefined): string {
  const what = m.use === 'ridge'
    ? (m.part ? `Loops left for a ${partName(m.for).toLowerCase()}` : `Loops left for ${partName(m.for)}`)
    : m.use === 'texture' ? 'Texture band' : 'Edge fold';
  const where = m.at
    ? (m.use === 'texture' && m.until ? ` from ${anchorText(m.at, points)} to ${anchorText(m.until, points)}` : ` at ${anchorText(m.at, points)}`)
    : '';
  const rn = rounds ? rangeText(rounds.from, rounds.to) : 'no round (outside the piece)';
  return `${what}${where} — ${rn}, ${loopOnly(m.loop)}`;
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

function PartControls({ part, onPart }: { part: PartSpec; onPart: (p: PartSpec) => void }) {
  const say = usePageWords('amigurumi');
  const set = (p: Partial<PartSpec>) => onPart({ ...part, ...p });
  return (
    <div className="ami-part">
      <Slider label="Skirt length" value={Math.round(part.lengthMm)} min={10} max={150} step={5} onChange={(v) => set({ lengthMm: v })} format={(v) => `${cm(v)} cm`} />
      <Slider label="Flare" value={part.flareDeg} min={0} max={100} step={5} onChange={(v) => set({ flareDeg: v })}
        format={(v) => `${v}°`} hint="0° hangs straight down the body; 90° sticks straight out, like a hat brim." />
      <SegmentedControl<'down' | 'up'> label="Skirt points" value={part.down ? 'down' : 'up'} onChange={(v) => set({ down: v === 'down' })}
        options={[{ value: 'down', label: 'Points down' }, { value: 'up', label: 'Points up' }]} />
      <SegmentedControl<PartSpec['edge']> label="Edge" value={part.edge} onChange={(v) => set({ edge: v })}
        options={[{ value: 'plain', label: 'Plain edge' }, { value: 'rsc', label: 'Corded edge', title: say('A last round of reverse sc') }]} />
    </div>
  );
}

export function LoopsCard({
  result, points, selected, onSelect, marks, onMarks, draft, onDraft, loopHeight, onLoopHeight, crisp, onCrisp, cornerDeg, onCornerDeg, onHover, onOutline,
}: {
  result: RevolveResult | null;
  points: ProfilePoint[];
  /** The selected control point of the drawing, if any. */
  selected: number | null;
  onSelect?: (i: number | null) => void;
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
  /** to the outline, to choose a point */
  onOutline?: () => void;
}) {
  const say = usePageWords('amigurumi');
  const N = result?.rounds.length ?? 0;
  const from = Math.max(2, Math.min(draft.from, N));
  const to = draft.use === 'texture' ? Math.max(from, Math.min(draft.to, N)) : from;
  const set = (p: Partial<LoopDraft>) => onDraft({ ...draft, ...p });
  const addByRound = () => {
    const m: LoopMark = { from, loop: draft.loop, use: draft.use };
    if (to !== from) m.to = to;
    if (draft.use === 'ridge') m.for = partName(draft.for);
    // takes over the rounds it overlaps; a band it lands inside is split around it, not deleted
    onMarks(insertRoundMark(marks, m));
  };
  const samePlace = (a?: OutlineAnchor, b?: OutlineAnchor) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);
  const place = (m: LoopMark) => onMarks([...marks.filter((x) => !samePlace(x.at, m.at)), m]);
  const corners = result?.rounds.filter((r) => r.loopUse === 'corner') ?? [];
  const below = result?.rounds[from - 2];
  const selPt = selected !== null ? points[selected] : undefined;
  const at: OutlineAnchor | null = selected !== null && selPt ? { point: selected } : null;
  return (
    <div className="ami-loops">
      {result && result.loopProposals.length > 0 && (
        <div className="ami-loops__offers" aria-label="Suggested folds">
          {result.loopProposals.map((p) => (
            <div key={`${p.point}-${p.round}`} className="ami-loops__row">
              <span className="small">Sharp corner ({p.angleDeg}°){p.point !== undefined ? ` at ${anchorText({ point: p.point }, points)}` : ''}: fold it on <b>Rnd {p.round}</b>{p.change ? ` (that round ${p.change > 0 ? 'increases' : 'decreases'} by ${Math.abs(p.change)}; the count stays)` : ''}?</span>
              <Button size="sm" onClick={() => place(p.point !== undefined ? { at: { point: p.point }, loop: 'blo', use: 'fold' } : { from: p.round, loop: 'blo', use: 'fold' })}>Fold the edge here</Button>
            </div>
          ))}
        </div>
      )}

      <div className="ami-loops__here">
        {at && selPt ? (
          <>
            <span className="small"><b>At {anchorText(at, points)}</b>{selected! + 1 < points.length ? '' : ' (the end of the outline)'}:</span>
            <SegmentedControl<LoopChoice> label="Work in" value={draft.loop} onChange={(v) => set({ loop: v })}
              options={[{ value: 'blo', label: 'Back loops', title: 'Front loops of the round below stay free on the outside' }, { value: 'flo', label: 'Front loops', title: 'Back loops stay free on the inside' }]} />
            <div className="ami-loops__actions">
              <Button block onClick={() => place({ at, loop: draft.loop, use: 'fold' })}>Fold the edge here</Button>
              <Button block onClick={() => place({ at, loop: draft.loop, use: 'ridge', for: 'skirt', part: { ...SKIRT0 } })}>Leave loops for a skirt here</Button>
              {selected! + 1 < points.length && (
                <Button block onClick={() => place({ at, until: { point: selected! + 1 }, loop: draft.loop, use: 'texture' })}>Texture from here to the next point</Button>
              )}
            </div>
          </>
        ) : (
          <><p className="small">Choose a point of the outline to fold the edge there, leave loops for a skirt, or start a texture band. Add a point first where there is none.</p>
            {onOutline && <Button size="sm" className="ami-left" onClick={onOutline}>To the outline</Button>}</>
        )}
      </div>

      {marks.length > 0 && (
        <>
          <h3 className="ami-loops__sub">Rounds worked in one loop</h3>
          <ul className="ami-loops__list">
            {marks.map((m, i) => {
              const rr = result?.loopRounds[i];
              const pt = m.at && 'point' in m.at ? m.at.point : null;
              return (
                <li key={i} onPointerEnter={() => onHover?.(rr?.from ?? null)} onPointerLeave={() => onHover?.(null)}>
                  <div className="ami-loops__item">
                    <Badge tone={m.use === 'fold' ? 'accent' : m.use === 'ridge' ? 'info' : 'outline'}>{m.loop === 'flo' ? 'Front' : 'Back'}</Badge>
                    <button type="button" className="ami-loops__text small" onClick={() => pt !== null && onSelect?.(pt)} disabled={pt === null}>{loopText(m, points, rr)}</button>
                    <IconButton icon="trash" label={`Remove: ${loopText(m, points, rr)}`} onClick={() => onMarks(marks.filter((_, j) => j !== i))} />
                  </div>
                  {m.use === 'ridge' && (
                    <div className="ami-loops__part">
                      <SegmentedControl<'skirt' | 'note'> label="What goes into the loops" value={m.part ? 'skirt' : 'note'}
                        onChange={(v) => onMarks(marks.map((x, j) => (j === i ? (v === 'skirt' ? { ...x, part: x.part ?? { ...SKIRT0 }, for: x.for && x.for !== 'a later part' ? x.for : 'skirt' } : { ...x, part: undefined }) : x)))}
                        options={[{ value: 'skirt', label: 'Make a skirt / brim' }, { value: 'note', label: 'Just a note (hair, ears…)' }]} />
                      {m.part && <PartControls part={m.part} onPart={(p) => onMarks(marks.map((x, j) => (j === i ? { ...x, part: p } : x)))} />}
                      {!m.part && (
                        <label className="ui-field">
                          <span className="ui-field__label">What goes into the loops</span>
                          <Input value={m.for ?? ''} maxLength={40} placeholder="hair, ears…" onChange={(e) => onMarks(marks.map((x, j) => (j === i ? { ...x, for: e.target.value } : x)))} />
                        </label>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <details className="ami-details">
        <summary>What folds and ridges are</summary>
      <p className="ds-small">
        A crochet stitch has two loops on top. A round worked into only the <b>back loop</b> of each stitch below
        leaves the front loops free on the outside, and the fabric folds along that line: a crisp edge (the base of
        a cup, a flat foot), or a ridge of loops to crochet a skirt or brim into. <b>Front loops only</b> leaves the
        back loops free on the inside and folds the other way. Each of these is placed on the outline, so it moves
        with the drawing.
      </p>
      </details>

      <div className="ami-loops__auto">
        <Toggle label="Fold sharp corners automatically" checked={crisp} onChange={onCrisp} />
        {crisp && (
          <Slider label="Corner sharper than" value={cornerDeg} min={20} max={120} step={5} onChange={onCornerDeg}
            format={(v) => `${v}°`} hint={corners.length ? `Folded by itself: ${corners.map((r) => `Rnd ${r.n}`).join(', ')} (the first round after the corner that keeps its count).` : 'Nothing folded by itself: no corner this sharp is followed by a round that keeps its count.'} />
        )}
      </div>

      {N > 1 && (
        <details className="ami-details ami-byround">
          <summary>By round number instead</summary>
          <div className="ami-loops__form">
            <p className="small muted">A round chosen by number stays on that number when the drawing or gauge changes; one placed on the outline moves with it.</p>
            <SegmentedControl<LoopUse> label="Use" value={draft.use} onChange={(v) => set({ use: v })}
              options={(['fold', 'ridge', 'texture'] as const).map((v) => ({ value: v, label: USE_LABEL[v] }))} />
            <SegmentedControl<LoopChoice> label="Loop" value={draft.loop} onChange={(v) => set({ loop: v })}
              options={[{ value: 'blo', label: 'Back loops' }, { value: 'flo', label: 'Front loops' }]} />
            <div className="ami-loops__steps">
              <Stepper label={draft.use === 'texture' ? 'From' : 'Round'} value={from} min={2} max={N} onChange={(v) => { set({ from: v, to: Math.max(v, draft.to) }); onHover?.(v); }} />
              {draft.use === 'texture' && <Stepper label="To" value={to} min={from} max={N} onChange={(v) => { set({ to: v }); onHover?.(v); }} />}
            </div>
            {draft.use === 'ridge' && (
              <label className="ui-field">
                <span className="ui-field__label">What goes into the loops</span>
                <Input value={draft.for} maxLength={40} placeholder="skirt, brim, hair…" onChange={(e) => set({ for: e.target.value })} />
                <span className="ui-field__hint">{below ? `${below.count} free ${draft.loop === 'flo' ? 'back' : 'front'} loops on Rnd ${from - 1}.` : ''}</span>
              </label>
            )}
            <Button variant="primary" block onClick={addByRound}>Work {rangeText(from, to)} in {draft.loop === 'flo' ? 'front' : 'back'} loops</Button>
          </div>
        </details>
      )}

      <Slider label="Height of a one-loop round" value={loopHeight} min={0.9} max={1.3} step={0.01} onChange={onLoopHeight}
        format={(v) => `×${v.toFixed(2)}`}
        hint="×1.00 changes nothing. Rounds in one loop are said to come out a little taller and looser, but how much has not been measured. Set it from your own swatch: it counts only for the rounds placed here." />
    </div>
  );
}

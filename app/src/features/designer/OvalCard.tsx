// The oval start (round catalogue #10): the straight length, the first round's stitch and the rounds after it, each solved
// against the oval check (core/generate/oval.ts). A group of settings, in the place of the rounds of a round doily.
import { Button, SegmentedControl, Slider } from '@/ui';
import type { OvalRound, OvalSpec, OvalStitch } from '@/core/generate/oval';
import { useCopy } from '@/store';

const WORDS = (r: OvalRound) => (r.kind === 'solid' ? `${r.st} round` : r.kind === 'beading' ? 'beading (dc, ch 1)' : `picot edge, a picot every ${r.every} sc`);

export function OvalCard({ oval, onChange, onRound }: { oval: OvalSpec; onChange: (o: OvalSpec) => void; onRound: () => void }) {
  const copy = useCopy(), set = (p: Partial<OvalSpec>) => onChange({ ...oval, ...p });
  const add = (r: OvalRound) => set({ rounds: [...oval.rounds, r] });
  return (<>
    <p className="ds-small">A chain in the middle, worked round both sides, with the increases at the two ends.</p>
    <Slider label="Straight side" min={4} max={60} value={oval.length} format={(v) => `${v} sts`} onChange={(v) => set({ length: v })} />
    <div>
      <div className="dz-label">Round 1</div>
      <SegmentedControl<OvalStitch> label="Round 1" value={oval.st} onChange={(st) => set({ st })}
        options={(['sc', 'hdc', 'dc'] as const).map((value) => ({ value, label: copy(value) }))} />
    </div>
    <ol className="dl-oval" aria-label="Rounds of the oval">
      <li><b>1</b> <span>{copy(oval.st)} round both sides of the chain</span></li>
      {oval.rounds.map((r, i) => (
        <li key={i}>
          <b>{i + 2}</b> <span>{copy(WORDS(r))}</span>
          <button type="button" className="dz-link tap-text" onClick={() => set({ rounds: oval.rounds.filter((_, j) => j !== i) })} aria-label={`Remove round ${i + 2}`}>remove</button>
        </li>
      ))}
    </ol>
    <div className="dz-orders" role="group" aria-label="Add a round">
      <Button size="sm" onClick={() => add({ kind: 'solid', st: 'sc' })}>+ {copy('sc')} round</Button>
      <Button size="sm" onClick={() => add({ kind: 'solid', st: 'hdc' })}>+ {copy('hdc')} round</Button>
      <Button size="sm" onClick={() => add({ kind: 'solid', st: 'dc' })}>+ {copy('dc')} round</Button>
      <Button size="sm" onClick={() => add({ kind: 'beading' })}>+ beading</Button>
      <Button size="sm" onClick={() => add({ kind: 'picot', every: 3 })}>+ picot edge</Button>
    </div>
    <p className="ds-small">Every round works one stitch over each stitch of the straight sides and puts its increases round the ends, as many as it takes to lie flat. Repeats, shape and stitches are choices for round doilies. <button type="button" className="dz-link tap-text" onClick={onRound}>Back to a round design</button></p>
  </>);
}

// The oval start in Build mode (round catalogue #10): the straight length, the first round's stitch and
// the rounds after it, each solved against the oval check (core/generate/oval.ts).
import { Button, Card, SegmentedControl, Slider } from '@/ui';
import type { OvalRound, OvalSpec, OvalStitch } from '@/core/generate/oval';

const WORDS = (r: OvalRound) => (r.kind === 'solid' ? `${r.st} round` : r.kind === 'beading' ? 'beading (dc, ch 1)' : `picot edge, a picot every ${r.every} sc`);

export function OvalCard({ oval, onChange, onRound }: { oval: OvalSpec; onChange: (o: OvalSpec) => void; onRound: () => void }) {
  const set = (p: Partial<OvalSpec>) => onChange({ ...oval, ...p });
  const add = (r: OvalRound) => set({ rounds: [...oval.rounds, r] });
  return (
    <Card className="dz-card stack">
      <div className="dz-card__head">
        <span className="dz-label">Oval</span>
        <span className="small muted">a foundation chain worked round both sides; the increases at the two ends</span>
      </div>
      <Slider label="Straight side" min={4} max={60} value={oval.length} format={(v) => `${v} sts`} onChange={(v) => set({ length: v })} />
      <SegmentedControl<OvalStitch> label="Round 1" value={oval.st} onChange={(st) => set({ st })}
        options={[{ value: 'sc', label: 'sc' }, { value: 'hdc', label: 'hdc' }, { value: 'dc', label: 'dc' }]} />
      <ol className="dz-mini">
        <li><span>Rnd 1: {oval.st} round both sides of the chain</span></li>
        {oval.rounds.map((r, i) => (
          <li key={i}>
            <span>Rnd {i + 2}: {WORDS(r)}</span>
            <button type="button" className="dz-link" onClick={() => set({ rounds: oval.rounds.filter((_, j) => j !== i) })} aria-label={`Remove round ${i + 2}`}>remove</button>
          </li>
        ))}
      </ol>
      <div className="dz-orders">
        <Button size="sm" onClick={() => add({ kind: 'solid', st: 'sc' })}>+ sc round</Button>
        <Button size="sm" onClick={() => add({ kind: 'solid', st: 'hdc' })}>+ hdc round</Button>
        <Button size="sm" onClick={() => add({ kind: 'solid', st: 'dc' })}>+ dc round</Button>
        <Button size="sm" onClick={() => add({ kind: 'beading' })}>+ beading</Button>
        <Button size="sm" onClick={() => add({ kind: 'picot', every: 3 })}>+ picot edge</Button>
      </div>
      <p className="small muted">Every round works one stitch over each stitch of the straight sides and puts its increases round the ends, as many as the flatness check calls flat. <button type="button" className="dz-link tap-text" onClick={onRound}>Back to a round design</button></p>
    </Card>
  );
}

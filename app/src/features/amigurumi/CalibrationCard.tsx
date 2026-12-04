// Gauge for the Shape tab: nominal (yarn preset), a measured stuffed sample, or the two classic checks
// (a flat circle and a tube). Shows what an error in h/w does to the finished shape.
import { Badge, Card, SegmentedControl, Toggle } from '@/ui';
import { coneAngleBand, type AmiGauge, type AmiStitch, type RevolveResult } from '@/core/amigurumi';
import { Num } from './fields';

export type GaugeMode = 'nominal' | 'sample' | 'checks';
export interface GaugeInputs { mode: GaugeMode; sts5: number; rnds5: number; flat: number; tubeSts: number; tubeCm: number; band: boolean }

const f1 = (x: number) => String(+x.toFixed(1));
const f2 = (x: number) => x.toFixed(2);

export function CalibrationCard({ inputs, onChange, gauge, nominal, stitch, result, band }: {
  inputs: GaugeInputs;
  onChange: (patch: Partial<GaugeInputs>) => void;
  gauge: AmiGauge;
  nominal: AmiGauge;
  stitch: AmiStitch;
  result: RevolveResult | null;
  /** Realised heights (mm) if the true h/w is 10 % lower / higher. */
  band: { low: number; high: number } | null;
}) {
  const setMode = (mode: GaugeMode) => {
    // prefill from the nominal values the first time (clearly not a measurement)
    const pre: Partial<GaugeInputs> = {};
    if (mode === 'sample' && !(inputs.sts5 > 0 && inputs.rnds5 > 0)) { pre.sts5 = +f1(50 / nominal.w); pre.rnds5 = +f1(50 / nominal.h); }
    if (mode === 'checks' && !(inputs.flat > 0 && inputs.tubeSts > 0 && inputs.tubeCm > 0)) {
      pre.flat = Math.round(nominal.flatRate); pre.tubeSts = 24; pre.tubeCm = +f1((24 * nominal.w) / 10);
    }
    onChange({ mode, ...pre });
  };
  const cones = (result?.sections ?? []).filter((s) => (s.kind === 'cone' || s.kind === 'narrowing') && s.changes.length >= 2);
  return (
    <Card className="ami-cal">
      <div className="ami-cal__head">
        <h2 className="ui-card__title">Amigurumi gauge</h2>
        {gauge.measured ? <Badge tone="ok">measured</Badge> : <Badge tone="outline">nominal</Badge>}
      </div>
      <SegmentedControl<GaugeMode> label="Where the gauge comes from" value={inputs.mode} onChange={setMode}
        options={[{ value: 'nominal', label: 'Nominal' }, { value: 'sample', label: 'Stuffed sample' }, { value: 'checks', label: 'Two checks' }]} />

      {inputs.mode === 'nominal' && (
        <p className="small muted">
          The yarn preset's {stitch}, not measured. It assumes the textbook flat circle (+6 sc a round) lies flat.
          Amigurumi is worked tighter, in a spiral, and stuffed, so your stitches may be shorter or longer
          relative to their width — by how much is unknown until you measure. The shape depends on that ratio
          (height ÷ width of a stitch); the size depends on the width.
        </p>
      )}
      {inputs.mode === 'sample' && (
        <>
          <p className="small muted">
            Work a small ball or tube in the round (at least 5 cm around and 5 cm tall) with the same yarn, hook and
            tension, stuff it as firmly as the toy will be, then count across 5 cm of one round and along 5 cm of rounds.
          </p>
          <div className="ami-form">
            <Num label="Stitches in 5 cm" value={inputs.sts5} step={0.5} min={1} onChange={(v) => onChange({ sts5: v })} />
            <Num label="Rounds in 5 cm" value={inputs.rnds5} step={0.5} min={1} onChange={(v) => onChange({ rnds5: v })} />
          </div>
        </>
      )}
      {inputs.mode === 'checks' && (
        <>
          <ol className="small ami-cal__checks">
            <li>
              <b>Flat circle.</b> Magic ring of N, then add N every round for 6–8 rounds. If it cups, try N+1; if it
              ruffles, N−1. The N that lies flat is your flat rate (it fixes height ÷ width = N/2π).
            </li>
            <li>
              <b>Tube.</b> Work K stitches in the round for a few rounds without increasing, slip it over something the
              size of the stuffing, and measure around. That fixes the stitch width.
            </li>
          </ol>
          <div className="ami-form">
            <Num label="Flat circle: + per round" value={inputs.flat} step={1} min={1} onChange={(v) => onChange({ flat: v })} />
            <Num label="Tube: stitches" value={inputs.tubeSts} step={1} min={3} onChange={(v) => onChange({ tubeSts: Math.round(v) })} />
            <Num label="Tube: around" unit="cm" value={inputs.tubeCm} step={0.1} min={0.1} onChange={(v) => onChange({ tubeCm: v })} />
          </div>
        </>
      )}
      {inputs.mode !== 'nominal' && !gauge.measured && <p className="small"><Badge tone="warning">Check</Badge> {gauge.error}</p>}
      {gauge.measured && (inputs.mode === 'sample'
        ? inputs.sts5 === +f1(50 / nominal.w) && inputs.rnds5 === +f1(50 / nominal.h)
        : inputs.flat === Math.round(nominal.flatRate) && inputs.tubeCm === +f1((inputs.tubeSts * nominal.w) / 10)) && (
        <p className="small muted">Prefilled with the nominal values — replace them with what you measured.</p>
      )}

      <dl className="ami-results">
        <div><dt>One {stitch}</dt><dd>{f1(gauge.w)} × {f1(gauge.h)} mm</dd></div>
        <div><dt>Height ÷ width</dt><dd>{f2(gauge.ratio)}{gauge.measured ? <span className="muted"> (nominal {f2(nominal.ratio)})</span> : null}</dd></div>
        <div><dt>Flat circle adds</dt><dd>{f1(gauge.flatRate)} a round</dd></div>
      </dl>

      <details className="ami-details">
        <summary>What calibration buys</summary>
        <div className="stack">
          <p className="small">
            A round that adds +d stitches makes a cone whose sides are α off the axis, with sin α = d ÷ {f1(gauge.flatRate)}{' '}
            (the flat rate). If the real height ÷ width is off by 10 %, the same counts give a different shape:
          </p>
          <ul className="small ami-cal__band">
            {cones.slice(0, 4).map((s) => {
              const d = s.changes.reduce((a, b) => a + b, 0) / s.changes.length;
              const b = coneAngleBand(d, gauge.w, gauge.h, 10);
              const deg = (x: number | null) => (x === null ? 'flat (ruffles)' : `${Math.round(x)}°`);
              return <li key={s.from}>Rnds {s.from}–{s.to}, {s.kind === 'cone' ? 'cone' : 'narrowing cone'} at {d > 0 ? '+' : '−'}{f1(Math.abs(d))} a round: <b>{deg(b.nominal)}</b> ({deg(b.highRatio)} to {deg(b.lowRatio)})</li>;
            })}
            {band && result && <li>Height of the piece: <b>{f1(result.dims.heightMm / 10)} cm</b> ({f1(band.low / 10)} to {f1(band.high / 10)} cm)</li>}
            {!cones.length && <li>No straight cone sections in this shape; domes flatten or sharpen the same way.</li>}
          </ul>
          <Toggle label="Show the ±10 % shapes in the drawing" checked={inputs.band} onChange={(v) => onChange({ band: v })} />
          <p className="small muted">
            Stuffing also stretches the fabric (wider and taller stitches), which is why a measured stuffed sample is the
            best calibration.
          </p>
        </div>
      </details>
    </Card>
  );
}

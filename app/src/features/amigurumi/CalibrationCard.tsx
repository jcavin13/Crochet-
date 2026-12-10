// Gauge for the Shape tab: nominal (yarn preset), a measured stuffed sample, or the two classic checks
// (a flat circle and a tube). Shows what an error in h/w does to the finished shape.
import { Badge, Card, SegmentedControl, Toggle } from '@/ui';
import { coneAngleBand, type AmiGauge, type AmiStitch, type RevolveResult } from '@/core/amigurumi';
import { paramSetById } from '@/core/params';
import { Num } from './fields';
import { typeGaugeField, type GaugeField, type GaugeInputs, type GaugeMode, type GaugeStatus } from './shapeState';
import { useCopy } from '@/store';

export type { GaugeInputs, GaugeMode } from './shapeState';

const FIELD_LABEL: Record<GaugeField, string> = { sts5: 'stitches in 5 cm', rnds5: 'rounds in 5 cm', flat: 'the flat-circle increase', tubeSts: 'the tube stitches', tubeCm: 'the tube circumference' };
/** "sc with Worsted, 5 mm hook" from a gauge key. */
function keyText(key: string): string {
  const [stitch, id] = key.split('|');
  const set = paramSetById(id);
  return `${stitch}${set ? ` with ${set.label}` : ''}`;
}

const f1 = (x: number) => String(+x.toFixed(1));

/** Why the numbers above are, or are not, used as a measurement. */
export function StatusNote({ status, stitch, gauge }: { status: GaugeStatus; stitch: AmiStitch; gauge: AmiGauge }) {
  const nominalNow = ' Until then the pattern uses a typical gauge (estimated, not measured).';
  if (status.kind === 'measured') {
    return gauge.measured ? null : <p className="small"><Badge tone="warning">Check</Badge> {gauge.error}</p>;
  }
  if (status.kind === 'prefilled') return <p className="small"><Badge tone="info">Note</Badge> Prefilled with the typical values for {stitch} — replace them with what you measured.{nominalNow}</p>;
  if (status.kind === 'partial') return <p className="small"><Badge tone="info">Note</Badge> Still the prefilled typical value: {status.missing.map((f) => FIELD_LABEL[f]).join(', ')}. Enter what you measured.{nominalNow}</p>;
  if (status.kind === 'stale') return <p className="small"><Badge tone="warning">Check</Badge> These numbers were entered for {keyText(status.key)}. Measure again in {stitch} with this yarn and hook, and type the new numbers.{nominalNow}</p>;
  return null;
}
const f2 = (x: number) => x.toFixed(2);

/** Height of the body alone (the ±10 % band is the body's; result.dims includes any skirt). */
const bodyHeight = (p: { z: number }[]) => (p.length ? Math.max(...p.map((q) => q.z)) - Math.min(...p.map((q) => q.z)) : 0);

export function CalibrationCard({ inputs, onChange, gauge, nominal, stitch, result, band, gaugeKey, status }: {
  inputs: GaugeInputs;
  onChange: (patch: Partial<GaugeInputs>) => void;
  /** The gauge the pattern is generated with (nominal unless the numbers are a measurement). */
  gauge: AmiGauge;
  nominal: AmiGauge;
  stitch: AmiStitch;
  result: RevolveResult | null;
  /** Realised heights (mm) if the true h/w is 10 % lower / higher. */
  band: { low: number; high: number } | null;
  /** The current stitch and yarn (shapeState `gaugeKey`). */
  gaugeKey: string;
  /** Whether the numbers shown are a measurement for this stitch and yarn (shapeState `gaugeSpecFor`). */
  status: GaugeStatus;
}) {
  const copy = useCopy();
  const setMode = (mode: GaugeMode) => {
    // prefill from the nominal values the first time (clearly not a measurement, and recorded as such)
    const pre: Partial<GaugeInputs> = {};
    if (mode === 'sample' && !(inputs.sts5 > 0 && inputs.rnds5 > 0)) { pre.sts5 = +f1(50 / nominal.w); pre.rnds5 = +f1(50 / nominal.h); }
    if (mode === 'checks' && !(inputs.flat > 0 && inputs.tubeSts > 0 && inputs.tubeCm > 0)) {
      pre.flat = Math.round(nominal.flatRate); pre.tubeSts = 24; pre.tubeCm = +f1((24 * nominal.w) / 10);
    }
    if (Object.keys(pre).length) pre.entered = { key: gaugeKey, fields: [] };
    onChange({ mode, ...pre });
  };
  const type = (field: GaugeField, v: number) => {
    const next = typeGaugeField(inputs, gaugeKey, field, v);
    onChange({ [field]: next[field], entered: next.entered });
  };
  const hookShown = inputs.hookMm ?? nominal.params.hook_mm;
  const cones = (result?.sections ?? []).filter((s) => (s.kind === 'cone' || s.kind === 'narrowing') && s.changes.length >= 2);
  return (
    <Card className="ami-cal">
      <div className="ami-cal__head">
        <h2 className="ui-card__title">Amigurumi gauge</h2>
        {status.kind === 'measured' && gauge.measured ? <Badge tone="ok">measured</Badge> : <Badge tone="outline">nominal</Badge>}
      </div>
      <SegmentedControl<GaugeMode> label="Where the gauge comes from" value={inputs.mode} onChange={setMode}
        options={[{ value: 'nominal', label: 'Typical' }, { value: 'sample', label: 'Stuffed sample' }, { value: 'checks', label: 'Two checks' }]} />

      {inputs.mode === 'nominal' && (
        <p className="small muted">
          {copy(`The yarn preset's ${stitch}, not measured. It assumes the textbook flat circle (+6 sc a round) lies flat.`)}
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
            <Num label="Stitches in 5 cm" value={inputs.sts5} step={0.5} min={1} onChange={(v) => type('sts5', v)} />
            <Num label="Rounds in 5 cm" value={inputs.rnds5} step={0.5} min={1} onChange={(v) => type('rnds5', v)} />
            <Num label="Hook you used" unit="mm" value={hookShown} step={0.25} min={0.5} onChange={(v) => onChange({ hookMm: v })}
              hint={inputs.hookMm === undefined ? 'Not given: the pattern keeps the yarn preset’s hook.' : undefined} />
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
            <Num label="Flat circle: + per round" value={inputs.flat} step={1} min={1} onChange={(v) => type('flat', v)} />
            <Num label="Tube: stitches" value={inputs.tubeSts} step={1} min={3} onChange={(v) => type('tubeSts', Math.round(v))} />
            <Num label="Tube: around" unit="cm" value={inputs.tubeCm} step={0.1} min={0.1} onChange={(v) => type('tubeCm', v)} />
            <Num label="Hook you used" unit="mm" value={hookShown} step={0.25} min={0.5} onChange={(v) => onChange({ hookMm: v })}
              hint={inputs.hookMm === undefined ? 'Not given: the pattern keeps the yarn preset’s hook.' : undefined} />
          </div>
        </>
      )}
      {inputs.mode !== 'nominal' && <StatusNote status={status} stitch={stitch} gauge={gauge} />}

      <dl className="ami-results">
        <div><dt>One {copy(stitch)}</dt><dd>{f1(gauge.w)} × {f1(gauge.h)} mm</dd></div>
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
            {band && result && <li>Height of the body: <b>{f1(bodyHeight(result.realised) / 10)} cm</b> ({f1(band.low / 10)} to {f1(band.high / 10)} cm)</li>}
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

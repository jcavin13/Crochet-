/** Yarn needed per colour: length, weight, balls to buy and, once a price is typed, the cost. */
import { useMemo } from 'react';
import type { ParamSet } from '@/core/params';
import type { PixelCheckReport, PixelGrid } from '@/core/pixel';
import { G_PER_OZ, metersToYards, M_PER_YD, resolveYarn, type YarnUnits } from '@/core/yarn';
import { NumField } from '@/features/yarn/fields';
import type { useYarnFor } from '@/features/yarn/useYarn';
import '@/features/yarn/yarn.css';
import { usePersistentState, useSettings } from '@/store';
import { Icon, SegmentedControl, Select, Toggle } from '@/ui';
import { ballOf, buyKey, countedNotes, NO_BUY, readBuy, setBall, yarnNeeded, type Ball, type BuySettings } from './yarnNeeded';
import './yarnAmounts.css';

const TYPICAL = '__typical';

/** Fine enough that the rows add up to the total shown. */
const amount = (x: number) => (x < 100 ? x.toFixed(1) : x.toFixed(0));
const tidy = (x: number) => Math.round(x * 100) / 100;

export function YarnAmounts({ grid, params, metrics, yarn: y }: {
  grid: PixelGrid;
  params: ParamSet;
  metrics: PixelCheckReport['metrics'];
  yarn: ReturnType<typeof useYarnFor>;
}) {
  const units = y.units as YarnUnits;
  const setUnits = useSettings((s) => s.set);
  const [stored, setStored] = usePersistentState<BuySettings>(buyKey(y.category), NO_BUY);
  const buy = useMemo(() => readBuy(stored), [stored]);
  const yarn = useMemo(() => resolveYarn(params, y.spec), [params, y.spec]);
  const usage = metrics.yarnByColor;
  if (!usage.length) return null;

  const need = yarnNeeded(usage, metrics.yarnIncludesAllowance, yarn, buy);
  const change = (hex: string | null, patch: Ball) => setStored((s) => setBall(readBuy(s), hex, patch));
  const imperial = units === 'imperial';
  const len = (m: number) => (imperial ? `${amount(metersToYards(m))} yd` : `${amount(m)} m`);
  const mass = (g: number) => (imperial ? `${(g / G_PER_OZ).toFixed(1)} oz` : `${amount(g)} g`);
  const several = need.rows.length > 1;
  const priced = need.rows.some((r) => r.cost !== undefined);

  const fields = (hex: string | null, name?: string) => {
    const b = hex === null ? buy.all : ballOf(buy, hex);
    const typicalMeters = ((b.grams ?? yarn.ballGrams) * yarn.metersPer100g) / 100;
    return (
      <div className="px-buy__fields" key={`${hex}-${units}`} role="group" aria-label={name ? `Ball of ${name}` : 'Ball'}>
        <NumField label="Price per ball" step={0.05} value={b.price} onChange={(price) => change(hex, { price })} />
        <NumField label="Length per ball" unit={imperial ? 'yd' : 'm'} step={1} placeholder={(imperial ? metersToYards(typicalMeters) : typicalMeters).toFixed(0)}
          value={b.meters === undefined ? undefined : tidy(imperial ? metersToYards(b.meters) : b.meters)}
          onChange={(v) => change(hex, { meters: v ? (imperial ? v * M_PER_YD : v) : undefined })} />
        <NumField label="Weight per ball" unit={imperial ? 'oz' : 'g'} step={imperial ? 0.05 : 1} placeholder={imperial ? (yarn.ballGrams / G_PER_OZ).toFixed(2) : yarn.ballGrams.toFixed(0)}
          value={b.grams === undefined ? undefined : tidy(imperial ? b.grams / G_PER_OZ : b.grams)}
          onChange={(v) => change(hex, { grams: v ? (imperial ? v * G_PER_OZ : v) : undefined })} />
      </div>
    );
  };

  return (
    <details className="ui-card px-details" open>
      <summary>
        <span>Yarn needed</span>
        <Icon name="chevron-down" size={18} />
      </summary>
      <div className="px-details__body px-buy">
        <table className="yn-table px-buy__table">
          <thead>
            <tr><th scope="col">Colour</th><th scope="col">Length</th><th scope="col">Weight</th><th scope="col">Balls</th>{priced && <th scope="col">Cost</th>}</tr>
          </thead>
          <tbody>
            {need.rows.map((r) => (
              <tr key={r.key}>
                <th scope="row"><i className="yn-dot" style={{ background: r.hex }} aria-hidden="true" />{r.name}</th>
                <td>{len(r.meters)}</td>
                <td>{mass(r.grams)}</td>
                <td>{r.balls}</td>
                {priced && <td>{r.cost === undefined ? '–' : r.cost.toFixed(2)}</td>}
              </tr>
            ))}
          </tbody>
          {several && (
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td>{len(need.total.meters)}</td>
                <td>{mass(need.total.grams)}</td>
                <td>{need.total.balls}</td>
                {priced && <td>{need.total.cost === undefined ? '–' : need.total.cost.toFixed(2)}</td>}
              </tr>
            </tfoot>
          )}
        </table>
        <p className="small muted px-buy__note">
          These are estimates{yarn.status === 'calibrated' ? ', matched to your swatch' : ' and may be about 20\u00a0% out either way'}. Balls are rounded up for each colour.
          {priced && need.total.cost === undefined && ' Type a price for every colour to see the total.'}
        </p>

        <div className="px-buy__head">
          <strong>Your balls</strong>
          <SegmentedControl label="Units" value={units} onChange={(v) => setUnits({ yarnUnits: v })}
            options={[{ value: 'metric', label: 'm · g' }, { value: 'imperial', label: 'yd · oz' }]} />
        </div>
        {y.yarns.length > 0 && (
          <Select label="Yarn" value={y.myYarn?.id ?? TYPICAL} onChange={(e) => y.setChoice({ ...y.choice, yarnId: e.target.value === TYPICAL ? undefined : e.target.value })}>
            <option value={TYPICAL}>{y.choice.metersPer100g ? 'My ball band (typed in)' : yarn.id ? 'Typical for this thickness' : yarn.label}</option>
            {y.yarns.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </Select>
        )}
        {several && <Toggle label="Same for all colours" checked={buy.same} onChange={(same) => setStored((s) => ({ ...readBuy(s), same }))} />}
        {buy.same || !several
          ? fields(!buy.same && !several ? need.rows[0].hex : null)
          : need.rows.map((r) => (
            <div key={r.key} className="px-buy__color">
              <span className="small"><i className="yn-dot" style={{ background: r.hex }} aria-hidden="true" />{r.name}</span>
              {fields(r.hex, r.name)}
            </div>
          ))}
        <p className="small muted px-buy__note">
          Copy the size from the ball band. Grey numbers are {y.myYarn ? `from ${y.myYarn.label}` : 'typical sizes'}. The cost appears once you type a price, in your own currency. Your entries are kept for next time.
        </p>
        <details className="px-yarnview__more">
          <summary className="small">What is counted</summary>
          <ul className="small muted">{countedNotes(grid, usage, metrics.yarnIncludesAllowance, yarn.allowance).map((t) => <li key={t}>{t}</li>)}{y.note && <li>{y.note}</li>}</ul>
        </details>
      </div>
    </details>
  );
}

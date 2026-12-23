// Gauge calculator tab: gauge + measurements → stitch counts (and patterns where it makes sense).
import { useCallback, useEffect, useId, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, SegmentedControl, Toggle, toast } from '@/ui';
import { useStitchParams } from '@/app';
import { usePersistentState, useCopy } from '@/store';
import { circle, convertGauge, gaugeFromParams, hat, paramsFromGauge, rectangle, tube, type AmiStitch, type Gauge } from '@/core/amigurumi';
import { paramSetById, paramsFile, type ParamSet } from '@/core/params';
import { PatternOutput } from './PatternOutput';
import { Num } from './fields';
import { YarnPanel } from '@/features/yarn/YarnPanel';

export interface GaugeState {
  stitch: AmiStitch;
  gauge: Gauge;
  rect: { w: number; h: number; ease: number; multiple: number; plus: number };
  circle: { d: number; regular: boolean };
  tube: { c: number; ease: number; h: number; multiple: number; plus: number };
  hat: { head: number; ease: number; h: number; multiple: number };
  conv: { ps: number; pr: number; sts: number; rows: number; hook: number };
}

export const GAUGE_TAB_INITIAL: GaugeState = {
  stitch: 'sc',
  gauge: { stitches: 16, rows: 17 },
  rect: { w: 10, h: 10, ease: 0, multiple: 1, plus: 0 },
  circle: { d: 12, regular: true },
  tube: { c: 56, ease: -10, h: 5, multiple: 2, plus: 0 },
  hat: { head: 56, ease: 8, h: 20, multiple: 1 },
  conv: { ps: 14, pr: 16, sts: 80, rows: 60, hook: 5 },
};

const f1 = (x: number) => String(+x.toFixed(1));

/**
 * A saved Gauge-tab state as it can be used (issue A6): each part must be an object of the right
 * kind of values, else it takes its default; `repaired` says something was replaced. A valid state
 * comes back as the same object.
 */
export function sanitizeGaugeState(raw: unknown): { state: GaugeState; repaired: boolean } {
  const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
  if (!isObj(raw)) return { state: GAUGE_TAB_INITIAL, repaired: raw !== undefined && raw !== null };
  let repaired = false;
  const out = { ...raw } as unknown as GaugeState;
  if (!['sc', 'hdc', 'dc'].includes(raw.stitch as string)) { out.stitch = GAUGE_TAB_INITIAL.stitch; repaired = true; }
  for (const k of ['gauge', 'rect', 'circle', 'tube', 'hat', 'conv'] as const) {
    const d = GAUGE_TAB_INITIAL[k] as Record<string, unknown>;
    const v = raw[k];
    const ok = isObj(v) && Object.entries(d).every(([f, dv]) => typeof v[f] === typeof dv && (typeof dv !== 'number' || Number.isFinite(v[f] as number)));
    if (!ok) { (out as unknown as Record<string, unknown>)[k] = d; repaired = true; }
  }
  return { state: repaired ? out : (raw as unknown as GaugeState), repaired };
}

function RepeatField({ multiple, plus, onChange }: { multiple: number; plus: number; onChange: (m: number, p: number) => void }) {
  const id = useId();
  return (
    <div className="ui-field ami-repeat">
      <label className="ui-field__label" htmlFor={id}>Stitch count must be</label>
      <div className="ami-repeat__row">
        <span className="small muted">a multiple of</span>
        <input id={id} className="ui-input" type="number" inputMode="numeric" min={1} value={multiple} aria-label="multiple of"
          onChange={(e) => { const v = parseInt(e.target.value, 10); if (v > 0) onChange(v, plus); }} />
        <span className="small muted">plus</span>
        <input className="ui-input" type="number" inputMode="numeric" min={0} value={plus} aria-label="plus"
          onChange={(e) => { const v = parseInt(e.target.value, 10); if (v >= 0) onChange(multiple, v); }} />
      </div>
      <span className="ui-field__hint">For a stitch-pattern repeat, e.g. 6 + 1 for shells; 1 + 0 = any count.</span>
    </div>
  );
}

type Card<T> = { ok: true; value: T } | { ok: false; error: string };
const pos = (x: number) => Number.isFinite(x) && x > 0;
/** Largest size a card accepts, in cm: a 2.5 m piece is far past any garment, and a much larger
 *  circle takes seconds to plan (its rounds grow with the diameter), which would freeze the tab. */
export const MAX_CM = 250;
const size = (...xs: number[]) => xs.every(pos) && xs.every((x) => x <= MAX_CM);
const SIZE = `above zero and at most ${MAX_CM} cm`;
function card<T>(problem: string | null, f: () => T): Card<T> {
  if (problem) return { ok: false, error: problem };
  try { return { ok: true, value: f() }; } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

/**
 * Every calculator of the tab, each checked on its own: a zero, negative or impossible input in one
 * card says so in that card and leaves the others working (audit 2026-12-08: a 0 reached the gauge
 * conversion as "Infinity %", a negative diameter reached the circle).
 */
export function gaugeTabResults(st: GaugeState, params: ParamSet) {
  const g = st.gauge;
  const easeOk = (e: number) => Number.isFinite(e) && e > -100 && e <= 100;
  return {
    rect: card(!size(st.rect.w, st.rect.h) ? `Enter a width and a height ${SIZE}.` : !easeOk(st.rect.ease) ? 'The ease must be between −100 and 100 %.' : null,
      () => rectangle({ gauge: g, widthCm: st.rect.w, heightCm: st.rect.h, easePct: st.rect.ease, stitch: st.stitch, multiple: st.rect.multiple, plus: st.rect.plus, params })),
    circle: card(!size(st.circle.d) ? `Enter a diameter ${SIZE}.` : null,
      () => circle({ gauge: g, diameterCm: st.circle.d, stitch: st.stitch, regular: st.circle.regular, params })),
    tube: card(!size(st.tube.c, st.tube.h) ? `Enter a circumference and a length ${SIZE}.` : !easeOk(st.tube.ease) ? 'The ease must be between −100 and 100 %.' : null,
      () => tube({ gauge: g, circumferenceCm: st.tube.c, easePct: st.tube.ease, heightCm: st.tube.h, multiple: st.tube.multiple, plus: st.tube.plus, stitch: st.stitch, params })),
    hat: card(!size(st.hat.head, st.hat.h) ? `Enter a head size and a height ${SIZE}.` : !(Number.isFinite(st.hat.ease) && st.hat.ease < 100 && st.hat.ease > -100) ? 'The negative ease must be between −100 and 100 %.' : null,
      () => hat({ gauge: g, headCm: st.hat.head, negativeEasePct: st.hat.ease, heightCm: st.hat.h, multiple: st.hat.multiple, stitch: st.stitch, params })),
    conv: card(!pos(st.conv.ps) || !pos(st.conv.pr) ? 'Enter the pattern\'s gauge, above zero.' : !(st.conv.sts >= 0 && st.conv.rows >= 0) ? 'The counts cannot be negative.' : !pos(st.conv.hook) ? 'Enter your hook size above zero.' : null,
      () => convertGauge({ pattern: { stitches: st.conv.ps, rows: st.conv.pr }, mine: g, stitches: st.conv.sts, rows: st.conv.rows, hookMm: st.conv.hook })),
  };
}

function Problem({ error }: { error: string }) {
  return <p className="small"><Badge tone="warning">Check</Badge> {error}</p>;
}

function Out({ items }: { items: [ReactNode, ReactNode][] }) {
  return <dl className="ami-results">{items.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

function PatternDetails({ text, label = 'Pattern' }: { text: string; label?: string }) {
  return (
    <details className="ami-details">
      <summary>{label}</summary>
      <PatternOutput text={text} maxHeight={260} />
    </details>
  );
}

export function GaugeTab() {
  const copy = useCopy();
  const [stored, setStored, hydrated] = usePersistentState<GaugeState>('amigurumi:gauge', GAUGE_TAB_INITIAL);
  const checked = useMemo(() => sanitizeGaugeState(stored), [stored]);
  const st = checked.state;
  const setSt = useCallback((fn: (s: GaugeState) => GaugeState) => setStored((s) => fn(sanitizeGaugeState(s).state)), [setStored]);
  useEffect(() => {
    if (!hydrated || !checked.repaired) return;
    setStored(checked.state);
    toast('Your saved gauge numbers could not be read in full, so the parts that could not be read were reset to the defaults.', { ms: 9000 });
  }, [hydrated, checked]); // eslint-disable-line react-hooks/exhaustive-deps
  const { selectedId } = useStitchParams();
  const params = paramSetById(selectedId) ?? paramsFile.sets[0];
  const patch = <K extends keyof GaugeState>(k: K, v: Partial<GaugeState[K]>) =>
    setSt((s) => ({ ...s, [k]: typeof s[k] === 'object' ? { ...(s[k] as object), ...v } : v }));
  const g = st.gauge;
  const valid = g.stitches > 0 && g.rows > 0;
  const w = 100 / g.stitches, h = 100 / g.rows;

  const res = useMemo(() => (valid ? gaugeTabResults(st, params) : null), [st, valid, params]);

  // yarn from stitch counts at *your* gauge (the calculators can describe pieces too big to compile)
  const gp = useMemo(() => (valid ? paramsFromGauge(g, st.stitch, params) : params), [g, st.stitch, params, valid]);
  const yarnCounts = useMemo(() => {
    if (!res) return null;
    const s = st.stitch;
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    return {
      rect: res.rect.ok ? { ch: res.rect.value.foundationChain, [s]: res.rect.value.stitches * res.rect.value.rows, 'turning ch': (res.rect.value.rows - 1) * res.rect.value.turningChain } : null,
      circle: res.circle.ok ? { [s]: sum(res.circle.value.counts) } : null,
      tube: res.tube.ok ? { ch: res.tube.value.stitches, 'sl st': 1, [s]: res.tube.value.stitches * res.tube.value.rounds } : null,
      hat: res.hat.ok ? { [s]: sum(res.hat.value.counts) } : null,
    };
  }, [res, st.stitch]);
  const yarn = (k: keyof NonNullable<typeof yarnCounts>) => { const c = yarnCounts?.[k]; return c && <YarnPanel counts={c} params={gp} compact className="ami-yarnline" />; };

  return (
    <div className="ami-gauge">
      <Card className="ami-gauge__main">
        <h2 className="ui-card__title">Your gauge</h2>
        <p className="small muted">Stitches and rows in 10 cm of your swatch, in the stitch you will use. Everything below follows from it.</p>
        <div className="ami-form">
          <div className="ui-field">
            <span className="ui-field__label">Stitch</span>
            <SegmentedControl label="Stitch" value={st.stitch} onChange={(v) => setSt((s) => ({ ...s, stitch: v }))}
              options={[{ value: 'sc', label: copy('sc') }, { value: 'hdc', label: copy('hdc') }, { value: 'dc', label: copy('dc') }]} />
          </div>
          <Num label="Stitches / 10 cm" value={g.stitches} step={0.5} min={1} onChange={(v) => patch('gauge', { stitches: v })} />
          <Num label="Rows / 10 cm" value={g.rows} step={0.5} min={1} onChange={(v) => patch('gauge', { rows: v })} />
        </div>
        <div className="row">
          <Button size="sm" onClick={() => { const x = gaugeFromParams(params, st.stitch); patch('gauge', { stitches: +x.stitches.toFixed(1), rows: +x.rows.toFixed(1) }); }}>
            Use my stitch parameters
          </Button>
          <span className="small muted">{params.label} (About &amp; settings)</span>
        </div>
        {valid && (
          <Out items={[
            ['One stitch', `${f1(w)} × ${f1(h)} mm`],
            ['Flat circle adds', `${f1((2 * Math.PI * h) / w)} sts a round`],
          ]} />
        )}
      </Card>

      {!res ? <Card><p>Enter a gauge above zero.</p></Card> : (
        <div className="ami-gauge__grid">
          <Card>
            <h2 className="ui-card__title">Rectangle or swatch</h2>
            <div className="ami-form">
              <Num label="Width" unit="cm" value={st.rect.w} onChange={(v) => patch('rect', { w: v })} />
              <Num label="Height" unit="cm" value={st.rect.h} onChange={(v) => patch('rect', { h: v })} />
              <Num label="Ease" unit="%" value={st.rect.ease} onChange={(v) => patch('rect', { ease: v })} />
              <RepeatField multiple={st.rect.multiple} plus={st.rect.plus} onChange={(multiple, plus) => patch('rect', { multiple, plus })} />
            </div>
            {!res.rect.ok ? <Problem error={res.rect.error} /> : <>
              <Out items={[
                ['Stitches', <b key="s">{res.rect.value.stitches}</b>],
                ['Rows', <b key="r">{res.rect.value.rows}</b>],
                ['Foundation chain', `${res.rect.value.foundationChain} (incl. ${res.rect.value.turningChain} turning ch)`],
                ['Finished size', `${f1(res.rect.value.actualWidthCm)} × ${f1(res.rect.value.actualHeightCm)} cm`],
              ]} />
              {yarn('rect')}
              <PatternDetails text={res.rect.value.text} />
            </>}
          </Card>

          <Card>
            <h2 className="ui-card__title">Flat circle</h2>
            <div className="ami-form">
              <Num label="Diameter" unit="cm" value={st.circle.d} onChange={(v) => patch('circle', { d: v })} />
              <div className="ami-form__full"><Toggle label={res.circle.ok ? `Textbook increases (+${res.circle.value.startCount} every round)` : 'Textbook increases'} checked={st.circle.regular} onChange={(v) => patch('circle', { regular: v })} /></div>
            </div>
            {!res.circle.ok ? <Problem error={res.circle.error} /> : <>
              <Out items={[
                ['Rounds', <b key="r">{res.circle.value.rounds}</b>],
                ['Start', `magic ring, ${res.circle.value.startCount} ${copy(st.stitch)}`],
                ['Flat rate', `${f1(res.circle.value.perRound)} sts / round (2π·h/w)`],
                ['Last round', `${res.circle.value.counts[res.circle.value.counts.length - 1]} sts`],
                ['Finished', `⌀ ${f1(res.circle.value.actualDiameterCm)} cm`],
              ]} />
              <p className="small muted mono ami-seq">{res.circle.value.counts.join(' · ')}</p>
              {yarn('circle')}
              <PatternDetails text={res.circle.value.text} />
            </>}
          </Card>

          <Card>
            <h2 className="ui-card__title">Tube</h2>
            <p className="small muted">A cuff, a hat band, a sleeve, an amigurumi leg.</p>
            <div className="ami-form">
              <Num label="Circumference" unit="cm" value={st.tube.c} onChange={(v) => patch('tube', { c: v })} />
              <Num label="Ease" unit="%" value={st.tube.ease} onChange={(v) => patch('tube', { ease: v })} hint="negative = snug" />
              <Num label="Length" unit="cm" value={st.tube.h} onChange={(v) => patch('tube', { h: v })} />
              <RepeatField multiple={st.tube.multiple} plus={st.tube.plus} onChange={(multiple, plus) => patch('tube', { multiple, plus })} />
            </div>
            {!res.tube.ok ? <Problem error={res.tube.error} /> : <>
              <Out items={[
                ['Stitches', <b key="s">{res.tube.value.stitches}</b>],
                ['Rounds', <b key="r">{res.tube.value.rounds}</b>],
                ['Finished', `${f1(res.tube.value.actualCircumferenceCm)} cm around × ${f1(res.tube.value.actualHeightCm)} cm`],
              ]} />
              {yarn('tube')}
              <PatternDetails text={res.tube.value.text} />
            </>}
          </Card>

          <Card>
            <h2 className="ui-card__title">Top-down hat</h2>
            <p className="small muted">For ribs, brims, stripes and textures, <Link to="/hats">design a hat</Link>.</p>
            <div className="ami-form">
              <Num label="Head" unit="cm" value={st.hat.head} onChange={(v) => patch('hat', { head: v })} />
              <Num label="Negative ease" unit="%" value={st.hat.ease} onChange={(v) => patch('hat', { ease: v })} />
              <Num label="Height" unit="cm" value={st.hat.h} onChange={(v) => patch('hat', { h: v })} hint="crown to brim" />
              <Num label="Body sts: multiple of" value={st.hat.multiple} min={1} onChange={(v) => patch('hat', { multiple: Math.max(1, Math.round(v)) })} />
            </div>
            {!res.hat.ok ? <Problem error={res.hat.error} /> : <>
              <Out items={[
                ['Body stitches', <b key="s">{res.hat.value.stitches}</b>],
                ['Crown', `${res.hat.value.crownRounds} rounds (⌀ ${f1(res.hat.value.crownDiameterCm)} cm)`],
                ['Then even', `${res.hat.value.bodyRounds} rounds`],
                ['Finished', `${f1(res.hat.value.actualCircumferenceCm)} cm around, ${f1(res.hat.value.actualHeightCm)} cm tall`],
              ]} />
              {res.hat.value.warnings.map((m, i) => <p key={i} className="small"><Badge tone="warning">Check</Badge> {m}</p>)}
              {yarn('hat')}
              <PatternDetails text={res.hat.value.text} />
            </>}
          </Card>

          <Card className="ami-gauge__wide">
            <h2 className="ui-card__title">Pattern gauge vs. my gauge</h2>
            <p className="small muted">The pattern says one gauge, your swatch says another (your gauge is the one at the top).</p>
            <div className="ami-form">
              <Num label="Pattern: sts / 10 cm" value={st.conv.ps} step={0.5} onChange={(v) => patch('conv', { ps: v })} />
              <Num label="Pattern: rows / 10 cm" value={st.conv.pr} step={0.5} onChange={(v) => patch('conv', { pr: v })} />
              <Num label="Pattern says: stitches" value={st.conv.sts} onChange={(v) => patch('conv', { sts: v })} />
              <Num label="… and rows" value={st.conv.rows} onChange={(v) => patch('conv', { rows: v })} />
              <Num label="My hook" unit="mm" value={st.conv.hook} step={0.25} onChange={(v) => patch('conv', { hook: v })} />
            </div>
            {!res.conv.ok ? <Problem error={res.conv.error} /> : <>
              <Out items={[
                ['Work instead', <b key="a">{res.conv.value.stitches} sts × {res.conv.value.rows} rows</b>],
                ['If you keep the counts', `${f1(res.conv.value.widthFactor * 100)}% wide × ${f1(res.conv.value.heightFactor * 100)}% tall`],
                ['Hook to try', res.conv.value.suggestedHookMm ? `${res.conv.value.suggestedHookMm} mm (a guess)` : 'keep yours'],
              ]} />
              <p className="small ami-hint">{res.conv.value.hint}</p>
            </>}
          </Card>
        </div>
      )}
    </div>
  );
}

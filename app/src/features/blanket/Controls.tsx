/** The settings of a blanket: every group closed shows its present answer. Size first, colours and stripes next; what follows depends on the way it is made. */
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { Fold, Folds } from '@/app/DesignerShell';
import { usePageWords } from '@/app/pageTerms';
import { Badge, Button, Icon, IconButton, Input, NumberField, SegmentedControl, Slider, Toggle } from '@/ui';
import {
  BLANKET_SIZES, BORDERS, BORDER_PRESETS, C2C_BORDER_KINDS, C2C_BORDER_WHY, C2C_COLOR_BY, C2C_ID, KEYS, MAX_MOTIFS, MOTIF_JOINS, MOTIF_LAYOUTS, NEAR, PALETTES, ROUND_STYLES,
  ROUND_STYLE_BY_ID, ROW_END_RULES, SIZE_NOTE, STITCH_BY_ID, STITCH_PATTERNS, STRIPE_KINDS, betterRounds, blanketParamSets, bordersFor, planStripes, ruleText, surpriseStripes,
  type BlanketDesign, type BlanketSpec, type BorderKind, type CornerStyle, type StripePlan,
} from '@/core/blanket';
import { plainFlatness } from '@/core/flatness';
import { SeedNote } from '@/features/designer/contract';
import { missWords, sizeBy } from '@/features/shared/sizeWords';
import { askSize, motifSizeView, motifsMake, sizeSentence } from './motifSize';
import { borderWidened } from './Preview';
import { addLayer, applyBorderPreset, fmtLen, moveLayer, removeLayer, setPalette, type BlanketState, type Units } from './state';
import { CornerCloseUp, StitchThumb } from './Thumbs';

export type Edit = (p: Partial<BlanketSpec>) => void;
/** The words of the page, in its terms. */
const useSay = () => usePageWords('blanket');

/** The groups, and the number each had when they were steps: the one opened last is kept under it, and open the next time. */
const STEP = { size: 1, stitch: 2, colours: 3, border: 4 } as const;
type Group = keyof typeof STEP;
const groupOf = (step: number): Group => (Object.keys(STEP) as Group[]).find((g) => STEP[g] === step) ?? 'size';
export const SIZE_FOLD = 'Size', BORDER_FOLD = 'Border', YARN_FOLD = 'Yarn and gauge';
const COLOUR_FOLD: Record<BlanketSpec['construction'], string> = { rect: 'Colours and stripes', round: 'Colours and stripes', motif: 'Colours' };
const STITCH_FOLD: Record<BlanketSpec['construction'], string> = { rect: 'Stitch', round: 'Shape and rounds', motif: 'Squares' };
const groupCalled = (title?: string | null): Group | undefined => (title === SIZE_FOLD ? 'size' : Object.values(COLOUR_FOLD).includes(title ?? '') ? 'colours' : title === BORDER_FOLD ? 'border' : Object.values(STITCH_FOLD).includes(title ?? '') ? 'stitch' : undefined);
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** To a group of settings, wherever on the page one is sent there from: opens it and brings it into sight. */
export function toFold(box: HTMLElement | null, title: string) {
  const fold = [...(box?.querySelectorAll<HTMLDetailsElement>('details.ds-fold') ?? [])].find((d) => d.querySelector('h3')?.textContent === title); if (!fold) return;
  fold.open = true; const head = fold.querySelector('summary'); head?.scrollIntoView({ block: 'start' }); head?.focus({ preventScroll: true });
}

export function Controls({ state, edit, patch, design, size, lucky, box }: {
  state: BlanketState; edit: Edit; /** what is no change to the blanket */ patch: (p: Partial<BlanketState>) => void;
  /** the blanket that is shown, if it is made in the way and stitch of the settings */ design?: BlanketDesign;
  /** the finished size, in one line */ size?: string; lucky: ReactNode; box: RefObject<HTMLDivElement | null>;
}) {
  const spec = state.spec, say = useSay(), first = useRef(groupOf(state.step)).current, now = useRef({ step: state.step, patch }); now.current = { step: state.step, patch };
  useEffect(() => {
    // (an opened group says so only to itself: the event does not travel up, so it is heard on its way down)
    const el = box.current; if (!el) return undefined;
    const heard = (e: Event) => { const d = e.target as HTMLDetailsElement; if (!d.classList.contains('ds-fold') || !d.open) return; const g = groupCalled(d.querySelector('h3')?.textContent); if (g && g !== groupOf(now.current.step)) now.current.patch({ step: STEP[g] }); };
    el.addEventListener('toggle', heard, true); return () => el.removeEventListener('toggle', heard, true);
  }, [box]);
  const at = (g: Group, title: string, answer: ReactNode, body: ReactNode) => <Fold key={g} title={title} now={answer} open={first === g}>{body}</Fold>;
  const rect = spec.construction === 'rect', c2c = rect && spec.body.pattern === C2C_ID, m = spec.motif;
  const stitch = rect ? (c2c ? `Corner to corner${design?.c2c ? `, ${design.c2c.W} × ${design.c2c.H} tiles` : ''}` : say(STITCH_BY_ID[spec.body.pattern]?.name ?? ''))
    : spec.construction === 'round' ? `${ROUND_STYLE_BY_ID[spec.round.style].name}${design ? `, ${plural(design.counts.rounds, 'round')}` : ''}` : `${m.cols} × ${m.rows} ${m.style === 'hexagon' ? 'hexagons' : m.style === 'solid-square' ? 'solid squares' : 'granny squares'}`;
  const colours = `${plural(spec.palette.length, 'colour')}, ${spec.construction === 'motif' ? plural(m.colorways, 'colourway') : STRIPE_KINDS.find((k) => k.kind === spec.stripes.kind)?.name.toLowerCase()}`;
  const layers = spec.border.layers.map((l) => l.kind).join(), ready = BORDER_PRESETS.find((p) => p.layers.join() === layers);
  return (
    <div ref={box}><Folds>
      {at('size', SIZE_FOLD, size, <SizeStep state={state} spec={spec} edit={edit} patch={patch} design={design} />)}
      {at('colours', COLOUR_FOLD[spec.construction], colours, <ColorStep spec={spec} edit={edit} design={design} seed={state.seed} setSeed={(seed) => patch({ seed })} />)}
      {at('stitch', STITCH_FOLD[spec.construction], stitch, rect ? <BodyStep spec={spec} edit={edit} design={design} /> : spec.construction === 'round' ? <RoundStep spec={spec} edit={edit} /> : <MotifStep spec={spec} edit={edit} units={state.units} />)}
      {rect && at('border', BORDER_FOLD, spec.border.enabled ? `${ready ? `${say(ready.name)}, ` : ''}${plural(spec.border.layers.length + 1, 'round')}` : 'none', <BorderStep spec={spec} edit={edit} design={design} />)}
      <Fold title={YARN_FOLD} now={`${blanketParamSets().find((p) => p.id === spec.paramsId)?.label ?? ''}${spec.gauge?.sts && spec.gauge.rows ? ', my own gauge' : ''}`}><YarnStep state={state} spec={spec} edit={edit} patch={patch} /></Fold>
      {lucky}
    </Folds></div>
  );
}

function Chips<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="bk-chips" role="group" aria-label={label}>
      {options.map((o) => <button key={String(o.value)} type="button" className="bk-toggle" aria-pressed={o.value === value} title={o.title} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

function RoundIcon({ style }: { style: string }) {
  const c = 'currentColor';
  const shape = (() => {
    switch (style) {
      case 'circle': case 'mandala': return <><circle cx="16" cy="16" r="13" /><circle cx="16" cy="16" r="8" /><circle cx="16" cy="16" r="3" /></>;
      case 'hexagon': return <><polygon points="16,3 27,9.5 27,22.5 16,29 5,22.5 5,9.5" /><polygon points="16,10 21,13 21,19 16,22 11,19 11,13" /></>;
      case 'octagon': return <><polygon points="11,3 21,3 29,11 29,21 21,29 11,29 3,21 3,11" /><polygon points="13.5,10 18.5,10 22,13.5 22,18.5 18.5,22 13.5,22 10,18.5 10,13.5" /></>;
      case 'circle-to-square': return <><rect x="3" y="3" width="26" height="26" rx="1" /><circle cx="16" cy="16" r="8" /></>;
      case 'rect-round': return <><rect x="2" y="7" width="28" height="18" rx="1" /><rect x="8" y="13" width="16" height="6" /></>;
      default: return <><rect x="3" y="3" width="26" height="26" rx="1" /><rect x="10" y="10" width="12" height="12" /></>;
    }
  })();
  return <svg className="bk-style__icon" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><g fill="none" stroke={c} strokeWidth="1.6">{shape}</g></svg>;
}

/** Blankets are planned from 10 cm to 4 m a side. */
const SIDE_CM = { min: 10, max: 400 };

function SizeStep({ state, spec, edit, patch, design }: { state: BlanketState; spec: BlanketSpec; edit: Edit; patch: (p: Partial<BlanketState>) => void; design?: BlanketDesign }) {
  const units = state.units;
  const [note, setNote] = useState<string | undefined>();
  const squareOnly = spec.construction === 'round' && ROUND_STYLE_BY_ID[spec.round.style].squareOnly;
  const motifs = useMemo(() => (spec.construction === 'motif' ? motifSizeView(spec) : undefined), [spec]);
  // squares set by hand: the fields and the buttons tell the size the blanket has
  const size = motifs && !motifs.wish ? motifs.now : spec.size;
  const preset = motifs ? motifs.preset : spec.size.preset;
  const ask = (s: BlanketSpec['size']) => edit(motifs ? askSize(spec, s) : { size: s });
  const side = (label: string, cm: number, set: (cm: number) => void) => (
    <label className="ui-field"><span className="ui-field__label"><span>{label} ({units})</span></span>
      <NumberField value={units === 'cm' ? cm : cm / 2.54} unit={units} min={units === 'cm' ? SIDE_CM.min : 4} max={units === 'cm' ? SIDE_CM.max : 157} onNote={setNote}
        onChange={(v) => v && set(units === 'cm' ? v : v * 2.54)} />
    </label>
  );
  return (
    <div className="stack">
      <div className="bk-chips bk-sizes" role="group" aria-label="Size presets">
        {BLANKET_SIZES.map((s) => (
          <button key={s.id} type="button" className="bk-size" aria-pressed={preset === s.id} title={s.note}
            onClick={() => { setNote(undefined); ask({ preset: s.id, widthCm: s.widthCm, heightCm: s.heightCm }); }}>
            <span className="bk-size__name">{s.name}</span>
            <span className="bk-size__dim">{units === 'cm' ? `${s.widthCm}×${s.heightCm}` : `${s.widthIn}×${s.heightIn}″`}</span>
          </button>
        ))}
      </div>
      <div className="bk-dims">
        {side(squareOnly ? 'Across' : 'Width', size.widthCm, (cm) => ask({ widthCm: cm, heightCm: squareOnly ? cm : size.heightCm }))}
        {!squareOnly && side('Length', size.heightCm, (cm) => ask({ widthCm: size.widthCm, heightCm: cm }))}
        <SegmentedControl<Units> label="Units" value={units} onChange={(u) => { setNote(undefined); patch({ units: u }); }} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'in' }]} />
        {note && <span className="ui-field__hint" role="status">{note}</span>}
      </div>
      {motifs && <MotifSize spec={spec} edit={edit} units={units} finished />}
      {design && !motifs && (
        <div className="bk-achieved">
          <span>Finished</span>
          <b>{fmtLen(design.size.achieved.widthCm, units, 1)} × {fmtLen(design.size.achieved.heightCm, units, 1)}</b>
          <span className="muted">asked for {fmtLen(design.size.target.widthCm, units)} × {fmtLen(squareOnly ? design.size.target.widthCm : design.size.target.heightCm, units)}</span>
          {design.size.body && <span className="muted">without the border {design.size.body.columns} {design.c2c ? 'tiles across' : 'sts'} × {design.size.body.rows} {design.c2c ? 'up' : 'rows'} · border {fmtLen(design.size.borderCm, units, 1)} each side</span>}
        </div>
      )}
      <p className="ds-small">{SIZE_NOTE}</p>
      <p className="ds-small">The picture is drawn to scale{design && spec.construction === 'rect' && borderWidened(design) ? '; the rounds of the border are drawn a little wider, so that you can see them' : ''}.</p>
    </div>
  );
}

function YarnStep({ state, spec, edit, patch }: { state: BlanketState; spec: BlanketSpec; edit: Edit; patch: (p: Partial<BlanketState>) => void }) {
  const say = useSay();
  return (
    <div className="stack">
      <label className="ui-field">
        <span className="ui-field__label"><span>Yarn and hook</span></span>
        <select className="ui-select" value={spec.paramsId} onChange={(e) => edit({ paramsId: e.target.value })}>
          {blanketParamSets().map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>
      <Toggle label="Use my own gauge" checked={state.myGauge || !!spec.gauge} onChange={(v) => { patch({ myGauge: v }); if (!v) edit({ gauge: undefined }); }} />
      {(state.myGauge || spec.gauge) && (
        <div className="bk-gauge">
          <label className="ui-field"><span className="ui-field__label"><span>Stitches / 10 cm</span></span>
            <NumberField placeholder="e.g. 14" optional min={1} max={99} value={spec.gauge?.sts || undefined} onChange={(v) => edit({ gauge: { sts: v ?? 0, rows: spec.gauge?.rows ?? 0 } })} />
          </label>
          <label className="ui-field"><span className="ui-field__label"><span>Rows / 10 cm</span></span>
            <NumberField placeholder="e.g. 16" optional min={1} max={99} value={spec.gauge?.rows || undefined} onChange={(v) => edit({ gauge: { sts: spec.gauge?.sts ?? 0, rows: v ?? 0 } })} />
          </label>
          {!(spec.gauge?.sts && spec.gauge.rows) && <p className="ds-small">Fill in both: until then the yarn's usual gauge is used.</p>}
          <p className="ds-small">Measured over the {spec.construction === 'rect' && spec.body.pattern === C2C_ID ? say('dc of the tiles (sts and rows of dc; a tile is about 3 dc wide and one dc tall)') : spec.construction === 'rect' ? `stitch of the blanket (${say(STITCH_BY_ID[spec.body.pattern]?.name.toLowerCase() ?? '')})` : 'main stitch'}, washed and dried flat. Not sure? <Link to="/amigurumi?tab=gauge">Gauge calculator</Link>.</p>
        </div>
      )}
    </div>
  );
}

/** What the squares come to, how far that is from the size asked for, and the change that helps. */
function MotifSize({ spec, edit, units, finished }: { spec: BlanketSpec; edit: Edit; units: Units; finished?: boolean }) {
  const v = useMemo(() => motifSizeView(spec), [spec]);
  const far = v.off > NEAR;
  const better = useMemo(() => (v.wish && far ? betterRounds(spec, v.wish) : undefined), [spec, v, far]);
  const noun = v.now.shape;
  return (
    <div className="bk-achieved" aria-live="polite">
      {finished && <><span>Finished</span><b>{fmtLen(v.now.widthCm, units)} × {fmtLen(v.now.heightCm, units)}</b></>}
      <span>{sizeSentence(v, units)}</span>
      {far && v.wish && <span className="bk-miss"><Icon name="alert" size={16} /> <span>That is {missWords(v.now, v.wish, units, NEAR)} than you asked for: whole {noun}s of this size come no nearer.</span></span>}
      {better && (
        <div className="bk-better">
          <span><b>{better.rounds} rounds</b> per {noun} instead of {spec.motif.rounds}: {motifsMake(better, units)}.</span>
          <Button size="sm" variant="primary" onClick={() => edit({ size: v.wish!, motif: { ...spec.motif, rounds: better.rounds, cols: better.cols, rows: better.rows } })}>Use this</Button>
        </div>
      )}
      {!finished && <span className="muted">{v.wish ? `Across and Down follow the size asked for under “${SIZE_FOLD}”, until you move them yourself.` : `Set by hand. Choose a size under “${SIZE_FOLD}” to have them worked out.`}</span>}
    </div>
  );
}

function BodyStep({ spec, edit, design }: { spec: BlanketSpec; edit: Edit; design?: BlanketDesign }) {
  const copy = useSay();
  const pat = STITCH_BY_ID[spec.body.pattern];
  const rows = design?.lines.filter((l) => l.label === 'Row') ?? [];
  const preview = rows.slice(0, 1 + (pat?.rowRepeat ?? 1));
  const isC2C = spec.body.pattern === C2C_ID;
  return (
    <div className="stack">
      <div className="bk-patterns" role="radiogroup" aria-label="Stitch pattern">
        {STITCH_PATTERNS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={p.id === spec.body.pattern} className="bk-pat" onClick={() => edit({ body: { pattern: p.id } })}>
            <StitchThumb kind={p.thumb} size={56} />
            <span className="bk-pat__name">{copy(p.name)}</span>
            <span className="bk-pat__meta">{'●'.repeat(p.difficulty)}{'○'.repeat(3 - p.difficulty)} · {p.drape}</span>
          </button>
        ))}
        <button type="button" role="radio" aria-checked={isC2C} className="bk-pat" onClick={() => edit({ body: { pattern: C2C_ID }, ...(isC2C ? {} : { border: { ...spec.border, layers: spec.border.layers.filter((l) => C2C_BORDER_KINDS.includes(l.kind)) } }) })}>
          <StitchThumb kind="c2c" size={56} />
          <span className="bk-pat__name">Corner to corner (C2C)</span>
          <span className="bk-pat__meta">●●○ · medium</span>
        </button>
      </div>
      {isC2C && <C2CInfo design={design} />}
      {pat && (
        <div className="bk-patinfo">
          <p className="bk-p">{copy(pat.blurb)}</p>
          <dl className="bk-dl">
            <dt>Stitches in a row</dt><dd>{pat.multiple === 1 ? 'any number' : `a multiple of ${pat.multiple}${pat.plus ? `, plus ${pat.plus}` : ''}`}</dd>
            <dt>Row repeat</dt><dd>{pat.rowRepeat === 1 ? 'every row the same' : `${pat.rowRepeat} rows`}</dd>
            <dt>Drape</dt><dd>{pat.drape}, {pat.texture}</dd>
            <dt>Yarn</dt><dd>{pat.yarnFactor >= 1.2 ? 'takes a lot' : pat.yarnFactor <= 0.75 ? 'takes little' : 'average'} ({pat.yarnFactor.toFixed(2)} times as much as plain {copy('sc')})</dd>
          </dl>
          <p className="small bk-note"><Icon name="info" size={16} /> {copy(pat.edge)}</p>
          {preview.length > 0 && (
            <div className="bk-repeat">
              <span className="ds-small">{pat.rowRepeat === 1 ? 'The rows' : `The rows that repeat (${pat.rowRepeat})`}</span>
              {preview.map((l) => <code key={l.n} className="bk-code-line"><b>Row {l.n}{l.n > 1 ? (pat.rowRepeat === 1 ? ' and every row after it' : pat.rowRepeat === 2 ? ` (and every ${l.n % 2 ? 'odd' : 'even'} row)` : '') : ''}:</b> {copy(l.text)}. {copy(l.count)}</code>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Corner to corner: the tiles, their size, how the rows go. (How the colours fall on them stands with the colours.) */
function C2CInfo({ design }: { design?: BlanketDesign }) {
  const c = design?.c2c, say = useSay();
  const rows = design?.lines.filter((l) => l.label === 'Row') ?? [];
  const m = c ? Math.min(c.W, c.H) : 0;
  const show = c ? [rows[0], rows[1], rows[m], rows[c.W + c.H - 2]].filter((l, i, a) => l && a.indexOf(l) === i) : [];
  return (
    <div className="bk-patinfo">
      <p className="bk-p">{say('Square tiles of 3 dc and a ch 3, worked in diagonal rows from one corner to the opposite one: quick, thick, and the classic way to work a picture or graph (graphghan).')}</p>
      {c && (
        <dl className="bk-dl">
          <dt>Tiles</dt><dd>{c.W} across × {c.H} up = {(c.W * c.H).toLocaleString('en')} tiles</dd>
          <dt>Tile</dt><dd>about {(c.cellMm / 10).toFixed(1)} cm ({say('3 dc wide, one dc tall')})</dd>
          <dt>Rows</dt><dd>{c.rows} diagonal: {m - 1} increase{c.W !== c.H ? `, ${Math.abs(c.W - c.H)} straight-side` : ''}, {m - 1} decrease</dd>
        </dl>
      )}
      {show.length > 0 && (
        <div className="bk-repeat">
          <span className="ds-small">Rows (first, second, first straight or decrease row, last)</span>
          {show.map((l) => <code key={l.n} className="bk-code-line"><b>Row {l.n}:</b> {say(l.text)}. {say(l.count)}</code>)}
        </div>
      )}
      <p className="small bk-note"><Icon name="info" size={16} /> <span>{say('Checked, charted (as tiles) and counted like any other; the counts in brackets are tiles (ch-3 sps). Borders: plain rounds only (sc, hdc, dc, sc ridge, crab stitch).')}</span></p>
    </div>
  );
}

const TEX_NAME: Record<string, string> = { sc: 'sc', hdc: 'hdc', dc: 'dc', 'sc-blo': 'sc ridge', granny: 'granny' };

function RoundStep({ spec, edit }: { spec: BlanketSpec; edit: Edit }) {
  const say = useSay();
  const st = ROUND_STYLE_BY_ID[spec.round.style];
  const tex = spec.round.textures.length ? spec.round.textures : st.defaultTextures;
  return (
    <div className="stack">
      <div className="bk-styles" role="group" aria-label="Shape">
        {ROUND_STYLES.map((s) => (
          <button key={s.id} type="button" className="bk-style" aria-pressed={spec.round.style === s.id} onClick={() => edit({ round: { ...spec.round, style: s.id, textures: s.defaultTextures } })}>
            <RoundIcon style={s.id} />
            <span className="bk-style__name">{s.name}</span>
          </button>
        ))}
        <p className="ds-small">{say(st.blurb)}</p>
      </div>
      <div className="ui-field">
        <span className="ui-field__label"><span>Kinds of rounds, from the centre out, repeated</span></span>
        <div className="bk-texseq">
          {tex.map((t, i) => (
            <span key={i} className="bk-texchip">
              {say(TEX_NAME[t] ?? t)}
              {tex.length > 1 && <button type="button" aria-label={`Remove round ${i + 1} of the cycle`} onClick={() => edit({ round: { ...spec.round, textures: tex.filter((_, j) => j !== i) } })}>×</button>}
            </span>
          ))}
        </div>
        <div className="bk-chips" role="group" aria-label="Add a kind of round">
          {st.textures.map((t) => <button key={t} type="button" className="bk-chip" onClick={() => edit({ round: { ...spec.round, textures: [...tex, t].slice(-6) } })}>{say(TEX_NAME[t] ?? t)}</button>)}
        </div>
      </div>
      {st.sides > 0 && st.id !== 'granny-square' && (
        <div className="ui-field">
          <span className="ui-field__label"><span>Corners</span></span>
          <Chips<CornerStyle> label="Corner style" value={spec.round.corner} onChange={(corner) => edit({ round: { ...spec.round, corner } })}
            options={[{ value: 'auto', label: 'Automatic' }, { value: 'solid', label: say('Solid (3 dc)') }, { value: 'chain', label: say('Chain space (2 dc, ch 2, 2 dc)') }]} />
          <p className="ds-small">So that {st.sides === 4 ? 'a square' : st.sides === 6 ? 'a hexagon' : 'an octagon'} lies flat, its edge must grow in every round by {st.sides === 4 ? '8' : st.sides === 6 ? '6.93' : '6.63'} times the height of the round, all of it at the corners.</p>
        </div>
      )}
      {st.id === 'mandala' && <><Toggle label="Lace edge (chain arcs + picot scallops)" checked={spec.round.lace ?? true} onChange={(lace) => edit({ round: { ...spec.round, lace } })} /><p className="ds-small">For textured rounds (ridges, popcorns, ribs, petals) and a colour per round, use the <Link to="/designer?kind=mandala">mandala designer</Link>.</p></>}
    </div>
  );
}

/** How many across or down: a slider, and one more or fewer at its ends. */
function CountSlider({ label, what, value, onChange, hint }: { label: string; what: string; value: number; onChange: (v: number) => void; hint?: string }) {
  return (
    <div className="bk-count">
      <Slider label={label} min={1} max={MAX_MOTIFS} value={value} onChange={onChange} format={(v) => `${v} ${v === 1 ? what.replace(/s\b/, '') : what}`} hint={hint} />
      <div className="bk-count__one">
        <Button size="sm" aria-label={`${label}: one fewer`} disabled={value <= 1} onClick={() => onChange(value - 1)}>−</Button>
        <Button size="sm" aria-label={`${label}: one more`} disabled={value >= MAX_MOTIFS} onClick={() => onChange(value + 1)}>+</Button>
      </div>
    </div>
  );
}

function MotifStep({ spec, edit, units }: { spec: BlanketSpec; edit: Edit; units: Units }) {
  const say = useSay();
  const m = spec.motif;
  const set = (p: Partial<typeof m>) => edit({ motif: { ...m, ...p } });
  const hex = m.style === 'hexagon';
  return (
    <div className="stack">
      <Chips label="Kind of square" value={m.style} onChange={(style) => set({ style })}
        options={[{ value: 'granny-square', label: 'Granny square' }, { value: 'solid-square', label: 'Solid square' }, { value: 'hexagon', label: 'Hexagon' }]} />
      <Slider label={`Rounds in each ${hex ? 'hexagon' : 'square'}`} min={2} max={12} value={m.rounds} onChange={(rounds) => set({ rounds })} />
      <CountSlider label="Across" what={hex ? 'hexagons in a row' : 'squares'} value={m.cols} onChange={(cols) => set({ cols })} hint={hex ? 'Every second row sits half a hexagon to the side.' : undefined} />
      <CountSlider label="Down" what={hex ? 'rows' : 'squares'} value={m.rows} onChange={(rows) => set({ rows })} />
      <MotifSize spec={spec} edit={edit} units={units} />
      <div className="ui-field"><span className="ui-field__label"><span>Joining</span></span>
        <Chips label="Joining" value={m.join} onChange={(join) => set({ join })} options={MOTIF_JOINS.map((j) => ({ value: j.id, label: say(j.name) }))} />
        <p className="ds-small">{say(MOTIF_JOINS.find((j) => j.id === m.join)?.text ?? '')}</p>
      </div>
      <Link className="bk-sugg" to={`/motifs?tab=layout&w=${Math.round(spec.size.widthCm)}&h=${Math.round(spec.size.heightCm)}`}>
        <b>More ways to lay squares out <Icon name="chevron-right" size={15} /></b> <span className="muted">On the page Granny squares, in this size: hexagons with half hexagons, octagons with squares, triangles; several motifs and colourways, the order of joining, how well each seam fits, a border round the blanket.</span>
      </Link>
    </div>
  );
}

function ColorStep({ spec, edit, design, seed, setSeed }: { spec: BlanketSpec; edit: Edit; design?: BlanketDesign; seed: number; setSeed: (n: number) => void }) {
  const keys = spec.palette.map((c) => c.key);
  const plan = spec.stripes;
  const setPlan = (p: StripePlan) => edit({ stripes: p });
  const c2cBy = spec.construction === 'rect' && spec.body.pattern === C2C_ID ? spec.c2c?.colorBy ?? 'diagonal' : undefined;
  const n = c2cBy && design?.c2c ? (c2cBy === 'diagonal' ? design.c2c.rows : c2cBy === 'across' ? design.c2c.H : design.c2c.W) : spec.construction === 'rect' ? design?.counts.rows ?? 120 : design?.counts.rounds ?? 30;
  const ideas = useMemo(() => [1, 2, 3, 4].map((k) => surpriseStripes(seed * 10 + k, keys.slice(0, Math.max(2, keys.length - 1)))), [seed, keys.join('')]);
  const m = spec.motif, motif = (p: Partial<typeof m>) => edit({ motif: { ...m, ...p } });
  const word = c2cBy === 'diagonal' ? 'diagonal rows' : c2cBy === 'across' ? 'rows of tiles' : c2cBy === 'up' ? 'columns of tiles' : spec.construction === 'rect' ? 'rows' : 'rounds';
  const selected = 'colors' in plan && plan.colors ? plan.colors : keys;
  const toggleColor = (k: string) => {
    if (!('colors' in plan)) return;
    const cur = plan.colors && plan.colors.length ? plan.colors : keys;
    const next = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k];
    if (next.length) setPlan({ ...plan, colors: next } as StripePlan);
  };
  return (
    <div className="stack">
      <div className="ui-field">
        <span className="ui-field__label"><span>Ready palettes</span></span>
        <div className="bk-palettes" role="group" aria-label="Ready palettes">
          {PALETTES.map((p) => <button key={p.id} type="button" className="bk-ready" aria-pressed={p.colors.length === spec.palette.length && p.colors.every((x, i) => x.hex === spec.palette[i].hex)} onClick={() => edit(setPalette(spec, p.id))}>
            <span className="bk-ready__band" aria-hidden="true">{p.colors.map((x) => <i key={x.hex} style={{ background: x.hex }} />)}</span><span>{p.name}</span></button>)}
        </div>
      </div>
      <ul className="bk-palette" aria-label="Your colours">
        {spec.palette.map((c, i) => (
          <li key={c.key} className="bk-swatch">
            <span className="bk-swatch__key">{c.key}</span>
            <input type="color" aria-label={`Colour ${c.key}`} value={c.hex} onChange={(e) => edit({ palette: spec.palette.map((p, j) => (j === i ? { ...p, hex: e.target.value } : p)) })} />
            <Input aria-label={`Name of colour ${c.key}`} value={c.name} onChange={(e) => edit({ palette: spec.palette.map((p, j) => (j === i ? { ...p, name: e.target.value.replace(/[;#\n]/g, '') } : p)) })} />
            {spec.palette.length > 1 && <IconButton icon="close" label={`Remove colour ${c.key}`} onClick={() => edit({ palette: spec.palette.filter((_, j) => j !== i) })} />}
          </li>
        ))}
      </ul>
      {spec.palette.length < 12 && <Button size="sm" icon="plus" onClick={() => edit({ palette: [...spec.palette, { key: KEYS.find((k) => !keys.includes(k)) ?? 'Z', name: 'New colour', hex: '#b8a9c9' }] })}>Add a colour</Button>}
      {spec.construction === 'motif' && <>
        <Slider label="Colourways" hint="A colourway is one way of putting the colours on the rounds of a square." min={1} max={8} value={m.colorways} onChange={(colorways) => motif({ colorways })} />
        <div className="ui-field"><span className="ui-field__label"><span>How they are laid</span></span>
          <Chips label="How they are laid" value={m.layout} onChange={(layout) => motif({ layout })} options={MOTIF_LAYOUTS.map((l) => ({ value: l.id, label: l.name }))} />
        </div>
        {m.layout === 'random' && <>
          <Button size="sm" icon="sparkle" onClick={() => motif({ seed: m.seed + 1 })}>Shuffle (variation {m.seed})</Button>
          <SeedNote seed={m.seed} />
        </>}
      </>}
      {c2cBy && (
        <div className="ui-field">
          <span className="ui-field__label"><span>Colours on the tiles</span></span>
          <Chips label="Colours on the tiles" value={c2cBy} onChange={(v) => edit({ c2c: { colorBy: v } })} options={C2C_COLOR_BY.map((x) => ({ value: x.id, label: x.name, title: x.blurb }))} />
          <p className="ds-small">{C2C_COLOR_BY.find((x) => x.id === c2cBy)?.blurb} The stripes below count {word}.</p>
        </div>
      )}
      {spec.construction !== 'motif' && (
        <>
          <div className="ui-field">
            <span className="ui-field__label"><span>{spec.construction === 'rect' ? 'Stripes' : 'Colour per round'}</span></span>
            <Chips label="Stripe plan" value={plan.kind} onChange={(kind) => setPlan(defaultPlan(kind, keys, seed))} options={STRIPE_KINDS.map((k) => ({ value: k.kind, label: k.name, title: k.blurb }))} />
            <p className="ds-small">{STRIPE_KINDS.find((k) => k.kind === plan.kind)?.blurb}</p>
          </div>
          {'colors' in plan && (
            <div className="bk-chips" role="group" aria-label="Colours in the plan">
              {keys.map((k) => {
                const c = spec.palette.find((p) => p.key === k)!;
                return <button key={k} type="button" className="bk-colchip" aria-label={`${k}: ${c.name}`} aria-pressed={selected.includes(k)} onClick={() => toggleColor(k)}><i style={{ background: c.hex }} />{k}</button>;
              })}
            </div>
          )}
          {plan.kind === 'even' && <Slider label="Stripe height" min={1} max={40} value={plan.rows} onChange={(rows) => setPlan({ ...plan, rows })} format={(v) => `${v} ${word}`} />}
          {plan.kind === 'fibonacci' && <Slider label="Height of the smallest stripe" min={1} max={6} value={plan.unit} onChange={(unit) => setPlan({ ...plan, unit })} format={(v) => `${v} ${word}`} />}
          {plan.kind === 'random' && (
            <>
              <Slider label="Shortest stripe" min={1} max={20} value={plan.min} onChange={(min) => setPlan({ ...plan, min, max: Math.max(min, plan.max) })} format={(v) => `${v} ${word}`} />
              <Slider label="Longest stripe" min={1} max={40} value={plan.max} onChange={(max) => setPlan({ ...plan, max, min: Math.min(max, plan.min) })} format={(v) => `${v} ${word}`} />
              <Button size="sm" icon="sparkle" onClick={() => setPlan({ ...plan, seed: plan.seed + 1 })}>Reshuffle (variation {plan.seed})</Button>
              <SeedNote seed={plan.seed} />
            </>
          )}
          {plan.kind === 'custom' && (
            <label className="ui-field"><span className="ui-field__label"><span>Sequence (colour × {word}, repeated)</span></span>
              <Input value={plan.seq.map((x) => `${x.color}${x.rows}`).join(' ')} onChange={(e) => {
                const seq = e.target.value.trim().split(/[\s,]+/).map((t) => /^([A-Z])(\d+)$/i.exec(t)).filter(Boolean).map((m) => ({ color: m![1].toUpperCase(), rows: +m![2] }));
                if (seq.length) setPlan({ kind: 'custom', seq });
              }} placeholder="A4 B2 C1" />
            </label>
          )}
          <div className="ui-field">
            <span className="ui-field__label"><span>Stripe ideas</span><Button size="sm" variant="ghost" icon="sparkle" onClick={() => setSeed(seed + 1)}>More</Button></span>
            <div className="bk-ideas">
              {ideas.map((p, i) => (
                <button key={i} type="button" className="bk-idea" onClick={() => setPlan(p)} aria-label={`Use stripe idea ${i + 1}: ${p.kind}`}>
                  <StripeBar plan={p} n={Math.min(n, 80)} spec={spec} />
                  <span className="small">{STRIPE_KINDS.find((k) => k.kind === p.kind)?.name}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      <p className="small bk-note"><Icon name="info" size={16} /> <span>{spec.construction === 'motif' ? <>The letters stand in the pattern: every square says which colour it takes for which letter. The yarn is counted for each colour.</> : <>The letters stand in the pattern, at the {spec.construction === 'rect' ? <>row where a colour begins (<b>Rows 13-18 (B)</b>)</> : <>round where a colour begins (<b>Rnd 3 (B)</b>)</>}{c2cBy && c2cBy !== 'diagonal' ? <>, and as <b>change to B</b> before a tile</> : null}. The yarn is counted for each colour.</>}</span></p>
    </div>
  );
}

function defaultPlan(kind: StripePlan['kind'], keys: string[], seed: number): StripePlan {
  switch (kind) {
    case 'solid': return { kind, color: keys[0] };
    case 'even': return { kind, rows: 8, colors: keys.slice(0, 3) };
    case 'fibonacci': return { kind, unit: 2, colors: keys.slice(0, 3) };
    case 'random': return { kind, seed, min: 2, max: 10, colors: keys.slice(0, 4) };
    case 'gradient': return { kind, colors: keys };
    case 'custom': return { kind, seq: keys.slice(0, 3).map((c, i) => ({ color: c, rows: [6, 2, 2][i] ?? 2 })) };
  }
}

function StripeBar({ plan, n, spec }: { plan: StripePlan; n: number; spec: BlanketSpec }) {
  const cs = planStripes(plan, n, spec.palette.map((c) => c.key));
  return (
    <svg className="bk-stripebar" viewBox={`0 0 ${n} 10`} preserveAspectRatio="none" aria-hidden="true">
      {cs.map((c, i) => <rect key={i} x={i} y={0} width={1.05} height={10} fill={spec.palette.find((p) => p.key === c)?.hex ?? '#ccc'} />)}
    </svg>
  );
}

const ROW_END_OPTIONS = ['auto', ...ROW_END_RULES.map((r) => `${r.num}/${r.den}`)];

function BorderStep({ spec, edit, design }: { spec: BlanketSpec; edit: Edit; design?: BlanketDesign }) {
  const b = spec.border, say = useSay();
  const keys = spec.palette.map((c) => c.key);
  const setBorder = (p: Partial<BlanketSpec['border']>) => edit({ border: { ...b, ...p } });
  const ideas = bordersFor(spec.body.pattern);
  // a C2C body takes plain rounds only (core/blanket/c2c.ts): the other kinds are shown disabled, with the reason
  const c2c = spec.body.pattern === C2C_ID;
  const okKind = (k: string) => !c2c || C2C_BORDER_KINDS.includes(k as BorderKind);
  const rowWord = (t: string) => (c2c ? t.replace(/row ends?/g, (m) => (m.endsWith('s') ? 'tile edges' : 'tile edge')) : t);
  const edges = design?.checks.edges ?? [];
  const badEdge = edges.find((e) => e.class !== 'ok');
  const badCorner = design?.checks.polygon.filter((p) => p.class !== 'flat' && !p.intended) ?? [];
  const colorSel = (value: string | undefined, onChange: (v: string) => void, label: string) => (
    <select className="ui-select bk-colsel" aria-label={label} value={value ?? keys[keys.length - 1]} onChange={(e) => onChange(e.target.value)}
      style={{ borderLeft: `14px solid ${spec.palette.find((p) => p.key === (value ?? keys[keys.length - 1]))?.hex ?? '#ccc'}` }}>
      {spec.palette.map((c) => <option key={c.key} value={c.key}>{c.key} · {c.name}</option>)}
    </select>
  );
  return (
    <div className="stack">
      <Toggle label="Work a border" checked={b.enabled} onChange={(enabled) => setBorder({ enabled })} />
      {b.enabled && (
        <>
          <div className="ui-field">
            <span className="ui-field__label"><span>Ready-made borders</span></span>
            <div className="bk-chips" role="group" aria-label="Ready-made borders">
              {BORDER_PRESETS.map((p) => {
                const ok = p.layers.every(okKind);
                return <button key={p.id} type="button" className="bk-toggle" aria-pressed={p.layers.join() === b.layers.map((l) => l.kind).join()} disabled={!ok} title={ok ? undefined : say(C2C_BORDER_WHY)} onClick={() => edit(applyBorderPreset(spec, p.id))}>{say(p.name)}</button>;
              })}
            </div>
            {c2c && <p className="ds-small">{say(C2C_BORDER_WHY)}</p>}
          </div>
          {ideas.length > 0 && (
            <div className="bk-suggest">
              <span className="small muted">Borders that suit {c2c ? 'corner to corner' : say(STITCH_BY_ID[spec.body.pattern]?.name.toLowerCase() ?? 'this stitch')}:</span>
              {ideas.map((x) => <button key={x.id} type="button" className="bk-sugg" onClick={() => edit(applyBorderPreset(spec, x.id))}><b>{say(x.name)}</b> <span className="muted">{say(x.why)}</span></button>)}
            </div>
          )}
          <ol className="bk-layers">
            <li className="bk-layer bk-layer--edge">
              <span className="bk-layer__num">1</span>
              <div className="bk-layer__main">
                <span className="bk-layer__name">Edge round ({say('sc')})</span>
                <span className="small muted">{say(c2c ? 'evens the stepped edge: sc along every tile edge, 3 sc at each corner' : 'evens the edge: sc across the top and bottom, sc in the row ends')}</span>
                <div className="bk-layer__opts">
                  {colorSel(b.edgeColor, (v) => setBorder({ edgeColor: v }), 'Colour of the edge round')}
                  <select className="ui-select" aria-label="Corners of the edge round" value={c2c ? 'sc3' : b.edgeCorner} disabled={c2c} title={c2c ? say('C2C: solid corners (3 sc)') : undefined} onChange={(e) => setBorder({ edgeCorner: e.target.value as 'sc3' | 'ch2' })}>
                    <option value="sc3">{say('solid corners (3 sc)')}</option>
                    <option value="ch2">{say('chain corners (sc, ch, sc)')}</option>
                  </select>
                  <select className="ui-select" aria-label="Stitches per row end" value={b.rowEnds === 'auto' ? 'auto' : `${b.rowEnds.num}/${b.rowEnds.den}`}
                    onChange={(e) => { const v = e.target.value; if (v === 'auto') setBorder({ rowEnds: 'auto' }); else { const [num, den] = v.split('/').map(Number); setBorder({ rowEnds: { num, den } }); } }}>
                    {ROW_END_OPTIONS.map((o) => <option key={o} value={o}>{say(rowWord(o === 'auto' ? 'row ends: fitted' : ruleText({ num: +o.split('/')[0], den: +o.split('/')[1] })))}</option>)}
                  </select>
                </div>
              </div>
            </li>
            {b.layers.map((l, i) => {
              const def = BORDERS.find((d) => d.kind === l.kind)!;
              return (
                <li key={i} className="bk-layer">
                  <span className="bk-layer__num">{i + 2}</span>
                  <div className="bk-layer__main">
                    <span className="bk-layer__name">{say(def.name)}{def.ruffle && <Badge tone="warning">ruffles</Badge>}</span>
                    <span className="small muted">{say(def.blurb)}</span>
                    <div className="bk-layer__opts">
                      {colorSel(l.color, (v) => setBorder({ layers: b.layers.map((x, j) => (j === i ? { ...x, color: v } : x)) }), `Colour of border round ${i + 2}`)}
                      {!def.final && def.kind !== 'mesh' && (
                        <select className="ui-select" aria-label={`Corners of border round ${i + 2}`} value={l.corner ?? 'auto'} onChange={(e) => setBorder({ layers: b.layers.map((x, j) => (j === i ? { ...x, corner: e.target.value as CornerStyle } : x)) })}>
                          <option value="auto">corners: automatic</option>
                          <option value="solid">corners: solid</option>
                          <option value="chain">corners: chain space</option>
                        </select>
                      )}
                    </div>
                  </div>
                  <div className="bk-layer__tools">
                    <IconButton icon="chevron-left" className="bk-up" label="Move up" disabled={i === 0 || l.kind === 'crab' || b.layers[i - 1].kind === 'crab'} onClick={() => setBorder({ layers: moveLayer(b.layers, i, -1) })} />
                    <IconButton icon="chevron-right" className="bk-down" label="Move down" disabled={i === b.layers.length - 1 || l.kind === 'crab' || b.layers[i + 1].kind === 'crab'} onClick={() => setBorder({ layers: moveLayer(b.layers, i, 1) })} />
                    <IconButton icon="trash" label="Remove this round" onClick={() => setBorder({ layers: removeLayer(b.layers, i) })} />
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="ui-field"><span className="ui-field__label"><span>Add a round</span></span><div className="bk-chips">
            {BORDERS.map((d) => <button key={d.kind} type="button" className="bk-chip" disabled={!okKind(d.kind)} title={okKind(d.kind) ? undefined : say(`Not on corner to corner. ${C2C_BORDER_WHY}`)} onClick={() => setBorder({ layers: addLayer(b.layers, d.kind as BorderKind, keys[0]) })}>{say(d.name)}</button>)}
          </div></div>
          {design && (
            <div className="bk-checks">
              <div className="bk-checks__row">
                <CornerCloseUp design={design} palette={spec.palette} size={190} />
                <ul className="bk-checklist">
                  {edges.map((e) => <li key={e.side} className={`is-${e.class}`}><Icon name={e.class === 'ok' ? 'check' : 'alert'} size={16} /> <span>{say(plainFlatness(e.message))}</span></li>)}
                  {design.checks.polygon.map((p) => <li key={p.label} className={`is-${p.class === 'flat' || p.intended ? 'ok' : 'off'}`}><Icon name={p.class === 'flat' || p.intended ? 'check' : 'alert'} size={16} /> <span>{say(plainFlatness(p.message))}</span></li>)}
                </ul>
              </div>
              {badEdge && <Button variant="primary" size="sm" icon="auto" onClick={() => setBorder({ rowEnds: 'auto' })}>Fix the sides: {badEdge.fix ?? 'fitted row ends'}</Button>}
              {badCorner.length > 0 && <Button size="sm" icon="auto" onClick={() => setBorder({ layers: b.layers.map((l) => ({ ...l, corner: 'auto' })) })}>Fix the corners (automatic corner groups)</Button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

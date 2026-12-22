/**
 * Flatness card: per-round flat / cup / ruffle with the analytic message; for rounds that are not
 * flat, ranked notation fixes from the assistant (preview + one-tap apply), "Fix all rounds",
 * "Undo last fix", and a "what should this round be" calculator on every round judged by the
 * circle rule. Cornered rounds (squares, hexagons… worked from the centre; borders round rows) are
 * judged by the polygon / edge-fit rules and say what to change in the corner group instead.
 */
import { useEffect, useMemo, useState } from 'react';
import type { Pattern } from '@/core/graph';
import { TILES_NOTE, analyzeFlatness, plainFlatness, shapeVerdict, verdictLabel, type RoundFlatness } from '@/core/flatness';
import { setHeader } from '@/core/notation';
import type { ParamSet } from '@/core/params';
import type { SymmetryReport } from '@/core/symmetry';
import { cornerAdvice, fixAll, isCornered, needsFix, suggestCountsForRound, suggestRoundFixes, type FixSuggestion } from '@/core/assist';
import type { BaseType } from '@/core/notation';
import { Badge, Button, Icon, ShapeBadge, toast } from '@/ui';

const SHAPE_WORD: Record<number, string> = { 3: 'triangle', 4: 'square', 5: 'pentagon', 6: 'hexagon', 8: 'octagon' };

function RoundBadge({ r }: { r: RoundFlatness }) {
  if (r.class === 'n/a') return <Badge tone="outline">{r.shape === 'rows' ? 'rows' : 'n/a'}</Badge>;
  const v = verdictLabel(r);
  // qualified results are drawn as softer (hollow) badges, so they never look as sure as a plain "flat"
  if (v === 'flat after blocking') return <ShapeBadge shape="flat" qualifier="after-blocking" />;
  if (v === 'flat (loose loops)') return <ShapeBadge shape="flat" qualifier="loose-loops" />;
  if (v === 'flat (packed)') return <ShapeBadge shape="flat" qualifier="after-blocking">flat, tightly packed</ShapeBadge>;
  return <ShapeBadge shape={r.class} />;
}

export function FlatnessCard({ pattern, text, params, symmetry, busy, onApply, onUndo, undoLabel, onJump }: {
  pattern: Pattern;
  text: string;
  params: ParamSet;
  symmetry?: SymmetryReport;
  /** A compile is pending: the text and the pattern may disagree. */
  busy: boolean;
  onApply: (text: string, label: string) => void;
  onUndo?: () => void;
  undoLabel?: string;
  onJump: (line: number) => void;
}) {
  const flat = useMemo(() => analyzeFlatness(pattern.graph, params, { rule: 'v0.4.4' }), [pattern.graph, params]);
  // no declaration and the detector unsure: "This looks like a square — mark it as one"
  const verdict = useMemo(() => (pattern.graph.shape ? null : shapeVerdict(pattern.graph, { stars: true, seam: true })), [pattern.graph]);
  const [open, setOpen] = useState<number | null>(null);
  const [calc, setCalc] = useState<number | null>(null);
  const [fixes, setFixes] = useState<{ round: number; text: string; list: FixSuggestion[] } | null>(null);
  const [working, setWorking] = useState<number | 'all' | null>(null);
  useEffect(() => { setFixes(null); setOpen(null); }, [text]);

  if (!flat.applicable) {
    if (flat.rule.name === 'tiles') return <p className="muted small" style={{ margin: 0 }}>{TILES_NOTE}</p>;
    return <p className="muted small" style={{ margin: 0 }}>Worked in rows — the flatness check and its fixes apply to pieces worked in the round and to borders worked round rows.</p>;
  }
  const how = flat.rule.source === 'declared' ? 'declared' : flat.rule.source === 'detected' ? 'detected' : '';
  const shapeNote = flat.polygon
    ? `Judged as a ${flat.polygon.stadium ? 'rectangle' : SHAPE_WORD[flat.polygon.n] ?? `${flat.polygon.n}-gon`} (${how}) from ${pattern.graph.rounds[flat.polygon.from]?.label ?? 'its first cornered round'} on: the corners should carry the increases, and the rounds before are judged as a flat circle.`
    : flat.rounds.some((r) => r.shape === 'border') ? 'Rows are not judged; the border rounds are, side by side (enough stitches for the edge) and corner by corner (enough increases to turn it flat).'
      : `Judged as a circle${how === 'declared' ? ' (declared)' : ''}: every round should add what a flat circle needs.`;
  const bad = flat.rounds.filter((r) => needsFix(r));
  const suggest = (round: number) => {
    setOpen(round);
    if (fixes && fixes.round === round && fixes.text === text) return;
    setWorking(round);
    // let the "finding fixes" state paint first: the search compiles a few dozen variants
    setTimeout(() => {
      const list = suggestRoundFixes(text, round, params, { max: 4 });
      setFixes({ round, text, list });
      setWorking(null);
    }, 16);
  };
  const doFixAll = () => {
    setWorking('all');
    setTimeout(() => {
      const res = fixAll(text, params);
      setWorking(null);
      if (!res.steps.length) { toast('No clean fix found: every candidate edit would break a later round or the symmetry.'); return; }
      onApply(res.text, `${res.steps.length} round${res.steps.length > 1 ? 's' : ''} fixed`);
    }, 16);
  };
  const lineOf = (round: number) => pattern.graph.rounds[round]?.src?.line;

  return (
    <div className="ed-flat">
      <div className="ed-flat__head">
        {bad.length === 0
          ? <span className="ed-flat__ok"><Icon name="check" size={16} /> Every round lies flat{flat.rounds.some((r) => r.afterBlocking) ? ' (some after blocking)' : ''}.</span>
          : <span>{bad.length} round{bad.length > 1 ? 's' : ''} {bad.length > 1 ? 'are' : 'is'} not flat.</span>}
        <div className="ed-flat__actions">
          {onUndo && <Button size="sm" variant="ghost" onClick={onUndo} title={undoLabel ? `Undo: ${undoLabel}` : undefined}>Undo last fix</Button>}
          {bad.length > 0 && <Button size="sm" icon="sparkle" onClick={doFixAll} disabled={busy || working !== null}>{working === 'all' ? 'Fixing…' : 'Fix all rounds'}</Button>}
        </div>
      </div>
      <p className="ed-flat__rule small" data-rule={flat.rule.source}>
        <Icon name="info" size={14} /> {flat.polygon
          ? <>Judged as a <b>{flat.rule.name}</b> ({flat.rule.source})</>
          : flat.rule.shape === 'border' ? <>Judged as a <b>border</b> round the rows</> : <>Judged as a <b>circle</b>{flat.rule.source === 'declared' ? ' (declared)' : ''}</>}
      </p>
      {verdict?.suggest && (
        <div className="ed-flat__hint" role="note">
          <span>This looks like a {verdict.suggest.name}, but the corner check is not sure, so it is judged as a circle — mark it as one.</span>
          <Button size="sm" icon="check" disabled={busy} onClick={() => onApply(setHeader(text, 'shape', verdict.suggest!.name), `marked as a ${verdict.suggest!.name}`)}>
            Mark it as a {verdict.suggest.name}
          </Button>
        </div>
      )}
      <ul className="ed-flat__list">
        {flat.rounds.map((r) => {
          // a round flat only with loose loops or after blocking is not a fault (vintage lace is full
          // of them), but its fixes are still offered on request
          const needs = needsFix(r, true);
          const isOpen = open === r.round;
          const line = lineOf(r.round);
          return (
            <li key={r.round} className={needs ? 'is-off' : undefined}>
              <div className="ed-flat__row">
                <RoundBadge r={r} />
                <button type="button" className="ed-flat__msg" onClick={() => line && onJump(line)} title={line ? `Go to line ${line}` : undefined}>{plainFlatness(r.message)}</button>
                {r.class !== 'n/a' && !isCornered(r) ? (
                  <button type="button" className={`ed-flat__calc${calc === r.round ? ' is-on' : ''}`} aria-expanded={calc === r.round} onClick={() => setCalc(calc === r.round ? null : r.round)} title="What should this round be?" aria-label={`What should ${r.label} be?`}>
                    ≈?
                  </button>
                ) : <span />}
              </div>
              {needs && cornerAdvice(r) && <p className="ed-flat__advice small" data-corner-advice="1">{cornerAdvice(r)}</p>}
              {needs && (
                <div className="ed-flat__more">
                  <Button size="sm" variant={isOpen ? 'primary' : 'default'} icon="sparkle" onClick={() => (isOpen ? setOpen(null) : suggest(r.round))} disabled={busy} aria-expanded={isOpen}>
                    {isOpen ? 'Hide fixes' : 'Suggest fixes'}
                  </Button>
                </div>
              )}
              {calc === r.round && <Calculator pattern={pattern} round={r.round} params={params} symmetry={symmetry} />}
              {isOpen && (
                <div className="ed-fixes" role="region" aria-label={`Fixes for ${r.label}`}>
                  {working === r.round && <p className="muted small">Trying edits to {r.label}…</p>}
                  {fixes?.round === r.round && working !== r.round && (fixes.list.length === 0
                    ? <p className="muted small" style={{ margin: 0 }}>{isCornered(r)
                      ? 'No corner-group edit to this round makes it flat while keeping every later round working — change the corner group by hand as above.'
                      : 'No small edit to this round makes it flat while keeping every later round working and the symmetry intact. The calculator (≈?) shows what a flat round needs here.'}</p>
                    : (
                      <ol className="ed-fixes__list">
                        {fixes.list.map((s, i) => <FixItem key={i} s={s} best={i === 0} onApply={() => onApply(s.text, s.label)} disabled={busy || text !== s.base} />)}
                      </ol>
                    ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="muted small" style={{ margin: 'var(--s-2) 0 0' }}>
        Fixes are edits to the written pattern, checked again (later rounds included), keeping the symmetry (and, on cornered rounds, the corners); counts update automatically. {shapeNote}
      </p>
    </div>
  );
}

function FixItem({ s, best, onApply, disabled }: { s: FixSuggestion; best: boolean; onApply: () => void; disabled: boolean }) {
  const outcome = s.result.class === 'flat' && s.result.afterBlocking ? 'blocking' : s.result.class === 'flat' && !s.result.slackOnly ? 'flat' : s.result.class === 'flat' ? 'loose' : s.result.class;
  return (
    <li className="ed-fix">
      <div className="ed-fix__top">
        <span className="ed-fix__label">
          {best && <Badge tone="accent">best</Badge>} {s.change}
          {s.adjusted.length > 0 && <span className="muted"> · also {s.adjusted.join(', ')}</span>}
        </span>
        <Button size="sm" variant={best ? 'primary' : 'default'} onClick={onApply} disabled={disabled}>Apply</Button>
      </div>
      <div className="ed-fix__result">
        {outcome === 'flat' ? <ShapeBadge shape="flat">lies flat</ShapeBadge> : outcome === 'blocking' ? <ShapeBadge shape="flat" qualifier="after-blocking" /> : outcome === 'loose' ? <ShapeBadge shape="flat" qualifier="loose-loops" /> : <ShapeBadge shape={outcome as 'cup' | 'ruffle'}>still {outcome === 'cup' ? 'cups' : 'ruffles'}</ShapeBadge>}
        <span className="muted small">{s.result.e >= 0 ? '+' : '−'}{Math.round(Math.abs(s.result.e) * 100)}% with typical stitch sizes (estimated){s.countsUpdated ? ` · ${s.countsUpdated} count${s.countsUpdated > 1 ? 's' : ''} updated` : ''}</span>
      </div>
      {s.attention.length > 0 && (
        <p className="ed-fix__warn small"><Icon name="alert" size={14} /> Then {s.attention.join(', ')} need{s.attention.length === 1 ? 's' : ''} attention{s.attentionDetails[0] ? `: ${s.attentionDetails[0]}` : ''}</p>
      )}
      <div className="ed-diff" aria-label="Preview of the change">
        {s.diff.before.map((l, i) => <div key={`b${i}`} className="ed-diff__del"><span aria-hidden="true">−</span>{l}</div>)}
        {s.diff.after.map((l, i) => <div key={`a${i}`} className="ed-diff__add"><span aria-hidden="true">+</span>{l}</div>)}
      </div>
    </li>
  );
}

const STITCHES: BaseType[] = ['sc', 'hdc', 'dc', 'tr', 'dtr'];

function Calculator({ pattern, round, params, symmetry }: { pattern: Pattern; round: number; params: ParamSet; symmetry?: SymmetryReport }) {
  const base = useMemo(() => suggestCountsForRound(pattern.graph, round, params, { symmetry }), [pattern.graph, round, params, symmetry]);
  const [stitch, setStitch] = useState<BaseType | undefined>(undefined);
  const [order, setOrder] = useState<number | undefined>(undefined);
  const s = useMemo(() => (base ? suggestCountsForRound(pattern.graph, round, params, { symmetry, stitch: stitch ?? base.stitch, order: order ?? base.order }) : null), [base, pattern.graph, round, params, symmetry, stitch, order]);
  if (!s || !base) return null;
  const R = pattern.graph.rounds[round];
  return (
    <div className="ed-calc" role="group" aria-label={`What should ${R.label} be?`}>
      <div className="ed-calc__ctrl">
        <label>
          <span>Stitch</span>
          <select value={stitch ?? base.stitch} onChange={(e) => setStitch(e.target.value as BaseType)}>
            {STITCHES.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        <label>
          <span>Repeats</span>
          <input type="number" inputMode="numeric" min={1} max={48} value={order ?? base.order} onChange={(e) => setOrder(Math.max(1, Math.min(48, Number(e.target.value) || 1)))} />
        </label>
        <span className="muted small">radius ≈ {(s.rho / 10).toFixed(1)} cm · now {R.stitchCount} sts</span>
      </div>
      <p className="ed-calc__msg">{s.message}</p>
      <ul className="ed-calc__opts">
        {s.options.map((o, i) => (
          <li key={i}><code>{o.text}</code> <span className="muted small">= {o.total} {s.stitch}{o.chains ? ` + ${o.chains * s.order} ch` : ''} ({o.e >= 0 ? '+' : '−'}{Math.round(Math.abs(o.e) * 100)}%)</span></li>
        ))}
      </ul>
    </div>
  );
}

// Vintage style in the doily designer: "after …" presets rebuilt from the vintage pieces (with the
// source's chart beside them and what differs), the vintage Surprise-me controls, and the URL
// entry points from the Vintage collection and the Techniques view (?after=, ?like=, ?add=, ?start=,
// ?vintage=1). The data is the mined catalogue (core/mine, `npm run mine:corpus`).
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge, Card, Toggle, toast } from '@/ui';
import { loadCatalogue } from '@/core/mine/load';
import type { Catalogue, CatPattern } from '@/core/mine/catalogue';
import { MOTIFS, type MotifId, type RoundParams } from '@/core/generate';
import { VINTAGE_PRIORS_LATEST, vintagePriorTable } from '@/core/generate/vintage/priors';
import { builtinById } from '@/app/builtins';
import { compilePattern } from '@/app/coreApi';
import { ChartView } from '@/features/chart/ChartView';
import type { Pattern } from '@/core/graph';
import { afterPin, latestPin, pinIsLive, pinsOf, type AfterPin } from '@/app/frozen/after';
import type { DesignerState, Layer } from './state';

export function useCatalogue(): Catalogue | null {
  const [cat, setCat] = useState<Catalogue | null>(null);
  useEffect(() => { let live = true; void loadCatalogue().then((c) => { if (live) setCat(c); }); return () => { live = false; }; }, []);
  return cat;
}

export const AFTER = 'after:';
const shortBook = (b?: string) => (!b ? '' : /beeton/i.test(b) ? 'Beeton' : /priscilla/i.test(b) ? 'Priscilla' : b.split(/[,(]/)[0].trim());

/** The vintage pieces the designer can rebuild (those with a pinned reconstruction), oldest first. */
export function afterPieces(cat: Catalogue | null): CatPattern[] {
  return (cat?.patterns ?? []).filter((p) => p.vintage && pinsOf(p.slug).length).sort((a, b) => (a.year ?? 0) - (b.year ?? 0) || a.short.localeCompare(b.short));
}

/** The "After …" presets: every pinned reconstruction of each piece (app/frozen/after.ts), newest last. */
export function VintagePresets({ cat, presetId, onPick }: { cat: Catalogue | null; presetId?: string; onPick: (p: AfterPin) => void }) {
  const list = afterPieces(cat);
  if (!cat) return <p className="small muted">Loading the vintage pieces…</p>;
  return (
    <div className="dz-presets dz-presets--after">
      <div className="dz-label">After vintage pieces <span className="small muted">— reconstructions from the designer's layers, not the originals</span></div>
      {list.flatMap((p) => {
        const pins = pinsOf(p.slug);
        return pins.map((pin, i) => (
          <button key={pin.id} type="button" className="dz-preset" aria-pressed={presetId === pin.id} onClick={() => onPick(pin)}>
            <span className="dz-preset__name">{pin.label}</span>
            <span className="dz-preset__meta">{shortBook(p.book)} {p.year} · {pin.recon.spec.symmetry}-fold · {pin.recon.exact} of {pin.recon.total} rounds exact, {pin.recon.technique} same technique{i < pins.length - 1 ? ' · an earlier reconstruction' : ''}</span>
            <span className="dz-preset__blurb">{p.short.includes(':') ? p.short.split(':').slice(1).join(':').trim() : p.note}</span>
          </button>
        ));
      })}
    </div>
  );
}

/** Beside an "after …" design: the source's own chart, the round-by-round comparison, and what differs. */
export function AfterSource({ cat, id, made }: { cat: Catalogue | null; id: string; made?: Pattern }) {
  const pin = afterPin(id);
  const slug = pin?.slug ?? '';
  const p = cat?.patterns.find((x) => x.slug === slug);
  const rec = builtinById[`corpus:${slug}`];
  const pattern = useMemo(() => (rec ? compilePattern(rec.text).pattern : undefined), [rec]);
  if (!pin || !p || !rec) return null;
  const r = pin.recon;
  // the round-by-round comparison is the catalogue's, so it is shown only for the reconstruction it describes
  const live = pinIsLive(pin, p.recon) ? p.recon : undefined;
  return (
    <Card className="dz-card dz-after">
      <div className="dz-card__head">
        <span className="dz-label">Reconstruction of {p.short.split(':')[0]}</span>
        <Badge tone="outline">{p.book}, {p.year}</Badge>
        <span className="spacer" />
        <Link className="small" to={`/vintage/${slug}`}>the transcription and original text →</Link>
      </div>
      <div className="dz-after__grid">
        <div className="dz-after__chart" aria-label="Chart of the source">
          {pattern && <ChartView pattern={pattern} showFlatness={false} showLabels={false} ariaLabel={`Chart of the source: ${p.short}`} />}
          <span className="dz-after__cap small">source, as written ({p.year})</span>
        </div>
        <div className="dz-after__chart" aria-label="Chart of the reconstruction">
          {made && <ChartView pattern={made} showFlatness={false} showLabels={false} ariaLabel="Chart of the reconstruction" />}
          <span className="dz-after__cap small">rebuilt from the designer's layers</span>
        </div>
        <div className="dz-after__cmp">
          <p className="small"><strong>{r.exact}</strong> of {r.total} rounds exactly as written, <strong>{r.technique}</strong> with the same technique{r.added ? `, ${r.added} added by the designer` : ''}. This is the designer's rebuild of the piece from its layers, not the original pattern.</p>
          {!live && <p className="small muted">An earlier reconstruction of this piece{latestPin(slug)?.id !== pin.id ? `; the newest is “${latestPin(slug)!.label}”` : ''}.</p>}
          {live && <ol className="dz-after__rounds">
            {live.rounds.map((x) => (
              <li key={x.label} data-match={x.match}>
                <span>{x.label.replace('Rnd ', 'R')}</span>
                {x.match === 'exact' ? '✓ as written' : x.match === 'technique' ? '≈ same technique, other numbers' : x.match === 'different' ? '✗ other technique' : '✗ not made'}
              </li>
            ))}
          </ol>}
          {live && live.notes.length > 0 && <ul className="dz-after__notes small">{live.notes.slice(0, 4).map((n, i) => <li key={i}>{n}</li>)}</ul>}
          <p className="small muted">The flatness check may call some of these rounds ruffled although the original lies flat when blocked — see the flatness evidence in the technique report.</p>
        </div>
      </div>
    </Card>
  );
}

export function VintageRandom({ cat, state, patch }: { cat: Catalogue | null; state: DesignerState; patch: (p: Partial<DesignerState['random']>) => void }) {
  const r = state.random;
  // the weights this page samples from are pinned per version, and so is the list of books
  const table = vintagePriorTable(r.vintageVersion);
  const books = cat ? Object.keys(table.books) : [];
  const like = r.like ? cat?.patterns.find((p) => p.slug === r.like) : undefined;
  return (
    <div className="dz-vintage stack">
      <Toggle label="Vintage style (in the manner of the old pattern books)" checked={!!r.vintage || !!r.like} onChange={(v) => patch({ vintage: v, like: v ? r.like : undefined, ...(v && !r.vintage && !r.like ? { vintageVersion: VINTAGE_PRIORS_LATEST } : {}) })} />
      {(r.vintage || r.like) && (
        <>
          {like ? (
            <p className="small">More like <Link to={`/vintage/${like.slug}`}>{like.short.split(':')[0]}</Link> ({like.book}, {like.year}): its layers in order, numbers and symmetry varied. <button type="button" className="dz-link tap-text" onClick={() => patch({ like: undefined, vintage: true })}>Any vintage piece instead</button></p>
          ) : books.length > 0 && (
            <div className="row" role="group" aria-label="Which books">
              <span className="small muted">Learn from</span>
              {['', ...books].map((b) => (
                <button key={b || 'all'} type="button" className="dz-toggle" aria-pressed={(r.book ?? '') === b} onClick={() => patch({ book: b || undefined })}>
                  {b ? `${shortBook(b)} (${table.books[b].pieces})` : `all books (${table.all.pieces})`}
                </button>
              ))}
            </div>
          )}
          <p className="small muted">Openings, the order of the layers, endings, symmetry and the character of each layer come from counts over {table.all.pieces} reconstructed vintage pieces — a small sample, so read it as "in the manner of", not a rule.</p>
        </>
      )}
    </div>
  );
}

/**
 * Entry points from other pages. Returns the change to apply once the catalogue is there, then
 * clears the parameters from the URL.
 */
export function useVintageEntry(cat: Catalogue | null, apply: (change: { state?: Partial<DesignerState>; layers?: Layer[]; append?: Layer[]; message?: string }) => void) {
  const [params, setParams] = useSearchParams();
  const after = params.get('after'), like = params.get('like'), add = params.get('add'), start = params.get('start'), vin = params.get('vintage');
  useEffect(() => {
    if (!after && !like && !add && !start && !vin) return;
    if ((after || like) && !cat) return;
    let p: RoundParams = {};
    try { p = JSON.parse(params.get('p') ?? '{}') as RoundParams; } catch { p = {}; }
    if (after) {
      // `?after=<slug>` opens the piece's newest pinned reconstruction, `?after=<slug>@2` that one
      const pin = after.includes('@') ? afterPin(AFTER + after) : latestPin(after);
      const piece = pin && cat!.patterns.find((x) => x.slug === pin.slug);
      if (pin && piece) apply({ state: { mode: 'guided', symmetry: pin.recon.spec.symmetry, presetId: pin.id, title: pin.recon.spec.title ?? '', engine: pin.recon.spec.engine }, layers: pin.recon.spec.rounds as Layer[], message: `Rebuilt ${piece.short.split(':')[0]} from the designer's layers — a reconstruction, not the original.` });
    } else if (like) {
      apply({ state: { mode: 'random', random: { seed: Math.floor(Math.random() * 100000), roundsMin: 5, roundsMax: 12, maxCm: 0, anySymmetry: false, vintage: true, like, vintageVersion: VINTAGE_PRIORS_LATEST } }, message: 'More like this: the piece\'s layers with new numbers and symmetry. Tap Surprise me for another.' });
    } else if (vin) {
      const seed = Number(params.get('seed'));
      apply({ state: { mode: 'random', random: { seed: Number.isFinite(seed) && seed > 0 ? seed : Math.floor(Math.random() * 100000), roundsMin: 5, roundsMax: 12, maxCm: 0, anySymmetry: false, vintage: true } } });
    } else if (add && MOTIFS[add as MotifId]) {
      apply({ state: { mode: 'guided' }, append: [{ motif: add as MotifId, params: p }], message: `${MOTIFS[add as MotifId].label} added as the outer layer.` });
    } else if (start && MOTIFS[start as MotifId]) {
      const m = MOTIFS[start as MotifId];
      const centre: Layer = { motif: 'centre', params: { style: 'solid', st: 'sc' } };
      const lead: Layer[] = m.accepts.includes('ring') ? [] : m.accepts.includes('solid') ? [centre, { motif: 'solid' }, { motif: 'solid' }] : [centre, { motif: 'solid' }, { motif: 'mesh' }];
      const n = Number(params.get('n'));
      apply({ state: { mode: 'guided', presetId: undefined, ...(n >= 3 && n <= 24 ? { symmetry: n } : {}) }, layers: [...lead, { motif: start as MotifId, params: p }], message: `A new design built round ${m.label.toLowerCase()} — add an edging when you like it.` });
    }
    const next = new URLSearchParams(params);
    for (const k of ['after', 'like', 'add', 'start', 'vintage', 'p', 'n', 'seed']) next.delete(k);
    setParams(next, { replace: true });
  }, [cat, after, like, add, start, vin]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function creditLine(id: MotifId) {
  const c = MOTIFS[id].credit;
  if (!c) return null;
  return (
    <p className="dz-credit small">
      After <em>{c.book}</em>, {c.year}, {c.piece} ({c.rounds}){c.slug ? <> — <Link to={`/vintage/${c.slug}`}>see the transcription</Link></> : null}
      {c.also?.length ? <> · also in {c.also.length} more vintage piece{c.also.length > 1 ? 's' : ''}</> : null}
    </p>
  );
}

export function notifyLater(msg?: string) { if (msg) setTimeout(() => toast(msg), 50); }

// Techniques (#/techniques): every technique mined from the corpus (core/mine), with a drawn
// example, where it comes from, what the flatness rule says about it, whether the designer makes
// it — and "add this as a round" / "start a design with it" for those it does.
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Badge, Button, Card, Icon, Page, PageHeader, buttonClass } from '@/ui';
import { vintageSpan } from '@/app/builtins';
import { MOTIFS } from '@/core/generate/motifs';
import { FAMILY_WORDS, type Family } from '@/core/mine/names';
import type { CatTechnique } from '@/core/mine/catalogue';
import { STATUS_WORDS, TechniqueGlyph, shortBook, useCatalogue } from './shared';
import { useCopy } from '@/store/settings';
import './vintage.css';

/** How many cards at first, and with every press of the button. */
const FEW = 12;

const fmt = (r?: { lo: number; hi: number }) => (!r ? '' : r.lo === r.hi ? `${r.lo}` : `${r.lo}–${r.hi}`);
const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))} %`;

/** Designer URL that adds the technique's layer (with the vintage numbers as a starting point). */
export function addHref(t: CatTechnique, how: 'add' | 'start'): string | undefined {
  if (!t.layer) return undefined;
  const q = new URLSearchParams({ kind: 'doily', [how]: t.layer.motif });
  const p = Object.fromEntries(Object.entries(t.layer.params).filter(([k]) => !/^(per|ringCh)$/.test(k)));
  if (Object.keys(p).length) q.set('p', JSON.stringify(p));
  return `/designer?${q.toString()}`;
}

export default function TechniquesPage() {
  const cat = useCatalogue();
  const { hash } = useLocation();
  const [scope, setScope] = useState<'vintage' | 'all'>('vintage');
  const [fam, setFam] = useState<Family | 'any'>('any');
  const list = useMemo(() => (cat?.techniques ?? []).filter((t) => (scope === 'all' || t.vintageCount > 0) && (fam === 'any' || t.family === fam)), [cat, scope, fam]);
  const families = useMemo(() => [...new Set((cat?.techniques ?? []).filter((t) => scope === 'all' || t.vintageCount > 0).map((t) => t.family))].sort(), [cat, scope]);
  useEffect(() => {
    if (!cat || !hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) { el.scrollIntoView({ block: 'start' }); el.classList.add('vin-tech--hit'); }
  }, [cat, hash]);
  const C = cat?.counts;
  // a few at a time: all of them at once made a page of seventy screens on a phone. A link to one of them (#id) shows them all
  const [most, setMost] = useState(FEW), asked = hash.length > 1, shown = asked ? list : list.slice(0, most);
  useEffect(() => setMost(FEW), [scope, fam]);
  return (
    <Page wide className="vin-page">
      <PageHeader
        kicker="Found in the vintage patterns"
        title="Techniques"
        description={C ? `How the rounds of the ${C.vintagePatterns} vintage patterns (${vintageSpan}) are made: ${C.vintageTechniques} techniques, each with a drawing, an example and the books it comes from. Most can be added to a doily of your own.` : 'Loading the techniques…'}
        actions={<Link className={buttonClass()} to="/vintage"><Icon name="vintage" size={18} />Vintage patterns</Link>}
      />
      <div className="vin-filter" role="group" aria-label="Which techniques">
        <button type="button" className="vin-chip" aria-pressed={scope === 'vintage'} onClick={() => setScope('vintage')}>Vintage</button>
        <button type="button" className="vin-chip" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>All example patterns</button>
        <label className="vin-kind">
          <span className="small muted">Kind</span>
          <select className="ui-select" value={fam} onChange={(e) => setFam(e.target.value as Family | 'any')}>
            <option value="any">any kind ({(cat?.techniques ?? []).filter((t) => scope === 'all' || t.vintageCount > 0).length})</option>
            {families.map((f) => <option key={f} value={f}>{FAMILY_WORDS[f]}</option>)}
          </select>
        </label>
      </div>
      <ul className="vin-techs">
        {shown.map((t) => <TechniqueCard key={t.id} t={t} />)}
      </ul>
      {shown.length < list.length && <p className="vin-more"><Button onClick={() => setMost((n) => n + 2 * FEW)}>Show more</Button> <span className="small muted">{shown.length} of {list.length}</span></p>}
      {cat && <p className="small muted">Counts are over these patterns only: a technique seen once is a single example, not a rule.</p>}
    </Page>
  );
}

function TechniqueCard({ t }: { t: CatTechnique }) {
  // the catalogue's names and examples are written in US terms: the app's own words follow the setting (decision 80)
  const copy = useCopy();
  const vin = t.occurrences.filter((o) => o.vintage);
  const books = new Map<string, { n: number; years: Set<number> }>();
  for (const o of vin) { const b = shortBook(o.book); const e = books.get(b) ?? { n: 0, years: new Set() }; e.n++; if (o.year) e.years.add(o.year); books.set(b, e); }
  const pieces = [...new Set(vin.map((o) => o.slug))];
  const add = addHref(t, 'add'), start = addHref(t, 'start');
  const off = t.flat.ruffle + t.flat.cup;
  const cov = t.coverage;
  const by = [...cov.layers, ...cov.by].map((m) => MOTIFS[m]?.label).filter(Boolean);
  return (
    <li id={t.id} className="vin-tech">
      <Card className="vin-tech__card">
        <div className="vin-tech__head">
          <TechniqueGlyph t={t} />
          <div className="vin-tech__title">
            <span className="vin-tech__name">{copy(t.name)}</span>
            <span className="row">
              <Badge tone={cov.status === 'layer' ? 'accent' : cov.status === 'yes' ? 'info' : 'outline'}>{STATUS_WORDS[cov.status]}</Badge>
              <Badge tone="outline">{t.vintageCount ? `${t.vintageCount} vintage round${t.vintageCount > 1 ? 's' : ''}` : `${t.count} round${t.count > 1 ? 's' : ''}`}</Badge>
            </span>
          </div>
        </div>
        <p className="vin-tech__desc">{copy(t.description[0].toUpperCase() + t.description.slice(1))}</p>
        <p className="vin-tech__ex"><code>{copy(t.example.words)}</code></p>
        <details className="vin-tech__more small">
          <summary>Where it comes from, and its numbers</summary>
        {vin.length > 0 && (
          <p className="small vin-tech__from">
            From {[...books].map(([b, e]) => `${b} ${[...e.years].sort().join(', ')}${e.n > 1 ? ` (×${e.n})` : ''}`).join('; ')}:{' '}
            {pieces.slice(0, 4).map((s, i) => <span key={s}>{i ? ', ' : ''}<Link to={`/vintage/${s}`}>{s.replace(/^vintage-/, '').replace(/-/g, ' ')}</Link> {[...new Set(vin.filter((o) => o.slug === s).map((o) => o.round.replace('Rnd ', 'R')))].join(' ')}</span>)}
            {pieces.length > 4 && <span> and {pieces.length - 4} more</span>}
          </p>
        )}
        <p className="small muted">
          {fmt(t.ranges.chain) && <>chains {fmt(t.ranges.chain)} · </>}{fmt(t.ranges.group) && <>groups of {fmt(t.ranges.group)} · </>}{fmt(t.ranges.repeats)} repeats around
          {t.vintageCount > 0 && <> · stitch-count check: {off ? <strong>{off} of {t.vintageCount} judged {t.flat.ruffle >= t.flat.cup ? 'ruffle' : 'cup'}</strong> : t.flat.loose ? `flat with loose loops (${t.flat.loose})` : 'flat'} ({pct(t.flat.eLo)} … {pct(t.flat.eHi)}){off ? ', yet these pieces lie flat when blocked' : ''}</>}
        </p>
        {cov.status === 'partly' && cov.gap && <p className="small muted">Designer: {by.join(', ')} — but {copy(cov.gap)}.</p>}
        </details>
        {(add || start) && (
          <div className="row vin-tech__actions">
            {by.length > 0 && <span className="small muted">as {by[0]}</span>}
            {add && <Link className={buttonClass('primary', 'sm')} to={add}><Icon name="plus" size={16} />Add this as a round</Link>}
            {start && <Link className={buttonClass('default', 'sm')} to={start}><Icon name="sparkle" size={16} />Start a design with it</Link>}
          </div>
        )}
      </Card>
    </li>
  );
}

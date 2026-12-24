// The Vintage collection (#/vintage) and one pattern's page with its original text (#/vintage/:slug).
// Every data/corpus/vintage-*.cro is here by glob (builtins.ts); the technique catalogue adds the
// techniques of each piece and its "after …" reconstruction when `npm run mine:corpus` has seen it.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Card, EmptyState, Icon, Page, PageHeader, Section, buttonClass } from '@/ui';
import { vintage, vintageSpan, sourceText, hasSource, builtinById, type BuiltinRecord } from '@/app/builtins';
import { patternHref } from '@/app/hooks';
import { compilePattern } from '@/app/coreApi';
import { readHeaders } from '@/store/text';
import { provenance } from '@/core/mine/corpus';
import type { CatPattern } from '@/core/mine/catalogue';
import { latestPin, pinIsLive } from '@/app/frozen/after';
import { ChartThumb, shortBook, useCatalogue } from './shared';
import { useCopy } from '@/store/settings';
import './vintage.css';
import { plainLicence, plainNote, plainSourceText } from '@/store/headerWords';

const ChartView = lazy(() => import('@/features/chart/ChartView').then((m) => ({ default: m.ChartView })));

interface Item { rec: BuiltinRecord; slug: string; short: string; book?: string; year?: number; note?: string; confidence?: string; project: boolean; cat?: CatPattern }

function itemsOf(cat: ReturnType<typeof useCatalogue>): Item[] {
  return vintage.map((rec) => {
    const h = readHeaders(rec.text);
    const p = provenance(rec.title, h.source);
    const c = cat?.patterns.find((x) => x.slug === rec.slug);
    const note = plainNote(c?.note ?? (h.notes ?? '').split(/(?<=\.)\s/)[0]);
    const confidence = c?.confidence ?? /confidence:\s*([^.;(]+)/i.exec(h.notes ?? '')?.[1]?.trim();
    return { rec, slug: rec.slug, short: c?.short ?? p.short, book: c?.book ?? p.book, year: c?.year ?? p.year, note, confidence, project: /^\s*piece\s/m.test(rec.text), cat: c };
  });
}

export default function VintagePage() {
  const { slug } = useParams();
  return slug ? <Detail slug={slug} /> : <Collection />;
}

const PROVENANCE = `Out of copyright (published ${vintageSpan}). Written out from the printed books, each pattern keeps the original wording it was read from, and says where the original was unclear and a reading had to be chosen.`;

function Collection() {
  const cat = useCatalogue();
  const items = useMemo(() => itemsOf(cat), [cat]);
  const books = useMemo(() => [...new Set(items.map((i) => shortBook(i.book)))].sort(), [items]);
  const [book, setBook] = useState<string>('All');
  const shown = items.filter((i) => book === 'All' || shortBook(i.book) === book);
  return (
    <Page wide className="vin-page">
      <PageHeader
        kicker={`Out of copyright · ${vintageSpan}`}
        title="Vintage patterns"
        description={`${items.length} doilies, rosettes and stars from Victorian and Edwardian books, each one checked, charted and ready to work.`}
        actions={<>
          <Link className={buttonClass()} to="/techniques"><Icon name="hook" size={18} />Techniques</Link>
          <Link className={buttonClass('primary')} to="/designer?kind=doily&vintage=1"><Icon name="sparkle" size={18} />Vintage surprise</Link>
        </>}
      />
      <details className="vin-prov">
        <summary><Icon name="info" size={18} /> Where they come from</summary>
        <p>{PROVENANCE}</p>
      </details>
      {/* (seventeen books: chips on a wide screen, one list on a phone, where the chips filled the first screen) */}
      <label className="vin-books">
        <span>Book</span>
        <select className="ui-select" value={book} onChange={(e) => setBook(e.target.value)}>
          {['All', ...books].map((b) => <option key={b} value={b}>{b === 'All' ? `All books (${items.length})` : `${b} (${items.filter((i) => shortBook(i.book) === b).length})`}</option>)}
        </select>
      </label>
      <div className="vin-filter vin-filter--books" role="group" aria-label="Book">
        {['All', ...books].map((b) => (
          <button key={b} type="button" className="vin-chip" aria-pressed={book === b} onClick={() => setBook(b)}>
            {b}{b !== 'All' && <span className="vin-chip__n">{items.filter((i) => shortBook(i.book) === b).length}</span>}
          </button>
        ))}
      </div>
      <div className="vin-grid">
        {shown.map((it) => <VintageCard key={it.slug} it={it} />)}
      </div>
    </Page>
  );
}

function VintageCard({ it }: { it: Item }) {
  // the designer opens the newest pinned reconstruction (app/frozen/after.ts), so its numbers are shown
  const r = latestPin(it.slug)?.recon;
  return (
    <Card flush className="vin-card">
      <Link to={`/vintage/${it.slug}`} className="vin-card__top">
        <ChartThumb id={it.rec.id} text={it.rec.text} label={it.short} size={112} />
        <span className="vin-card__head">
          <span className="vin-card__title">{it.short}</span>
          <span className="vin-card__meta">{[it.book, it.year].filter(Boolean).join(', ')}</span>
          {it.note && <span className="vin-card__note">{it.note}</span>}
          <span className="row vin-card__badges">
            {it.year && <Badge tone="outline">{it.year}</Badge>}
            {it.project && <Badge tone="info">joined pieces</Badge>}
            {it.confidence && <Badge tone={/high/i.test(it.confidence) ? 'accent' : 'neutral'}>confidence: {it.confidence.split(/[\s(]/)[0]}</Badge>}
            {r && <Badge tone="outline" title="How closely the designer's layers rebuild it">after: {r.technique}/{r.total} rounds</Badge>}
          </span>
        </span>
      </Link>
      <div className="vin-card__actions" role="group" aria-label={`Open ${it.short} in`}>
        <Link to={patternHref('chart', it.rec.id)}><Icon name="chart" size={16} />Chart</Link>
        <Link to={patternHref('sim', it.rec.id)}><Icon name="cube" size={16} />3D</Link>
        <Link to={patternHref('counter', it.rec.id)}><Icon name="counter" size={16} />Counter</Link>
        <Link to={patternHref('editor', it.rec.id)}><Icon name="edit" size={16} />Editor</Link>
      </div>
      <div className="vin-card__more">
        <Link to={`/vintage/${it.slug}`}>Original text</Link>
        {!it.project && <Link to={`/designer?kind=doily&like=${it.slug}`}><Icon name="sparkle" size={16} />Design something like it</Link>}
      </div>
    </Card>
  );
}

function Detail({ slug }: { slug: string }) {
  const cat = useCatalogue();
  const copy = useCopy();
  const it = useMemo(() => itemsOf(cat).find((x) => x.slug === slug), [cat, slug]);
  const [src, setSrc] = useState<string | null | undefined>(undefined);
  useEffect(() => { let live = true; setSrc(undefined); void sourceText(slug).then((t) => { if (live) setSrc(t ?? null); }); return () => { live = false; }; }, [slug]);
  const rec = builtinById[`corpus:${slug}`];
  const pattern = useMemo(() => (rec ? compilePattern(rec.text).pattern : undefined), [rec]);
  if (!it || !rec) {
    return <Page><EmptyState title="No such vintage pattern" actions={<Link className={buttonClass('primary')} to="/vintage">Back to the collection</Link>}>That link does not match any pattern in the vintage collection.</EmptyState></Page>;
  }
  const h = readHeaders(rec.text);
  const c = it.cat;
  const pin = latestPin(slug);
  const techName = (id: string) => copy(cat?.techniques.find((t) => t.id === id)?.name ?? id);
  return (
    <Page wide className="vin-page vin-detail">
      <Link to="/vintage" className="vin-back"><Icon name="chevron-left" size={16} />Vintage patterns</Link>
      <PageHeader
        kicker={[it.book, it.year].filter(Boolean).join(' · ')}
        title={it.short}
        description={it.note}
        actions={<>
          <Link className={buttonClass()} to={patternHref('chart', rec.id)}><Icon name="chart" size={18} />Chart</Link>
          <Link className={buttonClass()} to={patternHref('counter', rec.id)}><Icon name="counter" size={18} />Counter</Link>
          {!it.project && <Link className={buttonClass('primary')} to={`/designer?kind=doily&like=${slug}`}><Icon name="sparkle" size={18} />Design something like it</Link>}
        </>}
      />
      <div className="vin-detail__grid">
        <div className="vin-detail__main">
          <Card flush className="vin-detail__chart">
            {pattern ? <Suspense fallback={<div className="vin-thumb__wait" />}><ChartView pattern={pattern} showFlatness={false} ariaLabel={`Chart of ${it.short}`} /></Suspense> : <p className="dz-pad">This pattern does not compile.</p>}
          </Card>
          <Section title="The original text">
            {src === undefined ? <p className="muted">Loading…</p> : src === null ? <p className="muted">No source text is bundled for this pattern.</p> : (
              <pre className="vin-source" tabIndex={0} aria-label="Original text, verbatim">{plainSourceText(src)}</pre>
            )}
            {hasSource(slug) && <p className="small muted">Word for word from the book, checked against the page; the book's details first.</p>}
          </Section>
        </div>
        <aside className="vin-detail__side">
          <Card className="stack">
            <div className="dz-label">Provenance</div>
            <p className="small">{h.source}</p>
            <p className="small vin-prov-badges"><Badge tone="outline">{plainLicence(h.license) ?? 'Public domain'}</Badge> {it.confidence && <Badge>reading: {it.confidence}</Badge>}</p>
            <p className="small muted">{PROVENANCE}</p>
            {c?.choices.length ? (
              <>
                <div className="dz-label">Where the original was unclear</div>
                <ul className="vin-choices">{c.choices.map((s, i) => <li key={i}>{plainNote(s)}</li>)}</ul>
              </>
            ) : null}
          </Card>
          {c && (
            <Card className="stack">
              <div className="dz-label">Techniques in this piece</div>
              {c.pieces.map((p, pi) => (
                <ol key={pi} className="vin-seq" aria-label={p.name}>
                  {c.pieces.length > 1 && <li className="vin-seq__piece">{p.name}</li>}
                  {p.sequence.map((id, i) => <li key={i}><span className="vin-seq__n">{i + 1}</span><Link to={`/techniques#${id}`}>{techName(id)}</Link></li>)}
                </ol>
              ))}
            </Card>
          )}
          {pin && (
            <Card className="stack">
              <div className="dz-label">After this piece, in the designer</div>
              <p className="small">Rebuilt from the designer's rounds: <strong>{pin.recon.exact}</strong> of {pin.recon.total} rounds exactly as written, <strong>{pin.recon.technique}</strong> with the same technique{pin.recon.added ? `; ${pin.recon.added} round${pin.recon.added > 1 ? 's' : ''} added by the designer` : ''}.</p>
              {c?.recon && pinIsLive(pin, c.recon) && c.recon.notes.length > 0 && <ul className="vin-choices">{c.recon.notes.slice(0, 5).map((s, i) => <li key={i}>{s}</li>)}</ul>}
              <div className="row">
                <Link className={buttonClass('primary', 'sm')} to={`/designer?kind=doily&after=${slug}`}>Open the reconstruction</Link>
                <Link className={buttonClass('default', 'sm')} to={`/designer?kind=doily&like=${slug}`}>More like this</Link>
              </div>
            </Card>
          )}
          <Link className={buttonClass('ghost')} to={patternHref('editor', rec.id)}><Icon name="edit" size={18} />Open the written pattern in the Editor</Link>
        </aside>
      </div>
    </Page>
  );
}

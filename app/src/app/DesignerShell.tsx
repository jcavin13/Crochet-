// The page of a designer, the same for every one, so that nobody has to look for a thing twice. In this order:
//
//   Lace ornaments                          [Crochet it] [Print] [Save] […]    (on a phone the three stand fixed above the tab bar)
//   (Ball) (Tree) (Bell) …                  what to make, where one page makes several things
//   THE PIECE                               Surprise me, Undo, Redo and what turns the picture stand on it
//   its name / its size and thread          and, while it is worked on, what is going on, with Stop
//   what it is not for                      one line, the whole warning on request
//   what is wrong with it, if anything
//   Start from a design                     a row of pictures; "All 24" opens all of them, with the filters
//   Change it | Pattern | Chart | …         the page's own tabs after these three
//
// While something is changed the piece stays in sight: from 1000 px (and on a phone on its side) beside the tabs, below that as a strip
// under the top bar, to which the same picture shrinks while the page scrolls. Nothing is measured or moved by script for that: the piece
// is `position: sticky` with its top above the edge, and the picture is only scaled (designerShell.css), so the page never jumps.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { Button, Dialog, Icon, IconButton, Menu, Page, Tabs, type IconName, type MenuItem } from '@/ui';
import { NEW_WORDS, START_WORDS } from './DesignerHeader';
import { NewBadge } from './NewBadge';
import { navByKey } from './nav';
import { copyShareLink } from './patternActions';
import './designerShell.css';

/** The names of the first three tabs, on every designer. A page's own come after them. */
export const TAB_WORDS = { change: 'Change it', pattern: 'Pattern', chart: 'Chart' } as const;

export interface ShellTab<T extends string> { id: T; label: string; panel: ReactNode }
export interface DesignerShellProps<T extends string> {
  /** which designer, by its key in nav.ts */
  page: string;
  /** what is being made, where one page makes several things */
  kind?: string;
  /** the explanation, behind "How this works" in the menu with the dots */
  how: ReactNode;
  /** the choice of what to make: a KindRow */
  kinds?: ReactNode;
  /** the pattern is the one that is shown, checked: before that there is nothing to crochet, print or save */
  ready: boolean;
  onCrochet: () => void;
  /** what the counter does not say: shown once on the way to it, for each `key` */
  first?: { key: string; body: ReactNode; /** default 'Before the first round' */ title?: string };
  /** what there is to print; with more than one thing the button asks which */
  print: { label: string; onSelect: () => void }[];
  onSave: () => void;
  /** the saved pattern elsewhere in the app: Editor, Chart, 3D view, Copy share link */
  more: MenuItem[];
  piece: {
    /** 'The ball' */ label: string;
    /** fills its place, whatever that is */ picture: ReactNode;
    /** buttons on the picture, at its top left */ corner?: ReactNode;
    name: string; /** size and thread, in one line */ line: ReactNode;
    /** something is worked out; `alone`: in place of name and size */ busy?: { words: string; alone?: boolean; stop?: () => void; stopLabel?: string };
    /** 'Lies badly': leads to the notes */ bad?: string;
  };
  surprise?: { onClick: () => void; busy?: boolean };
  /** both buttons are always there; one that has nothing to do is grey */
  history?: { undo?: () => void; redo?: () => void };
  /** what it is not for */
  safety?: { short: string; whole: ReactNode };
  /** what is not as it should be, and the way out of it */
  notes?: ReactNode;
  /** a DesignRow */
  designs?: ReactNode;
  tabs: ShellTab<T>[]; tab: T; onTab: (t: T) => void;
  className?: string;
  /** what is printed, dialogs */
  children?: ReactNode;
}

/** What has been said on the way to the counter, for as long as the app is open. */
const told = new Set<string>();
const smooth = (): ScrollBehavior => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

export function DesignerShell<T extends string>({ page, kind, how, kinds, ready, onCrochet, first, print, onSave, more, piece, surprise, history, safety, notes, designs, tabs, tab, onTab, className, children }: DesignerShellProps<T>) {
  const nav = navByKey[page], [open, setOpen] = useState<'how' | 'first' | null>(null), watch = useRef<HTMLSpanElement>(null), small = useScrolledPast(watch), work = useRef<HTMLElement>(null), trouble = useRef<HTMLDivElement>(null);
  const crochet = () => { if (first && !told.has(first.key)) setOpen('first'); else onCrochet(); };
  const pick = (t: T) => {
    onTab(t);
    // from far down in one tab to the beginning of the next
    requestAnimationFrame(() => { const el = work.current; if (el && el.getBoundingClientRect().top < parseFloat(getComputedStyle(el).scrollMarginTop)) el.scrollIntoView({ block: 'start' }); });
  };
  const printer = <Button icon="pattern" disabled={!ready} onClick={print.length === 1 ? print[0].onSelect : undefined}>Print</Button>;
  const { busy } = piece;
  return (
    <Page wide className={['ds-page', className].filter(Boolean).join(' ')}>
      <header className="ds-head">
        <h1 className="ds-title">{nav.label}{kind && <span className="ds-kind-word">: {kind}</span>}{nav.isNew && <>{' '}<NewBadge /></>}</h1>
        <div className="ds-bar" role="group" aria-label="Crochet it, print it, save it">
          <Button variant="primary" icon="counter" disabled={!ready} onClick={crochet}>Crochet it</Button>
          {print.length > 1 ? <Menu label="What to print" items={print.map((x) => ({ ...x, icon: 'pattern' as const }))} trigger={printer} /> : printer}
          <Button icon="library" disabled={!ready} title="Save to my patterns" onClick={onSave}>Save</Button>
        </div>
        <Menu label="More" items={[...more.map((m) => (m === 'separator' || ready ? m : { ...m, disabled: true })), 'separator', { label: 'How this works', icon: 'help', onSelect: () => setOpen('how') }]} trigger={<Button className="ds-dots" icon="more" aria-label="More" title="More" />} />
      </header>
      {kinds}
      <div className="ds-main" data-tab={tab}>
        <span ref={watch} className="ds-watch" aria-hidden="true" />
        <section className="ds-piece" data-small={small || undefined} aria-label={piece.label}>
          <div className="ds-pic">
            <div className="ds-pic__it">{piece.picture}</div>
            {piece.corner && <div className="ds-corner">{piece.corner}</div>}
            {small && <button type="button" className="ds-large" aria-label="Back to the large picture" title="Back to the large picture" onClick={() => window.scrollTo({ top: 0, behavior: smooth() })} />}
            {(surprise || history) && <div className="ds-tools" role="group" aria-label={surprise ? (history ? 'Surprise me, undo and redo' : 'Surprise me') : 'Undo and redo'}>
              {surprise && <button type="button" className="ds-lucky" aria-busy={surprise.busy || undefined} aria-label={surprise.busy ? 'Drawing one…' : 'Surprise me'} title="Surprise me" onClick={surprise.onClick}><Icon name="sparkle" size={18} /><span>{surprise.busy ? 'Drawing…' : 'Surprise me'}</span></button>}
              {history && <><IconButton icon="undo" label="Undo" disabled={!history.undo} onClick={history.undo} /><IconButton icon="redo" label="Redo" disabled={!history.redo} onClick={history.redo} /></>}
            </div>}
          </div>
          <div className="ds-line">
            <div className="ds-line__text" aria-live="polite" aria-busy={!!busy || undefined}>
              {busy?.alone ? <p className="ds-line__alone">{busy.words}</p> : <>
                <p className="ds-line__name">{piece.name}</p>
                <p className="ds-line__what" data-busy={!!busy || undefined}><span className="ds-line__size">{piece.line}{busy && piece.line && ' · '}</span>{busy?.words}
                  {!busy && piece.bad && <> · <button type="button" className="ds-line__bad" onClick={() => trouble.current?.scrollIntoView({ block: 'center', behavior: smooth() })}><Icon name="alert" size={15} /> {piece.bad}</button></>}</p></>}
            </div>
            {busy?.stop && <Button size="sm" aria-label={busy.stopLabel} onClick={busy.stop}>Stop</Button>}
          </div>
        </section>
        <div className="ds-under">
          {safety && <details className="ds-safety"><summary><Icon name="alert" size={17} /> <span>{safety.short} <span className="ds-more">More</span></span></summary>{safety.whole}</details>}
          {notes && <div ref={trouble} className="ds-notes">{notes}</div>}
          {designs}
        </div>
        <section className="ds-work" ref={work} aria-label="Change it, read it, look at its chart">
          <Tabs<T> className="ds-tabs" label="Change it, pattern and chart" value={tab} onChange={pick} tabs={tabs} />
          {tabs.map((t) => <div key={t.id} role="tabpanel" aria-label={t.label} hidden={tab !== t.id} className="ds-panel" data-panel={t.id}>{t.panel}</div>)}
        </section>
      </div>
      <Dialog open={open === 'how'} onClose={() => setOpen(null)} sheet title="How this works"><div className="ds-how"><p>{nav.blurb}</p>{how}{nav.isNew && <p>{NEW_WORDS}</p>}</div></Dialog>
      {first && <Dialog open={open === 'first'} onClose={() => setOpen(null)} sheet title={first.title ?? 'Before the first round'}
        footer={<Button variant="primary" icon="counter" onClick={() => { told.add(first.key); onCrochet(); }}>Crochet it</Button>}><div className="ds-how">{first.body}<p>It is kept in My patterns, so that the counter knows your place.</p></div></Dialog>}
      {children}
    </Page>
  );
}

/** The pattern in the other parts of the app, for `more`: it is saved on the way (`open` of useSaveOpen). */
export const elsewhere = (open: (feature: string) => void, text: string): MenuItem[] => [
  { label: 'Open in the editor', icon: 'edit', onSelect: () => open('editor') }, { label: 'Large chart', icon: 'chart', onSelect: () => open('chart') }, { label: '3D view', icon: 'cube', onSelect: () => open('sim') },
  { label: 'Copy share link', icon: 'copy', onSelect: () => copyShareLink(text) },
];

/** Whether something that stands at the top of the page has been scrolled past the top bar. */
function useScrolledPast(ref: RefObject<HTMLElement | null>): boolean {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el || typeof IntersectionObserver === 'undefined') return;
    let o: IntersectionObserver | undefined;
    const look = () => { o?.disconnect(); const top = parseFloat(getComputedStyle(el).scrollMarginTop) || 0; o = new IntersectionObserver((es) => { const e = es[es.length - 1]; setPast(!e.isIntersecting && e.boundingClientRect.bottom <= top + 1); }, { rootMargin: `${-Math.round(top)}px 0px 0px 0px` }); o.observe(el); };
    look(); window.addEventListener('resize', look); return () => { o?.disconnect(); window.removeEventListener('resize', look); };
  }, [ref]);
  return past;
}

/** The one that is chosen is in sight in a row that scrolls sideways, also when the page opens with a late one. */
function useChosenInSight(ref: RefObject<HTMLElement | null>, now: string | undefined) {
  const at = useRef<string | undefined>(undefined);
  useEffect(() => {
    const row = ref.current, el = row?.querySelector<HTMLElement>('[aria-current="page"], [aria-pressed="true"]'); if (!row || !el || at.current === now) return;
    at.current = now; const a = row.getBoundingClientRect(), b = el.getBoundingClientRect();
    if (b.left < a.left || b.right > a.right) row.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
  }, [ref, now]);
}

export interface Kind { key: string; label: string; /** the address of a picture */ pic?: string; icon?: IconName; /** a page of its own */ to?: string }
/** What to make, where one page makes several things: a slim row. */
export function KindRow({ label, items, now, onPick }: { label: string; items: readonly Kind[]; now: string; onPick?: (key: string) => void }) {
  const row = useRef<HTMLUListElement>(null); useChosenInSight(row, now);
  return (
    <nav className="ds-kinds" aria-label={label}><ul ref={row}>{items.map((k) => {
      const inside = <>{k.pic ? <img src={k.pic} alt="" width={36} height={36} decoding="async" /> : k.icon && <Icon name={k.icon} size={20} />}<span>{k.label}</span></>;
      return <li key={k.key}>{k.to ? <Link to={k.to} className="ds-kind" aria-current={k.key === now ? 'page' : undefined}>{inside}</Link> : <button type="button" className="ds-kind" aria-pressed={k.key === now} onClick={() => onPick?.(k.key)}>{inside}</button>}</li>;
    })}</ul></nav>
  );
}

export interface DesignCard { id: string; label: string; /** what kind it is, shown where all are shown */ sub?: string; title?: string; picture: ReactNode }
export interface DesignFilter { value: string; label: string; icon?: ReactNode; /** what the word means */ say: string; has: (id: string) => boolean }
/** The premade designs: one row, and all of them with the filters on request. */
export function DesignRow({ designs, now, onPick, filters }: { designs: readonly DesignCard[]; now?: string; onPick: (id: string) => void; filters?: readonly DesignFilter[] }) {
  const [all, setAll] = useState(false), row = useRef<HTMLUListElement>(null); useChosenInSight(row, now);
  return (
    <section className="ds-designs" aria-labelledby="ds-designs">
      <div className="ds-designs__head"><h2 id="ds-designs" className="ds-h2">{START_WORDS}</h2>{filters && <button type="button" className="ds-link" onClick={() => setAll(true)}>All {designs.length} <Icon name="chevron-right" size={15} /></button>}</div>
      <ul className="ds-cards" ref={row}>{designs.map((d) => <li key={d.id}><Card d={d} now={now} onPick={onPick} /></li>)}</ul>
      {filters && <Dialog open={all} onClose={() => setAll(false)} sheet className="ds-all" title={START_WORDS}><AllDesigns designs={designs} now={now} filters={filters} onPick={(id) => { setAll(false); onPick(id); }} /></Dialog>}
    </section>
  );
}
export function AllDesigns({ designs, now, onPick, filters }: { designs: readonly DesignCard[]; now?: string; onPick: (id: string) => void; filters: readonly DesignFilter[] }) {
  const [filter, setFilter] = useState(filters[0].value), f = filters.find((x) => x.value === filter) ?? filters[0], shown = designs.filter((d) => f.has(d.id));
  return (<>
    <div className="ds-filter" role="group" aria-label="Which designs">{filters.map((x) => <button key={x.value} type="button" className="ds-chip" aria-pressed={x.value === f.value} onClick={() => setFilter(x.value)}>{x.icon}{x.label} <span className="ds-chip__n">{designs.filter((d) => x.has(d.id)).length}</span></button>)}</div>
    <p className="ds-small">{f.say}</p>
    <ul className="ds-cards ds-cards--all">{shown.map((d) => <li key={d.id}><Card d={d} now={now} onPick={onPick} full /></li>)}</ul>
  </>);
}
const Card = ({ d, now, onPick, full }: { d: DesignCard; now?: string; onPick: (id: string) => void; full?: boolean }) => (
  <button type="button" className="ds-card" data-id={d.id} aria-pressed={now === d.id} title={d.title} onClick={() => onPick(d.id)}>
    <span className="ds-card__pic">{d.picture}</span><span className="ds-card__name">{d.label}</span>{full && d.sub && <span className="ds-card__sub">{d.sub}</span>}
  </button>
);

/** The settings, as short groups in one card. */
export const Folds = ({ children }: { children: ReactNode }) => <div className="ds-folds">{children}</div>;
/** One group: closed it shows its present answer. Opening one never closes another, so that nothing moves away from under the finger. */
export function Fold({ title, now, open, children }: { title: string; now?: ReactNode; /** at first */ open?: boolean; children: ReactNode }) {
  return <details className="ds-fold" open={open}><summary><h3>{title}</h3><span className="ds-fold__now">{now}</span></summary><div className="ds-fold__body">{children}</div></details>;
}

/** What is kept by "Surprise me", as its group among the settings: every answer the person has settled, with a way to let it go. */
export function KeptFold({ kept, seed }: { kept: readonly { key: string; word: string; let: () => void }[]; /** the line about the number of the variation */ seed?: ReactNode }) {
  return (
    <Fold title="Surprise me" now={kept.length ? `keeps ${kept.map((k) => k.word).join(', ')}` : 'changes everything'}>
      <p className="ds-small">{kept.length ? 'It draws everything but what you have chosen yourself. Take one away, and it may change that too.' : 'A new one at every press. What you choose yourself is kept, and Undo goes back to the one before.'}</p>
      {kept.length > 0 && <ul className="ds-kept" aria-label="Kept by Surprise me">{kept.map((k) => <li key={k.key}><button type="button" className="ds-chip" aria-label={`${k.word}: kept. Let Surprise me change it`} onClick={k.let}>{k.word} <span aria-hidden="true">×</span></button></li>)}</ul>}
      {seed}
    </Fold>
  );
}

// Home. For somebody who has begun something: go on where it was, then their own patterns. For everybody: what one can make, in pictures,
// with a search by name, and the ways to bring a pattern of one's own. Below that short rows, each with a way to all of them.
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon, Page, Section, buttonClass } from '@/ui';
import { builtinById, corpus, fixtures, vintage, vintageSpan, type BuiltinRecord } from '@/app/builtins';
import { patternHref, useAllPatterns } from '@/app/hooks';
import { Find } from '@/app/Find';
import { FIRST_MAKES } from '@/app/makes';
import { navByKey } from '@/app/nav';
import { NEW_WORDS } from '@/app/DesignerHeader';
import { LabelWithNew, NewDot } from '@/app/NewBadge';
import { BALLS_IS_NEW, PASTE_IS_NEW } from '@/app/newFeatures';
import { importPatterns } from '@/app/patternActions';
import { INDEX_KEY, type CounterIndex } from '@/features/counter/persist';
import { whereWords } from '@/features/counter/where';
import { NewPatternDialog } from '@/features/editor/NewPatternDialog';
import { sameTitleMarks } from '@/features/library/titles';
import { usePersistentState } from '@/store';
import { useLibrary } from '@/store/library';
import { useSettings } from '@/store/settings';
import { summaryLine, textSummary } from '@/store/text';
import type { PatternRecord } from '@/store/types';
// (the designs and their words only: the lace ball designer itself stays out of Home)
import { BALL_STYLES, showcase, type BallStyle } from '@/core/ball/styles';
import { pictureOf } from '@/features/balls/pictures';
import { across, balloonOf, WAY_WORDS } from '@/features/balls/words';
import { MakeCards } from './MakeCards';
import { PatternPic } from './PatternPic';
import './gallery.css';

/** Six lace balls that look different from one another; those that have a picture first. */
const BALLS = showcase(6, [...BALL_STYLES].sort((a, b) => Number(!pictureOf(a.id)) - Number(!pictureOf(b.id))));
/** Six examples that differ from one another; all of them are under My patterns. */
const SHOW = ['fixture:simple_doily', 'corpus:granny-square-motif', 'corpus:sunburst-dtr-doily-20', 'corpus:hexagon-motif-6', 'corpus:petal-doily-12', 'corpus:bobble-flower-coaster-6'];

export default function HomePage() {
  const { mine, hydrated } = useAllPatterns(), navigate = useNavigate();
  const [index] = usePersistentState<CounterIndex>(INDEX_KEY, {});
  const damaged = useLibrary((s) => Object.keys(s.damaged).length), lastId = useSettings((s) => s.lastPatternId);
  const [newOpen, setNewOpen] = useState(false), marks = useMemo(() => sameTitleMarks(mine), [mine]);
  const byId = (id: string) => builtinById[id] ?? mine.find((r) => r.id === id);
  // what is being counted, the latest first; else the pattern that was open last
  const counting = Object.values(index ?? {}).filter((e) => !e.finished && byId(e.id)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 2), last = lastId ? byId(lastId) : undefined;
  const begun = hydrated && (counting.length > 0 || !!last || mine.length > 0), examples = SHOW.map((id) => builtinById[id]).filter(Boolean);
  const open = async () => { const ids = await importPatterns(); if (ids.length === 1) navigate(patternHref('editor', ids[0])); };

  const own = mine.length > 0 && (
    <Row title={<>My patterns <span className="ui-count">{mine.length}</span></>} all={{ to: '/library', label: 'See all' }}>
      {mine.slice(0, 8).map((p) => <Tile key={p.id} to={patternHref('editor', p.id)} pic={<PatternPic r={p} size={132} />} title={<>{p.title}{marks.get(p.id) && <span className="muted"> {marks.get(p.id)}</span>}</>} say={summaryLine(textSummary(p.text))} />)}
    </Row>
  );
  return (
    <Page className="gal">
      {begun
        ? <h1 className="visually-hidden">Home</h1>
        : <header className="gal-hello"><h1 className="gal-hello__title">What do you want to crochet?</h1><p className="gal-hello__say">Every stitch is counted, charted and shown in 3D before you pick up the hook. Your patterns stay on this device.</p></header>}

      {counting.length > 0 ? (
        <Section title="Go on where you stopped">
          <div className="go">{counting.map((e) => <GoOn key={e.id} r={byId(e.id)!} to={patternHref('counter', e.id)} title={e.title} where={whereWords(e.where)} part={e.fraction} />)}</div>
        </Section>
      ) : last && begun && (
        <Section title="You had this open">
          <div className="go"><GoOn r={last} to={patternHref('editor', last.id)} title={last.title} where={summaryLine(textSummary(last.text))} /></div>
        </Section>
      )}
      {own}
      {damaged > 0 && <p className="gal-damaged"><Icon name="alert" size={18} /><span>{damaged === 1 ? 'One saved pattern is' : `${damaged} saved patterns are`} damaged and cannot be opened. <Link to="/library">See {damaged === 1 ? 'it' : 'them'} in My patterns</Link>.</span></p>}

      <section className="ui-section gal-makes">
        {begun && <div className="ui-section__head"><h2 className="ui-section__title">Make something</h2><Link className="gal-more" to="/design">See all <Icon name="chevron-right" size={16} /></Link></div>}
        <Find />
        <MakeCards items={FIRST_MAKES} dot />
        {FIRST_MAKES.some((m) => navByKey[m.designer].isNew) && <p className="gal-newline"><NewDot /> {NEW_WORDS}</p>}
        {!begun && <p className="gal-makes__all"><Link className={buttonClass()} to="/design"><Icon name="sparkle" size={18} />See everything</Link></p>}
      </section>

      <Section title="Have a pattern already?">
        <div className="bring">
          <Link className="bring__way" to="/paste"><Icon name="paste" size={22} /><span><b><LabelWithNew label="Paste it in" isNew={PASTE_IS_NEW} /></b><span>From a web page, a PDF or your notes</span></span></Link>
          <button type="button" className="bring__way" onClick={() => setNewOpen(true)}><Icon name="edit" size={22} /><span><b>Write it</b><span>Round by round, checked as you type</span></span></button>
          <button type="button" className="bring__way" onClick={() => void open()}><Icon name="upload" size={22} /><span><b>Open a file</b><span>One you downloaded from this app</span></span></button>
        </div>
      </Section>

      <Row title="Example patterns" all={{ to: '/library?show=examples', label: `All ${fixtures.length + corpus.length - vintage.length}` }}>
        {examples.map((p) => <Tile key={p.id} to={patternHref('editor', p.id)} pic={<PatternPic r={p} size={132} />} title={p.title.replace(/ \([^)]*\)$/, '')} say={summaryLine(textSummary(p.text))} />)}
      </Row>
      <Row className="gal-balls" title={<LabelWithNew label="Lace balls" isNew={BALLS_IS_NEW} />} all={{ to: '/balls', label: `All ${BALL_STYLES.length}` }}>
        {BALLS.map((s) => <BallTile key={s.id} s={s} />)}
      </Row>
      {vintage.length > 0 && (
        <Row title="Vintage patterns" say={`From pattern books printed ${vintageSpan}, now out of copyright, each with its original text.`} all={{ to: '/vintage', label: `All ${vintage.length}` }}>
          {vintage.slice(0, 6).map((p) => <Tile key={p.id} to={`/vintage/${p.slug}`} pic={<PatternPic r={p} size={132} />} title={p.title.replace(/ \([^)]*\)$/, '')} say={/\b1[6-9]\d\d\b/.exec(p.source ?? '')?.[0]} />)}
        </Row>
      )}
      <p className="gal-foot"><Link to="/help/notation"><Icon name="help" size={18} /> {navByKey.help.label}</Link></p>

      <NewPatternDialog open={newOpen} write onClose={() => setNewOpen(false)} />
    </Page>
  );
}

/** One line of cards that slides sideways, with a way to all of them. */
function Row({ title, say, all, className, children }: { title: ReactNode; say?: string; all: { to: string; label: string }; className?: string; children: ReactNode }) {
  return (
    <Section title={title} actions={<Link className="gal-more" to={all.to}>{all.label} <Icon name="chevron-right" size={16} /></Link>}>
      {say && <p className="muted small gal-vintage-note">{say}</p>}
      <ul className={`tiles${className ? ` ${className}` : ''}`}>{children}</ul>
    </Section>
  );
}
function Tile({ to, pic, title, say }: { to: string; pic: ReactNode; title: ReactNode; say?: ReactNode }) {
  return <li><Link to={to} className="tile"><span className="tile__pic">{pic}</span><span className="tile__name">{title}</span>{say && <span className="tile__say">{say}</span>}</Link></li>;
}
function BallTile({ s }: { s: BallStyle }) {
  const pic = pictureOf(s.id), d = s.design;
  return <Tile to={`/balls?design=${s.id}`} title={s.label} say={<>{WAY_WORDS[d.construction].label}<br />{across(d.diameterCm, 'cm')} across</>}
    pic={pic ? <img src={pic} alt="" width={240} height={240} loading="lazy" decoding="async" /> : <span className="gal-ball" style={{ background: balloonOf(s), color: d.color.hex }}><Icon name="ball" size={56} /></span>} />;
}
function GoOn({ r, to, title, where, part }: { r: PatternRecord | BuiltinRecord; to: string; title: string; where: string; part?: number }) {
  return (
    <Link to={to} className="go__card">
      <span className="go__pic"><PatternPic r={r} size={84} /></span>
      <span className="go__text">
        <span className="go__title">{title}</span><span className="go__where">{where}</span>
        {part !== undefined && <span className="go__bar" role="img" aria-label={`${Math.round(part * 100)} percent of the piece is made`}><span style={{ width: `${Math.max(2, Math.round(part * 100))}%` }} /></span>}
      </span>
      <span className={buttonClass('primary', 'sm')}>{part === undefined ? 'Open' : 'Go on'}</span>
    </Link>
  );
}

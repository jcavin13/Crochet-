// Home: go on where you were and your own patterns first, then something new, then a few of the examples, lace balls and vintage
// patterns. Short rows with a way to all of them: the library page holds the full list with search; this page is the overview.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Icon, Page, Section, ShapeBadge, buttonClass } from '@/ui';
import { builtinById, corpus, fixtures, vintage, vintageSpan, type BuiltinRecord } from '@/app/builtins';
import { patternHref, useAllPatterns } from '@/app/hooks';
import { Find } from '@/app/Find';
import { DESIGNERS } from '@/app/nav';
import { NEW_WORDS } from '@/app/DesignerHeader';
import { LabelWithNew, NewDot } from '@/app/NewBadge';
import { PatternGlyph } from '@/app/PatternGlyph';
import { NewPatternDialog } from '@/features/editor/NewPatternDialog';
import { readHeaders, summaryLine, textSummary } from '@/store/text';
import { useSettings } from '@/store/settings';
import { useLibrary } from '@/store/library';
import type { PatternRecord } from '@/store/types';
import './gallery.css';
import { plainYarnHook } from '@/store/headerWords';
import { sameTitleMarks } from '@/features/library/titles';
import { BALLS_IS_NEW, PASTE_IS_NEW } from '@/app/newFeatures';
// (the designs and their words only: the lace ball designer itself stays out of Home)
import { BALL_STYLES, showcase, type BallStyle } from '@/core/ball/styles';
import { paramSetById } from '@/core/params';
import { pictureOf } from '@/features/balls/pictures';
import { across, balloonOf, WAY_WORDS } from '@/features/balls/words';

/** Six lace balls that look different from one another; those that have a picture first. */
const BALLS = showcase(6, [...BALL_STYLES].sort((a, b) => Number(!pictureOf(a.id)) - Number(!pictureOf(b.id))));

/** A few examples that differ from one another; all of them are in the Library. */
const SHOW = ['fixture:simple_doily', 'corpus:granny-square-motif', 'corpus:sunburst-dtr-doily-20', 'corpus:hexagon-motif-6', 'fixture:sc_sphere', 'corpus:bobble-flower-coaster-6'];

export default function HomePage() {
  const { mine, hydrated } = useAllPatterns();
  const damaged = useLibrary((s) => Object.keys(s.damaged).length);
  const lastId = useSettings((s) => s.lastPatternId);
  const [newOpen, setNewOpen] = useState(false);
  const last = lastId ? builtinById[lastId] ?? mine.find((r) => r.id === lastId) : undefined;
  const examples = SHOW.map((id) => builtinById[id]).filter(Boolean), all = fixtures.length + corpus.length - vintage.length;
  const marks = useMemo(() => sameTitleMarks(mine), [mine]);
  return (
    <Page className="gal">
      <section className="gal-hero">
        <div className="gal-hero__text">
          <h1 className="gal-hero__title">What do you want to crochet?</h1>
          <p className="gal-hero__lede">
            Design a pattern or bring your own. Every stitch is counted, charted and shown in 3D before you start. Your patterns stay on this device.
          </p>
          <Find />
          <div className="row">
            <Button variant="primary" icon="plus" onClick={() => setNewOpen(true)}>New pattern</Button>
            <Link className={buttonClass()} to="/paste"><Icon name="paste" size={18} /><LabelWithNew label="Paste one in" isNew={PASTE_IS_NEW} /></Link>
            <Link className={buttonClass()} to="/design"><Icon name="sparkle" size={18} />Design one</Link>
          </div>
        </div>
      </section>

      {last && (
        <Section title="Carry on">
          <PatternCard p={last} />
        </Section>
      )}

      <Section title={<>My patterns <span className="ui-count">{mine.length}</span></>} actions={<Link className="gal-more" to="/library">Library <Icon name="chevron-right" size={16} /></Link>}>
        {!hydrated ? <p className="muted">Loading…</p> : mine.length === 0 ? (
          <Card className="gal-empty">
            <p className="muted" style={{ margin: 0 }}>
              Nothing of your own yet. Start a <button type="button" className="gal-linkbtn tap-text" onClick={() => setNewOpen(true)}>new pattern</button>,
              {' '}<Link to="/design">design one</Link>, or open an example and start typing to make your own copy.
            </p>
          </Card>
        ) : (
          <div className="gal-patterns">
            {mine.slice(0, 4).map((p) => <PatternCard key={p.id} p={p} mark={marks.get(p.id)} />)}
          </div>
        )}
        {damaged > 0 && (
          <p className="gal-damaged"><Icon name="alert" size={18} /><span>{damaged === 1 ? 'One saved pattern is' : `${damaged} saved patterns are`} damaged and cannot be opened. <Link to="/library">See {damaged === 1 ? 'it' : 'them'} in the Library</Link>.</span></p>
        )}
      </Section>

      <Section title="Design something new" actions={<Link className="gal-more" to="/design">All designers <Icon name="chevron-right" size={16} /></Link>}>
        <div className="gal-make">
          {DESIGNERS.map((d) => (
            <Link key={d.key} to={d.path} className="gal-make__item">
              <span className="gal-make__icon"><Icon name={d.icon} size={22} /></span>
              <span><LabelWithNew label={d.label} isNew={d.isNew} dot /></span>
            </Link>
          ))}
        </div>
        {DESIGNERS.some((d) => d.isNew) && <p className="gal-newline"><NewDot /> {NEW_WORDS}</p>}
      </Section>

      <Section title="Example patterns" actions={<Link className="gal-more" to="/library">All {all} <Icon name="chevron-right" size={16} /></Link>}>
        <p className="muted small gal-vintage-note">Open one and start typing to make it yours.</p>
        <div className="gal-patterns">
          {examples.map((p) => <PatternCard key={p.id} p={p} />)}
        </div>
      </Section>

      <Section title={<LabelWithNew label="Lace balls" isNew={BALLS_IS_NEW} />} actions={<Link className="gal-more" to="/balls">All {BALL_STYLES.length} <Icon name="chevron-right" size={16} /></Link>}>
        <p className="muted small gal-vintage-note">Ornament balls in fine cotton, crocheted, starched and dried on a balloon: open one to change its size and colours, or let the designer surprise you.</p>
        <div className="gal-patterns gal-balls">
          {BALLS.map((s) => <BallCard key={s.id} s={s} />)}
        </div>
      </Section>

      {vintage.length > 0 && (
        <Section title="Vintage patterns" actions={<Link className="gal-more" to="/vintage">All {vintage.length} <Icon name="chevron-right" size={16} /></Link>}>
          <p className="muted small gal-vintage-note">
            Doilies, rosettes and stars from pattern books printed {vintageSpan}, now out of copyright, each written out with its original text.
            {' '}<Link to="/techniques">The techniques they use</Link>.
          </p>
          <div className="gal-patterns">
            {vintage.slice(0, 3).map((p) => <PatternCard key={p.id} p={p} vintageLink />)}
          </div>
        </Section>
      )}

      <Section title="Help">
        <Link to="/help/notation" className="gal-help">
          <span className="gal-make__icon"><Icon name="help" size={22} /></span>
          <span><strong>How to write a pattern</strong><span className="muted small">Rounds, stitches, repeats and chain spaces, the way this app reads them.</span></span>
          <Icon name="chevron-right" />
        </Link>
      </Section>

      <NewPatternDialog open={newOpen} onClose={() => setNewOpen(false)} />
    </Page>
  );
}

function BallCard({ s }: { s: BallStyle }) {
  const pic = pictureOf(s.id), d = s.design;
  return (
    <Card flush interactive className="gal-card">
      <Link to={`/balls?design=${s.id}`} className="gal-card__top">
        <span className="gal-card__glyph gal-ball" style={pic ? undefined : { background: balloonOf(s), color: d.color.hex }}>{pic ? <img src={pic} alt="" width={240} height={240} loading="lazy" decoding="async" /> : <Icon name="ball" size={56} />}</span>
        <span className="gal-card__head">
          <span className="gal-card__title">{s.label}</span>
          <span className="gal-card__meta">{WAY_WORDS[d.construction].label}<br />{across(d.diameterCm, 'cm')} across<br />{paramSetById(d.threadId)?.label.split(',')[0]}</span>
        </span>
      </Link>
    </Card>
  );
}

function PatternCard({ p, vintageLink, mark }: { p: BuiltinRecord | PatternRecord; vintageLink?: boolean; mark?: string }) {
  // rows called rows, rounds rounds, and a project its pieces (issue A4)
  const { line, h } = useMemo(() => ({ line: summaryLine(textSummary(p.text)), h: readHeaders(p.text) }), [p.text]);
  const b = p as BuiltinRecord;
  return (
    <Card flush interactive className="gal-card">
      <Link to={vintageLink && b.slug ? `/vintage/${b.slug}` : patternHref('editor', p.id)} className="gal-card__top">
        <span className="gal-card__glyph"><PatternGlyph text={p.text} pattern={p.graph} size={84} /></span>
        <span className="gal-card__head">
          <span className="gal-card__title">{p.title}{mark && <span className="muted"> {mark}</span>}</span>
          <span className="gal-card__meta">
            {line}
            {plainYarnHook(h) && <><br />{plainYarnHook(h)}</>}
          </span>
          <span className="row">
            {/* the shape the example was written to have: what the book or the test piece says, not a measurement here */}
            {b.expectedShape && <ShapeBadge shape={b.expectedShape} qualifier="expected" />}
            {b.origin === 'corpus' && <Badge tone="outline">{/public domain|pd/i.test(b.license ?? '') || b.slug?.startsWith('vintage-') ? 'Out of copyright' : 'Free to use'}</Badge>}
          </span>
        </span>
      </Link>
      <div className="gal-card__actions" role="group" aria-label={`Open ${p.title} in`}>
        <Link to={patternHref('editor', p.id)}><Icon name="edit" size={16} />Editor</Link>
        <Link to={patternHref('chart', p.id)}><Icon name="chart" size={16} />Chart</Link>
        <Link to={patternHref('sim', p.id)}><Icon name="cube" size={16} />3D</Link>
        <Link to={patternHref('counter', p.id)}><Icon name="counter" size={16} />Counter</Link>
      </div>
    </Card>
  );
}

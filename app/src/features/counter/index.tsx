// Counter feature. Routes:  #/counter (landing: continue list, start, tally)  ·  #/counter/tally
// (pattern-free "+1" counters)  ·  #/counter/<pattern id> (the counter itself).
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { PatternPicker, builtinById, patternHref, useAllPatterns, usePatternRecord } from '@/app';
import { deletePersistent, usePersistentState } from '@/store';
import { ConfirmDialog, Icon, IconButton, Page, PageHeader, Section, buttonClass } from '@/ui';
import { ALONG_IS_NEW } from '@/app/newFeatures';
import { NewBadge } from '@/app/NewBadge';
import { CounterScreen } from './CounterScreen';
import { TallyScreen } from './Tally';
import { CtrIcon } from './icons';
import { INDEX_KEY, checkpointKey, progressKey, removeIndexEntry, type CounterIndex } from './persist';
import './counter.css';

export default function CounterPage() {
  const { id } = useParams();
  if (!id) return <Landing />;
  if (id === 'tally') return <TallyScreen />;
  return <CounterScreen />;
}

function ago(t: number): string {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

/**
 * (K1) What the landing page offers for the pattern the Counter tab came from: "Count this pattern:
 * <title>", or "Carry on counting: <title>" with where you are when it has progress.
 */
export function counterOffer(id: string, title: string, index: CounterIndex): { id: string; label: string; where?: string } {
  const e = index[id];
  if (e && !e.finished) return { id, label: `Carry on counting: ${title}`, where: e.where };
  return { id, label: `Count this pattern: ${title}` };
}

function Landing() {
  const [index, , hydrated] = usePersistentState<CounterIndex>(INDEX_KEY, {});
  const { mine, hydrated: libHydrated } = useAllPatterns();
  const [forget, setForget] = useState<string | null>(null);
  const exists = (id: string) => !!builtinById[id] || !libHydrated || mine.some((r) => r.id === id);
  const entries = Object.values(index ?? {}).filter((e) => exists(e.id)).sort((a, b) => b.updatedAt - a.updatedAt);
  const inProgress = entries.filter((e) => !e.finished);
  const finished = entries.filter((e) => e.finished);
  // (K1) arrived from a pattern through the Counter tab: offer that pattern first
  const from = (useLocation().state as { fromPattern?: unknown } | null)?.fromPattern;
  const fromId = typeof from === 'string' ? from : undefined;
  const fromRecord = usePatternRecord(fromId);
  const offer = fromId && fromRecord ? counterOffer(fromId, fromRecord.title, index ?? {}) : null;

  const row = (e: CounterIndex[string]) => (
    <li key={e.id} className="ctr-cont">
      <Link to={patternHref('counter', e.id)} className="ctr-cont__link">
        <span className="ctr-cont__title">{e.title}</span>
        <span className="ctr-cont__where">{e.where} · {ago(e.updatedAt)}</span>
        <span className="ctr-cont__bar" aria-hidden="true"><span style={{ width: `${Math.round(e.fraction * 100)}%` }} /></span>
      </Link>
      <span className="ctr-cont__pct">{Math.round(e.fraction * 100)}%</span>
      <IconButton icon="close" label={`Forget progress on ${e.title}`} onClick={() => setForget(e.id)} />
    </li>
  );

  return (
    <Page>
      <PageHeader
        kicker="Counter"
        title="Row & stitch counter"
        description="Follows the pattern stitch by stitch: what to make next, what it goes into, and how many you should have at the end of each round. Saved on this device; works offline."
      />
      <p className="al-intro" data-testid="along-intro">
        <Icon name="hook" size={22} />
        <span><b>Crochet along</b>{ALONG_IS_NEW && <> <NewBadge /></>} Beside the words you see your piece itself, as a chart or in 3D: what you have made, the stitch you are on, where the hook goes in, and what comes next.</span>
      </p>
      {offer && (
        <Section title="The pattern you were on">
          <Link to={patternHref('counter', offer.id)} className="ctr-offer" data-testid="ctr-offer">
            <span className="ctr-offer__icon"><Icon name="counter" size={24} /></span>
            <span className="ctr-offer__text"><b>{offer.label}</b>{offer.where && <span className="ctr-muted"> · {offer.where}</span>}</span>
          </Link>
        </Section>
      )}
      <Section title="Continue where you left off">
        {!hydrated ? <p className="ctr-muted">Loading…</p> : inProgress.length ? (
          <ul className="ctr-conts">{inProgress.map(row)}</ul>
        ) : (
          <p className="ctr-muted">Nothing in progress yet. Pick a pattern below to start counting.</p>
        )}
      </Section>
      <Section title="Start counting a pattern">
        <div className="ctr-start">
          <PatternPicker label="Pattern" feature="counter" />
          <Link to={patternHref('counter', 'fixture:simple_doily')} className={buttonClass('primary')}>Try the simple doily</Link>
        </div>
      </Section>
      <Section title="Following a paper pattern?">
        <Link to="/counter/tally" className="ctr-tallycard">
          <span className="ctr-tallycard__icon"><CtrIcon name="tally" size={28} /></span>
          <span>
            <b>Tally counter</b>
            <span className="ctr-muted"> — big +1 button with named counters (rows, repeats, sleeves…). No pattern needed.</span>
          </span>
        </Link>
      </Section>
      {finished.length > 0 && (
        <Section title="Finished">
          <ul className="ctr-conts">{finished.map(row)}</ul>
        </Section>
      )}
      <ConfirmDialog
        open={forget !== null}
        title="Forget this progress?"
        body="The saved position, round times and notes for this pattern are deleted from this device. The pattern itself stays."
        confirmLabel="Forget"
        danger
        onConfirm={() => { if (forget) { void deletePersistent(progressKey(forget)); void deletePersistent(checkpointKey(forget)); void removeIndexEntry(forget); } }}
        onClose={() => setForget(null)}
      />
    </Page>
  );
}

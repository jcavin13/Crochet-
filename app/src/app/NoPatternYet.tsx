// The Pattern tab before any pattern has been opened: it says so and offers some, instead of opening an example nobody chose.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Icon, Page, PageHeader, Section, buttonClass } from '@/ui';
import { NewPatternDialog } from '@/features/editor/NewPatternDialog';
import { plainYarnHook } from '@/store/headerWords';
import { readHeaders, summaryLine, textSummary } from '@/store/text';
import type { PatternRecord } from '@/store/types';
import { builtinById } from './builtins';
import { patternHref, useAllPatterns, useFeatureBase } from './hooks';
import { PatternGlyph } from './PatternGlyph';

/** Three examples that differ: lace in the round, a square, a stuffed ball. */
export const TRY = ['fixture:simple_doily', 'corpus:granny-square-motif', 'fixture:sc_sphere'];

export function NoPatternYet() {
  const { mine } = useAllPatterns(), [newOpen, setNewOpen] = useState(false), feature = useFeatureBase();
  const row = (r: PatternRecord) => (
    <li key={r.id}><Link className="np-row" to={patternHref(feature, r.id)}>
      <span className="np-row__pic"><PatternGlyph text={r.text} pattern={r.graph} size={48} /></span>
      <span className="np-row__text"><b>{r.title}</b><span className="small muted">{[summaryLine(textSummary(r.text)), plainYarnHook(readHeaders(r.text))].filter(Boolean).join(' · ')}</span></span>
      <Icon name="chevron-right" size={18} />
    </Link></li>
  );
  return (
    <Page>
      <PageHeader title="No pattern open yet" description="Open one, and it stands here written out, as a chart and in 3D."
        actions={<><Button variant="primary" icon="plus" onClick={() => setNewOpen(true)}>New pattern</Button><Link className={buttonClass()} to="/design"><Icon name="sparkle" size={18} />Design one</Link></>} />
      {mine.length > 0 && <Section title="My patterns" actions={<Link to="/library">All {mine.length}</Link>}><ul className="np-list">{mine.slice(0, 5).map(row)}</ul></Section>}
      <Section title="Or look at an example" actions={<Link to="/library">All examples</Link>}><ul className="np-list">{TRY.map((id) => builtinById[id]).filter(Boolean).map(row)}</ul></Section>
      <NewPatternDialog open={newOpen} onClose={() => setNewOpen(false)} />
    </Page>
  );
}

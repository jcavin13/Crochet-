/** What a snowflake is made from: the pattern to read, the chart, the 3D view and the template to pin it on. */
import { lazy, Suspense, useMemo, useState } from 'react';
import { PatternPanel } from '@/app/PatternToRead';
import { snowflakeTemplateSvg } from '@/core/generate/snowflake';
import { ChartView } from '@/features/chart/ChartView';
import { copyText } from '@/features/designer/DoilyDesigner';
import { TemplateCard } from '@/features/designer/TemplateCard';
import { Button, SegmentedControl, Toggle } from '@/ui';
import { readNamed } from './read';
import { finishing, sizeCm } from './Sheets';
import type { Terms } from './state';
import { THREAD, type Made } from './work';

const SimView = lazy(() => import('@/features/sim/SimView'));

export function Written({ made, ready, terms, thread, nameless, onNameless, onTemplate }: { made: Made; ready: boolean; terms: Terms; thread: string; nameless: boolean; onNameless: (on: boolean) => void; onTemplate: () => void }) {
  const read = useMemo(() => readNamed(made.text), [made.text]), n = made.arms.flat().length;
  return (
    <PatternPanel text={made.text} read={read} ready={ready} checked="Checked: every round counts out" draft={{ badge: 'Counting…', note: 'This is still the pattern of the snowflake before.' }}
      terms={terms} termsPage="names" onCopy={() => copyText(made.text)}
      needs={{ now: `${thread}, ${sizeCm(made)}`, body: <>
        <dl className="ds-facts">
          <dt>Tip to tip</dt><dd>about {sizeCm(made)}</dd>
          <dt>Thread</dt><dd>{thread}, crochet cotton no. 10 with a 1.5 mm steel hook</dd>
          <dt>Work</dt><dd>{made.stats.rounds} rounds, {n} letter{n === 1 ? '' : 's'}</dd>
        </dl>
        <p className="ds-small">Estimated. {made.check.ok ? 'The heart lies flat by its counts, and the arms are pinned out.' : made.check.summary}</p>
      </> }}
      safety={<div className="nm-less"><Toggle label="Leave the name out of the pattern" checked={nameless} onChange={onNameless} />
        <p className="ds-small">For sharing it without saying whose it is. The stitches still spell the name, for anyone who knows the letters.</p></div>}
      finishing={<section aria-label="When the crochet is done" className="nm-done"><h3>When the crochet is done</h3><ol>{finishing(made).map((t) => <li key={t}>{t}</li>)}</ol><Button size="sm" onClick={onTemplate}>To the pinning template</Button></section>} />
  );
}

export const Chart = ({ made }: { made: Made }) => (<>
  <div className="nm-chart"><ChartView pattern={made.pattern} params={THREAD} showFlatness={false} /></div>
  <p className="ds-small">Rounds are read from the middle outwards. {made.arms.length > 1 ? 'Two kinds of arm take turns: switch to Whole to see both.' : 'All six arms are the same.'}</p>
</>);

/** Worked out while its tab is open, and only then. */
export function In3D({ made }: { made: Made }) {
  const [pinned, setPinned] = useState(true);
  return (<>
    <SegmentedControl<'pinned' | 'free'> className="nm-left" label="How it lies" value={pinned ? 'pinned' : 'free'} onChange={(v) => setPinned(v === 'pinned')} options={[{ value: 'pinned', label: 'Pinned out' }, { value: 'free', label: 'Before blocking' }]} />
    <div className="nm-3d"><Suspense fallback={<p className="ds-small" role="status">Loading the 3D view…</p>}><SimView pattern={made.pattern} params={THREAD} blocked={pinned} table pins={made.pins} showPins={false} style={{ height: '100%' }} /></Suspense></div>
    <p className="ds-small">{pinned ? `Held at the ${made.pins.length} marks of the pinning template, the rest of the thread settled between them.` : 'Fresh off the hook, resting on a table: the arms lie roughly where they want to.'} An approximate model, not a photograph.</p>
  </>);
}

/** The widest snowflake whose template fits a sheet of A4 or Letter with its margins. */
const FITS_MM = 155;
export const tooWide = (made: Made) => made.shape.acrossMm > FITS_MM;
/** What the template's file, and the page it is printed from, are called: the name stands on the sheet itself and nowhere else. */
export const FILE_TITLE = 'Name snowflake';
export const templateOf = (made: Made) => snowflakeTemplateSvg({ shape: made.shape, spec: made.spec, title: `${made.name}: pinning template` });
export const Template = ({ made, ready }: { made: Made; ready: boolean }) => <TemplateCard svg={templateOf(made)} title={FILE_TITLE} disabled={!ready}
  note={tooWide(made) ? `This template is ${(made.shape.acrossMm / 10).toFixed(0)} cm across, wider than a sheet of paper at actual size. Print it on A3, or take the SVG to a copy shop. The scale bar must measure 5 cm.` : undefined} />;

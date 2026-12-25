import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Badge, Button, ConfirmDialog, Dialog, EmptyState, Icon, Input, Menu, Page, PageHeader, Section, ShapeBadge } from '@/ui';
import { builtins, isVintage, vintage, vintageSpan, type BuiltinRecord } from '@/app/builtins';
import { patternHref, useAllPatterns } from '@/app/hooks';
import { navByKey } from '@/app/nav';
import { LabelWithNew } from '@/app/NewBadge';
import { BALLS_IS_NEW, PIXEL_IS_NEW, ORNAMENTS_ARE_NEW } from '@/app/newFeatures';
import { exportPattern } from '@/app/patternActions';
import { deletePattern, toastWhenSaved } from '@/app/savedToast';
import { DamagedItems } from '@/app/DamagedItems';
import { TITLE_MAX, renamePatternText } from '@/app/renamePattern';
import { NewPatternDialog } from '@/features/editor/NewPatternDialog';
import { useLibrary } from '@/store/library';
import type { PatternRecord } from '@/store/types';
import { PatternPic } from '@/features/gallery/PatternPic';
import { pictureFor } from '@/features/gallery/pictures';
import { YarnHint } from './YarnHint';
import { sameTitleMarks } from './titles';
import './library.css';

const originLabel: Record<PatternRecord['origin'], string> = { user: 'Mine', designer: 'Designed', fixture: 'Example', corpus: 'Example' };

function matches(r: PatternRecord, q: string) {
  if (!q) return true;
  const hay = `${r.title}\n${r.text}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

const fmtDate = (t: number) => {
  const d = new Date(t);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
};

/** How many examples stand here until all of them are asked for. */
const FEW = 6;

export default function LibraryPage() {
  const { mine, hydrated } = useAllPatterns();
  const [q, setQ] = useState('');
  // (?only=vintage: an older address of the vintage ones in this list; ?show=examples: from Home, straight to the examples)
  const [params] = useSearchParams(), vintageOnly = params.get('only') === 'vintage', [all, setAll] = useState(params.get('show') === 'examples'), examplesAt = useRef<HTMLDivElement>(null);
  useEffect(() => { if (params.get('show') === 'examples') examplesAt.current?.scrollIntoView({ block: 'start' }); }, [params]);
  const [newOpen, setNewOpen] = useState(false);
  const [toDelete, setToDelete] = useState<PatternRecord | null>(null);
  const [toRename, setToRename] = useState<PatternRecord | null>(null);
  const navigate = useNavigate();

  const mineShown = useMemo(() => mine.filter((r) => matches(r, q)), [mine, q]);
  // (H4) my patterns that share a title are marked (2), (3)… by when they were added
  const marks = useMemo(() => sameTitleMarks(mine), [mine]);
  // the examples; the vintage ones have a page of their own and join in when something is searched for
  const examples = useMemo(() => builtins.filter((r) => matches(r, q) && isVintage(r) === vintageOnly), [q, vintageOnly]);
  const old = useMemo(() => (q && !vintageOnly ? builtins.filter((r) => isVintage(r) && matches(r, q)) : []), [q, vintageOnly]);
  const examplesShown = all || q || vintageOnly ? examples : examples.slice(0, FEW);

  return (
    <Page>
      <PageHeader
        title="My patterns"
        description="They are saved in this browser, on this device. Download one to keep a copy, or back up everything in Settings."
        actions={<Button variant="primary" icon="plus" onClick={() => setNewOpen(true)}>New pattern</Button>}
      />

      <div className="lib-search">
        <Icon name="search" />
        <Input type="search" placeholder="Search all patterns…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search patterns" />
      </div>

      <Section title={<>Saved <span className="ui-count">{mine.length}</span></>}>
        {!hydrated ? (
          <p className="muted">Loading…</p>
        ) : mine.length === 0 ? (
          <div className="lib-empty">
            <EmptyState title="No patterns of your own yet" actions={<Button variant="primary" icon="plus" onClick={() => setNewOpen(true)}>New pattern</Button>}>
              Design one, paste one in, write one or open a file. What you make is kept here.
            </EmptyState>
          </div>
        ) : mineShown.length === 0 ? (
          <p className="muted">No match for “{q}”.</p>
        ) : (
          <ul className="lib-list">
            {mineShown.map((r) => (
              <Row key={r.id} r={r} mark={marks.get(r.id)} onDelete={() => setToDelete(r)} onRename={() => setToRename(r)} />
            ))}
          </ul>
        )}
      </Section>

      <DamagedItems />

      {!vintageOnly && !q && vintage.length > 0 && (
        <div className="lib-more-ways">
          <Link to="/vintage" className="lib-vintage">
            <img src={pictureFor('own:vintage')} alt="" width={88} height={88} loading="lazy" decoding="async" />
            <span><b>Vintage patterns</b><span>{vintage.length} doilies, rosettes and stars from books of {vintageSpan}, with their original text</span></span>
            <Icon name="chevron-right" size={18} />
          </Link>
          <Link to="/techniques" className="lib-way"><Icon name="hook" size={20} /><span><b>Techniques</b><span>How the rounds of the vintage patterns are made</span></span><Icon name="chevron-right" size={18} /></Link>
          <Link to="/help/notation?at=start" className="lib-way"><Icon name="help" size={20} /><span><b>How to write a pattern</b><span>Rounds, stitches and repeats, the way this app reads them</span></span><Icon name="chevron-right" size={18} /></Link>
        </div>
      )}

      <div ref={examplesAt} className="lib-at" />
      <Section title={<>{vintageOnly ? 'Vintage patterns' : 'Examples'} <span className="ui-count">{examples.length}</span></>}>
        {examples.length === 0 ? <p className="muted">No match for “{q}”.</p> : (
          <ul className="lib-list">
            {examplesShown.map((r) => <Row key={r.id} r={r} />)}
          </ul>
        )}
        {examplesShown.length < examples.length && <p className="lib-more"><Button onClick={() => setAll(true)}>Show all {examples.length} examples</Button></p>}
      </Section>
      {old.length > 0 && (
        <Section title={<>Vintage patterns <span className="ui-count">{old.length}</span></>}>
          <ul className="lib-list">{old.map((r) => <Row key={r.id} r={r} />)}</ul>
        </Section>
      )}

      <NewPatternDialog open={newOpen} onClose={() => setNewOpen(false)} />
      <RenameDialog rec={toRename} onClose={() => setToRename(null)} />
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Delete this pattern?"
        body={<>“{toDelete?.title}” will be removed from this device. This cannot be undone.</>}
        confirmLabel="Delete"
        danger
        onConfirm={() => { if (toDelete) void deletePattern(toDelete.id); }}
      />
    </Page>
  );
}

/** (H5) Rename one of my patterns: the new name goes into its `title:` line; refused if the stitches would change. */
function RenameDialog({ rec, onClose }: { rec: PatternRecord | null; onClose: () => void }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [forId, setForId] = useState<string | null>(null);
  if (rec && rec.id !== forId) { setForId(rec.id); setValue(rec.title); setError(null); }
  const save = () => {
    if (!rec) return;
    const r = renamePatternText(rec.text, value);
    if (!r.ok) { setError(r.reason); return; }
    if (r.title !== rec.title || r.text !== rec.text) {
      useLibrary.getState().retitle(rec.id, r.title, r.text);
      void toastWhenSaved(rec.id, `Renamed to “${r.title}”`);
    }
    onClose();
  };
  return (
    <Dialog
      open={!!rec}
      onClose={() => { setForId(null); onClose(); }}
      title="Rename pattern"
      footer={<><Button onClick={() => { setForId(null); onClose(); }}>Cancel</Button><Button variant="primary" onClick={save}>Rename</Button></>}
    >
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label className="lib-rename__label" htmlFor="lib-rename">Name</label>
        <Input id="lib-rename" value={value} maxLength={TITLE_MAX} autoFocus onChange={(e) => { setValue(e.target.value); setError(null); }} aria-describedby="lib-rename-note" />
        {error
          ? <p className="small lib-rename__error" role="alert" id="lib-rename-note">{error}</p>
          : <p className="small muted" id="lib-rename-note">The name is the pattern’s “title:” line; the stitches stay as they are.</p>}
      </form>
    </Dialog>
  );
}

function Row({ r, mark, onDelete, onRename }: { r: PatternRecord | BuiltinRecord; mark?: string; onDelete?: () => void; onRename?: () => void }) {
  const navigate = useNavigate();
  const b = r as BuiltinRecord;
  const duplicate = () => {
    const copy = useLibrary.getState().duplicate(r);
    void toastWhenSaved(copy.id, `“${copy.title}” added to My patterns`);
    navigate(patternHref('editor', copy.id));
  };
  return (
    <li className="lib-row">
      <Link to={patternHref('editor', r.id)} className="lib-row__main">
        <span className="lib-row__glyph"><PatternPic r={r} size={64} /></span>
        <span className="lib-row__text">
          <span className="lib-row__title">{r.title}{mark && <span className="lib-row__mark" title="Another of your patterns has this title; this one was added later"> {mark}</span>}</span>
          <span className="lib-row__meta">
            <Badge tone={r.readOnly ? 'outline' : 'accent'}>{isVintage(r) ? `Vintage ${/\b1[6-9]\d\d\b/.exec(b.source ?? '')?.[0] ?? ''}`.trim() : originLabel[r.origin]}</Badge>
            {b.expectedShape && <ShapeBadge shape={b.expectedShape} qualifier="expected" />}
            {!r.readOnly && <span>Edited {fmtDate(r.updatedAt)}</span>}
            {r.graph && <Badge tone="info" title="Imported as stitches only, without written rounds">stitches only</Badge>}
            <YarnHint text={r.text} graph={r.graph} />
          </span>
        </span>
      </Link>
      <div className="lib-row__actions">
        {r.readOnly && <Button size="sm" icon="copy" onClick={duplicate} className="lib-row__dup">Duplicate</Button>}
        <Menu
          label={`Actions for ${r.title}`}
          items={[
            { label: 'Open in Editor', icon: 'edit', onSelect: () => navigate(patternHref('editor', r.id)) },
            { label: 'Open in Chart', icon: 'chart', onSelect: () => navigate(patternHref('chart', r.id)) },
            { label: 'Open in 3D', icon: 'cube', onSelect: () => navigate(patternHref('sim', r.id)) },
            { label: 'Open in Counter', icon: 'counter', onSelect: () => navigate(patternHref('counter', r.id)) },
            ...(r.design?.settings?.designer === 'pixel'
              ? [{ label: <LabelWithNew label={`Open in ${navByKey.pixel.label}`} isNew={PIXEL_IS_NEW} />, icon: 'pixel' as const, onSelect: () => navigate(`/pixel?saved=${encodeURIComponent(r.id)}`) }]
              : []),
            ...(r.design?.generator === 'ball'
              ? [{ label: <LabelWithNew label="Open in Lace balls" isNew={BALLS_IS_NEW} />, icon: 'ball' as const, onSelect: () => navigate(`/balls?saved=${encodeURIComponent(r.id)}`) }]
              : []),
            ...(r.design?.generator === 'lace-form'
              ? [{ label: <LabelWithNew label="Open in Lace ornaments" isNew={ORNAMENTS_ARE_NEW} />, icon: 'ball' as const, onSelect: () => navigate(`/ornaments?saved=${encodeURIComponent(r.id)}`) }]
              : []),
            ...(r.design?.generator === 'lace-shawl'
              ? [{ label: <LabelWithNew label={`Open in ${navByKey.shawls.label}`} isNew={navByKey.shawls.isNew} />, icon: navByKey.shawls.icon, onSelect: () => navigate(`${navByKey.shawls.path}?saved=${encodeURIComponent(r.id)}`) }]
              : []),
            ...(r.design?.generator === 'name-snowflake'
              ? [{ label: <LabelWithNew label={`Open in ${navByKey.names.label}`} isNew={navByKey.names.isNew} />, icon: navByKey.names.icon, onSelect: () => navigate(`${navByKey.names.path}?saved=${encodeURIComponent(r.id)}`) }]
              : []),
            ...(r.design?.generator === 'maths'
              ? [{ label: <LabelWithNew label={`Open in ${navByKey.maths.label}`} isNew={navByKey.maths.isNew} />, icon: navByKey.maths.icon, onSelect: () => navigate(`${navByKey.maths.path}?saved=${encodeURIComponent(r.id)}`) }]
              : []),
            ...(r.design?.generator === 'animal'
              ? [{ label: <LabelWithNew label={`Open in ${navByKey.animals.label}`} isNew={navByKey.animals.isNew} />, icon: navByKey.animals.icon, onSelect: () => navigate(`${navByKey.animals.path}?saved=${encodeURIComponent(r.id)}`) }]
              : []),
            'separator',
            ...(onRename ? [{ label: 'Rename…', icon: 'edit' as const, onSelect: onRename }] : []),
            { label: r.readOnly ? 'Duplicate to My patterns' : 'Duplicate', icon: 'copy', onSelect: duplicate },
            { label: 'Download .cro', icon: 'download', onSelect: () => exportPattern(r, 'cro') },
            { label: 'Download .crochet.json', icon: 'download', onSelect: () => exportPattern(r, 'json') },
            ...(onDelete ? ['separator' as const, { label: 'Delete…', icon: 'trash' as const, danger: true, onSelect: onDelete }] : []),
          ]}
        />
      </div>
    </li>
  );
}

import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, ConfirmDialog, Dialog, EmptyState, Icon, Input, Menu, Page, PageHeader, Section, ShapeBadge } from '@/ui';
import { builtins, isVintage, vintageSpan, type BuiltinRecord } from '@/app/builtins';
import { patternHref, useAllPatterns } from '@/app/hooks';
import { navByKey } from '@/app/nav';
import { LabelWithNew } from '@/app/NewBadge';
import { BALLS_IS_NEW, PIXEL_IS_NEW, ORNAMENTS_ARE_NEW } from '@/app/newFeatures';
import { PatternGlyph } from '@/app/PatternGlyph';
import { exportPattern, importPatterns } from '@/app/patternActions';
import { deletePattern, toastWhenSaved } from '@/app/savedToast';
import { DamagedItems } from '@/app/DamagedItems';
import { TITLE_MAX, renamePatternText } from '@/app/renamePattern';
import { NewPatternDialog } from '@/features/editor/NewPatternDialog';
import { useLibrary } from '@/store/library';
import type { PatternRecord } from '@/store/types';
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

export default function LibraryPage() {
  const { mine, hydrated } = useAllPatterns();
  const [q, setQ] = useState('');
  const [only, setOnly] = useState<'all' | 'vintage'>(() => (new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('only') === 'vintage' ? 'vintage' : 'all'));
  const [newOpen, setNewOpen] = useState(false);
  const [toDelete, setToDelete] = useState<PatternRecord | null>(null);
  const [toRename, setToRename] = useState<PatternRecord | null>(null);
  const navigate = useNavigate();

  const mineShown = useMemo(() => mine.filter((r) => matches(r, q)), [mine, q]);
  // (H4) my patterns that share a title are marked (2), (3)… by when they were added
  const marks = useMemo(() => sameTitleMarks(mine), [mine]);
  const builtinShown = useMemo(() => builtins.filter((r) => matches(r, q) && (only === 'all' || isVintage(r))), [q, only]);

  const onImport = async () => {
    const ids = await importPatterns();
    if (ids.length === 1) navigate(patternHref('editor', ids[0]));
  };

  return (
    <Page>
      <PageHeader
        title="Library"
        description="Your patterns are saved in this browser on this device. Download one to keep a copy, or back up everything in Settings."
        actions={<>
          <Button icon="upload" onClick={onImport}>Import</Button>
          <Button variant="primary" icon="plus" onClick={() => setNewOpen(true)}>New pattern</Button>
        </>}
      />

      <div className="lib-search">
        <Icon name="search" />
        <Input type="search" placeholder="Search titles and notation…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search patterns" />
      </div>

      <Section title={<>My patterns <span className="ui-count">{mine.length}</span></>}>
        {!hydrated ? (
          <p className="muted">Loading…</p>
        ) : mine.length === 0 ? (
          <div className="lib-empty">
            <EmptyState
              title="No patterns of your own yet"
              actions={<><Button variant="primary" icon="plus" onClick={() => setNewOpen(true)}>Start a pattern</Button><Button icon="upload" onClick={onImport}>Import a .cro file</Button></>}
            >
              Start from a template, import a <code>.cro</code> or <code>.crochet.json</code> file, or open an example below and start typing.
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

      <div className="lib-filter" role="group" aria-label="Show">
        <button type="button" className="lib-chip" aria-pressed={only === 'all'} onClick={() => setOnly('all')}>All examples</button>
        <button type="button" className="lib-chip" aria-pressed={only === 'vintage'} onClick={() => setOnly('vintage')}>Vintage {vintageSpan} <span className="ui-count">{builtins.filter(isVintage).length}</span></button>
        <Link to="/vintage" className="lib-filter__link">Vintage patterns, with their original text <Icon name="chevron-right" size={14} /></Link>
      </div>

      <Section title={<>{only === 'vintage' ? 'Vintage patterns' : 'Example patterns'} <span className="ui-count">{builtinShown.length}</span></>}>
        {builtinShown.length === 0 ? <p className="muted">No match for “{q}”.</p> : (
          <ul className="lib-list">
            {builtinShown.map((r) => <Row key={r.id} r={r} />)}
          </ul>
        )}
      </Section>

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
        <span className="lib-row__glyph"><PatternGlyph text={r.text} pattern={r.graph} size={48} /></span>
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
              ? [{ label: <LabelWithNew label="Open in Pixel grid" isNew={PIXEL_IS_NEW} />, icon: 'pixel' as const, onSelect: () => navigate(`/pixel?saved=${encodeURIComponent(r.id)}`) }]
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

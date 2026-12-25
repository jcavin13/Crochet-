// Generated notation with copy / save / open-in actions (shared by the Shape and Gauge tabs).
import { WrittenText } from '@/app/WrittenText';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, toast } from '@/ui';
import { patternHref, useCompiled } from '@/app';
import { useLibrary } from '@/store';
import { toastWhenSaved } from '@/app/savedToast';
import { copyShareLink, savedDesign } from '@/features/designer/contract';
import type { GeneratorCall } from '@/app/frozen/key';
import type { FrozenEntry } from '@/app/frozen/manifest';
import { TermsSwitch, useDesignText, usePageTerms } from '@/app/pageTerms';
import { TermsNote } from '@/app/TermsNote';

/** Save `text` to My patterns once per distinct text; returns the record id. */
function useSaveOnce(text: string, source?: DesignSource) {
  const saved = useRef<{ text: string; id: string } | null>(null);
  return () => {
    if (saved.current?.text === text) return saved.current.id;
    const rec = useLibrary.getState().create({ text, origin: 'designer', design: savedDesign(source?.call, source?.entry) });
    saved.current = { text, id: rec.id };
    return rec.id;
  };
}

/** "Saved" only for the text that was saved: a new text (another shape, another gauge) is not saved yet. */
export const saveLabel = (saved: { text: string } | null, text: string) => (saved?.text === text ? 'Saved' : 'Save to my patterns');

/** The generator call that made the text (kept with the saved pattern), and the frozen preset it is. */
type DesignSource = { call?: GeneratorCall; entry?: FrozenEntry };

/** `text` as the designer writes it, in US terms; shown, copied and saved in the terms of the page. */
export function PatternOutput({ text: written, maxHeight, compact, source }: { text: string; maxHeight?: number; compact?: boolean; source?: DesignSource }) {
  const terms = usePageTerms('amigurumi'), text = useDesignText(written, terms);
  const navigate = useNavigate();
  const save = useSaveOnce(text, source);
  const [saved, setSaved] = useState<{ text: string; id: string } | null>(null);
  const compiled = useCompiled(text, 150);
  const problems = compiled.diagnostics.filter((d) => d.severity !== 'info');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Pattern copied');
    } catch {
      toast('Could not copy — select the text and copy it by hand.', { tone: 'error' });
    }
  };
  const open = (feature: string) => navigate(patternHref(feature, save()));
  return (
    <div className="ami-out">
      <div className="ami-out__bar">
        {compiled.pending ? <Badge tone="outline">Checking…</Badge>
          : problems.length === 0 ? <Badge tone="ok" dot>checks out</Badge>
          : <Badge tone="error" dot>{problems.length} problem{problems.length > 1 ? 's' : ''}</Badge>}
        <span className="spacer" />
        <TermsSwitch page="amigurumi" value={terms} />
        <Button size="sm" icon="copy" onClick={copy}>Copy</Button>
        <Button size="sm" variant="ghost" onClick={() => copyShareLink(text)} title="A link that carries this pattern itself">Share link</Button>
        <Button size="sm" variant="primary" icon="download" onClick={() => { const id = save(); void toastWhenSaved(id, 'Saved to My patterns').then((ok) => { if (ok) setSaved({ text, id }); }); }}>
          {saveLabel(saved, text)}
        </Button>
      </div>
      <TermsNote text={text} />
      <WrittenText className="ami-code" style={maxHeight ? { maxHeight } : undefined} ariaLabel="Generated pattern" text={text} />
      {problems.length > 0 && (
        <ul className="ami-problems">{problems.map((d, i) => <li key={i}>{d.message}</li>)}</ul>
      )}
      {!compact && (
        <div className="row ami-out__open">
          <span className="small muted">Open in</span>
          <Button size="sm" icon="edit" onClick={() => open('editor')}>Editor</Button>
          <Button size="sm" icon="cube" onClick={() => open('sim')}>3D view</Button>
          <Button size="sm" icon="counter" onClick={() => open('counter')}>Counter</Button>
        </div>
      )}
    </div>
  );
}

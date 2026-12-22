// A pattern shared as a link (#/shared?p=…, store/share.ts): the link carries the pattern text
// itself, so it opens exactly what was shared in any version of the app (seed contract, decision
// 65). Nothing is stored until the person saves it or opens it in another view.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, Page, PageHeader, buttonClass, toast } from '@/ui';
import { patternHref, useCompiled } from '@/app';
import { useLibrary } from '@/store/library';
import { toastWhenSaved } from '@/app/savedToast';
import { decodeShare } from '@/store/share';
import { extractTitle } from '@/store/text';
import './shared.css';
import { PatternAbout, splitHeader } from '@/app/PatternAbout';
import { summaryLine, textSummary } from '@/store/text';

/** The user's pattern with exactly this text, else a new one. Returns its id. */
export function saveShared(text: string): { id: string; existed: boolean } {
  const lib = useLibrary.getState();
  const existing = Object.values(lib.records).find((r) => r.text === text);
  if (existing) return { id: existing.id, existed: true };
  return { id: lib.create({ text, origin: 'user' }).id, existed: false };
}

type Loaded = { status: 'loading' } | { status: 'ok'; text: string } | { status: 'error'; message: string };

export default function SharedPage() {
  const [params] = useSearchParams();
  const p = params.get('p') ?? '';
  const navigate = useNavigate();
  const hydrated = useLibrary((s) => s.hydrated);
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    if (!p) { setLoaded({ status: 'error', message: 'This link has no pattern in it.' }); return; }
    setLoaded({ status: 'loading' });
    decodeShare(p).then((text) => { if (live) setLoaded({ status: 'ok', text }); }, (e: Error) => { if (live) setLoaded({ status: 'error', message: e.message }); });
    return () => { live = false; };
  }, [p]);
  const text = loaded.status === 'ok' ? loaded.text : '';
  const compiled = useCompiled(text, 0);
  const title = useMemo(() => extractTitle(text, 'Shared pattern'), [text]);
  const split = useMemo(() => splitHeader(text), [text]);
  const errors = compiled.diagnostics.filter((d) => d.severity === 'error').length;

  if (loaded.status === 'loading') return <div className="shell-loading" role="progressbar" aria-label="Opening the shared pattern"><span /></div>;
  if (loaded.status === 'error') {
    return (
      <EmptyState title="This link could not be opened" actions={<Link className={buttonClass('primary')} to="/">Go home</Link>}>
        {loaded.message}
      </EmptyState>
    );
  }
  const keep = (where?: string) => {
    if (!hydrated) { toast('Still reading your patterns — try again in a moment.'); return; }
    const { id, existed } = saveShared(text);
    if (where) navigate(patternHref(where, id), { replace: true });
    else void toastWhenSaved(id, existed ? 'Already in My patterns' : 'Saved to My patterns', { action: { label: 'Open', onClick: () => navigate(patternHref('editor', id)) } });
  };
  return (
    <Page>
      <PageHeader
        kicker="Shared pattern"
        title={title}
        description="This link carries the pattern itself: it opens exactly as it was shared, in any version of the app. Save it to keep it on this device."
      />
      <Card className="sh-card stack">
        <div className="row sh-meta">
          {compiled.pending ? <Badge tone="outline">Checking…</Badge>
            : errors ? <Badge tone="error" dot>{errors} error{errors > 1 ? 's' : ''}</Badge>
            : <Badge tone="ok" dot>checks out</Badge>}
          <span className="small muted">{summaryLine(textSummary(text))}</span>
        </div>
        <PatternAbout text={text} />
        <div className="row sh-actions">
          <Button variant="primary" icon="library" onClick={() => keep()}>Save to my patterns</Button>
          <Button icon="edit" onClick={() => keep('editor')}>Open in Editor</Button>
          <Button icon="chart" onClick={() => keep('chart')}>Chart</Button>
          <Button icon="counter" onClick={() => keep('counter')}>Counter</Button>
        </div>
        {/* the header lines behind a disclosure, the rounds first (issue A5); together they are the text */}
        {split.header && (
          <details className="sh-header">
            <summary className="small">Pattern details (the header lines as written)</summary>
            <pre className="sh-code" tabIndex={0} aria-label="The shared pattern's header lines">{split.header}</pre>
          </details>
        )}
        <pre className="sh-code" tabIndex={0} aria-label="The shared pattern">{split.body}</pre>
      </Card>
    </Page>
  );
}

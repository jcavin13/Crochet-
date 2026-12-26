// The search (find.ts): type, and below stand one's own patterns, the pages that make such a thing, and the ready patterns of that name.
// Enter opens the first.
import { useId, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BALL_STYLES } from '@/core/ball/styles';
import { Icon, Input, type IconName } from '@/ui';
import { isVintage } from './builtins';
import { find, findTitles, isNamed } from './find';
import { patternHref, useAllPatterns } from './hooks';
import './find.css';

interface Hit { key: string; to: string; icon: IconName; label: string; say: string }

export function Find({ label = 'Search for something to make, or a pattern', placeholder = 'Baby hat, granny square, ornament…' }: { label?: string; placeholder?: string }) {
  const [q, setQ] = useState(''), id = useId(), navigate = useNavigate(), { mine, builtins } = useAllPatterns(), asked = q.trim().length > 1;
  const groups = useMemo(() => {
    if (!asked) return [];
    const ready = [...BALL_STYLES.map((s) => ({ id: `ball ${s.id}`, title: s.design.title, to: `/balls?design=${s.id}`, say: 'Lace ball' })),
      ...builtins.map((r) => ({ id: r.id, title: r.title, to: patternHref('editor', r.id), say: isVintage(r) ? 'Vintage pattern' : 'Example' }))];
    const made = find(q), few = made.length > 0;
    // somebody who types the whole name of a ready pattern means that one
    const named = findTitles(q, ready, 1).some((r) => isNamed(q, r.title));
    const list = [
      { title: 'Yours', hits: findTitles(q, mine).map((r): Hit => ({ key: r.id, to: patternHref('editor', r.id), icon: 'library', label: r.title, say: 'My patterns' })) },
      { title: 'Make', hits: made.map((g): Hit => ({ key: g.to + g.label, to: g.to, icon: g.icon, label: g.label, say: g.say })) },
      { title: 'Ready patterns', hits: findTitles(q, ready, few ? 3 : 6).map((r): Hit => ({ key: r.id, to: r.to, icon: 'pattern', label: r.title, say: r.say })) },
    ].filter((g) => g.hits.length);
    return named && !made.some((g) => isNamed(q, g.label)) ? [...list.filter((g) => g.title === 'Ready patterns'), ...list.filter((g) => g.title !== 'Ready patterns')] : list;
  }, [asked, q, mine, builtins]);
  const first = groups[0]?.hits[0];
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && first) { e.preventDefault(); navigate(first.to); }
    if (e.key === 'Escape' && q) { e.preventDefault(); setQ(''); }
  };
  return (
    <div className="find" role="search">
      <div className="find-box">
        <Icon name="search" />
        <Input type="search" enterKeyHint="go" autoComplete="off" aria-label={label} aria-controls={id} placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} />
      </div>
      <div id={id} aria-live="polite">
        {asked && (groups.length > 0
          ? <div className="find-list">{groups.map((g) => (
              <section key={g.title} aria-label={g.title}>
                {groups.length > 1 && <h2 className="find-group">{g.title}</h2>}
                <ul>{g.hits.map((h) => <li key={h.key}><FindLink to={h.to} icon={h.icon} label={h.label}>{h.say}</FindLink></li>)}</ul>
              </section>
            ))}</div>
          : <div className="find-none">
              <p>Nothing by that name. Try another word, or one of these:</p>
              <div className="find-list"><ul>
                <li><FindLink to="/anything" icon="pen" label="Draw it">An outline becomes a stuffed shape</FindLink></li>
                <li><FindLink to="/paste" icon="paste" label="Paste in a pattern">One you have found somewhere else</FindLink></li>
              </ul></div>
            </div>)}
      </div>
    </div>
  );
}

function FindLink({ to, icon, label, children }: { to: string; icon: IconName; label: string; children: ReactNode }) {
  return <Link to={to} className="find-hit"><Icon name={icon} size={20} /><span><b>{label}</b><span className="find-say">{children}</span></span><Icon name="chevron-right" size={16} /></Link>;
}

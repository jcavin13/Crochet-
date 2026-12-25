// The search for things to make (find.ts): type, and the pages that make it stand below. Enter opens the first.
import { useId, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon, Input } from '@/ui';
import { find } from './find';
import './find.css';

export function Find({ label = 'Search for something to make', placeholder = 'Baby hat, granny square, ornament…' }: { label?: string; placeholder?: string }) {
  const [q, setQ] = useState(''), id = useId(), navigate = useNavigate(), found = find(q), asked = q.trim().length > 1;
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && found[0]) { e.preventDefault(); navigate(found[0].to); }
    if (e.key === 'Escape' && q) { e.preventDefault(); setQ(''); }
  };
  return (
    <div className="find" role="search">
      <div className="find-box">
        <Icon name="search" />
        <Input type="search" enterKeyHint="go" autoComplete="off" aria-label={label} aria-controls={id} placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} />
      </div>
      <div id={id} aria-live="polite">
        {asked && (found.length > 0
          ? <ul className="find-list">{found.map((g) => (
              <li key={g.to + g.label}><Link to={g.to} className="find-hit"><Icon name={g.icon} size={20} /><span><b>{g.label}</b><span className="find-say">{g.say}</span></span><Icon name="chevron-right" size={16} /></Link></li>
            ))}</ul>
          : <p className="find-none">Nothing by that name. Try another word, or look through the list below.</p>)}
      </div>
    </div>
  );
}

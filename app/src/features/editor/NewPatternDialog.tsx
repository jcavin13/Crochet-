// The one "New pattern": four ways to begin, whichever page it was opened from.
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { LabelWithNew } from '@/app/NewBadge';
import { PASTE_IS_NEW } from '@/app/newFeatures';
import { importPatterns } from '@/app/patternActions';
import { Button, Dialog, Icon, type IconName } from '@/ui';
import { templates } from '@/app/templates';
import { PatternGlyph } from '@/app/PatternGlyph';
import { useLibrary } from '@/store/library';
import { MOTIF_BLANKET_TEMPLATE } from './projectTemplate';
import './editor.css';

export function NewPatternDialog({ open, onClose, write }: { open: boolean; onClose: () => void; /** opens on "Write one" */ write?: boolean }) {
  return <Dialog open={open} onClose={onClose} title="New pattern" sheet>{open && <Ways onClose={onClose} write={write} />}</Dialog>;
}

function Ways({ onClose, write }: { onClose: () => void; write?: boolean }) {
  const navigate = useNavigate(), [writing, setWriting] = useState(!!write);
  const create = (text: string) => {
    const rec = useLibrary.getState().create({ text, origin: 'user' });
    onClose();
    navigate(`/editor/${encodeURIComponent(rec.id)}`);
  };
  const file = async () => { const ids = await importPatterns(); if (!ids.length) return; onClose(); navigate(ids.length === 1 ? `/editor/${encodeURIComponent(ids[0])}` : '/library'); };
  if (writing) return (
    <div className="tpl-list">
      <Button size="sm" variant="ghost" icon="chevron-left" className="tpl-back" onClick={() => setWriting(false)}>Other ways to begin</Button>
      <p className="tpl-or muted small">Write one: start from one of these and change it</p>
      {[...templates, MOTIF_BLANKET_TEMPLATE].map((t) => (
        <button key={t.id} type="button" className="tpl" onClick={() => create(t.text)}>
          <span className="tpl__glyph"><PatternGlyph text={t.text} size={56} /></span>
          <span className="tpl__text"><strong>{t.title}</strong><span className="muted small">{t.description}</span></span>
          <Icon name="chevron-right" />
        </button>
      ))}
    </div>
  );
  return (
    <div className="tpl-list">
      <Way icon="sparkle" name="Design one" say="Say what you want to make, in which size and yarn. The app writes the pattern." onClick={() => { onClose(); navigate('/design'); }} />
      <Way icon="paste" name={<LabelWithNew label="Paste one in" isNew={PASTE_IS_NEW} dot />} say="From a web page, a PDF or your notes. It is read the way it was written." onClick={() => { onClose(); navigate('/paste'); }} />
      <Way icon="edit" name="Write one" say="Round by round, checked as you type. Start empty or from a simple beginning." onClick={() => setWriting(true)} />
      <Way icon="upload" name="Open a file" say="A pattern you downloaded from this app (.cro or .crochet.json)." onClick={() => void file()} />
    </div>
  );
}
const Way = ({ icon, name, say, onClick }: { icon: IconName; name: ReactNode; say: string; onClick: () => void }) => (
  <button type="button" className="tpl" onClick={onClick}>
    <span className="tpl__glyph tpl__icon"><Icon name={icon} size={26} /></span>
    <span className="tpl__text"><strong>{name}</strong><span className="muted small">{say}</span></span>
    <Icon name="chevron-right" />
  </button>
);

import { useNavigate } from 'react-router-dom';
import { LabelWithNew } from '@/app/NewBadge';
import { PASTE_IS_NEW } from '@/app/newFeatures';
import { Dialog, Icon } from '@/ui';
import { templates } from '@/app/templates';
import { PatternGlyph } from '@/app/PatternGlyph';
import { useLibrary } from '@/store/library';
import { MOTIF_BLANKET_TEMPLATE } from './projectTemplate';
import './editor.css';

/** Choose a template; creates the pattern in My patterns and opens it in the Editor. */
export function NewPatternDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const create = (text: string) => {
    const rec = useLibrary.getState().create({ text, origin: 'user' });
    onClose();
    navigate(`/editor/${encodeURIComponent(rec.id)}`);
  };
  return (
    <Dialog open={open} onClose={onClose} title="New pattern" sheet>
      <div className="tpl-list">
        <button type="button" className="tpl tpl--paste" onClick={() => { onClose(); navigate('/paste'); }}>
          <span className="tpl__glyph tpl__icon"><Icon name="paste" size={26} /></span>
          <span className="tpl__text">
            <strong><LabelWithNew label="Paste in a pattern" isNew={PASTE_IS_NEW} /></strong>
            <span className="muted small">You have one from a web page, a PDF or your notes: it is read the way it was written.</span>
          </span>
          <Icon name="chevron-right" />
        </button>
        <p className="tpl-or muted small">Or start from one of these</p>
        {[...templates, MOTIF_BLANKET_TEMPLATE].map((t) => (
          <button key={t.id} type="button" className="tpl" onClick={() => create(t.text)}>
            <span className="tpl__glyph"><PatternGlyph text={t.text} size={56} /></span>
            <span className="tpl__text">
              <strong>{t.title}</strong>
              <span className="muted small">{t.description}</span>
            </span>
            <Icon name="chevron-right" />
          </button>
        ))}
      </div>
    </Dialog>
  );
}

// The round-lace designers' header, laid out like the motif designer's on a phone: the title with
// Save / Open in on one line; the kind (Doily · Snowflake · Mandala) and the quick starts (Presets,
// Surprise me) as compact controls on the next; the long explanation behind "How this works".
// So the first real control is on the first screen, under at most one row of tabs.
import type { ReactNode } from 'react';
import { Icon } from '@/ui';
import { LACE_KINDS, type LaceKind } from '@/app/nav';

export function KindPicker({ value, onChange }: { value: LaceKind; onChange: (k: LaceKind) => void }) {
  return (
    <label className="dz-kindpick">
      <span className="dz-kindpick__label">Designing a</span>
      <select className="ui-select" value={value} onChange={(e) => onChange(e.target.value as LaceKind)} aria-label="What to design">
        {LACE_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
      </select>
    </label>
  );
}

/** A compact quick-start button; `pressed` shows the mode it opens is the one showing. */
export function QuickButton({ icon, pressed, onClick, children, title }: { icon: 'sparkle' | 'grid' | 'edit'; pressed?: boolean; onClick: () => void; children: ReactNode; title?: string }) {
  return (
    <button type="button" className="dz-quick" aria-pressed={pressed} onClick={onClick} title={title}>
      <Icon name={icon} size={18} />
      <span>{children}</span>
    </button>
  );
}

export function DesignerHeader({ title, actions, kind, tools, how }: {
  title: ReactNode; actions: ReactNode;
  /** the kind picker (Doily · Snowflake · Mandala) */
  kind: ReactNode;
  /** quick starts: Presets, Surprise me */
  tools?: ReactNode;
  /** the explanation, shown on request */
  how: ReactNode;
}) {
  return (
    <header className="dz-head">
      <div className="dz-head__row">
        <h1 className="dz-head__title">{title}</h1>
        <div className="dz-head__actions">{actions}</div>
      </div>
      <div className="dz-head__tools">
        {kind}
        {tools}
      </div>
      <details className="dz-how">
        <summary>How this works</summary>
        <div className="dz-how__body">{how}</div>
      </details>
    </header>
  );
}

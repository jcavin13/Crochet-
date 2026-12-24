// The top of every designer page, the same everywhere, so that nobody has to look for a button twice:
//
//   Round lace: doily                    [Save to my patterns] [Open in…]
//   One line on what it does. How this works
//   (what to make, where one page makes several things)
//   [Start from a design] [Surprise me] [undo] [redo]
//   (what goes with "Surprise me": the number of the draw, what it keeps)
//
// The name is the one in the menu (nav.ts). The long explanation is behind "How this works".
import type { ReactNode, Ref } from 'react';
import { Button, Icon, IconButton, Menu, type IconName, type MenuItem } from '@/ui';
import { NewBadge } from './NewBadge';
import { navByKey } from './nav';
import './designerHeader.css';

/** The one name for the premade designs, on the button and above the cards. */
export const START_WORDS = 'Start from a design';
/** What the "New" mark says, at the end of every "How this works" that has one. */
export const NEW_WORDS = 'New: checked by the app, not yet tried in yarn by anybody we know of.';

export interface DesignerHeaderProps {
  /** which designer, by its key in nav.ts */
  page: string;
  /** what is being made, where one page makes several things: "doily" in "Round lace: doily" */
  kind?: string;
  /** one line on what it does (the one in the menu's list when left out) */
  line?: ReactNode;
  /** the explanation, shown on request */
  how: ReactNode;
  /** the choice of what to make: Doily · Snowflake · Mandala, or the shapes of the lace ornaments */
  picker?: ReactNode;
  /** opens the premade designs; left out where their cards stand right below the header */
  start?: { onClick: () => void; pressed?: boolean; label?: string; /** what it says on a phone */ short?: string };
  surprise?: { onClick: () => void; pressed?: boolean; busy?: boolean; title?: string };
  /** both buttons are always there; one that has nothing to do is grey */
  history?: { undo?: () => void; redo?: () => void };
  /** Save to my patterns and Open in… (SaveOpen) */
  actions?: ReactNode;
  /** below the buttons: what goes with "Surprise me" */
  children?: ReactNode;
  /** the row of buttons itself, for a page that wants to know whether it is in sight */
  toolsRef?: Ref<HTMLDivElement>;
}

export function DesignerHeader({ page, kind, line, how, picker, start, surprise, history, actions, children, toolsRef }: DesignerHeaderProps) {
  const nav = navByKey[page];
  return (
    <header className="dh">
      <div className="dh-row">
        <h1 className="dh-title" data-long={!!picker || (nav.label + (kind ?? '')).length > 17 || undefined}>{nav.label}{kind && <span className="dh-kind">: {kind}</span>}{nav.isNew && <>{' '}<NewBadge /></>}</h1>
        {actions && <div className="dh-actions">{actions}</div>}
      </div>
      <details className="dh-how">
        <summary><span className="dh-line">{line ?? nav.blurb}</span> <span className="dh-more">How this works</span></summary>
        <div className="dh-how__body">{how}{nav.isNew && <p>{NEW_WORDS}</p>}</div>
      </details>
      {picker}
      {(start || surprise || history) && (
        <div className="dh-tools" ref={toolsRef}>
          {start && <ToolButton icon="grid" short={start.short ?? 'Designs'} pressed={start.pressed} onClick={start.onClick}>{start.label ?? START_WORDS}</ToolButton>}
          {surprise && <ToolButton icon="sparkle" lucky pressed={surprise.pressed} busy={surprise.busy} title={surprise.title} onClick={surprise.onClick}>{surprise.busy ? 'Drawing one…' : 'Surprise me'}</ToolButton>}
          {history && (
            <div className="dh-undo" role="group" aria-label="Undo and redo">
              <IconButton icon="undo" label="Undo" disabled={!history.undo} onClick={history.undo} />
              <IconButton icon="redo" label="Redo" disabled={!history.redo} onClick={history.redo} />
            </div>
          )}
        </div>
      )}
      {children}
    </header>
  );
}

/** One of the buttons in the row; `short` is what it says on a phone, its full name stays for a screen reader. */
function ToolButton({ icon, short, pressed, busy, lucky, title, onClick, children }: { icon: IconName; short?: string; pressed?: boolean; busy?: boolean; lucky?: boolean; title?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={`dh-tool${lucky ? ' dh-tool--lucky' : ''}`} aria-pressed={pressed} aria-busy={busy || undefined} aria-label={short && typeof children === 'string' ? children : undefined} title={title} onClick={onClick}>
      <Icon name={icon} size={18} />
      {short ? <><span className="ui-wide-only">{children}</span><span className="ui-narrow-only">{short}</span></> : <span>{children}</span>}
    </button>
  );
}

/** Save and Open in…, with the same words on every designer ("Save" and "…" on a phone). */
export function SaveOpen({ onSave, items, disabled }: { onSave: () => void; items: MenuItem[]; disabled?: boolean }) {
  return (
    <>
      <Button variant="primary" icon="library" onClick={onSave} disabled={disabled} title="Save to my patterns" aria-label="Save to my patterns"><span className="ui-wide-only">Save to my patterns</span><span className="ui-narrow-only">Save</span></Button>
      <Menu label="Open in…" items={items} trigger={<Button icon="more" aria-label="Open in…" title="Open in…" disabled={disabled}><span className="ui-wide-only">Open in…</span></Button>} />
    </>
  );
}

// A design that the generator cannot make must not take the page down with it. The designer state
// is saved as soon as it changes, so a seed (or a layer list) that throws would otherwise put the
// page on the route error screen every time the user came back, with the controls that could fix
// it on the broken page. Each designer runs its generator through `guarded` and, on an error, keeps
// showing the last design that worked (or a safe default) plus a notice with ways out.
import type { ReactNode } from 'react';
import { Button } from '@/ui';

export type Guarded<T> = { value: T; error?: string };

/**
 * Run `run`; if it throws, return `fallback()` with the error message. If the fallback throws
 * too, that error goes up to the route error boundary (which offers "Reset this designer").
 */
export function guarded<T>(run: () => T, fallback: () => T): Guarded<T> {
  try {
    return { value: run() };
  } catch (e) {
    console.error('[designer] the generator failed', e);
    return { value: fallback(), error: e instanceof Error && e.message ? e.message : String(e) };
  }
}

/** The notice shown inside a designer when the current settings could not be made. */
export function DesignError({ message, says, onNewSeed, onUndo, onStartOver, children }: {
  message: string;
  /** what is shown in its place, where the page is laid out otherwise */
  says?: string;
  onNewSeed?: () => void;
  onUndo?: () => void;
  onStartOver?: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="dz-error" role="alert">
      <p className="dz-error__title"><strong>This design could not be made. Try another variation.</strong></p>
      <p className="small">{says ?? 'The preview below is the last design that worked; the settings above are kept so you can change them.'}</p>
      <p className="small muted dz-error__msg">{message}</p>
      <div className="dz-error__actions">
        {onNewSeed && <Button size="sm" variant="primary" onClick={onNewSeed}>Another variation</Button>}
        {onUndo && <Button size="sm" onClick={onUndo}>Undo the last change</Button>}
        {onStartOver && <Button size="sm" onClick={onStartOver}>Start over</Button>}
        {children}
      </div>
    </div>
  );
}

/** Puts a sheet on the page alone, prints it, and takes it away again. `mark`: the class the body has meanwhile; the page's own print styles go by it. */
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export function Paper({ mark, children, onDone }: { mark: string; children: ReactNode; onDone: () => void }) {
  useEffect(() => {
    document.body.classList.add(mark);
    const done = () => onDone(); window.addEventListener('afterprint', done);
    // (the picture is there with the next frame)
    const t = setTimeout(() => window.print(), 60);
    return () => { clearTimeout(t); window.removeEventListener('afterprint', done); document.body.classList.remove(mark); };
  }, [onDone, mark]);
  return createPortal(children, document.body);
}

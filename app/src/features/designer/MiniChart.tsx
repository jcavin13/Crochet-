/**
 * The small picture in the bar at the bottom of a designer on a phone, so that a change shows without leaving the choices.
 * Drawn when the page is idle, and only where the bar is shown (up to 899 px).
 */
import { useEffect, useState, type ReactNode } from 'react';
import { chartImage } from '@/features/gallery/vintage/shared';

const NARROW = '(max-width: 899px)';
export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(NARROW).matches);
  useEffect(() => { const m = window.matchMedia?.(NARROW); if (!m) return; const on = () => setNarrow(m.matches); on(); m.addEventListener('change', on); return () => m.removeEventListener('change', on); }, []);
  return narrow;
}

/** The symbol chart of a pattern, very small. The one before stays until the next is drawn. */
export function MiniChart({ text }: { text: string }) {
  const narrow = useNarrow(), [src, setSrc] = useState<string>();
  useEffect(() => {
    if (!narrow) return;
    const t = setTimeout(() => { try { setSrc(chartImage(text)); } catch { setSrc(undefined); } }, 350);
    return () => clearTimeout(t);
  }, [text, narrow]);
  return narrow ? <MiniPic paper>{src && <img src={src} alt="" />}</MiniPic> : null;
}

/** The place of the picture, for a page that has a drawing of its own. */
export const MiniPic = ({ children, paper }: { children?: ReactNode; paper?: boolean }) => <span className="dz-minipic" data-paper={paper || undefined} aria-hidden="true">{children}</span>;

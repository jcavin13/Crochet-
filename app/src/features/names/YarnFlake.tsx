/** A snowflake in yarn (yarn2d.ts) on a canvas as sharp as the screen, or as the paper. */
import { useEffect, useRef, useState } from 'react';
import { paint, type Look, type YarnPicture } from './yarn2d';

/** Dots across a printed snowflake: about 300 to the inch at 10 cm. */
export const PRINT_DOTS = 1200;

export function YarnFlake({ picture, look, lit, label, dots, className }: { picture: YarnPicture; look: Look; lit?: number; label: string; /** so many, whatever the screen has */ dots?: number; className?: string }) {
  const at = useRef<HTMLCanvasElement>(null), [side, setSide] = useState(dots ?? 0);
  useEffect(() => {
    const el = at.current; if (!el || dots) return undefined;
    const size = () => setSide(Math.max(1, Math.round(Math.min(el.clientWidth, el.clientHeight || el.clientWidth) * Math.min(3, window.devicePixelRatio || 1))));
    size(); if (typeof ResizeObserver === 'undefined') return undefined;
    const o = new ResizeObserver(size); o.observe(el); return () => o.disconnect();
  }, [dots]);
  useEffect(() => {
    const el = at.current, c = el?.getContext('2d'); if (!el || !c || !side) return;
    el.width = el.height = side; c.clearRect(0, 0, side, side); paint(c, picture, look, 0, 0, side, lit);
  }, [picture, look, lit, side]);
  return <canvas ref={at} className={`nm-flake ${className ?? ''}`} role="img" aria-label={label} />;
}

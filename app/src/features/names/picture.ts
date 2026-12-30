/** The pictures one can keep: a snowflake with its name, or the whole family sheet, as PNG. The name stands in the picture, never in the name of the file. */
import { downloadBlob } from './file';
import type { Member } from './useNames';
import { LOOKS, paint, type YarnPicture } from './yarn2d';

/** What the files are called, whoever they are for. */
export const FILES = { one: 'name-snowflake.png', family: 'family-snowflakes.png' } as const;
const FONT = 'Georgia, "Times New Roman", serif';
const save = (c: HTMLCanvasElement, name: string) => new Promise<void>((done, fail) => c.toBlob((b) => { if (!b) { fail(new Error('no picture')); return; } downloadBlob(b, name); done(); }, 'image/png'));
const canvas = (w: number, h: number) => { const el = document.createElement('canvas'); el.width = w; el.height = h; const c = el.getContext('2d')!; c.fillStyle = LOOKS.night.ground; c.fillRect(0, 0, w, h); c.fillStyle = '#ffffff'; c.textAlign = 'center'; return { el, c }; };
/** Writes a line, smaller where it would not fit. */
const label = (c: CanvasRenderingContext2D, words: string, x: number, y: number, size: number, most: number) => { c.font = `${size}px ${FONT}`; const w = c.measureText(words).width; if (w > most) c.font = `${Math.floor((size * most) / w)}px ${FONT}`; c.fillText(words, x, y); };

export function savePicture(p: YarnPicture, name: string): Promise<void> {
  const S = 1400, { el, c } = canvas(S, S + 160);
  paint(c, p, LOOKS.night, 40, 20, S - 80); label(c, name, S / 2, S + 90, 84, S - 120);
  return save(el, FILES.one);
}
export function saveFamily(members: readonly Member[], heading: string): Promise<void> {
  const all = members.filter((m) => m.made?.picture), n = all.length, cols = n <= 2 ? n : n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const S = Math.min(700, Math.floor(2800 / cols)), L = Math.round(S * 0.16), top = heading ? Math.round(S * 0.28) : 24, { el, c } = canvas(cols * S, top + Math.ceil(n / cols) * (S + L) + 24);
  if (heading) label(c, heading, (cols * S) / 2, top * 0.66, S * 0.11, cols * S - 80);
  all.forEach((m, i) => { const left = n - Math.floor(i / cols) * cols < cols ? ((cols - (n % cols)) * S) / 2 : 0, x = left + (i % cols) * S, y = top + Math.floor(i / cols) * (S + L); paint(c, m.made!.picture!, LOOKS.night, x + 12, y, S - 24); label(c, m.name, x + S / 2, y + S + L * 0.45, S * 0.07, S - 30); });
  return save(el, FILES.family);
}

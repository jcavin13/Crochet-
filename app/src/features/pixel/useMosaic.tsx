/**
 * Painting an overlay mosaic picture: only what can be crocheted lands on the grid, and the line over
 * the drawing says why a square stays, or how many squares had to change. The rules are in `mosaicEdit.ts`.
 */
import { useRef, useState, type ReactNode } from 'react';
import type { ParamSet } from '@/core/params';
import type { PixelGrid, RectGrid } from '@/core/pixel';
import { asMosaic, mosaicHelp, otherColour, paintMosaic, type MosaicPaint } from './mosaicEdit';
import { PartOutline } from './PartOutline';
import type { RectSymmetry } from './state';

interface Stroke {
  /** squares it could not take yet: the next ones may make room for them */
  waiting: [number, number][];
  why?: MosaicPaint['why'];
  /** the one square touched so far, when it already showed the brush colour */
  tapped?: [number, number];
  changed: boolean;
}

export interface MosaicBrush {
  key: string;
  erase: boolean;
  sym: RectSymmetry;
}

export function useMosaic({ grid, params, trueAspect }: { grid: PixelGrid; params: ParamSet; trueAspect: boolean }) {
  // a note belongs to the picture it was made for, so the next change takes it away
  const [note, setNote] = useState<{ on: PixelGrid; text: string; at?: [number, number] } | null>(null);
  const stroke = useRef<Stroke | null>(null);
  const mosaic = asMosaic(grid);
  const shown = mosaic && note?.on === grid && note.text ? note : null;

  return {
    /** Squares under the brush, as they come in. */
    paint(g: RectGrid, cells: [number, number][], isStart: boolean, brush: MosaicBrush): RectGrid {
      if (isStart || !stroke.current) {
        stroke.current = { waiting: [], changed: false };
        setNote(null);
        const [r, c] = cells[0];
        const v = g.cells[r]?.[c];
        if (!brush.erase && cells.length === 1 && v?.kind === 'color' && v.key === brush.key) {
          stroke.current.tapped = [r, c];
          return g;
        }
      }
      const s = stroke.current;
      s.tapped = undefined;
      const done = paintMosaic(g, [...s.waiting, ...cells], brush.key, brush.sym, brush.erase);
      s.waiting = done.refused;
      s.why = done.why;
      s.changed ||= done.grid !== g;
      return done.grid;
    },
    /** The brush is lifted: a single tap on a square of the brush colour turns it to the other colour. */
    end(g: RectGrid, brush: MosaicBrush): RectGrid {
      const s = stroke.current;
      stroke.current = null;
      if (!s) return g;
      let { why, waiting } = s;
      let next = g;
      if (s.tapped) {
        const done = paintMosaic(g, [s.tapped], otherColour(g, brush.key), brush.sym);
        next = done.grid;
        why = done.why;
        waiting = done.refused;
      }
      if (why) {
        const many = waiting.length > 1 && (s.changed || next !== g);
        setNote({ on: next, at: why.at, text: many ? `${waiting.length} squares stayed as they were. ${why.text}` : why.text });
      }
      return next;
    },
    cancel() {
      stroke.current = null;
    },
    /** Say how a picture had to differ that something else than the brush made. */
    say(on: PixelGrid, text: string) {
      setNote(text ? { on, text } : null);
    },
    /** What it had to say of the last change, for a place where the line itself is not in sight. */
    note: shown?.text,
    overlay: shown?.at && (
      <PartOutline grid={grid} params={params} trueAspect={trueAspect} regions={[{ pos: { shape: 'rect', row: shown.at[0], col: shown.at[1] }, w: 1, h: 1 }]} />
    ),
    line: mosaic && (
      <p className={`px-mosaic-line small${shown ? ' px-mosaic-line--note' : ''}`} aria-live="polite">{shown?.text ?? mosaicHelp(mosaic)}</p>
    ) as ReactNode,
  };
}

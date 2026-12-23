/** Flat / Round at the top of the pixel editor, with the way back to a picture a switch replaced. */
import type { ReactNode } from 'react';
import type { ParamSet } from '@/core/params';
import { gridTechnique, type GridShape, type PixelGrid, type PixelTechnique } from '@/core/pixel';
import { Button, SegmentedControl, toast } from '@/ui';
import { dropEarlierPicture, earlierPicture, restoreEarlierPicture, switchShape } from './shapeSwitch';
import type { PixelEditorState } from './state';

/** Techniques of each shape; the shape itself is chosen with the Flat / Round switch. */
export const TECHNIQUES_BY_SHAPE: Record<GridShape, { id: PixelTechnique; label: string }[]> = {
  rect: [
    { id: 'rect-tapestry', label: 'Tapestry (colourwork)' },
    { id: 'rect-c2c', label: 'Corner-to-corner tiles' },
    { id: 'rect-mosaic', label: 'Mosaic (two colours, row by row)' },
    { id: 'rect-filet', label: 'Filet lace (blocks & spaces)' },
    { id: 'rect-relief', label: 'Relief (stitch texture)' },
  ],
  round: [
    { id: 'round-tapestry', label: 'Tapestry (colourwork)' },
    { id: 'round-filet', label: 'Filet lace (blocks & spaces)' },
    { id: 'round-relief', label: 'Relief (stitch texture)' },
  ],
};

export function ShapeSwitch({ state, params, commitGrid, patchState, children }: {
  state: PixelEditorState;
  params: ParamSet;
  commitGrid: (grid: PixelGrid, patch?: Partial<PixelEditorState>) => void;
  patchState: (patch: Partial<PixelEditorState>) => void;
  /** At the end of the row: undo and redo, which also step back over a switch. */
  children?: ReactNode;
}) {
  const { shape } = state.grid;
  const technique = TECHNIQUES_BY_SHAPE[shape].find((t) => t.id === gridTechnique(state.grid));
  const earlier = earlierPicture(state);
  const word = shape === 'rect' ? 'flat' : 'round';
  const other = shape === 'rect' ? 'round' : 'flat';

  const change = (next: GridShape) => {
    if (next === shape) return;
    const { grid, shapePair, earlierPictures, note } = switchShape(state, next, params);
    commitGrid(grid, { shapePair, earlierPictures });
    // the note over the drawing says it when an earlier picture was replaced
    if (note && !earlierPicture({ ...state, grid, shapePair, earlierPictures })) toast(`${note} Your ${word} picture is kept: switch back any time.`, { ms: 5000 });
  };

  return (
    <>
      <div className="px-shape">
        <SegmentedControl<GridShape>
          label="Shape of the piece"
          className="px-shape__seg"
          value={shape}
          onChange={change}
          options={[
            { value: 'rect', label: <><ShapeGlyph shape="rect" /> Flat</>, title: 'Worked in rows' },
            { value: 'round', label: <><ShapeGlyph shape="round" /> Round</>, title: 'Worked in rounds from the centre' },
          ]}
        />
        <span className="px-shape__tech small muted">{technique?.label}</span>
        {children}
      </div>
      {earlier && (
        <div className="px-earlier" role="status">
          <span>This {word} picture was made from the {other} one you changed. Your earlier {word} picture is kept.</span>
          <div className="px-actions-row">
            <Button
              size="sm"
              onClick={() => {
                const back = restoreEarlierPicture(state);
                if (back) commitGrid(back.grid, { shapePair: back.shapePair, earlierPictures: back.earlierPictures });
              }}
            >
              Bring earlier back
            </Button>
            <Button size="sm" variant="ghost" onClick={() => patchState({ earlierPictures: dropEarlierPicture(state) })}>
              Keep this one
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

function ShapeGlyph({ shape }: { shape: GridShape }) {
  return (
    <svg className="px-shape__glyph" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
      {shape === 'rect'
        ? <path d="M2.5 2.5h13v13h-13zM2.5 9h13M9 2.5v13" />
        : <><circle cx="9" cy="9" r="7" /><circle cx="9" cy="9" r="3" /><path d="M9 2v4M9 12v4M2 9h4M12 9h4" /></>}
    </svg>
  );
}

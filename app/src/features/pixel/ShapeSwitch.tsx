/** Flat or round, over the picture, with the way back to a picture that a switch replaced; and the ways of making each. */
import { KindRow, type Kind } from '@/app/DesignerShell';
import type { ParamSet } from '@/core/params';
import type { GridShape, PixelTechnique } from '@/core/pixel';
import { Button, toast } from '@/ui';
import { dropEarlierPicture, earlierPicture, restoreEarlierPicture, switchShape } from './shapeSwitch';
import type { PixelEditorState } from './state';
import type { Commit } from './useEditing';

/** Techniques of each shape; the shape itself is chosen with Flat / Round. */
export const TECHNIQUES_BY_SHAPE: Record<GridShape, { id: PixelTechnique; label: string; /** what one gets */ say: string }[]> = {
  rect: [
    { id: 'rect-tapestry', label: 'Tapestry (colourwork)', say: 'A picture in colours, stitch by stitch' },
    { id: 'rect-c2c', label: 'Corner-to-corner tiles', say: 'Small tiles in slanting rows, for blankets' },
    { id: 'rect-mosaic', label: 'Mosaic (two colours, row by row)', say: 'One yarn at a time, with long stitches' },
    { id: 'rect-filet', label: 'Filet lace (blocks & spaces)', say: 'Filled and open squares in one yarn' },
    { id: 'rect-relief', label: 'Relief (stitch texture)', say: 'Raised stitches in one yarn' },
  ],
  round: [
    { id: 'round-tapestry', label: 'Tapestry (colourwork)', say: 'A picture in colours, stitch by stitch' },
    { id: 'round-filet', label: 'Filet lace (blocks & spaces)', say: 'Filled and open squares in one yarn' },
    { id: 'round-relief', label: 'Relief (stitch texture)', say: 'Raised stitches in one yarn' },
  ],
};
/** "Tapestry", without what stands in brackets. */
export const shortName = (label: string) => label.replace(/ \(.*$/, '');

const pic = (inside: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><rect width="36" height="36" fill="#e9dfcc"/>${inside}</svg>`)}`;
const SQUARES = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'].flatMap((row, y) => [...row].map((c, x) => (c === '#' ? `<rect x="${5 + x * 3.72}" y="${7 + y * 3.72}" width="3.4" height="3.4" fill="#c97b5a"/>` : ''))).join('');
const RINGS = [13.5, 9.5, 5.5].map((r, i) => `<circle cx="18" cy="18" r="${r}" fill="none" stroke="${i % 2 ? '#c97b5a' : '#588157'}" stroke-width="3.4" stroke-dasharray="${((2 * Math.PI * r) / 12 - 0.5).toFixed(2)} 0.5"/>`).join('') + '<circle cx="18" cy="18" r="3" fill="#588157"/>';
const SHAPES: readonly Kind[] = [{ key: 'rect', label: 'Flat', pic: pic(SQUARES) }, { key: 'round', label: 'Round', pic: pic(RINGS) }];

export function ShapeRow({ state, params, commit }: { state: PixelEditorState; params: ParamSet; commit: Commit }) {
  const { shape } = state.grid;
  const change = (next: GridShape) => {
    if (next === shape) return;
    const { grid, shapePair, earlierPictures, note } = switchShape(state, next, params);
    commit(grid, { shapePair, earlierPictures });
    // the note under the picture says it when an earlier picture was replaced
    if (note && !earlierPicture({ ...state, grid, shapePair, earlierPictures })) toast(`${note} Your ${shape === 'rect' ? 'flat' : 'round'} picture is kept: switch back any time.`, { ms: 5000 });
  };
  return <KindRow label="Shape of the piece" items={SHAPES} now={shape} onPick={(k) => change(k as GridShape)} />;
}

/** A switch made a new picture in the place of one of the person's own: that one is offered back. */
export function EarlierNote({ state, commit, patch }: { state: PixelEditorState; commit: Commit; patch: (p: Partial<PixelEditorState>) => void }) {
  if (!earlierPicture(state)) return null;
  const [word, other] = state.grid.shape === 'rect' ? ['flat', 'round'] : ['round', 'flat'];
  return (
    <div className="px-earlier" role="status">
      <p>This {word} picture was made from the {other} one you changed. Your earlier {word} picture is kept.</p>
      <div className="px-row">
        <Button size="sm" onClick={() => { const back = restoreEarlierPicture(state); if (back) commit(back.grid, { shapePair: back.shapePair, earlierPictures: back.earlierPictures }); }}>Bring earlier back</Button>
        <Button size="sm" variant="ghost" onClick={() => patch({ earlierPictures: dropEarlierPicture(state) })}>Keep this one</Button>
      </div>
    </div>
  );
}

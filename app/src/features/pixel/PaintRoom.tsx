/**
 * The painting room: the whole screen for the grid, with its tools, colours, Undo and Redo around it. Done, Escape and the phone's
 * back button leave it. Nothing is kept here: every stroke is on the page's picture at once, and Undo goes on across the door.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { ParamSet } from '@/core/params';
import type { PixelGrid } from '@/core/pixel';
import { Badge, Button, IconButton, SegmentedControl, Select, Toaster, useBackToClose } from '@/ui';
import { GridCanvas } from './GridCanvas';
import { asMosaic } from './mosaicEdit';
import { BrushRow, PaletteEditor } from './Palette';
import { PartIcon, type PartIconName } from './PartIcon';
import { YarnPicture, type YarnLayout } from './preview/YarnPreview';
import type { CanvasTool } from './SelectTool';
import { availableRoundFolds, clampRoundSymOrder, startNewDesign, type PaintTool, type PixelEditorState, type RectSymmetry, type RoundSymmetry } from './state';
import type { useEditing } from './useEditing';

/** The tools stand beside the grid; upright, they stand under it, the brush nearest to the thumb. */
export const ROOM_WIDE = '(orientation: landscape) and (min-width: 560px)';

const TOOLS: { value: PaintTool; label: string; title: string }[] = [
  { value: 'paint', label: 'Paint', title: 'Paint' },
  { value: 'erase', label: 'Erase', title: 'Erase' },
  { value: 'fill', label: 'Fill', title: 'Fill an area' },
  { value: 'select', label: 'Select', title: 'Select a part, to move, copy or flip it' },
  { value: 'stamp', label: 'Stamps', title: 'Stamps and borders' },
  { value: 'pan', label: 'Move', title: 'Move the picture about when it is close' },
];

/** "Symmetry on: 4-way mirror", or null while it is off. */
export function activeSymmetryLabel(state: PixelEditorState): string | null {
  if (state.grid.shape === 'rect') return { none: null, 'mirror-x': 'Symmetry on: Left / Right', 'mirror-y': 'Symmetry on: Top / Bottom', 'mirror-xy': 'Symmetry on: 4-way mirror' }[state.rectSymmetry];
  return { none: null, mirror: 'Symmetry on: Mirror', rot: `Symmetry on: ${state.roundSymOrder} repeats`, 'rot-mirror': `Symmetry on: ${state.roundSymOrder} repeats & mirror` }[state.roundSymmetry];
}

const MOUSE = (a: string, b: string) => <><span className="px-by-touch">{a}</span><span className="px-by-mouse">{b}</span></>;
/** What can be done now, in one line over the drawing. */
function sayOf(grid: PixelGrid, tool: PaintTool): ReactNode {
  if (tool === 'select' || tool === 'stamp') return null; // their own buttons say it
  if (tool === 'pan') return 'Bring the picture closer, then drag it about.';
  if (tool === 'fill') return 'Tap an area: all of it that hangs together takes the colour.'.replace('the colour', grid.mode === 'stitch' ? 'the stitch' : grid.mode === 'filet' ? 'the filling' : 'the colour');
  if (grid.mode === 'filet') return 'Paint fills squares, Erase opens them.';
  const what = tool === 'erase' ? 'Drag to rub out.' : 'Tap or drag to paint.';
  return MOUSE(`${what} Two fingers: closer.`, `${what} The wheel brings the picture closer.`);
}

export interface RoomYarn { layout?: YarnLayout; /** beside the grid, on a wide screen */ beside: boolean; setBeside: (on: boolean) => void; /** in the place of the grid, on a small one */ instead: boolean; setInstead: (on: boolean) => void }

export function PaintRoom({ state, params, wide, editing, tool, yarn, title, onDone }: {
  state: PixelEditorState; params: ParamSet; wide: boolean; editing: ReturnType<typeof useEditing>; /** Select or Stamps, when one of them is in hand */ tool?: CanvasTool; yarn: RoomYarn; title: string; onDone: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null), [panel, setPanel] = useState<'colours' | 'symmetry' | null>(null);
  const { grid } = state, { patch, commit, undo, redo, can, mosaic } = editing, order = grid.shape === 'round' ? clampRoundSymOrder(grid, state.roundSymOrder) : state.roundSymOrder;
  const symmetry = activeSymmetryLabel({ ...state, roundSymOrder: order });

  const last = useRef({ onDone, tool, panel }); last.current = { onDone, tool, panel };
  useBackToClose(true, onDone);
  useLayoutEffect(() => {
    const d = box.current;
    if (!d) return;
    if (!d.open) d.showModal?.();
    d.focus();
    return () => d.close(); // (the button that opened the room has the focus again)
  }, []);
  useEffect(() => {
    // Escape lets go of a chosen part first, then closes what is open, then leaves
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      const now = last.current;
      if (now.tool?.onEscape?.()) return;
      if (now.panel) setPanel(null); else now.onDone();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const steps = <div className="px-room__steps" role="group" aria-label="Undo and redo"><IconButton icon="undo" label="Undo" disabled={!can.undo} onClick={undo} /><IconButton icon="redo" label="Redo" disabled={!can.redo} onClick={redo} /></div>;
  const over = !wide && yarn.instead;
  /** Taking up a tool or a colour brings the squares back, if the yarn is in their place. */
  const take = (p: Partial<PixelEditorState>) => { if (over) yarn.setInstead(false); patch(p); };
  return (
    <dialog ref={box} className="px-room" data-wide={wide || undefined} tabIndex={-1} aria-label={`Paint: ${title}`} onCancel={(e) => { e.preventDefault(); onDone(); }} onClose={onDone}>
      <div className="px-room__top">
        {wide && steps}
        <Button variant="ghost" title="Start a new blank design" onClick={() => commit(startNewDesign(grid), { sourceKind: 'custom' })}>Clear</Button>
        <span className="px-room__space" />
        {!wide && <Button icon={over ? 'grid' : 'hook'} aria-pressed={over} onClick={() => yarn.setInstead(!over)}>{over ? 'Squares' : 'In yarn'}</Button>}
        <Button variant="primary" icon="check" onClick={onDone}>Done</Button>
      </div>
      <GridCanvas
        grid={tool?.preview ?? grid}
        params={params}
        trueAspect={state.trueAspect}
        tool={state.tool}
        rectSymmetry={state.rectSymmetry}
        roundSymmetry={state.roundSymmetry}
        roundSymOrder={order}
        onCellsAction={editing.paint}
        onStrokeEnd={editing.endStroke}
        onStrokeCancel={editing.cancelStroke}
        onPoint={tool?.onPoint}
        overlay={tool?.overlay ?? mosaic.overlay}
        say={over ? 'This is how it looks in yarn.' : mosaic.line ?? sayOf(grid, state.tool)}
        near={mosaic.line || over ? undefined : MOUSE('Two fingers, or Move, move it about.', 'Choose Move to drag the picture about, or hold Alt while you drag.')}
        instead={over && yarn.layout ? <YarnPicture layout={yarn.layout} params={params} title={title} /> : undefined}
        before={!wide && steps}
        after={!wide && <button type="button" className="px-room__sym" aria-expanded={panel === 'symmetry'} aria-label={symmetry ?? 'Symmetry: off'} data-on={!!symmetry || undefined} onClick={() => setPanel(panel === 'symmetry' ? null : 'symmetry')}>
          <PartIcon name="symmetry" /><span>{symmetry ? symmetry.replace('Symmetry on: ', '').replace(' mirror', '').replace(' &', ' +') : 'Symmetry'}</span></button>}
      />
      <div className="px-room__side">
        {(wide || panel === 'symmetry') && <div className="px-room__part px-room__part--sym"><Symmetry state={state} patch={patch} order={order} />{symmetry && <Badge tone="accent">{symmetry}</Badge>}</div>}
        {panel === 'colours' && grid.mode === 'color' && <div className="px-room__part px-room__part--edit"><PaletteEditor state={state} commit={commit} /></div>}
        {tool && <div className="px-room__part px-room__part--tool">{tool.panel}</div>}
        <BrushRow state={state} patch={take} editing={panel === 'colours'} onEdit={() => setPanel(panel === 'colours' ? null : 'colours')} />
        <SegmentedControl<PaintTool> label="Canvas tool" className="px-tools" value={state.tool} onChange={(t) => { take({ tool: t }); if (!wide) setPanel(null); }}
          options={TOOLS.map((t) => ({ value: t.value, title: t.title, label: <><PartIcon name={t.value as PartIconName} /><span>{t.label}</span></> }))} />
        {wide && (
          <div className="px-room__part px-room__part--yarn">
            <Button size="sm" variant="ghost" icon="hook" aria-expanded={yarn.beside} onClick={() => yarn.setBeside(!yarn.beside)}>{yarn.beside ? 'Hide yarn view' : 'Show in yarn'}</Button>
            {yarn.beside && yarn.layout && <div className="px-room__yarn"><YarnPicture layout={yarn.layout} params={params} title={title} /></div>}
          </div>
        )}
      </div>
      {/* the app's own messages lie under a dialog: "could not be stored" has to be seen while painting */}
      <Toaster />
    </dialog>
  );
}

/** What is painted on one side comes on the others too; on a round grid only with repeats that fit every round. */
function Symmetry({ state, patch, order }: { state: PixelEditorState; patch: (p: Partial<PixelEditorState>) => void; order: number }) {
  const { grid } = state, folds = grid.shape === 'round' ? availableRoundFolds(grid) : [];
  return (
    <div className="px-row">
      <span className="ds-small">Symmetry:</span>
      {grid.shape === 'rect'
        ? <SegmentedControl<RectSymmetry> label="Mirror symmetry" value={state.rectSymmetry} onChange={(rectSymmetry) => patch({ rectSymmetry })}
            options={[{ value: 'none', label: 'Off' }, { value: 'mirror-x', label: 'Left / Right' }, { value: 'mirror-y', label: 'Top / Bottom' }, { value: 'mirror-xy', label: '4-way' }]} />
        : <SegmentedControl<RoundSymmetry> label="Round symmetry" value={state.roundSymmetry} onChange={(roundSymmetry) => patch({ roundSymmetry, roundSymOrder: order })}
            options={[{ value: 'none', label: 'Off' }, { value: 'mirror', label: 'Mirror' }, { value: 'rot', label: 'Repeat' }, { value: 'rot-mirror', label: 'Repeat & mirror' }]} />}
      {(state.roundSymmetry === 'rot' || state.roundSymmetry === 'rot-mirror') && folds.length > 0 && (
        <Select aria-label="Matching repeats around" value={order} onChange={(e) => patch({ roundSymOrder: Number(e.target.value) })}>{folds.map((n) => <option key={n} value={n}>{n} repeats</option>)}</Select>
      )}
    </div>
  );
}

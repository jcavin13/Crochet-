/** "Change it": everything about the picture that is not painting, as groups that show their answer. */
import { useRef, useState, type ChangeEvent } from 'react';
import { Fold, Folds } from '@/app/DesignerShell';
import { paramsFile, type ParamSet } from '@/core/params';
import { effectiveYarnHandling, gridTechnique, type BaseStitch, type LeanRemedy, type PixelTechnique, type RectGrid, type YarnHandling } from '@/core/pixel';
import { SeedNote } from '@/features/designer/contract';
import { useCopy } from '@/store';
import type { PatternRecord } from '@/store/types';
import { Button, Input, Select, Slider, Toggle, toast } from '@/ui';
import { imageOnGrid, type ImageWishes } from './imageImport';
import { asMosaic, changedOnly } from './mosaicEdit';
import { ColourSet, PaletteEditor } from './Palette';
import { shortName, TECHNIQUES_BY_SHAPE } from './ShapeSwitch';
import { replanForParams, resolveParams, restoreSavedPixelState, switchTechniqueWithNotice, updateGridOptions, updateGridTitle, type PixelEditorState } from './state';
import type { Commit } from './useEditing';

export function Settings({ state, params, size, saved, commit, replace, patch, afresh }: {
  state: PixelEditorState; params: ParamSet; /** "≈ 11.7 × 11.1 cm" */ size: string; /** saved pictures that can be opened here again */ saved: readonly PatternRecord[];
  commit: Commit; replace: (s: PixelEditorState) => void; patch: (p: Partial<PixelEditorState>) => void; /** another picture: the rows that were ticked off are not its own */ afresh: () => void;
}) {
  const { grid } = state, mosaic = asMosaic(grid), tech = gridTechnique(grid), ways = TECHNIQUES_BY_SHAPE[grid.shape];
  const toWay = (next: PixelTechnique) => {
    if (next === tech) return;
    const { grid: converted, note } = switchTechniqueWithNotice(grid, next, params);
    commit(converted, undefined, { note });
    afresh();
    if (note) toast(next === 'rect-mosaic' ? changedOnly(note) : note); // the whole note stands under the picture
  };
  return (
    <Folds>
      <Fold title="How it is made" now={shortName(ways.find((t) => t.id === tech)!.label)} open>
        <div className="px-ways" role="group" aria-label="How it is made">
          {ways.map((t) => <button key={t.id} type="button" className="px-way" data-technique={t.id} aria-pressed={t.id === tech} onClick={() => toWay(t.id)}><b>{t.label}</b><span>{t.say}</span></button>)}
        </div>
        <p className="ds-small">Your picture is carried over to the other way. Undo brings it back as it was.</p>
        <WayOptions state={state} params={params} commit={commit} />
      </Fold>

      {grid.mode === 'color' && (
        <Fold title="Colours" now={<span className="px-dots">{grid.palette.map((c) => <i key={c.key} style={{ background: c.hex }} title={c.name} />)}</span>}>
          <PaletteEditor state={state} commit={commit} />
          <ColourSet state={state} commit={commit} />
        </Fold>
      )}

      <Fold title="Size" now={grid.shape === 'rect' ? `${grid.width} × ${grid.height} ${unitOf(grid)}` : `${grid.rings} rounds`}>
        <div className="px-pair">
          {grid.shape === 'rect' ? <>
            <Slider label={grid.mode === 'filet' ? 'Squares wide' : grid.c2c ? 'Tiles wide' : 'Stitches wide'} min={4} max={grid.c2c ? 24 : grid.mode === 'filet' ? 28 : mosaic ? 60 : Math.max(42, grid.width)} value={grid.width}
              onChange={(width) => commit(updateGridOptions(grid, params, { width }), undefined, { groupKey: 'slider:width' })} />
            <Slider label={grid.c2c ? 'Tiles tall' : tech === 'rect-relief' && (grid.reliefRowsPerCell ?? (grid.baseStitch === 'sc' ? 2 : 1)) === 2 ? 'Squares tall (2 rows each)' : 'Rows tall'} min={mosaic ? 5 : 4} max={grid.c2c ? 24 : mosaic ? 61 : Math.max(42, grid.height)} step={mosaic ? 2 : 1} value={grid.height}
              onChange={(height) => commit(updateGridOptions(grid, params, { height }), undefined, { groupKey: 'slider:height' })} />
          </> : <>
            <Slider label="Rounds" min={4} max={14} value={grid.rings} onChange={(rings) => commit(updateGridOptions(grid, params, { rings }), undefined, { groupKey: 'slider:rings' })} />
            {grid.mode === 'filet' && (
              <Select label="Spaces in the first round" value={grid.plan[0]?.sectors ?? 6} onChange={(e) => commit(updateGridOptions(grid, params, { startSectors: Number(e.target.value) }))}>
                {[6, 8, 12].map((n) => <option key={n} value={n}>{n} spaces</option>)}
              </Select>
            )}
          </>}
        </div>
        <p className="ds-small">It comes out at {size}, from the usual size of the stitches in this yarn (est., not measured).</p>
        {grid.shape === 'rect' && <Toggle label="Show true stitch proportions" checked={state.trueAspect} onChange={(trueAspect) => patch({ trueAspect })} />}
      </Fold>

      <Fold title="Yarn and hook" now={params.label}>
        <Select label="Yarn &amp; hook (typical gauge)" value={state.paramsId} onChange={(e) => {
          const paramsId = e.target.value;
          replace({ ...state, paramsId, grid: replanForParams(grid, resolveParams(paramsId)) });
        }}>
          {paramsFile.sets.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </Select>
      </Fold>

      <Fold title="Name" now={grid.title ?? 'none yet'}>
        <label className="ui-field">
          <span className="ui-field__label"><span>Pattern name</span></span>
          <Input placeholder="Untitled pixel grid" value={grid.title ?? ''} onChange={(e) => commit(updateGridTitle(grid, e.target.value), { sourceKind: 'custom' }, { keepExample: true, groupKey: 'grid:title' })} />
        </label>
      </Fold>

      <Fold title="From a photo" now="turned into squares"><FromImage state={state} params={params} commit={commit} afresh={afresh} /></Fold>

      {saved.length > 0 && (
        <Fold title="Saved pictures" now={`${saved.length} to open again`}>
          <Select label="Reopen one of your saved pixel grids" value="" onChange={(e) => {
            const rec = saved.find((r) => r.id === e.target.value), restored = restoreSavedPixelState(rec);
            if (!restored || !rec) return;
            replace(restored);
            afresh();
            toast(`Reopened “${rec.title}”`);
          }}>
            <option value="">Choose a saved design…</option>
            {saved.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </Select>
          <p className="ds-small">It takes the place of the picture you have now. Undo brings that one back.</p>
        </Fold>
      )}

      <Fold title="Surprise me" now="keeps shape, way and size">
        <p className="ds-small">Another picture at every press of Surprise me. It keeps Flat or Round, how it is made, the size and the colours you have. Undo goes back to the one before.</p>
        {state.sourceKind === 'seed' && <SeedNote seed={state.seed} />}
      </Fold>
    </Folds>
  );
}

export const unitOf = (g: RectGrid) => (g.c2c ? 'tiles' : g.mode === 'filet' ? 'squares' : g.reliefRowsPerCell === 2 ? 'squares' : 'stitches');

/** What goes with one way of making it, and no other. */
function WayOptions({ state, params, commit }: { state: PixelEditorState; params: ParamSet; commit: Commit }) {
  const copy = useCopy(), { grid } = state, tech = gridTechnique(grid), handling = effectiveYarnHandling(grid);
  const set = (p: Parameters<typeof updateGridOptions>[2]) => commit(updateGridOptions(grid, params, p));
  if (grid.shape === 'rect') {
    if (grid.mosaic) return <Toggle label="Leave the yarn ends as a fringe at both sides" checked={!!grid.fringe} onChange={(fringe) => commit(updateGridOptions(grid, params, { fringe }), undefined, { keepExample: true })} />;
    if (tech === 'rect-tapestry') {
      return (
        <div className="px-pair">
          <Select label="Base stitch" value={grid.baseStitch} onChange={(e) => set({ baseStitch: e.target.value as BaseStitch })}>
            <option value="sc">{copy('Single crochet (sc — nearly square)')}</option>
            <option value="hdc">{copy('Half double crochet (hdc)')}</option>
            <option value="dc">{copy('Double crochet (dc — tall)')}</option>
          </Select>
          <Select label="How unused yarn is handled" value={handling} onChange={(e) => set({ yarnHandling: e.target.value as YarnHandling })}>
            <option value="carried">Carried inside stitches (tapestry)</option>
            <option value="bobbins">Separate bobbins per colour block</option>
            <option value="floated">Floated across the back</option>
          </Select>
        </div>
      );
    }
    if (tech === 'rect-filet') {
      return (
        <Select label="Filet mesh width" value={grid.filetMeshWidth ?? 3} onChange={(e) => set({ filetMeshWidth: Number(e.target.value) as 2 | 3 })}>
          <option value={3}>{copy('Classic 3-column mesh (dc, ch 2)')}</option>
          <option value={2}>{copy('Compact 2-column mesh (dc, ch 1 — narrower mesh)')}</option>
        </Select>
      );
    }
    if (tech === 'rect-relief') {
      return (
        <Select label="Texture" value={grid.reliefRowsPerCell ?? 1} onChange={(e) => { const rows = Number(e.target.value) as 1 | 2; set({ reliefRowsPerCell: rows, baseStitch: rows === 2 ? 'sc' : 'dc' }); }}>
          <option value={1}>{copy('Raised stitches: 1 row per square (dc)')}</option>
          <option value={2}>{copy('Bobbles: 2 rows per square (a bobble row, then a plain row back)')}</option>
        </Select>
      );
    }
    return null;
  }
  if (tech === 'round-tapestry') {
    return (
      <div className="px-pair">
        <Select label="Base stitch" value={grid.baseStitch} onChange={(e) => set({ baseStitch: e.target.value as BaseStitch })}>
          <option value="sc">{copy('Single crochet (sc)')}</option>
          <option value="hdc">{copy('Half double crochet (hdc)')}</option>
          <option value="dc">{copy('Double crochet (dc)')}</option>
        </Select>
        <Select label="How rounds keep straight" value={grid.leanRemedy ?? 'turn'} onChange={(e) => set({ leanRemedy: e.target.value as LeanRemedy })}>
          <option value="turn">Turn every round (cancels slant)</option>
          <option value="blo">{copy('Back loop only (blo — right side facing)')}</option>
          <option value="preshift">Pre-shift pattern against slant (unturned)</option>
          <option value="none">Continuous unturned rounds</option>
        </Select>
        <Select label="How unused yarn is handled" value={handling === 'bobbins' ? 'carried' : handling} onChange={(e) => set({ yarnHandling: e.target.value as YarnHandling })}>
          <option value="carried">Carried inside stitches (tapestry)</option>
          <option value="floated">Floated across the back</option>
        </Select>
      </div>
    );
  }
  if (tech === 'round-filet') {
    return (
      <div className="px-toggles">
        <Toggle label={copy('Add sc finishing border')} checked={!!grid.finishingRound} onChange={(finishingRound) => set({ finishingRound })} />
        <Toggle label="Colour stripes by ring" checked={!!grid.ringColors?.length} onChange={(ringStripes) => set({ ringStripes })} />
        <Toggle label="Hoop mounting note" checked={!!grid.hoopNote} onChange={(hoopNote) => set({ hoopNote })} />
      </div>
    );
  }
  return null;
}

function FromImage({ state, params, commit, afresh }: { state: PixelEditorState; params: ParamSet; commit: Commit; afresh: () => void }) {
  const file = useRef<HTMLInputElement>(null), [wish, setWish] = useState<ImageWishes>({ dither: false, despeckle: true, maxColors: 4, invert: false }), { grid } = state, now = useRef(grid); now.current = grid;
  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    e.target.value = '';
    if (!chosen) return;
    try {
      const { grid: next, note } = await imageOnGrid(chosen, () => now.current, params, wish);
      commit(next, undefined, { note });
      afresh();
      toast(note ? `Image mapped onto grid. ${changedOnly(note)}` : 'Image mapped onto grid');
    } catch (err) {
      toast((err as Error).message || 'Could not import image', { tone: 'error' });
    }
  };
  return (<>
    <p className="ds-small">A photo or a drawing from your device, in the size and the way of making it that you have. It is not sent anywhere.</p>
    <div className="px-row">
      <input ref={file} type="file" accept="image/*" className="px-file-input" tabIndex={-1} aria-hidden="true" onChange={(e) => void read(e)} />
      <Button icon="upload" onClick={() => file.current?.click()}>Import image onto grid</Button>
    </div>
    <div className="px-toggles">
      <Toggle label="Smooth single dots" checked={wish.despeckle} onChange={(despeckle) => setWish({ ...wish, despeckle })} />
      <Toggle label="Blend shades (more colour changes)" checked={wish.dither} onChange={(dither) => setWish({ ...wish, dither })} />
      {grid.mode === 'filet' && <Toggle label="Swap filled and open" checked={wish.invert} onChange={(invert) => setWish({ ...wish, invert })} />}
    </div>
    {grid.mode === 'color' && !asMosaic(grid) && <Slider label="Colours extracted from image" min={2} max={6} value={wish.maxColors} onChange={(maxColors) => setWish({ ...wish, maxColors })} />}
  </>);
}

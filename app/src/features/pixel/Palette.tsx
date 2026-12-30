/** The yarns of the picture: to paint with (in the painting room), and to change, add or take away (there and under "Change it"). */
import type { MouseEvent } from 'react';
import { PALETTES, paletteFrom } from '@/core/blanket/colors';
import { PIXEL_STITCH_KINDS, strongestPair, type PixelStitchKind } from '@/core/pixel';
import { useCopy } from '@/store';
import { Button, IconButton, Input, Select } from '@/ui';
import { asMosaic } from './mosaicEdit';
import { addPaletteColor, removePaletteColor, updatePaletteColor, type PixelEditorState } from './state';
import type { Commit } from './useEditing';

const RELIEF_LABELS: Record<PixelStitchKind, string> = {
  plain: 'Plain stitch',
  fp: 'Front post (fpdc)',
  bp: 'Back post (bpdc)',
  blo: 'Back loop (blo)',
  flo: 'Front loop (flo)',
  bobble: 'Bobble stitch (5-dc cluster)',
  popcorn: 'Popcorn stitch',
  puff: 'Puff stitch',
  short: 'Short stitch (sc)',
  tall: 'Tall stitch (tr)',
};

/** (the one that is taken up slides wholly into sight) */
const intoSight = (e: MouseEvent<HTMLElement>) => e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });

/** What the brush paints: a yarn, or a kind of stitch. Choosing one takes up the brush, unless Fill or Stamps are in hand. */
export function BrushRow({ state, patch, editing, onEdit }: { state: PixelEditorState; patch: (p: Partial<PixelEditorState>) => void; editing: boolean; onEdit: () => void }) {
  const copy = useCopy(), { grid, tool } = state;
  const inHand = tool === 'paint' || tool === 'fill' || tool === 'stamp', next = tool === 'fill' || tool === 'stamp' ? tool : 'paint' as const;
  if (grid.mode === 'filet') return null;
  if (grid.mode === 'stitch') {
    return (
      <div className="px-brushes"><div className="px-brushes__row" role="group" aria-label="Kind of stitch">
        {PIXEL_STITCH_KINDS.map((k) => (
          <button key={k} type="button" className="px-swatch" aria-pressed={inHand && state.activeStitch === k} onClick={(e) => { intoSight(e); patch({ activeStitch: k, tool: next }); }}>{copy(RELIEF_LABELS[k])}</button>
        ))}
      </div></div>
    );
  }
  const now = grid.palette.some((p) => p.key === state.activeColorKey) ? state.activeColorKey : (grid.palette[1] ?? grid.palette[0])?.key;
  return (
    <div className="px-brushes" data-pair={grid.palette.length < 3 || undefined}>
      <div className="px-brushes__row" role="group" aria-label="Yarn colours">
        {grid.palette.map((c) => (
          <button key={c.key} type="button" className="px-swatch" aria-pressed={inHand && now === c.key} onClick={(e) => { intoSight(e); patch({ activeColorKey: c.key, tool: next }); }}>
            <span className="px-swatch__dot" style={{ background: c.hex }} /><span className="px-swatch__name">{c.key} · {c.name}</span>
          </button>
        ))}
      </div>
      <Button className="px-brushes__edit" size="sm" icon="edit" aria-label={editing ? 'Done editing colours' : 'Edit colours'} aria-expanded={editing} onClick={onEdit}><span>{editing ? 'Close' : 'Edit'}</span></Button>
    </div>
  );
}

export function PaletteEditor({ state, commit }: { state: PixelEditorState; commit: Commit }) {
  const { grid } = state, mosaic = asMosaic(grid);
  return (
    <div className="px-yarns" role="group" aria-label="The yarns of the picture">
      {grid.palette.map((c, i) => (
        <div key={c.key} className="px-yarns__row">
          <span className="px-yarns__key">{c.key}</span>
          <input type="color" className="px-color-input" aria-label={`Shade for yarn ${c.key}`} value={c.hex} onChange={(e) => commit(updatePaletteColor(grid, c.key, { hex: e.target.value }), undefined, { groupKey: `palette:hex:${c.key}` })} />
          <Input aria-label={`Name for yarn ${c.key}`} value={c.name} onChange={(e) => commit(updatePaletteColor(grid, c.key, { name: e.target.value }), undefined, { groupKey: `palette:name:${c.key}` })} />
          {!mosaic && <IconButton icon="trash" label={`Remove yarn ${c.key}`} disabled={i === 0 || grid.palette.length <= 2} onClick={() => {
            const next = removePaletteColor(grid, c.key);
            commit(next, { activeColorKey: state.activeColorKey === c.key ? (next.palette[1]?.key ?? next.palette[0].key) : state.activeColorKey });
          }} />}
        </div>
      ))}
      {mosaic
        ? <p className="ds-small">Mosaic uses two yarns that take turns, row by row. Two that stand well apart, one light and one dark, show the picture best.</p>
        : <div className="px-row">
            <Button size="sm" icon="plus" disabled={grid.palette.length >= 12} onClick={() => { const added = addPaletteColor(grid); if (added.key) commit(added.grid, { activeColorKey: added.key }); }}>Add colour</Button>
            <span className="ds-small">Yarn A is the background shade.</span>
          </div>}
    </div>
  );
}

/** Colours that go together, in the place of those there are. */
export function ColourSet({ state, commit }: { state: PixelEditorState; commit: Commit }) {
  return (
    <Select label="A set of colours" value="" onChange={(e) => {
      const chosen = PALETTES.find((p) => p.id === e.target.value);
      if (!chosen) return;
      const palette = paletteFrom(asMosaic(state.grid) ? strongestPair(chosen.colors) : chosen.colors);
      commit({ ...state.grid, palette }, { activeColorKey: palette[1]?.key ?? 'A' });
    }}>
      <option value="">Choose one…</option>
      {PALETTES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </Select>
  );
}

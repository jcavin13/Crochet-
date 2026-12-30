/** The first group of settings, open: the outline to draw, what can be done with its points, and how its ends are closed. */
import type { Profile, ProfilePoint, EndStyle, RevolveResult } from '@/core/amigurumi';
import { Button, SegmentedControl, Toggle } from '@/ui';
import { KIND_COLOR, ProfileEditor } from './ProfileEditor';

export interface OutlineProps {
  points: ProfilePoint[]; smooth: boolean; ends?: Profile['ends']; snap: boolean; result: RevolveResult | null;
  selected: number | null; onSelect: (i: number | null) => void; onHold?: (held: boolean) => void; onPoints: (p: ProfilePoint[]) => void;
  onAdd: () => void; onSmooth: (v: boolean) => void; onSnap: (v: boolean) => void;
  /** the ends that are closed, each with how */ tips: { start?: EndStyle; end?: EndStyle }; onTip: (which: 'start' | 'end', v: EndStyle) => void;
  /** to what can be worked at the point that is chosen */ onFold: () => void;
  /** 'Sphere': back to the shape one began with, if it has been changed */ from?: string; onReset: () => void;
  highlight: number | null; bands?: { r: number; z: number }[][];
}

export function Outline({ points, smooth, ends, snap, result, selected, onSelect, onHold, onPoints, onAdd, onSmooth, onSnap, tips, onTip, onFold, from, onReset, highlight, bands }: OutlineProps) {
  const at = selected !== null ? points[selected] : undefined, cm = (mm: number) => (mm / 10).toFixed(1);
  return (<>
    <div className="ami-draw">
      <div className="ami-bar" role="group" aria-label="Points of the outline">
        <Button size="sm" icon="plus" onClick={onAdd}>Add point</Button>
        <Button size="sm" icon="trash" disabled={!at || points.length <= 2} onClick={() => { onPoints(points.filter((_, j) => j !== selected)); onSelect(null); }}>Remove</Button>
        <Button size="sm" disabled={!at || !smooth} onClick={() => onPoints(points.map((p, j) => (j === selected ? { ...p, corner: !p.corner } : p)))}>{at?.corner ? 'Make round' : 'Make corner'}</Button>
      </div>
      <ProfileEditor points={points} smooth={smooth} ends={ends} onChange={onPoints} result={result ?? undefined} snap={snap} selected={selected} onSelect={onSelect} onHold={onHold} highlightRound={highlight} bands={bands} />
      <div className="ami-at">
        {at ? <><span>{cm(at.r)} cm out, {cm(at.z)} cm up</span><Button size="sm" onClick={onFold}>Fold or skirt here</Button></>
          : <span>Drag a point. Tap the line to add one.</span>}
      </div>
    </div>
    <details className="ami-details ami-key">
      <summary>What the lines and dots mean</summary>
      <ul>
        <li><i className="ami-swatch ami-swatch--target" /> what you draw: half of the shape, which is turned around the dashed line in the middle</li>
        <li><i className="ami-swatch ami-swatch--real" /> what the stitch counts make of it</li>
        <li><i className="ami-dot" style={{ background: KIND_COLOR.inc }} /> a round that adds stitches</li>
        <li><i className="ami-dot" style={{ background: KIND_COLOR.dec }} /> a round that takes stitches away</li>
        <li><i className="ami-dot" style={{ background: KIND_COLOR.even }} /> a round that keeps its count</li>
        {bands && <li><i className="ami-swatch ami-swatch--band" /> the same counts, with stitches 10 % shorter or taller</li>}
        {result?.rounds.some((r) => r.fold) && <li><i className="ami-swatch ami-swatch--fold" /> where the edge folds</li>}
        {result?.rounds.some((r) => r.loopUse === 'ridge' || r.loopUse === 'texture') && <li><i className="ami-swatch ami-swatch--ridge" /> loops left free, or texture</li>}
        {!!result?.parts.length && <li><i className="ami-swatch ami-swatch--band" /> {result.parts.map((p) => p.name.toLowerCase()).join(', ')}</li>}
      </ul>
      <p className="ds-small">With a keyboard: the arrow keys move the point that is chosen, with Shift further; Delete takes it away.</p>
    </details>
    {(['start', 'end'] as const).map((which) => tips[which] && (
      <div key={which} className="ami-tips__row">
        <span className="ui-field__label">{which === 'start' ? 'Where you start' : 'Where you finish'}</span>
        <SegmentedControl<EndStyle> label={which === 'start' ? 'Where you start (Rnd 1)' : 'Where you finish'} value={tips[which]!} onChange={(v) => onTip(which, v)}
          options={[{ value: 'pointed', label: 'Pointed', title: 'A tip, like a cone' }, { value: 'rounded', label: 'Rounded', title: 'Round, like a ball' }]} />
      </div>
    ))}
    <div className="ami-switches">
      <Toggle label="Rounded line between the points" checked={smooth} onChange={onSmooth} />
      <Toggle label="Points snap to the grid" checked={snap} onChange={onSnap} />
    </div>
    {from && <Button size="sm" className="ami-left" onClick={onReset}>Back to: {from}</Button>}
  </>);
}

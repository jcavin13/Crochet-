/** What can be changed about the piece that is chosen. Only what goes together is offered. */
import { useId } from 'react';
import { SPECIES, type Species } from '@/core/animal';
import { HOUSE_RANGE, HOUSE_SETS, house, houseSet, randomHouse, scaleOf, SMALLEST, SNOWMAN_COLOURS, SNOWS, tidy, TILES, tree, TREE_COLOURS, TREES, villager, HOUSES, type HouseColours, type HouseDesign, type Ink, type PieceDesign } from '@/core/village';
import { LOOKS } from '@/core/animal';
import { newSeed } from '@/features/animals/useAnimal';
import { Picks } from '@/features/hats/parts';
import { Button, Select, Slider, Toggle } from '@/ui';
import { cleanInk } from './state';
import { KIND_WORDS, LED, ROOF_WORDS, SNOW_WORDS, TILE_WORDS, TREE_WORDS, WINDOW_WORDS } from './words';

type Put = (d: PieceDesign, key?: string) => void;
const chips = <T extends string>(values: readonly T[], words: Readonly<Record<T, string>>) => values.map((value) => ({ value, label: words[value], name: words[value], className: 'an-chip' }));
function Choice<T extends string>({ label, value, values, words, onChange }: { label: string; value: T; values: readonly T[]; words: Readonly<Record<T, string>>; onChange: (v: T) => void }) {
  if (values.length < 2) return null;
  return <div className="ui-field"><span className="ui-field__label">{label}</span><Picks<T> label={label} className="an-chips" value={value} onChange={onChange} options={chips(values, words)} /></div>;
}
const cm = (mm: number) => `${(mm / 10).toFixed(1).replace(/\.0$/, '')} cm`;
const same = (a: object, b: object) => JSON.stringify(Object.values(a).map((c: Ink) => c.hex)) === JSON.stringify(Object.values(b).map((c: Ink) => c.hex));

function Dots({ inks }: { inks: readonly Ink[] }) { return <span className="an-set__dots" aria-hidden="true">{inks.map((c, k) => <i key={k} style={{ background: c.hex }} />)}</span>; }
function Sets({ sets, value, onChange }: { sets: { id: string; label: string; inks: Ink[] }[]; value: string; onChange: (id: string) => void }) {
  return <div className="ui-field"><span className="ui-field__label">Colours that go together</span><Picks<string> label="Colours that go together" className="an-sets" value={value} onChange={onChange} options={sets.map((s) => ({ value: s.id, name: s.label, className: 'an-set', label: <><Dots inks={s.inks} />{s.label}</> }))} /></div>;
}
/** Every yarn by itself. */
function Yarns({ colours, words, onChange }: { colours: object; words: Readonly<Record<string, string>>; onChange: (c: Record<string, Ink>, key: string) => void }) {
  const all = colours as Record<string, Ink>;
  return (
    <details className="an-gauge"><summary>Every yarn by itself</summary>
      <ul className="an-yarns">{Object.entries(words).map(([k, what]) => (
        <li key={k}><input type="color" aria-label={`Colour of ${what}`} value={all[k].hex} onChange={(e) => onChange({ ...all, [k]: { name: 'My colour', hex: e.target.value } }, `c-${k}`)} />
          <span className="an-yarns__what"><span>{what}</span><input className="ui-input" aria-label={`Name of the colour of ${what}`} value={all[k].name} onChange={(e) => onChange({ ...all, [k]: cleanInk({ name: e.target.value, hex: all[k].hex }, all[k]) }, `n-${k}`)} /></span></li>
      ))}</ul>
    </details>
  );
}

export function PieceControls({ design: d, put }: { design: PieceDesign; put: Put }) {
  switch (d.what) {
    case 'house': return <House d={d} put={put} />;
    case 'tree': { const f = scaleOf(d.yarnId), now = TREE_COLOURS.find((c) => same(c.colours, d.colours))?.id ?? ''; return <>
      <Choice label="Kind" value={d.kind} values={TREES} words={TREE_WORDS} onChange={(kind) => put({ ...d, kind, title: tree(kind).title })} />
      <Slider label="Height" min={Math.round(6 * f)} max={Math.round(20 * f)} step={0.5} value={d.highCm} onChange={(highCm) => put({ ...d, highCm }, 'high')} format={(v) => `${v} cm`} />
      <Sets sets={TREE_COLOURS.map((c) => ({ id: c.id, label: c.label, inks: [c.colours.tree, c.colours.edge] }))} value={now} onChange={(id) => put({ ...d, colours: TREE_COLOURS.find((c) => c.id === id)!.colours })} />
      <Yarns colours={d.colours} words={{ tree: 'the tree', edge: d.kind === 'slim' ? 'the bobbles' : 'the frills', trunk: 'the trunk' }} onChange={(c, k) => put({ ...d, colours: c as typeof d.colours }, k)} />
    </>; }
    case 'snowman': { const now = SNOWMAN_COLOURS.find((c) => c.hat.hex === d.colours.hat.hex && c.scarf.hex === d.colours.scarf.hex)?.id ?? ''; return <>
      <Choice label="Size" value={String(d.round)} values={['24', '30', '36', '42']} words={{ 24: 'Small', 30: 'Medium', 36: 'Large', 42: 'Very large' } as Record<string, string>} onChange={(r) => put({ ...d, round: +r })} />
      <Sets sets={SNOWMAN_COLOURS.map((c) => ({ id: c.id, label: c.label, inks: [c.hat, c.scarf] }))} value={now} onChange={(id) => { const c = SNOWMAN_COLOURS.find((x) => x.id === id)!; put({ ...d, colours: { ...d.colours, hat: c.hat, scarf: c.scarf } }); }} />
      <Yarns colours={d.colours} words={{ snow: 'the snow', hat: 'the cap', scarf: 'the scarf', nose: 'the nose' }} onChange={(c, k) => put({ ...d, colours: c as typeof d.colours }, k)} />
    </>; }
    case 'lamp': { const f = scaleOf(d.yarnId); return <><Slider label="Height" min={Math.round(7 * f)} max={Math.round(15 * f)} step={0.5} value={d.highCm} onChange={(highCm) => put({ ...d, highCm }, 'high')} format={(v) => `${v} cm`} />
      <p className="ht-note">{LED}</p><Yarns colours={d.colours} words={{ post: 'post and lantern', snow: 'the roof' }} onChange={(c, k) => put({ ...d, colours: c as typeof d.colours }, k)} /></>; }
    case 'fence': return <><Slider label="Gaps between the posts" min={3} max={24} step={1} value={d.posts} onChange={(posts) => put({ ...d, posts }, 'posts')} />
      <Yarns colours={d.colours} words={{ fence: 'the fence', snow: 'the snow on top' }} onChange={(c, k) => put({ ...d, colours: c as typeof d.colours }, k)} /></>;
    case 'pond': { const f = scaleOf(d.yarnId); return <><Slider label="Across" min={Math.round(5 * f)} max={Math.round(20 * f)} step={1} value={d.wideCm} onChange={(wideCm) => put({ ...d, wideCm }, 'wide')} format={(v) => `${v} cm`} />
      <Yarns colours={d.colours} words={{ ice: 'the ice', edge: 'the edge' }} onChange={(c, k) => put({ ...d, colours: c as typeof d.colours }, k)} /></>; }
    case 'ground': return <>
      <Slider label="Front to back" min={12} max={80} step={2} value={d.wideCm} onChange={(wideCm) => put({ ...d, wideCm, longCm: Math.max(wideCm, d.longCm) }, 'wide')} format={(v) => `${v} cm`} />
      <Slider label="From left to right" min={12} max={120} step={2} value={d.longCm} onChange={(longCm) => put({ ...d, longCm, wideCm: Math.min(longCm, d.wideCm) }, 'long')} format={(v) => `${v} cm`} />
      <Toggle label="Bobbles, for lumps of snow" checked={d.bobbles} onChange={(bobbles) => put({ ...d, bobbles })} />
      <Yarns colours={d.colours} words={{ snow: 'the snow' }} onChange={(c, k) => put({ ...d, colours: c as typeof d.colours }, k)} /></>;
    case 'animal': return <>
      <Select label="Animal" value={d.animal.species} onChange={(e) => put(villager(e.target.value as Species, d.animal.sizeCm))}>{SPECIES.map((s) => <option key={s} value={s}>{LOOKS[s].title}</option>)}</Select>
      <Slider label="Height" min={SMALLEST} max={24} step={0.5} value={d.animal.sizeCm} onChange={(v) => put({ ...villager(d.animal.species, v, d.animal.colours), animal: { ...d.animal, sizeCm: v, yarnId: villager(d.animal.species, v).yarnId }, title: d.title }, 'high')} format={(v) => `${v} cm`} hint="Below 6 cm there is no room for a face. Up to 9 cm it is worked in fingering yarn." />
      <p className="ht-note">Ears, tail, colours and more: make it on the page Stuffed animals, save it there, and add it here from My patterns.</p></>;
    case 'text': return <p className="ht-note">{d.from}. It stands here as it is written; change it in the Editor, save it, and add it again.</p>;
  }
}

function House({ d, put }: { d: HouseDesign; put: Put }) {
  const id = useId(), r = HOUSE_RANGE[d.kind], w = 5 * scaleOf(d.yarnId), set = (p: Partial<HouseDesign>, key?: string) => put({ ...tidy({ ...d, ...p }), seed: undefined }, key), now = HOUSE_SETS.find((s) => same(s.colours, d.colours))?.id ?? '';
  const steps = (label: string, value: number, of: readonly number[], pick: (n: number) => void) => <Slider label={label} min={0} max={of.length - 1} step={1} value={Math.max(0, of.indexOf(value))} onChange={(k) => pick(of[k])} format={(k) => cm((of[k] + 1) * w)} />;
  const sides = d.roof === 'side' ? r.side.filter((n) => n % 2) : r.side;
  return (
    <div className="vi-house" id={id}>
      <Choice label="Kind of house" value={d.kind} values={HOUSES} words={KIND_WORDS} onChange={(kind) => { const s = HOUSE_SETS.find((x) => x.id === now), h = house(kind, s?.id ?? 'cream', {}, d.yarnId); put({ ...h, colours: d.colours }); }} />
      <Sets sets={HOUSE_SETS.map((s) => ({ id: s.id, label: s.label, inks: [s.colours.wall, s.colours.roof, s.colours.door] }))} value={now} onChange={(x) => set({ colours: houseSet(x).colours, title: house(d.kind, x).title })} />
      {steps('Width of the front', d.front, r.front, (front) => set({ front }, 'front'))}
      {steps('Depth', d.side, sides, (side) => set({ side }, 'side'))}
      <Choice label="Storeys" value={String(d.storeys)} values={r.storeys.map(String)} words={{ 1: 'One', 2: 'Two', 3: 'Three', 4: 'Four' } as Record<string, string>} onChange={(n) => set({ storeys: +n })} />
      <Choice label="Windows" value={d.window} values={r.windows} words={WINDOW_WORDS} onChange={(window) => set({ window })} />
      <Choice label="Roof" value={d.roof} values={r.roofs} words={ROOF_WORDS} onChange={(roof) => set({ roof })} />
      {d.roof !== 'hip' && <Choice label="Tiles" value={d.tiles} values={TILES} words={TILE_WORDS} onChange={(tiles) => set({ tiles })} />}
      <Choice label="Snow on the roof" value={d.snow} values={SNOWS} words={SNOW_WORDS} onChange={(snow) => set({ snow })} />
      {d.kind !== 'church' && <Choice label="Door" value={d.door} values={['left', 'right'] as const} words={{ left: 'On the left', right: 'On the right' }} onChange={(door) => set({ door })} />}
      <div className="vi-toggles">
        <Toggle label="Wreath on the door" checked={d.wreath} onChange={(wreath) => set({ wreath })} />
        {d.roof !== 'hip' && d.kind !== 'church' && <Toggle label="Chimney" checked={d.chimney} onChange={(chimney) => set({ chimney })} />}
        {d.kind === 'shop' && <Toggle label="Striped awning" checked={d.awning} onChange={(awning) => set({ awning })} />}
      </div>
      <Yarns colours={d.colours} words={{ wall: 'the walls', base: 'the stone at the bottom', roof: 'the roof', tile: 'every other row of tiles', snow: 'the snow', door: 'the door', green: 'the wreath' }} onChange={(c, k) => set({ colours: c as unknown as HouseColours }, k)} />
      <div className="ht-btns"><Button size="sm" icon="sparkle" onClick={() => put(randomHouse(newSeed(), { yarnId: d.yarnId }))}>Surprise me with another house</Button>{d.seed !== undefined && <span className="small muted">House no. {d.seed}</span>}</div>
      <p className="ht-note">{LED}</p>
    </div>
  );
}

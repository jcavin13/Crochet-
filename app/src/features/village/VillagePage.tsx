/** The page of the tiny village (#/village): start from a ready one or a surprise, add and move pieces on the snow, see it by day and in the evening, and leave with every pattern. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DesignerHeader } from '@/app/DesignerHeader';
import { useUndo } from '@/app/useUndo';
import { LOOKS } from '@/core/animal';
import { added, fence, ground, house, HOUSE_SETS, HOUSES, lamp, moved, pond, randomVillage, READY, redesigned, removed, snowman, tree, villager, VILLAGE_YARNS, yarned, yarnOf, type PieceDesign, type Village } from '@/core/village';
import { paramSetById } from '@/core/params';
import { newSeed } from '@/features/animals/useAnimal';
import { SeedNote } from '@/features/designer/contract';
import { cleanDesign } from '@/features/animals/state';
import { useLibrary, usePersistentState } from '@/store';
import { slugify } from '@/store/io';
import { Button, Dialog, Icon, Menu, Page, SegmentedControl, Select, toast, type MenuItem } from '@/ui';
import { keyOf } from './build';
import { PieceControls } from './Controls';
import { LACE_TREES } from './lace';
import { MakeList } from './MakeList';
import { readyPicture } from './pictures';
import { Scene, type SceneHandle } from './Scene';
import { cleanMine, cleanWords, MINE_KEY, MOST, turnedBy, type MyVillage, type VillageState } from './state';
import { useBuilt } from './useBuilt';
import { scaleWords, sizeWords } from './words';

const YARN_SAY: Readonly<Record<string, string>> = { 'dk-3_4.0mm': 'DK: a cottage about 9 cm wide', 'fingering-1_2.75mm': 'Fingering: smaller, about 6.5 cm', 'worsted-4_5.0mm': 'Worsted: larger, about 12 cm' };

export function VillagePage({ state, setState }: { state: VillageState; setState: (s: VillageState) => void }) {
  const { set, undo, redo } = useUndo(state, setState, (a, b) => JSON.stringify(a.village) === JSON.stringify(b.village));
  const { village: v } = state, bench = useBuilt(v.pieces), scene = useRef<SceneHandle>(null), top = useRef<HTMLDivElement>(null), [chosen, setChosen] = useState<string | null>(null), [mine, setMine] = usePersistentState<MyVillage[]>(MINE_KEY, []), saved = useMemo(() => cleanMine(mine), [mine]);
  const now = useRef(state); now.current = state;
  const put = useCallback((village: Village, alone?: boolean) => set({ ...now.current, view: 'make', begun: true, village }, alone), [set]);
  const stand = v.stands.find((s) => s.id === chosen), design = stand ? v.pieces[stand.piece] : undefined, twins = stand ? v.stands.filter((s) => s.piece === stand.piece).length : 0;
  useEffect(() => { if (chosen && !stand) setChosen(null); }, [chosen, stand]);
  const begin = (village: Village) => { setChosen(null); put(village, true); requestAnimationFrame(() => top.current?.scrollIntoView?.({ block: 'start' })); };
  const surprise = () => begin(randomVillage(newSeed(), yarnOf(v)));
  const add = (d: PieceDesign) => { if (v.stands.length >= MOST) { toast(`A village holds ${MOST} pieces here: more would be too much to draw.`, { tone: 'error' }); return; } if (d.what === 'ground' && v.pieces.some((p) => p.what === 'ground')) { toast('There is snow under this village already. Choose it to change its size.'); return; } const r = added(v, d); put(r.village); setChosen(r.id); };
  const nudge = (dx: number, dz: number) => { if (stand && design?.what !== 'ground') put(moved(v, stand.id, { x: Math.max(-900, Math.min(900, stand.x + dx)), z: Math.max(-900, Math.min(900, stand.z + dz)) })); };
  const turn = (by: number) => { if (stand) put(turnedBy(v, stand.id, by)); }, drop = () => { if (stand && v.stands.length > 1) { put(removed(v, stand.id)); setChosen(null); } };
  const onKey = (e: React.KeyboardEvent) => {
    const s = e.shiftKey ? 50 : 10, k = e.key;
    if (k === 'Escape') { setChosen(null); return; }
    if (!stand) return;
    const f = ({ ArrowLeft: () => nudge(-s, 0), ArrowRight: () => nudge(s, 0), ArrowUp: () => nudge(0, -s), ArrowDown: () => nudge(0, s), ',': () => turn(15), '.': () => turn(-15), Delete: drop, Backspace: drop } as Record<string, () => void>)[k];
    if (f) { e.preventDefault(); f(); }
  };

  const save = () => { const t = Date.now(); setMine((old) => { const list = cleanMine(old), same = list.find((m) => m.village.title === v.title); return same ? list.map((m) => (m === same ? { ...m, at: t, village: v } : m)) : [{ id: `v${t.toString(36)}`, at: t, village: v }, ...list].slice(0, 60); }); toast(`${v.title} is kept on this device. You find it under “Villages”.`); };
  const blobOf = async () => { const c = scene.current?.picture(); return c ? new Promise<Blob | null>((done) => c.toBlob(done, 'image/png')) : null; };
  const name = `${slugify(v.title) || 'village'}.png`;
  const download = async () => { const b = await blobOf(); if (!b) { toast('There is no picture to save in this browser.', { tone: 'error' }); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const share = async () => { const b = await blobOf(); if (!b) return; const files = [new File([b], name, { type: 'image/png' })]; try { if (navigator.canShare?.({ files })) await navigator.share({ files, title: v.title }); else await download(); } catch { /* the person thought better of it */ } };

  const how = <>
    <p>Little houses, trees and a snowman, each with a pattern of its own. Put them on the snow, move them about, and take the list with you: every pattern, how many of each, and the yarn for all of it.</p>
    <p>Tap a piece to choose it. Then drag it to where it should stand, turn it, or change it. Drag anywhere else to look around, pinch or scroll to come closer: the nearer you are, the more of the yarn you see.</p>
    <p>The houses are lace over a card form, whose cut-out is drawn to size. In the 3D picture every stitch lies on that card, where the pattern puts it. The snowman and the animals are stuffed, and their shape is worked out. Sizes are estimates until you have made a swatch.</p>
  </>;
  const actions = <><Button variant="primary" icon="library" onClick={save} title="Keep this village" aria-label="Keep this village"><span className="ui-wide-only">Keep this village</span><span className="ui-narrow-only">Keep</span></Button>
    <Menu label="Picture" items={[{ label: 'Save a picture', icon: 'download', onSelect: () => void download() }, { label: 'Share a picture', icon: 'copy', onSelect: () => void share() }]} trigger={<Button icon="more" aria-label="Picture" title="Save or share a picture"><span className="ui-wide-only">Picture</span></Button>} /></>;

  if (state.view === 'start') return (
    <Page wide className="dz-page ht-page an-page vi-page">
      <div ref={top} className="an-top" />
      <DesignerHeader page="village" how={how} surprise={{ onClick: surprise }} />
      <section aria-labelledby="vi-start"><div className="an-start__head"><h2 id="vi-start" className="ht-h2">Which village?</h2>{state.begun && <Button onClick={() => set({ ...state, view: 'make' })}><Icon name="chevron-left" size={16} /> Back to {v.title}</Button>}</div>
        <p className="an-start__say">Begin with one of these and make it your own, or let yourself be surprised.</p>
        <ul className="vi-cards">{READY.map((r) => <li key={r.id}><button type="button" className="an-card vi-card" data-id={r.id} onClick={() => begin(r.make())}><span className="vi-card__pic">{readyPicture(r.id) && <img src={readyPicture(r.id)} alt="" width={480} height={320} decoding="async" />}</span><span className="an-card__name">{r.label}</span><span className="vi-card__say">{r.say}</span></button></li>)}</ul></section>
      {saved.length > 0 && <section className="vi-mine" aria-labelledby="vi-mine"><h2 id="vi-mine" className="ht-h2">Your villages</h2>
        <ul>{saved.map((m) => <li key={m.id}><button type="button" className="vi-mine__open" onClick={() => begin(m.village)}><b>{m.village.title}</b><span>{m.village.stands.length} pieces</span></button><Button size="sm" variant="ghost" icon="trash" aria-label={`Forget ${m.village.title}`} onClick={() => { setMine((old) => cleanMine(old).filter((x) => x.id !== m.id)); toast(`${m.village.title} is gone.`, { action: { label: 'Undo', onClick: () => setMine((old) => [m, ...cleanMine(old)]) } }); }} /></li>)}</ul></section>}
    </Page>
  );
  return (
    <Page wide className="dz-page ht-page an-page vi-page">
      <div ref={top} className="an-top" />
      <DesignerHeader page="village" actions={actions} how={how} start={{ label: 'Villages', short: 'Villages', onClick: () => { setChosen(null); set({ ...state, view: 'start' }); } }} surprise={{ onClick: surprise }} history={{ undo, redo }} />
      <div className="vi-main">
        <div className="vi-show">
          <Scene ref={scene} village={v} bench={bench} evening={state.evening} snowing={state.snowing} chosen={chosen} onChoose={setChosen} onMove={(id, x, z) => { if (now.current.village.pieces[now.current.village.stands.find((s) => s.id === id)?.piece ?? -1]?.what !== 'ground') put(moved(now.current.village, id, { x, z })); }} onKey={onKey} />
          {stand && design && <div className="vi-tools" role="group" aria-label={`Move ${design.title}`}>
            {design.what !== 'ground' && <><button type="button" className="vi-tool" aria-label="Turn it to the left" title="Turn it to the left" onClick={() => turn(-15)}><Icon name="turn-left" size={22} /></button><button type="button" className="vi-tool" aria-label="Turn it to the right" title="Turn it to the right" onClick={() => turn(15)}><Icon name="turn-right" size={22} /></button></>}
            <button type="button" className="vi-tool" aria-label="Look at it closely" title="Look at it closely" onClick={() => scene.current?.look(stand.id)}><Icon name="zoom-in" size={20} /></button>
            {design.what !== 'ground' && <button type="button" className="vi-tool" aria-label="One more like it" title="One more like it" onClick={() => add(design)}><Icon name="copy" size={20} /></button>}
            <button type="button" className="vi-tool" aria-label="Take it away" title="Take it away" disabled={v.stands.length < 2} onClick={drop}><Icon name="trash" size={20} /></button>
          </div>}
        </div>
        <div className="vi-bar">
          <SegmentedControl<'day' | 'evening'> label="Time of day" value={state.evening ? 'evening' : 'day'} onChange={(t) => set({ ...state, evening: t === 'evening' })} options={[{ value: 'day', label: 'Day' }, { value: 'evening', label: 'Evening' }]} /><button type="button" className="an-chip" aria-pressed={state.snowing} onClick={() => set({ ...state, snowing: !state.snowing })}>Falling snow</button>
          <p className="ht-note vi-hint">{stand && design?.what !== 'ground' ? 'Drag it where you like, or use the arrow keys.' : 'Tap a piece to choose it, then drag it where you like.'}</p>
        </div>
        <div className="vi-side">
          <AddPiece village={v} add={add} />
          <section className="ui-card vi-pieces" aria-label="What stands here">
            <label className="ui-field"><span className="ui-field__label">Name of the village</span><input className="ui-input" value={v.title} onChange={(e) => put({ ...v, title: cleanWords(e.target.value, 40) })} /></label>
            {v.seed !== undefined && <SeedNote seed={v.seed} what="Village" />}
            <div className="vi-chips" role="group" aria-label="Choose a piece">{v.stands.map((s) => <button key={s.id} type="button" className="an-chip" aria-pressed={s.id === chosen} onClick={() => setChosen(s.id === chosen ? null : s.id)}>{v.pieces[s.piece].title}</button>)}</div>
          </section>
          {stand && design && <section className="ui-card vi-change" aria-label={`Change ${design.title}`}>
            <h2 className="ht-h2">{design.title}</h2>
            {(() => { const a = bench.made.get(keyOf(design)); return a?.ok ? <p className="ht-note">{sizeWords(design, a.built.plan.size)}, {a.built.stitches.toLocaleString('en')} stitches{twins > 1 ? `. There are ${twins} alike, and they change together` : ''}.</p> : a ? <p className="an-warn"><Icon name="alert" size={18} /> <span>{a.message}</span></p> : <p className="ht-note">Working it out…</p>; })()}
            <PieceControls key={design.what} design={design} put={(d) => put(redesigned(v, stand.id, d, true))} />
          </section>}
          <Scale village={v} bench={bench} onSmaller={(piece) => { const d = v.pieces[piece]; if (d.what === 'animal') put({ ...v, pieces: v.pieces.map((p, k) => (k === piece ? { ...villager(d.animal.species, 6, d.animal.colours), title: d.title } : p)) }); }} />
          <section className="ui-card vi-yarn" aria-label="Yarn"><Select label="Yarn for the whole village" value={yarnOf(v)} onChange={(e) => put(yarned(v, e.target.value))}>{VILLAGE_YARNS.map((y) => <option key={y} value={y}>{YARN_SAY[y] ?? paramSetById(y)?.label}</option>)}</Select></section>
        </div>
      </div>
      <MakeList village={v} bench={bench} terms={state.terms} onTerms={(terms) => set({ ...state, terms })} picture={() => scene.current?.picture() ?? null} onShow={(piece) => { const s = v.stands.find((x) => x.piece === piece); if (s) { setChosen(s.id); scene.current?.look(s.id); top.current?.scrollIntoView?.({ block: 'start' }); } }} />
    </Page>
  );
}

/** Animals that are as large as a house: said, with a size that fits. */
function Scale({ village: v, bench, onSmaller }: { village: Village; bench: ReturnType<typeof useBuilt>; onSmaller: (piece: number) => void }) {
  const high = (d: PieceDesign) => { const a = bench.made.get(keyOf(d)); return a?.ok ? a.built.plan.size[2] : 0; }, houses = v.pieces.filter((d) => d.what === 'house').map((d) => ({ title: d.title, high: high(d) })).filter((h) => h.high);
  const said = v.pieces.flatMap((d, piece) => { const h = d.what === 'animal' || d.what === 'text' || d.what === 'snowman' ? high(d) : 0, say = h ? scaleWords(d.title, h, houses) : null; return say ? [{ piece, say, small: d.what === 'animal' && d.animal.sizeCm > 6 }] : []; });
  if (!said.length) return null;
  return <section className="ui-card vi-scale" aria-label="Sizes"><h2 className="ht-h2">How the sizes go together</h2><ul>{said.map((s) => <li key={s.piece}><span>{s.say}</span>{s.small && <Button size="sm" onClick={() => onSmaller(s.piece)}>Make it 6 cm</Button>}</li>)}</ul></section>;
}

/** What can be put on the snow. */
function AddPiece({ village, add }: { village: Village; add: (d: PieceDesign) => void }) {
  const yarn = yarnOf(village), [picking, setPicking] = useState(false), records = useLibrary((s) => s.records), used = new Set(village.pieces.flatMap((d) => (d.what === 'house' ? [d.colours.wall.hex] : []))), next = HOUSE_SETS.find((s) => !used.has(s.colours.wall.hex)) ?? HOUSE_SETS[0];
  const own = useMemo(() => Object.values(records).filter((r) => /^(sew|form:) ?/m.test(r.text) || r.design?.generator === 'animal' || r.design?.generator === 'amigurumi').sort((a, b) => b.updatedAt - a.updatedAt), [records]);
  const menu = (label: string, icon: Parameters<typeof Icon>[0]['name'], items: MenuItem[]) => <Menu label={label} items={items} trigger={<Button size="sm" icon={icon}>{label}</Button>} />;
  const take = (id: string) => {
    const r = records[id]; if (!r) return; setPicking(false);
    const a = r.design?.generator === 'animal' ? cleanDesign((r.design.input as { design?: unknown } | undefined)?.design) : null;
    add(a && a.sizeCm <= 24 ? { what: 'animal', title: r.title, animal: a, yarnId: a.yarnId } : { what: 'text', title: r.title, text: r.text, from: 'From My patterns', yarnId: '' });
  };
  return (
    <section className="ui-card vi-add" aria-label="Add a piece"><h2 className="ht-h2">Add</h2>
      <div className="ht-btns">
        {menu('House', 'home', HOUSES.map((k) => ({ label: { cottage: 'Cottage', town: 'Town house', church: 'Church', shop: 'Shop' }[k], onSelect: () => add(house(k, next.id, {}, yarn)) })))}
        {menu('Tree', 'sparkle', [{ label: 'Frilled fir', onSelect: () => add(tree('frilled', 11, undefined, yarn)) }, { label: 'Snowy fir', onSelect: () => add(tree('snowy', 13, undefined, yarn)) }, { label: 'Slim fir', onSelect: () => add(tree('slim', 12, undefined, yarn)) }, 'separator', ...LACE_TREES.map((t) => ({ label: `${t.piece.title} (lace)`, onSelect: () => add(t.piece) }))])}
        {menu('Animal', 'paw', (['cat', 'dog', 'bunny', 'fox', 'bear', 'mouse', 'sheep', 'penguin'] as const).map((s) => ({ label: LOOKS[s].title, onSelect: () => add(villager(s)) })))}
        <Button size="sm" onClick={() => add(snowman(24, 'red', yarn))}>Snowman</Button><Button size="sm" onClick={() => add(lamp(9, yarn))}>Lamp</Button><Button size="sm" onClick={() => add(fence(8, yarn))}>Fence</Button><Button size="sm" onClick={() => add(pond(9, yarn))}>Pond</Button>
        {!village.pieces.some((d) => d.what === 'ground') && <Button size="sm" onClick={() => add(ground(32, 46, yarn))}>Snow</Button>}
        <Button size="sm" icon="library" onClick={() => setPicking(true)}>From My patterns</Button>
      </div>
      <Dialog open={picking} title="From My patterns" onClose={() => setPicking(false)}>
        {own.length ? <><p className="ht-note">Stuffed animals and shapes, and lace that names its form, can stand in the village.</p><ul className="vi-own">{own.map((r) => <li key={r.id}><button type="button" onClick={() => take(r.id)}>{r.title}</button></li>)}</ul></>
          : <p>Nothing here can stand up yet. Save a stuffed animal or a lace ornament to My patterns, and it can move in.</p>}
      </Dialog>
    </section>
  );
}

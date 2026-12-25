/** One baby, larger: in 3D for an animal, with who gave what, and everything one can do with it. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { planAnimal } from '@/core/animal';
import { birthOf, type Gift, type Giver } from '@/core/breed';
import type { Made } from '@/features/animals/work';
import { workshop } from '@/features/animals/useAnimal';
import { SAFETY, STITCHED } from '@/features/animals/words';
import { Button, Icon } from '@/ui';
import { nameOf, shortName, type Album } from './Picture';
import { FamilyTree } from './Tree';
import type { Face } from './useLitter';

const AnimalView = lazy(() => import('@/features/animals/AnimalView'));

/** The animal, solved in full and to be turned. Its flat picture stays until then. */
function Turning({ face }: { face: Face }) {
  const { seen } = face, [made, setMade] = useState<Made | null>(null), [there, setThere] = useState(false), shop = useRef<ReturnType<typeof workshop> | null>(null);
  useEffect(() => {
    if (seen.of !== 'animals') return; let on = true; setMade(null); setThere(false);
    const s = (shop.current ??= workshop()); void s.make(seen.design).then((a) => { if (on && a.ok && a.made.shape) setMade(a.made); });
    return () => { on = false; };
  }, [seen]);
  useEffect(() => () => { shop.current?.close(); shop.current = null; }, []);
  if (seen.of !== 'animals') return null;
  return (
    <div className="br-stage" data-state={there ? 'ready' : 'busy'} role="group" aria-label={`${seen.title} in 3D. Drag to turn it.`}>
      {!there && <img src={face.pic} alt="" className="br-stage__first" />}
      {made && <Suspense fallback={null}><AnimalView made={made} colours={seen.design.colours} reset={0} spin={0} onDrawn={() => setThere(true)} /></Suspense>}
      {!there && <p className="br-stage__say" role="status">One to turn is on its way…</p>}
    </div>
  );
}

const sentence = (l: Gift[]) => l.map((g) => g.what).join(', ');
/** Whose is what. In an id the parents are in their own order, not the page's. */
export function Gifts({ id, gifts, album }: { id: string; gifts: Gift[]; album: Album }) {
  const birth = birthOf(id); if (!birth) return null;
  const by = (g: Giver) => gifts.filter((x) => x.by === g), rows: [string, Gift[], Giver][] = [[`From ${nameOf(birth.a, album)}`, by('a'), 'a'], [`From ${nameOf(birth.b, album)}`, by('b'), 'b'], ['From both', by('both'), 'both'], ['A surprise', by('new'), 'new']];
  return <dl className="br-gifts">{rows.filter(([, l]) => l.length).map(([who, l, g]) => <div key={who} data-by={g}><dt>{who}</dt><dd>{sentence(l)}</dd></div>)}</dl>;
}

export interface DetailActions { onOpen: () => void; onSave: () => void; onShare: () => void; /** in the place of the first or the second parent */ onParent: (place: 'a' | 'b') => void; onLitter: (id: string) => void }
export function Detail({ face, parents, album, act }: { face: Face; parents: { a: string; b: string }; album: Album; act: DetailActions }) {
  const { seen } = face, stitched = seen.of === 'animals' && seen.design.eyes === 'stitched', notes = useMemo(() => (seen.of === 'animals' ? planAnimal(seen.design).notes.filter((n) => n.by !== 'posture') : []), [seen]);
  return (
    <div className="br-detail" data-of={seen.of}>
      <div>
        {seen.of === 'animals' ? <Turning face={face} /> : <span className="br-detail__lace"><img src={face.pic} alt={`${seen.title}, every stitch, in the colours of its parents`} /></span>}
        <p className="br-facts">{seen.facts}. Estimated from usual stitch sizes.{seen.of === 'animals' && ' Drag the picture to turn it.'}</p>
      </div>
      <div className="br-detail__side">
        <div className="ht-btns">
          <Button variant="primary" icon="edit" onClick={act.onOpen}>{seen.of === 'animals' ? 'Open it and get the pattern' : 'Open it in the designer'}</Button>
          <Button icon="library" onClick={act.onSave}>Save</Button>
          <Button icon="copy" onClick={act.onShare}>Copy a link</Button>
        </div>
        <h3 className="ht-h2">Who gave what</h3>
        <Gifts id={seen.id} gifts={seen.gifts} album={album} />
        {notes.length > 0 && <ul className="br-notes">{notes.map((n) => <li key={n.why}>{n.why}</li>)}</ul>}
        <h3 className="ht-h2">Make it a parent</h3>
        <div className="ht-btns">{(['a', 'b'] as const).map((k) => <Button key={k} icon="breed" onClick={() => act.onParent(k)}>With {shortName(parents[k === 'a' ? 'b' : 'a'], album)}</Button>)}</div>
        {seen.of === 'animals' && <p className={`br-warn${stitched ? ' br-warn--ok' : ''}`}><Icon name={stitched ? 'check' : 'alert'} size={18} /> <span>{stitched ? STITCHED : SAFETY}</span></p>}
      </div>
      <section className="br-detail__tree" aria-label="Family tree"><h3 className="ht-h2">Family tree</h3><FamilyTree key={seen.id} id={seen.id} album={album} onLitter={act.onLitter} /></section>
    </div>
  );
}

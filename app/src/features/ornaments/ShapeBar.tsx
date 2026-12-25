/** The choice of shape at the top of the page: the lace balls and the shapes on a form, each with a small picture. */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { pictureOf as ballPicture } from '@/features/balls/pictures';
import { usePersistentState } from '@/store';
import { pictureOf } from './pictures';
import { ORNAMENTS, type Ornament } from './words';
import './ornaments.css';

/** The design that stands for its shape. */
const FACE: Readonly<Record<Ornament, string>> = { ball: 'first-frost', tree: 'petticoat-tree', bell: 'chapel-bell', egg: 'petal-egg', icicle: 'needle-icicle', angel: 'feather-angel', lantern: 'little-town' };
/** The lace balls keep their own address. */
export const pathOf = (s: Ornament): string => (s === 'ball' ? '/balls' : `/ornaments/${s}`);

/** The shape that was looked at last: where the menu leads. */
export const useLastShape = () => usePersistentState<Ornament>('ornaments:last', 'ball');

export function ShapeBar({ now }: { now: Ornament }) {
  const [last, setLast, ready] = useLastShape();
  useEffect(() => { if (ready && last !== now) setLast(now); }, [ready, last, now, setLast]);
  return (
    <nav className="or-shapes" aria-label="Which ornament">
      <ul>{ORNAMENTS.map(({ shape, label }) => { const pic = shape === 'ball' ? ballPicture(FACE.ball) : pictureOf(FACE[shape]); return (
        <li key={shape}><Link to={pathOf(shape)} className="or-shape" aria-current={shape === now ? 'page' : undefined}>
          <span className="or-shape__pic">{pic && <img src={pic} alt="" width={64} height={64} decoding="async" />}</span><span>{label}</span></Link></li>); })}</ul>
    </nav>
  );
}

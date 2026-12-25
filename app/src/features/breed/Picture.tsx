/** Somebody's picture and name, worked out when it is needed. */
import { useEffect } from 'react';
import { cardOf, type Face } from './useLitter';
import { inThread } from './lace';
import { plainName } from './state';
import type { Owned } from './work';

export interface Album { face: (id: string) => Face | undefined; want: (id: string) => void; own: Owned }
export const nameOf = (id: string, album: Album): string => album.face(id)?.seen.title ?? plainName(id, album.own) ?? (/^s\d/.test(id) ? 'A surprise' : 'Somebody');
/** A short name, for a button: "Pickle" for "Pickle the Octobear". */
export const shortName = (id: string, album: Album): string => nameOf(id, album).replace(/ the \S+$/, '');

export function Portrait({ id, album, lazy, as }: { id: string; album: Album; lazy?: boolean; /** a doily in the thread of the first or the second parent */ as?: 'a' | 'b' }) {
  const card = cardOf(id), pic = card ?? album.face(id)?.pic, { want } = album;
  useEffect(() => { if (!pic && !lazy) want(id); }, [id, pic, lazy, want]);
  return <span className="br-pic" data-lace={(!card && !!pic?.startsWith('data:image/svg')) || undefined}>{pic ? <img src={as ? inThread(pic, as) : pic} alt="" decoding="async" /> : <span className="br-pic__wait" aria-hidden="true" />}</span>;
}

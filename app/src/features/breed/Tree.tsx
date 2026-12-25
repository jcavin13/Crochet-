/** Three generations of a family: somebody below, the parents above, the grandparents on top. A tap on an ancestor puts that one at the foot of the tree. */
import { useState } from 'react';
import { birthOf, generation, treeOf, type Tree } from '@/core/breed';
import { Button, Icon } from '@/ui';
import { nameOf, Portrait, type Album } from './Picture';

function Branch({ t, deep, album, onPick, foot, side }: { t: Tree; /** the first or the second of a pair */ side?: 'a' | 'b'; deep: number; album: Album; onPick: (id: string) => void; foot?: boolean }) {
  const name = nameOf(t.id, album), born = !!t.parents, shown = born && deep > 0;
  return (
    <div className="br-branch" data-born={shown || undefined}>
      {shown && <div className="br-branch__up">{t.parents!.map((p, k) => <Branch key={k} t={p} side={k ? 'b' : 'a'} deep={deep - 1} album={album} onPick={onPick} />)}</div>}
      <div className="br-kin">
        {foot ? <span className="br-kin__card" data-foot="true"><Portrait id={t.id} album={album} /><span>{name}</span></span>
          : <button type="button" className="br-kin__card" onClick={() => onPick(t.id)} disabled={!born} title={born ? `${name}: see the parents` : undefined}><Portrait id={t.id} album={album} as={born ? undefined : side} /><span>{name}</span>{born && deep === 0 && <span className="br-kin__more" aria-label="has parents too"><Icon name="breed" size={14} /></span>}</button>}
      </div>
    </div>
  );
}

export function FamilyTree({ id, album, onLitter }: { id: string; album: Album; /** to the litter somebody was born in */ onLitter: (id: string) => void }) {
  const [path, setPath] = useState<string[]>([id]), at = path[path.length - 1], birth = birthOf(at), older = generation(id);
  if (!birth) return <p className="ht-note">{nameOf(at, album)} begins a family.</p>;
  return (
    <div className="br-tree">
      {path.length > 1 && <Button size="sm" onClick={() => setPath(path.slice(0, -1))}><Icon name="chevron-left" size={16} /> Back to {nameOf(path[path.length - 2], album)}</Button>}
      <Branch t={treeOf(at)} deep={2} album={album} onPick={(x) => setPath([...path, x])} foot />
      <p className="ht-note">Born in litter {birth.litter}{older > 1 ? `, ${older} generations after the first of the family` : ''}. {generation(at) > 1 && 'Tap a parent to follow the line further back.'}</p>
      {path.length > 1 && <Button size="sm" icon="grid" onClick={() => onLitter(at)}>To the litter of {nameOf(at, album)}</Button>}
    </div>
  );
}

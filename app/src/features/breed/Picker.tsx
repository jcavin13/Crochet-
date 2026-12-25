/** Who is to be the parent: one of the usual ones, somebody met before, or a design of one's own. */
import { useMemo } from 'react';
import { SPECIES, LOOKS } from '@/core/animal';
import { FIRST_DOILIES } from '@/core/breed';
import type { DoilySpec } from '@/core/generate';
import { cleanDesign } from '@/features/animals/state';
import { useLibrary } from '@/store';
import { Button, Dialog } from '@/ui';
import { nameOf, Portrait, type Album } from './Picture';
import { adopt, plainName, randomDoily, type BreedState } from './state';

export function Picker({ open, state, place, album, onPick, onClose }: { open: boolean; state: BreedState; place: 'a' | 'b'; album: Album; onPick: (id: string, state?: BreedState) => void; onClose: () => void }) {
  const { of } = state, pair = state[of], taken = pair[place === 'a' ? 'b' : 'a'], now = pair[place], records = useLibrary((s) => s.records);
  const mine = useMemo(() => (!open ? [] : Object.values(records).sort((x, y) => y.updatedAt - x.updatedAt).flatMap((r): { key: string; title: string; take: () => { state: BreedState; id: string } }[] => {
    const i = r.design?.input as { design?: unknown; spec?: DoilySpec } | undefined;
    if (of === 'animals' && r.design?.generator === 'animal') { const design = cleanDesign(i?.design); return design ? [{ key: r.id, title: r.title || design.title, take: () => adopt(state, { of: 'animals', design: { ...design, title: r.title || design.title } }) }] : []; }
    if (of === 'doilies' && r.design?.generator === 'doily' && Array.isArray(i?.spec?.rounds)) return [{ key: r.id, title: r.title || 'Doily', take: () => adopt(state, { of: 'doilies', spec: { ...i!.spec!, title: r.title || i!.spec!.title } }) }];
    return [];
  }).slice(0, 12)), [open, records, of, state]);
  const first: readonly string[] = of === 'animals' ? SPECIES : FIRST_DOILIES.map((p) => p.id), met = state.met[of].filter((x) => x !== taken);
  const card = (id: string, label: string) => (
    <li key={id}><button type="button" className="br-card" aria-current={id === now ? 'true' : undefined} disabled={id === taken} onClick={() => onPick(id)}><Portrait id={id} album={album} lazy={!open} /><span className="br-card__name">{label}</span></button></li>
  );
  return (
    <Dialog open={open} onClose={onClose} sheet className="br-dialog" title={place === 'a' ? 'The first parent' : 'The second parent'}>
      {of === 'doilies' && <p><Button icon="sparkle" onClick={() => onPick(randomDoily())}>A surprise: one nobody has seen</Button></p>}
      {met.length > 0 && <><h3 className="ht-h2">Met before</h3><ul className="br-cards">{met.map((id) => card(id, nameOf(id, album)))}</ul></>}
      <h3 className="ht-h2">{of === 'animals' ? 'The sixteen animals' : 'Doilies to begin with'}</h3>
      <ul className="br-cards">{first.map((id) => card(id, of === 'animals' ? LOOKS[id as (typeof SPECIES)[number]].title : plainName(id, state.own) ?? id))}</ul>
      {mine.length > 0 && <><h3 className="ht-h2">Your own, from My patterns</h3><ul className="br-own">{mine.map((m) => <li key={m.key}><Button onClick={() => { const t = m.take(); if (t.id !== taken) onPick(t.id, t.state); }}>{m.title}</Button></li>)}</ul></>}
    </Dialog>
  );
}

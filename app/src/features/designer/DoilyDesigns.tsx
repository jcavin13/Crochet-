/** The premade doilies: seven groups, one row of cards; the groups are the filters behind "All". */
import { memo, useMemo } from 'react';
import { DesignRow, type DesignCard, type DesignFilter } from '@/app/DesignerShell';
import { frozenManifest } from '@/app/frozen/frozen';
import { AFTER_PINS, type AfterPin } from '@/app/frozen/after';
import doilyTexts from '@/app/frozen/texts/doily';
import { MOTIFS, PRESETS } from '@/core/generate';
import { DOILY_RECIPES } from '@/core/generate/mandala/recipes';
import { OFFERED_DOILY_RECIPES } from '@/core/generate/mandala/recipes4';
import { ROUND_RECIPES } from '@/core/generate/mandala/recipes5';
import { OVAL_PRESETS } from '@/core/generate/oval';
import { CATALOGUE3_PRESETS } from '@/core/generate/vintage/catalogue3-presets';
import type { Catalogue } from '@/core/mine/catalogue';
import { useCopy } from '@/store';
import { CardChart } from './DoilyPicture';
import { afterPick, ovalPick, presetPick, type DesignerState } from './state';
import { afterPieces, shortBook } from './vintage';

export type Group = 'own' | 'recipes' | 'checked' | 'catalogue' | 'ovals' | 'growth' | 'after';
export interface Premade {
  id: string; label: string; group: Group;
  /** in short, on its card: "12 repeats, 9 rounds" */ sub: string;
  /** what it is made of and after whom */ blurb: string;
  /** what taking it does to the page */ take: (s: DesignerState) => Partial<DesignerState>;
}
/** The committed text of each (data/presets), which is also what the page shows when it is taken. */
const FILE = new Map(frozenManifest.presets.filter((e) => e.designer === 'doily').map((e) => [e.id, e.file]));
export const textOf = (id: string): string | undefined => doilyTexts[FILE.get(id) ?? ''];
/** "12 repeats, 9 rounds", counted as the finished pattern numbers them. */
function inShort(id: string, repeats?: number): string {
  const n = Math.max(0, ...[...(textOf(id) ?? '').matchAll(/^Rnds? (?:\d+-)?(\d+)/gm)].map((m) => Number(m[1])));
  return [repeats === undefined ? 'oval' : `${repeats} repeats`, ...(n ? [`${n} rounds`] : [])].join(', ');
}
/** What a recipe says beside its blurb. */
const turned = (mirror?: boolean) => (mirror === false ? ' It turns one way, without mirroring.' : '');

const FIRST: readonly Premade[] = [
  ...PRESETS.map((p): Premade => ({ id: p.id, label: p.label, group: 'own', sub: inShort(p.id, p.spec.symmetry), blurb: p.blurb, take: (s) => presetPick(p, 'classic', s) })),
  ...([['recipes', DOILY_RECIPES], ['checked', OFFERED_DOILY_RECIPES]] as const).flatMap(([group, list]) => list.map((p): Premade => ({
    id: p.id, label: p.label, group, sub: inShort(p.id, p.spec.symmetry),
    blurb: `${p.blurb}${group === 'checked' && p.spec.mirror !== false ? ' Every round mirrors itself.' : turned(p.spec.mirror)} Recipe ${p.recipe.n}${p.recipe.fit === 'adapted' ? ', adapted' : ''}.`, take: (s) => presetPick(p, 'recipe', s),
  }))),
  ...CATALOGUE3_PRESETS.map((p): Premade => ({ id: p.id, label: p.label, group: 'catalogue', sub: inShort(p.id, p.spec.symmetry), blurb: `${p.blurb} Every round mirrors itself. Its special round: ${MOTIFS[p.layer].label.toLowerCase()}.`, take: (s) => presetPick(p, 'recipe', s) })),
  ...OVAL_PRESETS.map((p): Premade => ({ id: p.id, label: p.label, group: 'ovals', sub: inShort(p.id), blurb: `${p.blurb} ${p.oval.length} stitches of straight side.`, take: () => ovalPick(p) })),
  ...ROUND_RECIPES.map((p): Premade => ({ id: p.id, label: p.label, group: 'growth', sub: inShort(p.id, p.spec.symmetry), blurb: `${p.blurb}${turned(p.spec.mirror)}`, take: (s) => presetPick(p, 'recipe', s) })),
];
/** A rebuild of a vintage piece; what the catalogue knows of the piece is added when it has loaded. */
function rebuilt(pin: AfterPin, cat: Catalogue | null): Premade {
  const p = cat?.patterns.find((x) => x.slug === pin.slug), r = pin.recon, later = AFTER_PINS.filter((x) => x.slug === pin.slug).at(-1)?.id !== pin.id;
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1), say = p && (p.short.includes(':') ? p.short.split(':').slice(1).join(':').trim() : p.note);
  return {
    id: pin.id, label: pin.label, group: 'after', sub: p ? `${shortBook(p.book)} ${p.year ?? ''}`.trim() : inShort(pin.id, r.spec.symmetry),
    blurb: `${say ? `${cap(say).replace(/\.?$/, '.')} ` : ''}Rebuilt from the app's own rounds, not the original: ${r.exact === r.total ? `all ${r.total} rounds exactly as written` : `${r.exact} of ${r.total} rounds exactly as written, ${r.technique} in the same technique`}.${later ? ' An earlier rebuild.' : ''}`,
    take: () => afterPick(pin.id, r),
  };
}
/** All of them in the order of the row. The rebuilt pieces are oldest first once the catalogue has told their years. */
export function premade(cat: Catalogue | null): Premade[] {
  const pins = cat ? afterPieces(cat).flatMap((p) => AFTER_PINS.filter((x) => x.slug === p.slug)) : AFTER_PINS;
  return [...FIRST, ...pins.map((p) => rebuilt(p, cat))];
}
const NAMES = new Set([...FIRST.map((p) => p.take({ lacy: 0 } as DesignerState).title), ...AFTER_PINS.map((p) => p.recon.spec.title)].filter(Boolean));
/** The name the person gave; none, if the name came with a premade design. */
export const ownTitle = (s: Pick<DesignerState, 'title'>): string => (NAMES.has(s.title) ? '' : s.title);
export const usePremade = (cat: Catalogue | null): Premade[] => useMemo(() => premade(cat), [cat]);

const GROUPS: readonly { value: Group; label: string; say: string }[] = [
  { value: 'own', label: 'Made for this app', say: 'From a little coaster in five rounds to webs, shells and roses.' },
  { value: 'recipes', label: 'Old ornament', say: 'After traditional round ornament and the lace books.' },
  { value: 'checked', label: 'Old ornament, checked', say: 'The same, with every round placed about the mirror lines, or turned on purpose where its stitches lean one way.' },
  { value: 'catalogue', label: 'Special rounds', say: 'Lily fans, star lattice, columns of insertion, gathered spikes.' },
  { value: 'ovals', label: 'Ovals', say: 'A chain worked round both sides, with the increases at the ends.' },
  { value: 'growth', label: 'As in old books', say: 'They grow the way the old pattern books do, and have their figures.' },
  { value: 'after', label: 'After old pieces', say: 'Rebuilt from the app’s own rounds after vintage pieces: not the originals. Each opens with a comparison.' },
];
export const filtersOf = (all: readonly Premade[]): DesignFilter[] => {
  const group = new Map(all.map((p) => [p.id, p.group]));
  return [{ value: 'all', label: 'All', say: 'Pick one, then change it round by round. Yarn and hook stay as you have them.', has: () => true }, ...GROUPS.map((g) => ({ ...g, has: (id: string) => group.get(id) === g.value }))];
};

export const Designs = memo(function Designs({ all, now, onPick }: { all: readonly Premade[]; now?: string; onPick: (p: Premade) => void }) {
  const copy = useCopy(), filters = useMemo(() => filtersOf(all), [all]);
  const cards = useMemo(() => all.map((p): DesignCard => ({ id: p.id, label: p.label, sub: p.sub, title: copy(p.blurb), picture: <CardChart id={p.id} text={textOf(p.id)} /> })), [all, copy]);
  return <DesignRow now={now} filters={filters} onPick={(id) => onPick(all.find((p) => p.id === id)!)} designs={cards} />;
});

/** Everything there is to make for a village: each different piece, how many of it, and the yarn of all together. Pure. */
import type { PieceDesign, Village } from '@/core/village';
import { inksOf, keyOf, type Answer, type Built } from './build';
import { textFor } from './Scene';

export interface Item { piece: number; design: PieceDesign; count: number; text: string; built?: Built; error?: string }
export interface YarnSum { weight: string; label: string; hook: number; name: string; hex: string; meters: number; grams: number }

export function itemsOf(v: Village, made: ReadonlyMap<string, Answer>): Item[] {
  return v.pieces.map((design, piece): Item => {
    const a = made.get(keyOf(design)); let text = '', error = a && !a.ok ? a.message : undefined;
    try { text = textFor(design); } catch (e) { error = e instanceof Error ? e.message : String(e); }
    return { piece, design, count: v.stands.filter((s) => s.piece === piece).length, text, ...(a?.ok ? { built: a.built } : {}), ...(error ? { error } : {}) };
  }).filter((i) => i.count > 0);
}
/** Yarn by thickness and colour; the same colour under one name counts as one yarn. */
export function yarnOfAll(items: readonly Item[]): YarnSum[] {
  const out = new Map<string, YarnSum>();
  for (const i of items) if (i.built) {
    const inks = inksOf(i.text), p = i.built.plan.params;
    for (const u of i.built.yarn) {
      const c = inks[u.key] ?? { name: 'Yarn', hex: '#cfc6b6' }, k = `${p.yarn_weight}|${c.hex}`, s = out.get(k) ?? { weight: p.yarn_weight, label: p.label.replace(/,.*$/, ''), hook: p.hook_mm, name: c.name, hex: c.hex, meters: 0, grams: 0 };
      s.meters += u.meters * i.count; s.grams += u.grams * i.count; out.set(k, s);
    }
  }
  return [...out.values()].sort((a, b) => (a.weight === b.weight ? b.meters - a.meters : a.weight < b.weight ? -1 : 1));
}
export const stitchesOf = (items: readonly Item[]) => items.reduce((s, i) => s + (i.built?.stitches ?? 0) * i.count, 0);

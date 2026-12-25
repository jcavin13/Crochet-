/** A pattern of several pieces in words, the way all pieces of the village are written. */
import { hookLabel } from '../amigurumi';
import { paramSetById, type ParamSet } from '../params';
import type { Ink, PieceText } from './types';

export interface TextSpec {
  title: string; params: ParamSet; source: string; notes: string;
  colours: { key: string; ink: Ink }[];
  pieces: PieceText[];
  before?: string[];
  /** after the make lines: how the pieces go together */
  after?: string[];
}
export function textOf(t: TextSpec): string {
  const all = t.pieces.flatMap((p) => p.lines).concat(t.after ?? []).join('\n'), used = t.colours.filter((c) => new RegExp(`\\(${c.key}\\)|\\bin ${c.key}\\b`).test(all));
  const head = [`title: ${t.title}`, 'terms: US', 'notation: 2', `yarn: ${t.params.yarn_weight}`, `hook: ${hookLabel(t.params.hook_mm)}`, ...(paramSetById(t.params.id) ? [`params: ${t.params.id}`] : []),
    `colors: ${used.map((c) => `${c.key} ${c.ink.name} ${c.ink.hex}`).join('; ')}`, `source: ${t.source}`, 'license: CC0-1.0', `notes: ${t.notes}`];
  const out = [...head, '', ...(t.before ?? [])];
  for (const p of t.pieces) out.push('', `piece ${p.name}:`, ...(p.before ?? []).map((b) => `# ${b}`), ...p.lines);
  out.push('', ...t.pieces.flatMap((p) => (p.times && p.times > 1 ? Array.from({ length: p.times }, (_, k) => `make ${p.name} ${k + 1}: ${p.name}.`) : [`make ${p.name}: ${p.name}.`])));
  if (t.after?.length) out.push('', ...t.after);
  return `${out.join('\n')}\n`;
}

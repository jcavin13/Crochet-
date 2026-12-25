/** Pictures of the pieces as they come, taken from the page's own 3D view by scripts/maths-cards.mjs. */
import type { PieceId } from '@/core/maths';

const FILES = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' });
export const pictureOf = (p: PieceId): string | undefined => FILES[`./pictures/${p}.webp`];
export const pictured = (): string[] => Object.keys(FILES).map((f) => f.replace(/^.*\/|\.webp$/g, ''));

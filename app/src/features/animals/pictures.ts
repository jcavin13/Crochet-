/** Pictures of the sixteen animals as they come, taken from the page's own 3D view by scripts/animal-cards.mjs. */
import type { Species } from '@/core/animal';

const FILES = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' });
export const pictureOf = (s: Species): string | undefined => FILES[`./pictures/${s}.webp`];
export const pictured = (): string[] => Object.keys(FILES).map((f) => f.replace(/^.*\/|\.webp$/g, ''));

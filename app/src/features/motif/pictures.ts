/**
 * Pictures of the premade squares and layouts, drawn by the page's own drawing and kept as files (scripts/motif-cards.ts), so that the rows
 * of designs are there at once. A design without one is shown by its outline, so a new design needs nothing here.
 */
const FILES = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' });
export const pictureOf = (id: string): string | undefined => FILES[`./pictures/${id}.webp`];
export const pictured = (): string[] => Object.keys(FILES).map((f) => f.replace(/^.*\/|\.webp$/g, ''));

/**
 * Pictures of the premade mandalas in their own yarn and colours, drawn by RingPreview and kept as files (scripts/mandala-cards.ts), so that the
 * row of designs is there at once. A design without one is drawn on the page, so a new design needs nothing here.
 */
const FILES = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' });
export const pictureOf = (id: string): string | undefined => FILES[`./pictures/${id}.webp`];
export const pictured = (): string[] => Object.keys(FILES).map((f) => f.replace(/^.*\/|\.webp$/g, ''));

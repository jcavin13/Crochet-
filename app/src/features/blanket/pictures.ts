/**
 * Pictures of the blankets to start from, drawn by the page's own preview and kept as files (scripts/blanket-cards.ts), so that the row of
 * designs is there at once: to work one out takes up to a second. A design without a picture shows its colours, so a new one needs nothing here.
 */
const FILES = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' });
export const pictureOf = (id: string): string | undefined => FILES[`./pictures/${id}.webp`];
export const pictured = (): string[] => Object.keys(FILES).map((f) => f.replace(/^.*\/|\.webp$/g, ''));

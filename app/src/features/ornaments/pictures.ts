/**
 * Pictures of the designs in yarn, taken from the app's own "On a form" view by scripts/form-cards.mjs. A design without one is shown by its
 * quick drawing, so a new design needs nothing here.
 */
const FILES = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' });
export const pictureOf = (id: string): string | undefined => FILES[`./pictures/${id}.webp`];
export const pictured = (): string[] => Object.keys(FILES).map((f) => f.replace(/^.*\/|\.webp$/g, ''));

/** Pictures of the ready villages, taken from the page itself (scripts/village-cards.mjs). */
const ALL = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' });
export const readyPicture = (id: string): string | undefined => ALL[`./pictures/${id}.webp`];

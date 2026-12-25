/**
 * The pictures of what one can make (app/makes.ts), all of them the app's own: those of the lace balls, the ornaments, the animals and the shawls
 * from their designers, the others made by scripts/design-cards.mjs. Each is loaded when its card comes into sight.
 */
import { pictureOf as animal } from '@/features/animals/pictures';
import { pictureOf as ball } from '@/features/balls/pictures';
import { pictureOf as maths } from '@/features/maths/pictures';
import { pictureOf as form } from '@/features/ornaments/pictures';
import { readyPicture as village } from '@/features/village/pictures';
import shawl from '@/features/shawls/card.webp';

const OWN = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' });

export function pictureFor(pic: string): string | undefined {
  const [from, id] = pic.split(':');
  return from === 'own' ? OWN[`./pictures/${id}.webp`] : from === 'ball' ? ball(id) : from === 'form' ? form(id) : from === 'shawl' ? shawl : from === 'village' ? village(id) : from === 'maths' ? maths(id as Parameters<typeof maths>[0]) : animal(id as Parameters<typeof animal>[0]);
}

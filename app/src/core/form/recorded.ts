/**
 * For tests only: the texts of the designs as they came out last (recorded/<id>.cro), so that they can be looked at without working each of
 * them out again. They are not presets and nothing is promised about them: when a design is meant to change, record them anew with
 *   RECORD=1 npx vitest run src/core/form/recorded.test.ts
 * and look at what has changed. FORMS=all works out every design and compares, which takes some minutes.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const pathOf = (id: string): string => fileURLToPath(new URL(`./recorded/${id}.cro`, import.meta.url));
export const recorded = (id: string): string => readFileSync(pathOf(id), 'utf8');

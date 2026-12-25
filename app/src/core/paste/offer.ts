/** Text put into the strict editor: is it a pattern in ordinary words that the reader could take? */
import { compilePattern } from '../notation';
import { readPattern } from './read';

export function wantsReading(text: string): boolean {
  if (compilePattern(text).pattern) return false;
  const r = readPattern(text);
  return r.ok && r.read >= 1 && r.read * 2 >= r.total;
}

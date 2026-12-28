import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (f: string) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');

describe('the counter on a phone on its side', () => {
  const lying = /const LYING = '([^']+)'/.exec(read('CounterScreen.tsx'))![1], css = read('along/along.css');
  it('what is shown and how it is laid out change at the same line', () => {
    expect(css).toContain(`@media ${lying} {`);
  });
  it('is never at once the layout for a computer', () => {
    const wide = /const WIDE = '([^']+)'/.exec(read('CounterScreen.tsx'))![1], n = (q: string, k: string) => Number(new RegExp(`${k}: (\\d+)px`).exec(q)![1]);
    expect(n(wide, 'min-height')).toBeGreaterThan(n(lying, 'max-height'));
  });
});

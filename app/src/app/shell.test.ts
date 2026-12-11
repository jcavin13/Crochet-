// App pass H2: the phone tab bar and top bar are opaque, so page text never shows through them.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(fileURLToPath(new URL('./shell.css', import.meta.url)), 'utf8');
const rule = (sel: string) => {
  const i = css.lastIndexOf(`${sel} {`); // the phone rule comes last
  expect(i, sel).toBeGreaterThan(-1);
  return css.slice(i, css.indexOf('}', i));
};

describe('phone bars', () => {
  it('the bottom tab bar has an opaque background', () => {
    const r = rule('.shell-tabs');
    const bg = /background:\s*([^;]+);/.exec(r)?.[1].trim();
    expect(bg).toBe('var(--surface)');
    expect(r).not.toMatch(/background:[^;]*transparent/);
  });
  it('the top bar too', () => {
    expect(/background:\s*([^;]+);/.exec(rule('.shell-top'))?.[1].trim()).toBe('var(--bg)');
  });
});

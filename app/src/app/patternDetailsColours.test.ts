import { describe, expect, it } from 'vitest';
import { headerDetails } from './patternDetails';

describe('the colours line in the pattern details', () => {
  it('names every colour, not only those before the first hex code; a comment still ends a line', () => {
    const rows = headerDetails('title: Hat\ncolors: A Slate #4f6272; B Oat #eadfc8; C Rust #b85c38\nyarn: worsted-4 # any brand');
    expect(rows.find((r) => r.label === 'Colours')?.value).toBe('A Slate, B Oat, C Rust');
    expect(JSON.stringify(rows)).not.toContain('any brand');
  });
});

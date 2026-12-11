// App pass D3: the designers say "variation", never "seed", on screen.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PlanPicker } from './Colours';

describe('mandala colour plan', () => {
  it('the shuffle button names a variation, not a seed', () => {
    const html = renderToStaticMarkup(<PlanPicker plan={{ kind: 'random', seed: 48271 }} keys={3} onChange={() => {}} />);
    const visible = html.replace(/<[^>]*>/g, ' ');
    expect(visible).toContain('Shuffle colours (variation 48271)');
    expect(visible).not.toMatch(/\bseed\b/i);
  });
});

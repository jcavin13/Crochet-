// Shape badges must not claim more than the check found (audit 3.4): a qualified result says its
// hedge in words and is drawn hollow, a plain one is unchanged.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ShapeBadge } from './components';

const html = (el: React.ReactElement) => renderToStaticMarkup(el);

describe('ShapeBadge', () => {
  it('plain badges keep their short label', () => {
    expect(html(<ShapeBadge shape="flat" />)).toContain('>Flat<');
    expect(html(<ShapeBadge shape="flat" />)).not.toContain('ui-badge--hedged');
  });
  it('qualified badges say the hedge and are drawn hollow', () => {
    const cases: [Parameters<typeof ShapeBadge>[0], string][] = [
      [{ shape: 'flat', qualifier: 'after-blocking' }, 'Flat after blocking'],
      [{ shape: 'flat', qualifier: 'loose-loops' }, 'Flat (loose loops)'],
      [{ shape: 'cup', qualifier: 'tendency' }, 'Tends to cup'],
      [{ shape: 'ruffle', qualifier: 'expected' }, 'Meant to ruffle'],
    ];
    for (const [props, label] of cases) {
      const out = html(<ShapeBadge {...props} />);
      expect(out).toContain(label);
      expect(out).toContain('ui-badge--hedged');
    }
  });
});

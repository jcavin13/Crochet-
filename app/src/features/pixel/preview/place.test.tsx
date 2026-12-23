/** On a wide screen the yarn view stands beside the grid; the open tool's buttons must show all the same. */
import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { paramSetById } from '@/core/params';
import { PIXEL_EXAMPLES } from '@/core/pixel';
import { YarnPreview } from './YarnPreview';

it('keeps the buttons of the open tool under the drawing when the yarn view is not there', () => {
  const html = renderToStaticMarkup(
    <YarnPreview grid={PIXEL_EXAMPLES[0].build()} params={paramSetById('worsted-4_5.0mm')!} place="under"><b>tool buttons</b></YarnPreview>,
  );
  expect(html).toBe('<b>tool buttons</b>');
});

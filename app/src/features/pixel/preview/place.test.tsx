/** On a wide screen the yarn view stands beside the grid in the painting room; the open tool's buttons must show all the same. */
import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { PixelEditor } from '../PixelEditor';
import { initialPixelState } from '../state';

it('keeps the buttons of the open tool in the room, before the yarn view', () => {
  for (const [tool, buttons] of [['select', 'aria-label="Selected part"'], ['stamp', 'aria-label="Stamps"']] as const) {
    const html = renderToStaticMarkup(<MemoryRouter><PixelEditor state={{ ...initialPixelState(), tool }} setState={() => {}} painting /></MemoryRouter>), room = html.slice(html.indexOf('<dialog class="px-room"'));
    expect(room.indexOf(buttons), tool).toBeGreaterThan(0);
    expect(room.indexOf('drawn as crocheted fabric'), tool).toBeGreaterThan(room.indexOf(buttons));
  }
});

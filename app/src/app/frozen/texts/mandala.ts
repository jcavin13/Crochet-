// The mandala designer's frozen preset texts (data/presets/mandala/), bundled with its page only.
import { textsByPath } from '../frozen';

export default textsByPath(import.meta.glob<string>('../../../../../data/presets/mandala/*.cro', { query: '?raw', import: 'default', eager: true }));

// The blanket designer's frozen preset texts (data/presets/blanket/), bundled with its page only.
import { textsByPath } from '../frozen';

export default textsByPath(import.meta.glob<string>('../../../../../data/presets/blanket/*.cro', { query: '?raw', import: 'default', eager: true }));

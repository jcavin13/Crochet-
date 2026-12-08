// The edging designer's frozen preset texts (data/presets/edging/), bundled with its page only.
import { textsByPath } from '../frozen';

export default textsByPath(import.meta.glob<string>('../../../../../data/presets/edging/*.cro', { query: '?raw', import: 'default', eager: true }));

// The motif designer's frozen preset texts (data/presets/motif/), bundled with its page only.
import { textsByPath } from '../frozen';

export default textsByPath(import.meta.glob<string>('../../../../../data/presets/motif/*.cro', { query: '?raw', import: 'default', eager: true }));

// The doily designer's frozen preset texts (data/presets/doily/), bundled with its page only.
import { textsByPath } from '../frozen';

export default textsByPath(import.meta.glob<string>('../../../../../data/presets/doily/*.cro', { query: '?raw', import: 'default', eager: true }));

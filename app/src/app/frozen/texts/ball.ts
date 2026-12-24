// The lace ball designer's frozen preset texts (data/presets/ball/), bundled with its page only. Empty until they are frozen.
import { textsByPath } from '../frozen';

export default textsByPath(import.meta.glob<string>('../../../../../data/presets/ball/*.cro', { query: '?raw', import: 'default', eager: true }));

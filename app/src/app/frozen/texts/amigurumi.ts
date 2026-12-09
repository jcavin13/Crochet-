// The amigurumi designer's frozen preset texts (data/presets/amigurumi/), bundled with its page only.
import { textsByPath } from '../frozen';

export default textsByPath(import.meta.glob<string>('../../../../../data/presets/amigurumi/*.cro', { query: '?raw', import: 'default', eager: true }));

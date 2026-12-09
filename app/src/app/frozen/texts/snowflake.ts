// The snowflake designer's frozen preset texts (data/presets/snowflake/), bundled with its page only.
import { textsByPath } from '../frozen';

export default textsByPath(import.meta.glob<string>('../../../../../data/presets/snowflake/*.cro', { query: '?raw', import: 'default', eager: true }));

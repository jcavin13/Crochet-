import { describe } from 'vitest';
import { tripwire } from './tripwire';

describe('frozen presets: snowflake', () => tripwire('snowflake'));

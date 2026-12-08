import { describe } from 'vitest';
import { tripwire } from './tripwire';

describe('frozen presets: blanket', () => tripwire('blanket'));

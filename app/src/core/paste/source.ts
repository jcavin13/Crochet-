/** The `source:` line of a pattern that came in by pasting; the share buttons look for it. */
export const PASTED_SOURCE = 'pasted in; your own copy, for your own use';
export const isPasted = (text: string): boolean => /^source:\s*pasted in;/im.test(text);

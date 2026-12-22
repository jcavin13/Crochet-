// A short fingerprint of a saved value, to tell whether it is still the one this tab last saw.
// (cyrb53, a 53-bit string hash; the length is added to make a chance match rarer still.)
export function sumText(s: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${s.length.toString(36)}.${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}

export const json = (v: unknown): string => JSON.stringify(v) ?? 'undefined';
export const sumOf = (v: unknown): string => sumText(json(v));

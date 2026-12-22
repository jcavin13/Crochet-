// Share links that carry the pattern text itself (seed contract, decision 65, guarantee 2): a link
// opens exactly the pattern it was made from, whatever version of the app opens it, because it
// holds the .cro text — never a generator, a preset id or a seed.
//
//   #/shared?p=z<base64url(deflate-raw(UTF-8 text))>   (u<base64url(UTF-8 text)> where the browser
//                                                       has no CompressionStream)
//
// Older links that name a seed or a preset (#/designer?kind=doily&vintage=1&seed=…, ?preset=…,
// ?demo=…) keep working as before; they open a designer, not a frozen pattern.

export const SHARE_PATH = '/shared';
/** Longest text a link may carry (decoded), a guard against a hostile or broken link. */
export const SHARE_MAX_CHARS = 2_000_000;
const TOO_BIG = 'This link carries more than a pattern can hold.';

const b64url = (bytes: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s: string): Uint8Array => {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('not base64url');
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

class TooBig extends Error {}

/** Run bytes through a stream, giving up as soon as more than `max` bytes have come out. */
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, max = Infinity): Promise<Uint8Array> {
  const reader = (new Blob([bytes as BlobPart]).stream().pipeThrough(stream) as ReadableStream<Uint8Array>).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { void reader.cancel().catch(() => {}); throw new TooBig(); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const canCompress = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

/** The `p=` value for a text: compressed where the browser can, plain otherwise. */
export async function encodeShare(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  if (canCompress()) return 'z' + b64url(await pipe(bytes, new CompressionStream('deflate-raw')));
  return 'u' + b64url(bytes);
}

/** The text a `p=` value carries. Throws a plain-language error on a damaged or unknown link. */
export async function decodeShare(p: string): Promise<string> {
  const kind = p[0], body = p.slice(1);
  let bytes: Uint8Array;
  try {
    if (kind === 'u') bytes = fromB64url(body);
    else if (kind === 'z') {
      if (!canCompress()) throw new Error('This browser cannot open compressed links.');
      bytes = await pipe(fromB64url(body), new DecompressionStream('deflate-raw'), SHARE_MAX_CHARS);
    } else throw new Error('unknown kind');
  } catch (e) {
    if (e instanceof TooBig) throw new Error(TOO_BIG);
    throw new Error(e instanceof Error && /browser/.test(e.message) ? e.message : 'This link is damaged or incomplete — ask for it again, or for the pattern text.');
  }
  if (bytes.length > SHARE_MAX_CHARS) throw new Error(TOO_BIG);
  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  if (!text.trim()) throw new Error('This link carries an empty pattern.');
  return text;
}

/** The app-relative address of a share link (`/shared?p=…`), for the router. */
export async function shareRoute(text: string): Promise<string> {
  return `${SHARE_PATH}?p=${await encodeShare(text)}`;
}

/** The full share link for this app (`https://…/#/shared?p=…`). */
export async function shareLink(text: string, location: { origin: string; pathname: string } = window.location): Promise<string> {
  return `${location.origin}${location.pathname}#${await shareRoute(text)}`;
}

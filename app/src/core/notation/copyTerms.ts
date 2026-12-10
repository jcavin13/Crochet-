/**
 * Stitch names in the app's own words (A3, issue tracker; the terms rule in features/README.md).
 *
 * The app writes its own copy — designer summaries, preset descriptions, stat lines, the
 * "sc ×" switch — in US terms. `copyIn(text, terms)` shows that copy in the reader's chosen terms:
 * with UK it renames every stitch abbreviation and full stitch name in one pass (so `sc → dc` and
 * `dc → tr` never chain), keeping capitals, plurals, `Ntog`, `fp`/`bp` and `N-dc` forms, and
 * fixing a leading "a"/"an". It is for app copy only: pattern text is never passed through it
 * (pattern text is shown as written and converted, if at all, by the printer, which is lossless).
 */
import type { Terms } from '../graph/types';

const ABBR: Record<string, string> = { sc: 'dc', hdc: 'htr', dc: 'tr', tr: 'dtr', dtr: 'trtr', trtr: 'qtr', rsc: 'rdc' };
const FULL: Record<string, string> = {
  'single crochet': 'double crochet',
  'half double crochet': 'half treble crochet',
  'double crochet': 'treble crochet',
  'treble crochet': 'double treble crochet',
  'double treble crochet': 'triple treble crochet',
  'reverse sc': 'reverse dc',
  'reverse single crochet': 'reverse double crochet',
};

// one alternation, longest first; group 1 the article, group 2 the stitch word
const RE = new RegExp(
  '\\b(?:(an?)(\\s+))?(' + [
    ...Object.keys(FULL).sort((a, b) => b.length - a.length).map((s) => s.replace(/ /g, '\\s+')),
    'sl\\s+sts?',
    '(?:fp|bp)?(?:trtr|dtr|hdc|rsc|sc|dc|tr)(?:\\d+tog|s)?',
    'sk',
  ].join('|') + ')\\b',
  'gi',
);

function caseLike(src: string, out: string): string {
  if (src.length > 1 && src === src.toUpperCase() && /[A-Z]/.test(src)) return out.toUpperCase();
  return /^[A-Z]/.test(src) ? out[0].toUpperCase() + out.slice(1) : out;
}

function convertWord(w: string): string {
  const low = w.toLowerCase().replace(/\s+/g, ' ');
  if (FULL[low]) return FULL[low];
  if (/^sl sts?$/.test(low)) return 'ss';
  if (low === 'sk') return 'miss';
  const m = /^(fp|bp)?(trtr|dtr|hdc|rsc|sc|dc|tr)(\d+tog|s)?$/.exec(low);
  if (!m) return w;
  return `${m[1] ?? ''}${ABBR[m[2]]}${m[3] ?? ''}`;
}

/** "a" or "an" before a stitch word, as it is read aloud (an sc, an ss, a dc, a treble crochet). */
function article(word: string): 'a' | 'an' {
  if (/^(sc|ss|sl|hdc|fp|rsc|rdc|sk)/i.test(word)) return 'an';
  return 'a';
}

/** App copy (written in US terms) in the given terms. US: unchanged. */
export function copyIn(text: string, terms: Terms): string {
  if (terms === 'US' || !text) return text;
  return text.replace(RE, (_all, art: string | undefined, space: string | undefined, word: string) => {
    const out = caseLike(word, convertWord(word));
    if (!art) return out;
    const a = article(out);
    return `${caseLike(art, a)}${space}${out}`;
  });
}

/** "US terms" / "UK terms". */
export const termsLabel = (terms: Terms) => `${terms} terms`;

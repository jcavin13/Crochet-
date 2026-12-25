// Pattern header lines in a crocheter's words (issues A5, A6). The stored text keeps its headers
// exactly as written; these only change how a screen shows them.

const WEIGHTS: Record<string, string> = {
  // (the names on the ball band, which the designers write: light-3 is DK, medium-4 worsted)
  'super-fine': 'Fingering', fine: 'Sport', light: 'DK', medium: 'Worsted', lace: 'Lace', thread: 'Crochet cotton', fingering: 'Fingering', sport: 'Sport', dk: 'DK', worsted: 'Worsted', aran: 'Aran', bulky: 'Bulky', 'super-bulky': 'Super bulky', jumbo: 'Jumbo',
};

const notStated = (s?: string) => !s || /^not stated\b/i.test(s.trim());

/** `worsted-4` → "Worsted (weight 4)", `thread-10` → "Crochet cotton no. 10"; prose kept as written. */
export function plainYarn(yarn?: string): string | undefined {
  if (notStated(yarn)) return undefined;
  const m = /^([a-z-]+?)-(\d+)$/i.exec(yarn!.trim());
  if (m && WEIGHTS[m[1].toLowerCase()]) {
    const w = WEIGHTS[m[1].toLowerCase()];
    return m[1].toLowerCase() === 'thread' ? `${w} no. ${m[2]}` : `${w} (weight ${m[2]})`;
  }
  return yarn!.trim();
}

/** `5.0mm` → "5.0 mm hook"; prose kept as written. */
export function plainHook(hook?: string): string | undefined {
  if (notStated(hook)) return undefined;
  const m = /^(\d+(?:\.\d+)?)\s*mm$/i.exec(hook!.trim());
  return m ? `${m[1]} mm hook` : hook!.trim();
}

/** Yarn and hook on one line, or undefined when neither is stated. */
export function plainYarnHook(h: Record<string, string>): string | undefined {
  const y = plainYarn(h.yarn), k = plainHook(h.hook);
  return y && k ? `${y}, ${k}` : y ?? k;
}

/** "original (project fixture)" → "Written for this app as a worked example". */
export function plainSource(source?: string): string | undefined {
  if (!source) return undefined;
  const s = source.trim();
  if (/^original \(project fixture\)$/i.test(s)) return 'Written for this app as a worked example';
  const m = /^original \(written for this project(?:, (\d{4}))?\)$/i.exec(s);
  if (m) return `Written for this app${m[1] ? ` (${m[1]})` : ''}`;
  return s;
}

/**
 * The licence as a reader needs it: "CC0-1.0" → "Free to use (CC0)"; a working note left in the
 * header for the maintainers — "(owner's decision, 2026-12-08)" — is not shown (issue A6).
 */
export function plainLicence(license?: string): string | undefined {
  if (!license) return undefined;
  const s = license.trim().replace(/\s*\((?:[^()]*\b)?decision\b[^()]*\)/gi, '').replace(/\s+([,;.])/g, '$1');
  if (/^CC0(-1\.0)?$/i.test(s)) return 'Free to use (CC0)';
  return s;
}

/**
 * A vintage piece's source text (data/corpus/sources) as a reader needs it: how the scan reached the
 * maintainers — "supplied as a PDF by the repository owner (batch 9, 2026-12-08)", "read from the
 * owner-supplied PDF", "under the owner's decision of 2026-12-08" — is not theirs to know. The book's
 * details, credits, licences and the pattern's own words stay; the stored file is unchanged.
 */
export function plainSourceText(text: string): string {
  return text
    .replace(/supplied\s+as\s+a\s+PDF\s+by\s+the\s+repository\s+owner(?:\s+\(batch[^()]*\))?/g, 'read from a PDF copy')
    .replace(/\bthe\s+owner-supplied\s+PDF/g, 'the PDF')
    .replace(/,\s+under\s+the\s+owner's\s+decision\s+of\s+\d{4}-\d\d-\d\d/g, '')
    .replace(/\bthe\s+owner's\s+file\s+label/g, 'the file\'s label');
}

/**
 * A pattern's note as a reader needs it (wording sweep, 2026-12-11): the maintainers' markers in the
 * vintage notes — "NEW FOR THE CORPUS:", "VINTAGE_NOTES J2", "blocked in batch 1 as V9", notation
 * section numbers such as "(3.13 `of Rnd N`)", "(dihedral order 9, D9)" — are not shown, "the
 * corpus" reads "the collection", and shouted emphasis ("INTO THE GAP") is set in lower case.
 * The stored header is unchanged.
 */
export function plainNote(note?: string): string | undefined {
  if (!note) return undefined;
  let s = note.trim()
    .replace(/^NEW FOR THE CORPUS:\s*/i, '')
    // "(…, VINTAGE_NOTES J2)" → "(…)", "(J1)" → "", "blocked: VINTAGE_NOTES J3, V8" → ""
    .replace(/[,;:]?\s*(?:blocked:\s*)?VINTAGE_NOTES\s+[A-Z]\d+(?:\s*,\s*[A-Z]\d+)*/g, '')
    .replace(/\s*\((?:[JV]\d+(?:,\s*[JV]\d+)*)\)/g, '')
    .replace(/,?\s*blocked in batch(?:es)? [\d-]+(?: as [A-Z]\d+)?/gi, '')
    .replace(/\s+of notation \d+\.\d+\s*/gi, ' ')
    .replace(/,?\s*(?:as )?(?:per )?notation \d+\.\d+(?:\s*`[^`]*`)?/gi, '')
    .replace(/\s*\(\s*\d+\.\d+\s*`[^`]*`\s*\)/g, '')
    .replace(/,?\s*\d+\.\d+\s*\)/g, ')')
    .replace(/\s*\(dihedral order \d+, D\d+\)/gi, '')
    .replace(/\bthe corpus's\b/gi, "the collection's").replace(/\bthe (vintage )?corpus\b/gi, 'the $1collection')
    .replace(/\b[A-Z]{3,}(?:[ -][A-Z]{2,})*\b/g, (w) => (/^(?:CC|BY|NC|SA|ND|USA|PDF|URL)$/.test(w) ? w : w.toLowerCase()))
    .replace(/\(\s*[,;:]?\s*\)/g, '').replace(/\(\s*[,;]\s*/g, '(').replace(/\s*[,;]\s*\)/g, ')')
    .replace(/[;,]\s*\./g, '.').replace(/\s+([,;.)])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  if (s) s = s[0].toUpperCase() + s.slice(1);
  return s || undefined;
}

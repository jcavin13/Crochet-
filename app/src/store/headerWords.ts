// Pattern header lines in a crocheter's words (issues A5, A6). The stored text keeps its headers
// exactly as written; these only change how a screen shows them.

const WEIGHTS: Record<string, string> = {
  lace: 'Lace', thread: 'Crochet cotton', fingering: 'Fingering', sport: 'Sport', dk: 'DK', worsted: 'Worsted', aran: 'Aran', bulky: 'Bulky', 'super-bulky': 'Super bulky', jumbo: 'Jumbo',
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

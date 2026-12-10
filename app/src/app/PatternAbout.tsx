// A pattern's header lines in plain words (issue A5): "Crochet cotton no. 10, 1.5 mm hook · Written
// for this app as a worked example · Free to use (CC0)" instead of "params: thread-10_1.5mm" and
// "source: original (project fixture)". The text keeps its headers; this only changes what a
// screen leads with.
import { readHeaders } from '@/store/text';
import { plainLicence, plainSource, plainYarnHook } from '@/store/headerWords';

/** The plain parts, in reading order (yarn and hook, where it comes from, licence). */
export function aboutParts(text: string): string[] {
  const h = readHeaders(text);
  return [plainYarnHook(h), plainSource(h.source), plainLicence(h.license)].filter((x): x is string => !!x);
}

/** Split a text at its first round line: the header block and the rest (nothing dropped). */
export function splitHeader(text: string): { header: string; body: string } {
  const lines = text.split('\n');
  const i = lines.findIndex((l) => /^\s*(?:rnds?|rounds?|rows?|r)\s*\d/i.test(l) || /^\s*(?:foundation|start|setup)\s*:/i.test(l) || /^\s*piece\s+.+:\s*$/i.test(l));
  if (i <= 0) return { header: '', body: text };
  return { header: lines.slice(0, i).join('\n'), body: lines.slice(i).join('\n') };
}

export function PatternAbout({ text, className }: { text: string; className?: string }) {
  const parts = aboutParts(text);
  if (!parts.length) return null;
  return <p className={`muted small pattern-about${className ? ` ${className}` : ''}`} style={{ margin: 0 }}>{parts.join(' · ')}</p>;
}

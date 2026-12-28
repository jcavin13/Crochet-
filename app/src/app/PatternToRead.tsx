/**
 * A designer's written pattern to read and to work from: the short words first, then every part under its name, the rounds with bold
 * numbers, the notes in italics; the header lines last, behind "Pattern details". No line of the text is lost: one it does not know is
 * shown as it stands. The notation itself stays in the Editor, and Copy still takes it whole.
 */
import { useMemo, type ReactNode } from 'react';
import { fullName } from '@/core/along';
import { Badge, Button } from '@/ui';
import { TermsSwitch } from './pageTerms';
import { splitHeader } from './PatternAbout';
import { TermsNote, textTermsOf } from './TermsNote';
import { WrittenText } from './WrittenText';

export interface ReadStep { kind: 'round' | 'note' | 'line'; text: string; /** "Rnd 3" */ label?: string; /** the letter of its thread */ thread?: string; /** what the round comes to: "(42 sts)" */ count?: string }
export interface ReadPart { name?: string; /** how many to make */ make: number; /** what is said before it begins */ lead: string[]; steps: ReadStep[] }
export interface ReadText { /** before the first round */ before: string[]; parts: ReadPart[]; /** after the last one */ after: ReadStep[] }

/** The text taken apart. Notes belong to what follows them: to the next round, the next part, or, after the last round, to the finishing. */
export function readText(text: string): ReadText {
  const all = text.split('\n'), blank = all.findIndex((l) => !l.trim()), head = blank < 0 ? 0 : blank, out: ReadText = { before: [], parts: [], after: [] }, count = new Map<string, number>();
  let wait: string[] = [], ended = false;
  const now = () => out.parts[out.parts.length - 1], notes = (n: string[]): ReadStep[] => n.map((t) => ({ kind: 'note', text: t }));
  for (const l of all.slice(head)) {
    if (!l.trim()) continue;
    const piece = /^piece (.+):$/.exec(l), make = /^make (.+): (.+)\.$/.exec(l), round = /^((?:Rnds?|Rounds?|Rows?) [\d-]+)(?: \(([A-Z])\))?: (.*)$/.exec(l), note = /^#\s?(.*)$/.exec(l);
    if (note) { wait.push(note[1]); continue; }
    if (piece) {
      if (out.parts.length) out.parts.push({ name: piece[1], make: 0, lead: wait, steps: [] }); else { out.before = wait; out.parts.push({ name: piece[1], make: 0, lead: [], steps: [] }); }
      wait = [];
    } else if (make) { count.set(make[2], (count.get(make[2]) ?? 0) + 1); out.after.push(...notes(wait)); wait = []; ended = true; } else {
      if (!out.parts.length) { out.before = wait; wait = []; out.parts.push({ make: 1, lead: [], steps: [] }); }
      const words = round && /^(.*[^\s]) (\([^()]*\))$/.exec(round[3]);
      const step: ReadStep = round ? { kind: 'round', label: round[1], text: words ? words[1] : round[3], ...(words ? { count: words[2] } : {}), ...(round[2] ? { thread: round[2] } : {}) } : { kind: 'line', text: l };
      (ended ? out.after : now().steps).push(...notes(wait), step); wait = [];
    }
  }
  out.after.push(...notes(wait));
  for (const p of out.parts) p.make = p.name === undefined ? 1 : count.get(p.name) ?? 1;
  return out;
}

/** The short words that occur in the rounds of a text, in the order a beginner meets them, each with what it means in the text's own terms. */
export function shortWords(text: string): [string, string][] {
  const terms = textTermsOf(text), rounds = readText(text).parts.flatMap((p) => p.steps).filter((s) => s.kind !== 'note').map((s) => `${s.text} ${s.count ?? ''}`).join(' '), has = (r: RegExp) => r.test(rounds), /* a piece worked to and fro */ rows = /^Rows? /m.test(text);
  const stitches = terms === 'UK' ? ['dc', 'htr', 'tr', 'dtr', 'trtr'] : ['sc', 'hdc', 'dc', 'tr', 'dtr', 'trtr'], sc = stitches[0], tog = [...new Set(rounds.match(/\b[a-z]+\dtog\b/g) ?? [])], skip = /\bmiss\b/.test(rounds) ? 'miss' : 'sk';
  // "hdc inc" is two of that stitch, "inc" alone two of the smallest; and stitches round the post of the one below, in front or behind
  const incOf = new RegExp(`\\b(?:${stitches.join('|')}) inc\\b`, 'g'), incs = [...new Set(rounds.match(incOf) ?? [])], bare = rounds.replace(incOf, ''), posts = [...new Set(rounds.match(/\b[fb]p(?:sc|hdc|dc|htr|tr)\b/g) ?? [])], five = terms === 'UK' ? 'tr' : 'dc';
  const all: [string, string, boolean][] = [
    ['mr', 'magic ring: a loop you can pull shut', has(/\bmr\b/)], ['ch', 'chain', has(/\bch\b/)], ['sl st', 'slip stitch', has(/\bsl st\b/)], ['ss', 'slip stitch', has(/\bss\b/)],
    ...stitches.map((s): [string, string, boolean] => [s, fullName(s, terms), has(new RegExp(`\\b${s}\\b`))]),
    ...incs.map((t): [string, string, boolean] => [t, `increase: 2 ${t.slice(0, -4)} in the same stitch`, true]), ['inc', `increase: 2 ${sc} in the same stitch`, /\binc\b/.test(bare)], ['dec', `decrease: 2 ${sc} worked together`, has(/\bdec\b/)],
    ...tog.map((t): [string, string, boolean] => { const m = /^([a-z]+)(\d)tog$/.exec(t)!; return [t, `${m[2]} ${m[1]} closed together as one`, true]; }),
    ...posts.map((t): [string, string, boolean] => [t, `${fullName(t.slice(2), terms)} round the post of the stitch below, from the ${t[0] === 'f' ? 'front' : 'back'}`, true]), ['bobble', `5 ${five} closed together in one stitch`, has(/\bbobble\b/)],
    ['puff', '3 loops drawn up in the same place and closed together', has(/\bpuff\b/)], ['picot', 'a tiny loop of 3 chains, closed to a point', has(/\bpicot\b/)],
    ['cl', 'cluster: 3 stitches in the same place, closed together', rows && has(/\bcl\b/)], ['tch', 'turning chain: the chains at the start of a row that stand for a stitch', rows && has(/\btch\b/)],
    ['pc', `popcorn: 5 ${five} (or as many as it says) in the same place, drawn together at the top`, has(/\bpc\b/)], ['2-dc cl', 'cluster: so many of that stitch in the same place, closed together', !rows && has(/-[a-z]+ cl\b/)],
    ['blo', 'into the back loop only', has(/\bblo\b/)], ['flo', 'into the front loop only', has(/\bflo\b/)],
    ['st, sts', 'stitch, stitches', has(/\bsts?\b/)], ['ch-3 sp', 'the space under 3 chains', has(/\bch-\d+ sps?\b/)], [skip, 'skip', skip === 'sk' ? has(/\bsk\b/) : true], ['join', 'slip stitch into the first stitch of the round', has(/\bjoin\b/)],
    ['*…* x5', 'work what stands between the stars 5 times', has(/\*/)], ['[…] x3', 'the same, inside a repeat', has(/\]/)], ['(42 sts)', `what the ${rows ? 'row' : 'round'} comes to when it is done`, has(/\(\d+[^()]*\)/)],
  ];
  return all.filter(([, , there]) => there).map(([a, b]) => [a, b]);
}

const ownWords = (r: ReadText, own: readonly [string, string][]) => { const used = new Set(r.parts.flatMap((p) => p.steps).filter((s) => s.kind !== 'note').flatMap((s) => s.text.split(/[^\w-]+/))); return own.filter(([w]) => used.has(w)); };

/** Rounds of a further part that are shown without being asked for; a longer part is folded, with its name and length to be seen. */
const SHORT_PART = 8;

export interface PatternToReadProps {
  text: string;
  /** what the letters of the threads stand for; with one thread there is nothing to tell apart */
  threads?: readonly { mark: string; name: string; hex: string }[];
  /** the finishing as the page sets it, in place of the notes after the last round, which say the same */
  finishing?: ReactNode;
  /** the text as the page takes it apart itself, where its notes stand otherwise: after a part, not before the next */
  read?: ReadText;
  /** short words of this page, each with what it means: shown if they occur in the rounds, in place of what the shared list says of them */
  words?: readonly [string, string][];
}
export function PatternToRead({ text, threads = [], finishing, read, words: own }: PatternToReadProps) {
  const r = useMemo(() => read ?? readText(text), [read, text]), words = useMemo(() => { const mine = own ? ownWords(r, own) : [], said = new Set(mine.map(([w]) => w)); return [...shortWords(text).filter(([w]) => !said.has(w) && !(said.has('cl') && w.endsWith(' cl'))), ...mine]; }, [text, r, own]), many = threads.length > 1;
  // (with its letter: the notes, and the changes within a round, speak of A and B)
  const ink = (mark: string) => { const t = threads.find((x) => x.mark === mark); return <span className="ptr-ink">{t && <i style={{ background: t.hex }} aria-hidden="true" />}({mark}){t && ` ${t.name}`}</span>; };
  const step = (s: ReadStep, k: number) => (s.kind === 'round'
    ? <p key={k} className="ptr-rnd"><b>{s.label}</b> {many && s.thread && <>{ink(s.thread)} </>}{s.text}{s.count && <> <span className="ptr-count">{s.count}</span></>}</p>
    : <p key={k} className={s.kind === 'note' ? 'ptr-note' : 'ptr-line'}>{s.text}</p>);
  return (
    <div className="ptr">
      <details className="ptr-fold ptr-words"><summary><b>Short words</b> <span>{words.slice(0, 7).map(([w]) => w).join(', ')}…</span></summary>
        <dl>{words.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></details>
      {r.before.length > 0 && <section aria-label="Before you start"><h3>Before you start</h3>{r.before.map((t) => <p key={t} className="ptr-note">{t}</p>)}</section>}
      {r.parts.map((p, i) => {
        const n = p.steps.filter((s) => s.kind === 'round').length, title = <>{p.name}{p.make > 1 && <span className="ptr-make">make {p.make}</span>}</>;
        const lead = p.lead.map((t) => <p key={t} className="ptr-note ptr-lead">{t}</p>);
        if (i > 0 && n > SHORT_PART) return <section key={i} aria-label={p.name}>{lead}<details className="ptr-part"><summary><h3>{title}</h3><span>{roundsOf(p)}</span></summary>{p.steps.map(step)}</details></section>;
        return <section key={i} aria-label={p.name ?? 'The rounds'}>{lead}<h3>{p.name ? title : 'The rounds'}</h3>{p.steps.map(step)}</section>;
      })}
      {finishing ?? (r.after.length > 0 && <section aria-label="When the crochet is done"><h3>When the crochet is done</h3>{r.after.map((s, k) => step(s.kind === 'note' ? { ...s, kind: 'line' } : s, k))}</section>)}
      <WrittenText headerOnly className="ptr-head" ariaLabel="The written pattern" text={splitHeader(text).header.split(/\n\s*\n/)[0]} />
    </div>
  );
}
/** "Rnd 1 to Rnd 15" of a part that is folded. */
function roundsOf(p: ReadPart): string {
  const all = p.steps.filter((s) => s.kind === 'round'), nums = (s: ReadStep) => /^(\w+?)s? ([\d]+)(?:-(\d+))?$/.exec(s.label!), a = nums(all[0]), b = nums(all[all.length - 1]);
  return a && b ? `${a[1]} ${a[2]} to ${b[3] ?? b[2]}` : `${all.length} rounds`;
}

/** The Pattern tab of a designer: whether it has been checked, in which terms, Copy; then what is needed, the warning and the pattern. */
export function PatternPanel({ ready, checked, draft, terms, termsPage, onCopy, needs, safety, children, text, ...read }: PatternToReadProps & {
  ready: boolean; /** 'Checked: every round counts out' */ checked: string; /** what it says while the pattern may still change */ draft: { badge: string; note: string };
  terms: 'US' | 'UK'; /** whose switch it is (pageTerms.tsx) */ termsPage: string; onCopy: () => void; /** what it takes, folded, with the short of it to be seen */ needs?: { now: string; body: ReactNode }; /** the whole warning, in a box of its own */ safety?: ReactNode; children?: ReactNode;
}) {
  return (<>
    <div className="ptr-top">
      <TermsSwitch page={termsPage} value={terms} />
      <Button size="sm" icon="copy" disabled={!ready} onClick={onCopy}>Copy</Button>
      {ready ? <Badge tone="ok" dot>{checked}</Badge> : <Badge tone="outline">{draft.badge}</Badge>}
    </div>
    {!ready && <p className="ds-small">{draft.note}</p>}
    <TermsNote text={text} />
    {needs && <details className="ptr-fold"><summary><b>What it takes</b> <span>{needs.now}</span></summary><div className="ptr-fold__body">{needs.body}</div></details>}
    {safety}
    <PatternToRead text={text} {...read} />
    {children}
  </>);
}

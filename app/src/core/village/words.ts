/** Small helpers for the words of a pattern: runs of stitches, and repeats found in a list of steps. */
export const sts = (n: number) => (n === 1 ? 'st' : `${n} sts`);
/** Steps, with whatever comes again right after itself written once: `*…* x3`. */
export function phrase(steps: readonly string[]): string {
  const out: string[] = [];
  for (let i = 0; i < steps.length;) {
    let best = { len: 0, times: 1, saved: 0 };
    for (let len = 1; 2 * len <= steps.length - i; len++) {
      let times = 1;
      while (steps.slice(i, i + len).every((s, k) => steps[i + times * len + k] === s)) times++;
      const saved = (times - 1) * len;
      if (times > 1 && saved > best.saved) best = { len, times, saved };
    }
    // one step ahead may begin a longer repeat: then this one stands by itself
    let later = 0;
    if (best.times > 1) for (let j = i + 1; j < i + best.len; j++) for (let len = 1; 2 * len <= steps.length - j; len++) { let t = 1; while (steps.slice(j, j + len).every((s, k) => steps[j + t * len + k] === s)) t++; later = Math.max(later, (t - 1) * len); }
    if (best.times > 1 && later <= best.saved) { out.push(`*${steps.slice(i, i + best.len).join(', ')}* x${best.times}`); i += best.len * best.times; } else out.push(steps[i++]);
  }
  return out.join(', ');
}

/** Rows or rounds, equal ones that follow each other written as one line. */
export interface Line { word: 'Rnd' | 'Row'; text: string; count?: number; colour?: string; before?: string }
export function lines(list: readonly Line[], from = 1): string[] {
  const out: string[] = [];
  let ink: string | undefined;
  for (let i = 0; i < list.length;) {
    let j = i;
    const a = list[i];
    while (j + 1 < list.length && list[j + 1].text === a.text && list[j + 1].count === a.count && list[j + 1].word === a.word && (list[j + 1].colour ?? a.colour) === a.colour && !list[j + 1].before) j++;
    if (a.before) out.push(`# ${a.before}`);
    const c = a.colour && a.colour !== ink ? ` (${a.colour})` : '';
    if (a.colour) ink = a.colour;
    out.push(`${a.word}${j > i ? `s ${from + i}-${from + j}` : ` ${from + i}`}${c}: ${a.text}.${a.count === undefined ? '' : ` (${a.count})`}`);
    i = j + 1;
  }
  return out;
}

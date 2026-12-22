/** Where a caret at `at` in `before` belongs in `after`: beside the same text, if that is still there. */
export function caretAfter(before: string, after: string, at: number): number {
  const most = Math.min(before.length, after.length);
  let start = 0;
  while (start < most && before[start] === after[start]) start++;
  if (at <= start) return at;
  let end = 0;
  while (end < most - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  if (before.length - at <= end) return after.length - (before.length - at);
  return after.length - end;
}

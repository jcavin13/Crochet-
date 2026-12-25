/**
 * Whether the browser still stands at the link to this pattern's time-lapse (`#/sim/<id>?grow=1`). Closing the view takes the `grow` out of
 * the address; but a view also closes because the person has gone to another address, and then that one must be left alone.
 */
export function atGrowLink(id: string, hash: string): boolean {
  const [path, query = ''] = hash.replace(/^#/, '').split('?');
  let there = path;
  try { there = decodeURIComponent(path); } catch { /* a damaged address is not this one */ }
  return there === `/sim/${id}` && new URLSearchParams(query).has('grow');
}

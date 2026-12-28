/** Small words of the snowflake page. */
export const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;
export const pct = (x: number) => (Math.round(Math.abs(x) * 100) === 0 ? '±0 %' : `${x >= 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)} %`);

/** The numbers of a round that were chosen so that it lies flat. */
export function describeParams(p: Record<string, unknown>): string {
  const parts: string[] = [];
  if (p.st) parts.push(String(p.st));
  if (p.per) parts.push(`${p.per} per point`);
  if (p.size) parts.push(`${p.size} dc each side of the corner`);
  if (p.corner) parts.push(`ch-${p.corner} corner`);
  if (p.gap) parts.push(`ch ${p.gap} inside`);
  if (p.side) parts.push(`${p.side} sides`);
  if (p.minorForm) parts.push(p.minorForm === 'v' ? 'V at the minor points' : 'sc at the minor points');
  if (p.fill) parts.push(`${p.fill} dc per side loop`);
  if (p.inc) parts.push(`${p.inc} inc`);
  if (p.ch) parts.push(`ch ${p.ch} loops`);
  if (p.ringCh) parts.push(`ch-${p.ringCh} ring`);
  return parts.join(' · ');
}

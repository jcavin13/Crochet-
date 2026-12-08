/** A yarn estimate's status in words: "estimated, not measured" until a swatch of your yarn is weighed. */
export function yarnStatusWords(status: 'nominal' | 'calibrated'): string {
  return status === 'calibrated' ? 'measured on your swatch' : 'estimated, not measured';
}

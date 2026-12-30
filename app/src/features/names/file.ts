/** Hands a file to the person. */
export function downloadBlob(b: Blob, name: string) {
  const url = URL.createObjectURL(b), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}

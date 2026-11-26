/**
 * The monogram on Settings > Account: the first letter or digit of the first two words of the
 * display name (or of the email when there is no name). Punctuation is skipped, so
 * "Usuario (seed)" gives "US" rather than "U(".
 */
export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((word) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? '')
    .filter((initial) => initial.length > 0)
    .slice(0, 2)
    .join('')
    .toLocaleUpperCase();
}

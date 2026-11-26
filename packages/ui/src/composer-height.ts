/**
 * The inline height the composer's textarea gets for what is typed in it.
 *
 * An empty textarea keeps its one-row height (the inline height is cleared): its `scrollHeight`
 * includes the placeholder, so measuring it grew the empty composer to fit a placeholder wrapped
 * on a narrow screen — four lines, 106 px, at 375 px wide.
 */
export function composerHeight(value: string, scrollHeight: number): string {
  return value.length === 0 ? '' : `${scrollHeight}px`;
}

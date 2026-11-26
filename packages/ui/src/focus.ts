/**
 * Focus helpers shared by the anchored panels (DropdownPanel, OverlayPanel): which controls a
 * focus trap cycles through, and where focus lands when a panel opens.
 */

const FOCUSABLE =
  'a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"]), input:not(:disabled), select, textarea';

/** Focusable controls inside `root`, skipping anything not rendered (a `hidden` subtree). */
export function focusableIn(root: ParentNode): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => element.getClientRects().length > 0,
  );
}

/**
 * Where focus lands when a panel opens: what its body marks as current (the open chat) or
 * `data-autofocus`, else the body's first control, else the first control in the panel (its
 * close button), else the panel itself. Landing on the close button first, as before, put a
 * keyboard user on "Close" and opened its tooltip over the list they came to read.
 */
export function initialFocus(panel: HTMLElement, body: HTMLElement | null): HTMLElement {
  const preferred = body?.querySelector<HTMLElement>('[data-autofocus], [aria-current="true"]');
  return preferred ?? (body ? focusableIn(body)[0] : undefined) ?? focusableIn(panel)[0] ?? panel;
}

/** Keeps Tab and Shift+Tab inside `panel`. Returns true when it moved focus itself. */
export function trapTab(event: KeyboardEvent, panel: HTMLElement): boolean {
  if (event.key !== 'Tab') return false;
  const focusable = focusableIn(panel);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first || !last) return false;
  if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
    event.preventDefault();
    last.focus();
    return true;
  }
  if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
    return true;
  }
  return false;
}

import { anchorBoxFor, placeFloating, viewportSize, type FloatingSide } from '../floating.js';
// The shared tooltip element is created here, not by a component, so its stylesheet comes
// with the action rather than with any one component.
import '../styles/tooltip.css';

/**
 * `use:tooltip` — the one tooltip behaviour in the app (design-system.md §6: every icon-only
 * control has one).
 *
 * Why it is not plain CSS any more: a tooltip positioned with `position: absolute` inside its
 * trigger is clipped by any scroller or `overflow: hidden` panel around it, is trapped under the
 * stacking context of a blurred toolbar, and has no idea where the viewport ends — the header's
 * first tooltip ran 22 px off the left edge, and a panel's Close tooltip was cut by the panel and
 * sat on top of its content. This one lives in the top layer (a manual popover; a fixed element
 * at the end of <body> where popovers are unsupported) and is placed with `placeFloating`, so it
 * flips and shifts to stay on screen.
 *
 * When it opens:
 * - on hover with a mouse or pen, after a short hover-intent delay (none when another tooltip
 *   was just showing, so sweeping along a toolbar reads each one at once);
 * - on keyboard focus only (`:focus-visible`), never on a click or a programmatic focus restore,
 *   which would leave it stuck open;
 * - never from touch: a tap is not a hover, and a tooltip left behind by a tap stays until the
 *   next tap somewhere else.
 *
 * It closes on leave, blur, any press, Escape, scroll and resize, and while `disabled` (a trigger
 * whose menu is open). Only one is ever visible.
 */
export interface TooltipParams {
  /** The tooltip text, already translated. */
  text?: string;
  /** A richer preview the component renders itself (e.g. a citation's source card). It must
   * start hidden; the action shows it by setting `data-open` and lifting it into the top layer. */
  content?: HTMLElement | null;
  /** Preferred side; it flips when that side has no room. */
  side?: FloatingSide;
  /** Keeps it closed, e.g. while the trigger's own menu is open. */
  disabled?: boolean;
}

/** Hover intent: a pointer crossing a toolbar on its way elsewhere does not light it up. */
export const TOOLTIP_DELAY_MS = 300;
/** Moving from one trigger straight to a neighbour shows the next tooltip at once. */
export const TOOLTIP_WARM_MS = 500;

/** A touch "hover" is the tap itself: showing a tooltip for it would leave it stuck open. */
export function opensOnPointer(pointerType: string): boolean {
  return pointerType === 'mouse' || pointerType === 'pen';
}

export function openDelay(now: number, lastHiddenAt: number, anotherOpen: boolean): number {
  return anotherOpen || now - lastHiddenAt < TOOLTIP_WARM_MS ? 0 : TOOLTIP_DELAY_MS;
}

interface OpenTooltip {
  hide(): void;
}

let current: OpenTooltip | null = null;
let lastHiddenAt = Number.NEGATIVE_INFINITY;
let sharedElement: HTMLDivElement | null = null;

function supportsPopover(element: HTMLElement): boolean {
  return typeof element.showPopover === 'function';
}

function textElement(): HTMLDivElement {
  if (sharedElement?.isConnected) return sharedElement;
  const element = document.createElement('div');
  element.className = 'sofee-tooltip';
  element.setAttribute('role', 'tooltip');
  if (supportsPopover(element)) element.setAttribute('popover', 'manual');
  document.body.append(element);
  sharedElement = element;
  return element;
}

function raise(element: HTMLElement): void {
  if (!element.hasAttribute('popover') || !supportsPopover(element)) return;
  try {
    if (!element.matches(':popover-open')) element.showPopover();
  } catch {
    // Not connected, or already shown by the browser: the fixed fallback still applies.
  }
}

function lower(element: HTMLElement): void {
  if (!element.hasAttribute('popover') || !supportsPopover(element)) return;
  try {
    element.hidePopover();
  } catch {
    // Already hidden.
  }
}

export function tooltip(node: HTMLElement, initial: TooltipParams) {
  let params = initial;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let hovering = false;
  let keyboardFocus = false;
  // A press hides the tooltip until the pointer leaves: clicking a button is not a request to
  // read its tooltip again.
  let pressed = false;
  let open = false;
  const self: OpenTooltip = { hide };

  function surface(): HTMLElement | null {
    if (params.content) return params.content;
    return params.text ? textElement() : null;
  }

  function cancel(): void {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  function place(element: HTMLElement): void {
    const side = params.side ?? 'bottom';
    const placement = placeFloating(
      anchorBoxFor(node, side),
      { width: element.offsetWidth, height: element.offsetHeight },
      viewportSize(),
      { side },
    );
    element.style.left = `${placement.left}px`;
    element.style.top = `${placement.top}px`;
    element.dataset.side = placement.side;
  }

  function show(): void {
    cancel();
    if (params.disabled || !node.isConnected) return;
    const element = surface();
    if (!element) return;
    if (current && current !== self) current.hide();
    current = self;
    open = true;
    if (!params.content) element.textContent = params.text ?? '';
    element.dataset.open = '';
    raise(element);
    place(element);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', hide);
    window.addEventListener('blur', hide);
    document.addEventListener('keydown', onDocumentKeydown, true);
  }

  function hide(): void {
    cancel();
    if (!open) return;
    open = false;
    if (current === self) current = null;
    lastHiddenAt = performance.now();
    window.removeEventListener('scroll', onScroll, { capture: true });
    window.removeEventListener('resize', hide);
    window.removeEventListener('blur', hide);
    document.removeEventListener('keydown', onDocumentKeydown, true);
    const element = params.content ?? sharedElement;
    if (!element) return;
    delete element.dataset.open;
    lower(element);
  }

  function schedule(): void {
    cancel();
    if (params.disabled) return;
    const delay = openDelay(performance.now(), lastHiddenAt, current !== null);
    if (delay === 0) show();
    else timer = setTimeout(show, delay);
  }

  /** Only a scroll that moves the trigger detaches the tooltip from it; a streaming reply
   * scrolling the transcript must not close the tooltip of a toolbar button. */
  function onScroll(event: Event): void {
    const scroller = event.target;
    if (scroller instanceof Document || (scroller instanceof Node && scroller.contains(node))) {
      hide();
    }
  }

  function onDocumentKeydown(event: KeyboardEvent): void {
    // Dismissable without moving focus (WCAG 1.4.13). Not prevented: Escape still closes the
    // menu or panel underneath.
    if (event.key === 'Escape') {
      pressed = true;
      hide();
    }
  }

  function onPointerEnter(event: PointerEvent): void {
    if (!opensOnPointer(event.pointerType)) return;
    hovering = true;
    if (!pressed) schedule();
  }

  function onPointerLeave(event: PointerEvent): void {
    if (!opensOnPointer(event.pointerType)) return;
    hovering = false;
    pressed = false;
    if (!keyboardFocus) hide();
  }

  function onPointerDown(): void {
    pressed = true;
    hide();
  }

  function onFocusIn(event: FocusEvent): void {
    const target = event.target as Element | null;
    if (!target?.matches(':focus-visible')) return;
    keyboardFocus = true;
    pressed = false;
    show();
  }

  function onFocusOut(): void {
    keyboardFocus = false;
    if (!hovering || pressed) hide();
  }

  node.addEventListener('pointerenter', onPointerEnter);
  node.addEventListener('pointerleave', onPointerLeave);
  node.addEventListener('pointerdown', onPointerDown);
  node.addEventListener('focusin', onFocusIn);
  node.addEventListener('focusout', onFocusOut);

  return {
    update(next: TooltipParams): void {
      const textChanged = next.text !== params.text;
      if (open && next.content !== params.content) hide();
      params = next;
      if (params.disabled) {
        hide();
        return;
      }
      const element = open ? surface() : null;
      if (element) {
        if (!params.content) element.textContent = params.text ?? '';
        place(element);
        return;
      }
      // A press that changed what the tooltip says ("Copy" → "Copied") is worth showing.
      if (textChanged && pressed && hovering) {
        pressed = false;
        show();
      }
    },
    destroy(): void {
      hide();
      node.removeEventListener('pointerenter', onPointerEnter);
      node.removeEventListener('pointerleave', onPointerLeave);
      node.removeEventListener('pointerdown', onPointerDown);
      node.removeEventListener('focusin', onFocusIn);
      node.removeEventListener('focusout', onFocusOut);
    },
  };
}

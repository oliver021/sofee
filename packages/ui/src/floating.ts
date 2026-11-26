/**
 * Where a floating surface sits relative to the control that opened it: tooltips, menus, the
 * header's dropdowns and the context cards all go through `placeFloating`, so they share one set
 * of rules instead of each hard-coding "below, left-aligned" in CSS.
 *
 * - It opens on the side asked for when that side has room, and on the opposite side when only
 *   that one does.
 * - Along the other axis it is aligned to the trigger, then shifted just enough to keep every
 *   edge `margin` pixels inside the viewport.
 * - A toolbar button sits inset inside its capsule, so `anchorBox` measures the gap from the
 *   capsule's outer edge rather than from the button: otherwise a menu "8 px below the button"
 *   ends up 3–4 px from the capsule, which reads as touching it.
 *
 * Pure geometry, no DOM: callers pass rectangles in and set the result as `left`/`top` on a
 * `position: fixed` element.
 */

export type FloatingSide = 'top' | 'bottom' | 'left' | 'right';
export type FloatingAlign = 'start' | 'center' | 'end';

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface PlaceOptions {
  /** The side to open toward when it has room. */
  readonly side: FloatingSide;
  /** Alignment along the other axis: the trigger's start edge, its centre, or its end edge. */
  readonly align?: FloatingAlign;
  /** Distance between the anchor and the surface. */
  readonly gap?: number;
  /** Minimum distance between the surface and any viewport edge. */
  readonly margin?: number;
}

export interface Placement {
  /** The side actually used — the requested one, or its opposite after a flip. */
  readonly side: FloatingSide;
  readonly left: number;
  readonly top: number;
  /** The height the surface can take from `top` without leaving the viewport. A menu or panel
   * taller than its content would allow caps its own height to this and scrolls inside. */
  readonly maxHeight: number;
}

export const FLOATING_GAP = 8;
export const VIEWPORT_MARGIN = 8;

const OPPOSITE: Record<FloatingSide, FloatingSide> = {
  top: 'bottom',
  bottom: 'top',
  left: 'right',
  right: 'left',
};

function isVertical(side: FloatingSide): boolean {
  return side === 'top' || side === 'bottom';
}

function clamp(value: number, min: number, max: number): number {
  // When the surface is larger than the viewport, the start edge wins (max < min).
  return Math.max(min, Math.min(value, max));
}

function aligned(start: number, end: number, length: number, align: FloatingAlign): number {
  if (align === 'start') return start;
  if (align === 'end') return end - length;
  return start + (end - start - length) / 2;
}

/** Space left on each side of the anchor once the gap and the viewport margin are taken. */
function roomAround(anchor: Box, viewport: Size, gap: number, margin: number) {
  return {
    top: anchor.top - gap - margin,
    bottom: viewport.height - anchor.bottom - gap - margin,
    left: anchor.left - gap - margin,
    right: viewport.width - anchor.right - gap - margin,
  };
}

export function placeFloating(
  anchor: Box,
  size: Size,
  viewport: Size,
  options: PlaceOptions,
): Placement {
  const align = options.align ?? 'center';
  const gap = options.gap ?? FLOATING_GAP;
  const margin = options.margin ?? VIEWPORT_MARGIN;
  const room = roomAround(anchor, viewport, gap, margin);
  const needs = (side: FloatingSide) => (isVertical(side) ? size.height : size.width);

  let side = options.side;
  if (room[side] < needs(side)) {
    const opposite = OPPOSITE[side];
    // Flip only to a side that is actually better: one that fits, or failing that, has more room.
    if (room[opposite] >= needs(opposite) || room[opposite] > room[side]) side = opposite;
  }

  let left: number;
  let top: number;
  let maxHeight: number;
  if (isVertical(side)) {
    left = clamp(
      aligned(anchor.left, anchor.right, size.width, align),
      margin,
      viewport.width - margin - size.width,
    );
    // Never shifted back over the anchor on this axis: a surface taller than the room it has
    // keeps its place and is capped to `maxHeight` instead, so it scrolls rather than covering
    // the control that opened it.
    if (side === 'bottom') {
      top = Math.max(margin, anchor.bottom + gap);
      maxHeight = viewport.height - margin - top;
    } else {
      maxHeight = anchor.top - gap - margin;
      top = anchor.top - gap - Math.min(size.height, Math.max(0, maxHeight));
    }
  } else {
    left = clamp(
      side === 'right' ? anchor.right + gap : anchor.left - gap - size.width,
      margin,
      viewport.width - margin - size.width,
    );
    top = clamp(
      aligned(anchor.top, anchor.bottom, size.height, align),
      margin,
      viewport.height - margin - size.height,
    );
    maxHeight = viewport.height - margin - top;
  }

  return {
    side,
    left: Math.round(left),
    top: Math.round(top),
    maxHeight: Math.max(0, Math.floor(maxHeight)),
  };
}

/**
 * The box to place against. For a control inside a toolbar capsule, the capsule's outer edge is
 * used on the axis the surface opens along (so the gap is measured from what the eye sees as the
 * edge), and the control's own edges on the other axis (so the surface still lines up with the
 * button that opened it).
 */
export function anchorBox(control: Box, surface: Box | null, side: FloatingSide): Box {
  if (!surface) return control;
  return isVertical(side)
    ? { left: control.left, right: control.right, top: surface.top, bottom: surface.bottom }
    : { left: surface.left, right: surface.right, top: control.top, bottom: control.bottom };
}

/** `anchorBox` for a live element: its own rect plus the capsule around it, if any — a toolbar,
 * or another floating surface that marks itself with `data-floating-surface` (the context
 * meter's). */
export function anchorBoxFor(element: Element, side: FloatingSide): Box {
  const surface = element.closest('[role="toolbar"], [data-floating-surface]');
  return anchorBox(
    element.getBoundingClientRect(),
    surface ? surface.getBoundingClientRect() : null,
    side,
  );
}

export function viewportSize(): Size {
  return { width: window.innerWidth, height: window.innerHeight };
}

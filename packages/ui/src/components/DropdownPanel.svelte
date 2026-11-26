<!--
  A large anchored dropdown for the header's Chats and Projects buttons.

  Deliberately not an OverlayPanel: those are cards docked beside the context rail, which is far
  more surface than a list of recent chats needs and reads as a mode you have entered rather
  than a menu you have opened. This is bigger than a standard menu — wide enough for a chat
  title, tall enough for a useful page of them — and bounded, so the canvas stays visible around
  it.

  Same dismissal contract as every other overlay in the app (ux-foundations.md §2.4): Esc
  closes, a click outside closes, focus moves in on open and returns to the trigger on close.
  None of that depends on how it was opened: a keyboard shortcut or the command palette opens it
  without a click on its button, and it still anchors to that button (`anchorEl`), takes focus
  and closes on a click outside.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import IconButton from './IconButton.svelte';
  import { IconClose } from '@sofee/icons';
  import { scrollbars } from '../actions/scrollbars.js';
  import { anchorBoxFor, placeFloating, viewportSize, VIEWPORT_MARGIN } from '../floating.js';
  import { initialFocus, trapTab } from '../focus.js';

  interface Props {
    open: boolean;
    titleText: string;
    closeLabel: string;
    /** Where focus returns on close. */
    triggerEl: HTMLElement | null;
    /** What it is placed against; the trigger when not given. */
    anchorEl?: HTMLElement | null;
    onClose: () => void;
    children: Snippet;
  }

  let {
    open,
    titleText,
    closeLabel,
    triggerEl,
    anchorEl = null,
    onClose,
    children,
  }: Props = $props();

  let panelEl: HTMLDivElement | null = $state(null);
  let bodyEl: HTMLDivElement | null = $state(null);
  let placement: { left: number; top: number; width: number; maxHeight: number } | null =
    $state(null);
  const headingId = `dropdown-heading-${Math.random().toString(36).slice(2, 8)}`;

  const PANEL_WIDTH = 400;

  let anchor = $derived(anchorEl ?? triggerEl);

  function place(target: HTMLElement): void {
    if (!panelEl) return;
    const viewport = viewportSize();
    const width = Math.min(PANEL_WIDTH, viewport.width - 2 * VIEWPORT_MARGIN);
    const result = placeFloating(
      anchorBoxFor(target, 'bottom'),
      { width, height: panelEl.offsetHeight },
      viewport,
      { side: 'bottom', align: 'start' },
    );
    placement = { left: result.left, top: result.top, width, maxHeight: result.maxHeight };
  }

  function close(): void {
    onClose();
    triggerEl?.focus();
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (panelEl) trapTab(event, panelEl);
  }

  function onDocumentPointerDown(event: PointerEvent): void {
    const target = event.target as Node;
    if (panelEl?.contains(target) || triggerEl?.contains(target) || anchor?.contains(target)) {
      return;
    }
    close();
  }

  $effect(() => {
    if (!open) return;
    queueMicrotask(() => {
      if (panelEl) initialFocus(panelEl, bodyEl).focus();
    });
    document.addEventListener('pointerdown', onDocumentPointerDown);
    return () => document.removeEventListener('pointerdown', onDocumentPointerDown);
  });

  $effect(() => {
    const target = anchor;
    if (!open || !panelEl || !target) {
      placement = null;
      return;
    }
    place(target);
    const onResize = (): void => place(target);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  });
</script>

{#if open}
  <div
    bind:this={panelEl}
    class="dropdown-panel"
    class:unplaced={anchor !== null && placement === null}
    role="dialog"
    aria-modal="true"
    aria-labelledby={headingId}
    tabindex="-1"
    style:left={placement ? `${placement.left}px` : undefined}
    style:top={placement ? `${placement.top}px` : undefined}
    style:width={placement ? `${placement.width}px` : undefined}
    style:--dropdown-room={placement ? `${placement.maxHeight}px` : undefined}
    onkeydown={onKeydown}
  >
    <div class="dropdown-header">
      <h2 id={headingId}>{titleText}</h2>
      <IconButton
        icon={IconClose}
        label={closeLabel}
        tooltip={closeLabel}
        tooltipSide="left"
        onclick={close}
      />
    </div>
    <div bind:this={bodyEl} class="dropdown-body" use:scrollbars={{ autoHide: 'leave' }}>
      {@render children()}
    </div>
  </div>
{/if}

<style>
  .dropdown-panel {
    position: fixed;
    z-index: 15;
    /* Where it sits when nothing anchors it: under the header, never on top of it. */
    left: var(--space-4);
    top: var(--toolbar-inset-block);
    width: min(400px, calc(100vw - 2 * var(--space-2)));
    display: flex;
    flex-direction: column;
    /* Bounded on purpose: never floor to ceiling, never taller than the content needs, and
       never past the bottom of the window. */
    max-block-size: min(56vh, 520px, var(--dropdown-room, 100vh));
    border-radius: var(--radius-panel);
    border: 1px solid var(--p-line);
    background: color-mix(in oklab, var(--p-surf) 92%, transparent);
    backdrop-filter: blur(16px);
    box-shadow: var(--p-shadow-panel);
    overflow: hidden;
    animation: dropdown-in var(--motion-menu-duration) var(--motion-panel-easing);
  }

  /* Measured before it is placed; never painted at the fallback position. */
  .dropdown-panel.unplaced {
    visibility: hidden;
  }

  /* Opened from a keyboard shortcut: focus is on the panel itself only when it has nothing
     else to hold it, and the panel's own border already marks it. */
  .dropdown-panel:focus-visible {
    outline: none;
  }

  @keyframes dropdown-in {
    from {
      opacity: 0;
      translate: 0 -6px;
    }
    to {
      opacity: 1;
      translate: 0 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .dropdown-panel {
      animation: none;
    }
  }

  .dropdown-header {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    /* The close button's edge lines up with the rows' edge (the body's 8 px padding), and the
       title with the rows' text (that padding plus a row's own 12 px). */
    padding: var(--space-2) var(--space-2) var(--space-2) calc(var(--space-2) + var(--space-3));
    border-bottom: 1px solid var(--p-line);
  }

  .dropdown-header h2 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    letter-spacing: 0.01em;
  }

  .dropdown-body {
    flex: 1;
    min-block-size: 0;
    overflow-y: auto;
    padding: var(--space-2);
  }

  /* A narrow window has no room for an anchored panel: fall back to a bottom sheet, still
     bounded rather than full height. */
  @media (max-width: 560px) {
    .dropdown-panel {
      left: var(--space-2) !important;
      right: var(--space-2);
      top: auto !important;
      bottom: var(--space-2);
      width: auto !important;
      max-block-size: 60vh;
    }
  }
</style>

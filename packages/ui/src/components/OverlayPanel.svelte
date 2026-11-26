<!--
  ux-foundations.md §2.4 — "the load-bearing decision of the whole layout." The context
  overlay: `position: fixed` so it can never resize or reflow the canvas underneath it, sized by
  its content rather than stretched floor to ceiling. role="dialog", focus trapped inside while
  open and returned to the trigger on close; Esc and a click outside both close it. On a narrow
  window it becomes a full-width bottom sheet (handled in CSS, no separate component).

  It docks beside the context-rail button it belongs to (`anchorEl`): its right edge a gap away
  from the rail, its top level with that button, so Tool calls, MCP and Attachments each open
  next to their own icon. It used to sit vertically centred on the window, a couple of hundred
  pixels away from the icon that opened it. Taller content shifts it up and then scrolls inside.

  The header's own list buttons use DropdownPanel instead — see §2.4's table for why the two
  shapes differ.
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
    /** Where focus returns on close: the rail button, or the citation that opened the panel. */
    triggerEl: HTMLElement | null;
    /** The rail button it docks beside; the trigger when not given. */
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
  let placement: { left: number; top: number; maxHeight: number } | null = $state(null);
  let headingId = `panel-heading-${Math.random().toString(36).slice(2, 8)}`;

  const PANEL_WIDTH = 360;

  let anchor = $derived(anchorEl ?? triggerEl);

  function place(target: HTMLElement): void {
    if (!panelEl || !bodyEl) return;
    const viewport = viewportSize();
    // Its natural height, even while a previous placement caps it: the body's whole content
    // plus everything around the body.
    const height = panelEl.offsetHeight - bodyEl.clientHeight + bodyEl.scrollHeight;
    const result = placeFloating(
      anchorBoxFor(target, 'left'),
      { width: Math.min(PANEL_WIDTH, viewport.width - 2 * VIEWPORT_MARGIN), height },
      viewport,
      { side: 'left', align: 'start' },
    );
    placement = { left: result.left, top: result.top, maxHeight: result.maxHeight };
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
    class="panel"
    class:placed={placement !== null}
    class:unplaced={anchor !== null && placement === null}
    role="dialog"
    aria-modal="true"
    aria-labelledby={headingId}
    tabindex="-1"
    style:left={placement ? `${placement.left}px` : undefined}
    style:top={placement ? `${placement.top}px` : undefined}
    style:--panel-room={placement ? `${placement.maxHeight}px` : undefined}
    onkeydown={onKeydown}
  >
    <div class="panel-header">
      <h2 id={headingId}>{titleText}</h2>
      <IconButton
        icon={IconClose}
        label={closeLabel}
        tooltip={closeLabel}
        tooltipSide="left"
        onclick={close}
      />
    </div>
    <div bind:this={bodyEl} class="panel-body" use:scrollbars={{ autoHide: 'leave' }}>
      {@render children()}
    </div>
  </div>
{/if}

<style>
  .panel {
    position: fixed;
    /* Where it sits when nothing anchors it: top right, clear of the context rail. */
    top: var(--space-4);
    right: var(--toolbar-gutter);
    z-index: 15;
    width: min(360px, calc(100vw - 2 * var(--space-2)));
    max-block-size: var(--panel-room, calc(100dvh - 2 * var(--space-4)));
    display: flex;
    flex-direction: column;
    border-radius: var(--radius-panel);
    background: var(--p-surf);
    border: 1px solid var(--p-line);
    box-shadow: var(--p-shadow-panel);
    animation: panel-slide-in var(--motion-panel-duration) var(--motion-panel-easing);
  }

  /* Placed from JS once measured: `left` replaces the fallback `right`. */
  .panel.placed {
    right: auto;
  }

  /* Measured before it is placed; never painted at the fallback position. */
  .panel.unplaced {
    visibility: hidden;
  }

  /* Focus lands on the panel itself only when nothing inside can hold it. */
  .panel:focus-visible {
    outline: none;
  }

  /* Out of the rail it belongs to, toward the canvas. */
  @keyframes panel-slide-in {
    from {
      opacity: 0;
      translate: 8px 0;
    }
    to {
      opacity: 1;
      translate: 0 0;
    }
  }

  .panel-header {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    /* The close button's edge lines up with the body's content edge (16 px in), like the
       title on the other side. */
    padding: var(--space-2) calc(var(--space-4) - (var(--target-min) - var(--icon-size)) / 2)
      var(--space-2) var(--space-4);
    border-bottom: 1px solid var(--p-line);
  }

  .panel-header h2 {
    margin: 0;
    font-family: var(--p-display);
    font-size: 16px;
    font-weight: 600;
    color: var(--p-ink);
  }

  .panel-body {
    flex: 1;
    min-block-size: 0;
    overflow-y: auto;
    padding: var(--space-4);
  }

  @media (max-width: 900px) {
    .panel {
      /* Bottom sheet: the JS placement does not apply here. */
      inset: auto 0 0 0 !important;
      width: 100%;
      max-block-size: 80vh;
      border-radius: var(--radius-panel) var(--radius-panel) 0 0;
    }

    @keyframes panel-slide-in {
      from {
        opacity: 0;
        translate: 0 16px;
      }
      to {
        opacity: 1;
        translate: 0 0;
      }
    }
  }
</style>

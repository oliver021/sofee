<!--
  ux-foundations.md §2.3/§8 — a dropdown menu opened from a trigger button. Full keyboard
  semantics: role="menu"/menuitem (or menuitemradio for a checkable item, e.g. the palette or
  language pick), arrow keys, Home/End, single-character typeahead, Esc. Click-outside and Esc
  both close and return focus to the trigger, per ux-foundations.md §2.4's panel rules, which
  this follows too even though it is written for panels specifically.

  Placed with `placeFloating` (../floating.ts) off the trigger's rect: below a header button
  (`side="bottom"`), or beside a button in the vertical context rail (`side="left"`), where
  opening below would cover the context meter. It flips and shifts to stay inside the viewport,
  and caps its height to the room it has.
-->
<script lang="ts">
  import { IconCheck, IconChevronRight } from '@sofee/icons';
  import type { MenuItemConfig } from '../types.js';
  import { anchorBoxFor, placeFloating, viewportSize } from '../floating.js';

  interface Props {
    items: MenuItemConfig[];
    label: string;
    open: boolean;
    anchor: HTMLElement | null;
    /** Which edge of the trigger a menu opened below it lines up with. */
    align?: 'left' | 'right';
    /** Below the trigger (header buttons) or to its left (the vertical context rail). */
    side?: 'bottom' | 'left';
    onClose: () => void;
  }

  let { items, label, open, anchor, align = 'left', side = 'bottom', onClose }: Props = $props();

  let menuEl: HTMLDivElement | null = $state(null);
  let itemEls: (HTMLButtonElement | null)[] = $state([]);
  let placement: { left: number; top: number; maxHeight: number } | null = $state(null);
  let typeahead = '';
  let typeaheadTimer: ReturnType<typeof setTimeout> | null = null;
  /** The drill-down item ("Language") that swapped the list in place, so Back lands on it. */
  let returnToId: string | null = null;

  /** Items without an icon keep an empty slot when others have one, so every label starts on
   * the same line instead of "Sign out" sitting 26 px left of "Settings". */
  let hasIcons = $derived(items.some((item) => item.icon !== undefined));

  // Takes the list only so the effect below depends on it: a submenu swapping the items in
  // place has to be placed again. The measurement itself reads the DOM.
  function place(_list: readonly MenuItemConfig[] = items): void {
    if (!menuEl || !anchor) return;
    const result = placeFloating(
      anchorBoxFor(anchor, side),
      { width: menuEl.offsetWidth, height: menuEl.scrollHeight },
      viewportSize(),
      { side, align: side === 'bottom' && align === 'right' ? 'end' : 'start' },
    );
    placement = { left: result.left, top: result.top, maxHeight: result.maxHeight };
  }

  function close(returnFocus: boolean): void {
    returnToId = null;
    onClose();
    if (returnFocus) anchor?.focus();
  }

  function focusItem(index: number): void {
    const clamped = (index + items.length) % items.length;
    itemEls[clamped]?.focus();
  }

  function currentIndex(): number {
    const active = document.activeElement;
    return itemEls.findIndex((el) => el === active);
  }

  function activate(item: MenuItemConfig): void {
    if (item.submenu) returnToId = item.id;
    item.onActivate();
    if (!item.keepOpen) close(true);
  }

  function onMenuKeydown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        focusItem(currentIndex() + 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        focusItem(currentIndex() - 1);
        break;
      case 'Home':
        event.preventDefault();
        focusItem(0);
        break;
      case 'End':
        event.preventDefault();
        focusItem(items.length - 1);
        break;
      case 'Escape':
        event.preventDefault();
        close(true);
        break;
      case 'Tab':
        close(false);
        break;
      default:
        if (event.key.length === 1 && /[\p{L}\p{N}]/u.test(event.key)) {
          typeahead += event.key.toLowerCase();
          if (typeaheadTimer) clearTimeout(typeaheadTimer);
          typeaheadTimer = setTimeout(() => (typeahead = ''), 600);
          const match = items.findIndex((item) => item.label.toLowerCase().startsWith(typeahead));
          if (match >= 0) focusItem(match);
        }
    }
  }

  function onDocumentPointerDown(event: PointerEvent): void {
    const target = event.target as Node;
    if (menuEl?.contains(target) || anchor?.contains(target)) return;
    close(false);
  }

  // Placed again whenever the list is swapped in place (a submenu) or the window resizes; the
  // effect runs before paint, so the menu is never seen at a stale position.
  $effect(() => {
    if (!open) {
      placement = null;
      return;
    }
    place(items);
    const onResize = (): void => place();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  });

  $effect(() => {
    if (!open) return;
    const back = returnToId === null ? -1 : items.findIndex((item) => item.id === returnToId);
    if (back >= 0) returnToId = null;
    const firstChecked = items.findIndex((item) => item.checked === true);
    const target = back >= 0 ? back : Math.max(firstChecked, 0);
    queueMicrotask(() => focusItem(target));
    document.addEventListener('pointerdown', onDocumentPointerDown);
    return () => document.removeEventListener('pointerdown', onDocumentPointerDown);
  });
</script>

{#if open}
  <div
    bind:this={menuEl}
    class="menu"
    class:placed={placement !== null}
    role="menu"
    aria-label={label}
    tabindex="-1"
    style:left={placement ? `${placement.left}px` : undefined}
    style:top={placement ? `${placement.top}px` : undefined}
    style:max-height={placement ? `${placement.maxHeight}px` : undefined}
    onkeydown={onMenuKeydown}
  >
    {#each items as item, i (item.id)}
      <button
        bind:this={itemEls[i]}
        type="button"
        class="menu-item"
        class:destructive={item.destructive}
        role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
        aria-checked={item.checked}
        tabindex="-1"
        onclick={() => activate(item)}
      >
        {#if item.icon}
          {@const Icon = item.icon}
          <Icon size={18} />
        {:else if hasIcons}
          <span class="icon-slot" aria-hidden="true"></span>
        {/if}
        <span class="menu-item-label">{item.label}</span>
        {#if item.checked}
          <IconCheck size={16} />
        {/if}
        {#if item.shortcut}
          <span class="menu-item-shortcut">{item.shortcut}</span>
        {/if}
        {#if item.submenu}
          <span class="menu-item-chevron" aria-hidden="true"><IconChevronRight size={16} /></span>
        {/if}
      </button>
    {/each}
  </div>
{/if}

<style>
  .menu {
    position: fixed;
    z-index: 20;
    min-width: 220px;
    max-width: min(320px, calc(100vw - 2 * var(--space-2)));
    overflow-y: auto;
    padding: var(--space-2);
    border-radius: var(--radius-menu);
    background: var(--p-surf-2);
    border: 1px solid var(--p-line);
    box-shadow: var(--p-shadow-menu);
    display: flex;
    flex-direction: column;
    gap: 2px;
    /* Measured before it is placed; never painted at the unplaced position. */
    visibility: hidden;
  }

  .menu.placed {
    visibility: visible;
  }

  .menu-item {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-icon-btn);
    border: none;
    background: transparent;
    color: var(--p-ink);
    font-size: 14px;
    text-align: left;
    cursor: pointer;
    min-height: var(--target-min);
  }

  .menu-item:hover {
    background: color-mix(in oklab, var(--p-ink) 8%, transparent);
  }

  .menu-item:focus-visible {
    outline: 2px solid var(--p-acc);
    outline-offset: -2px;
  }

  .menu-item.destructive {
    color: var(--sem-critical);
  }

  .icon-slot {
    flex: none;
    width: 18px;
    height: 18px;
  }

  .menu-item-label {
    flex: 1;
    min-width: 0;
  }

  .menu-item-shortcut {
    color: var(--p-mut);
    font-family: 'IBM Plex Mono', ui-monospace, monospace;
    font-size: 11px;
    letter-spacing: 0.02em;
    font-variant-numeric: tabular-nums;
  }

  .menu-item-chevron {
    display: inline-flex;
    color: var(--p-mut);
    margin-inline-end: calc(-1 * var(--space-1));
  }
</style>

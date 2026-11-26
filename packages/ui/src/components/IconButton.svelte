<!--
  design-system.md §6 "Icon buttons" — the one control every toolbar, panel header, message
  toolbar and menu trigger is built from. 44x44 minimum target regardless of the 20px icon;
  rest/hover/active/focus states and the badge all come from tokens, never a literal colour.
  Both `label` (aria-label) and `tooltip` are required and translated — "Both.", per the spec.

  The tooltip is `use:tooltip` (../actions/tooltip.ts): placed in the top layer and kept on
  screen, so no toolbar, panel or viewport edge can clip it.
-->
<script lang="ts">
  import type { Component } from 'svelte';
  import Badge from './Badge.svelte';
  import { tooltip as tooltipAction } from '../actions/tooltip.js';
  import type { FloatingSide } from '../floating.js';

  interface Props {
    icon: Component<{ size?: number }>;
    label: string;
    tooltip?: string;
    badge?: number;
    active?: boolean;
    disabled?: boolean;
    tabindex?: number;
    tooltipSide?: FloatingSide;
    ariaHasPopup?: 'menu' | 'dialog' | 'listbox' | 'true';
    ariaExpanded?: boolean;
    ariaPressed?: boolean;
    /** A ref callback rather than `bind:` — a roving-tabindex host (IconToolbar) collects these into an
     * array it indexes by position, and binding a two-way prop to a not-yet-existing array slot
     * (`buttonEls[i]` before that index has ever been assigned) is a Svelte error, not just an
     * `undefined` value. A plain callback sidesteps that entirely. */
    onElementReady?: (element: HTMLButtonElement | null) => void;
    onclick?: (event: MouseEvent) => void;
    onkeydown?: (event: KeyboardEvent) => void;
  }

  let {
    icon: Icon,
    label,
    tooltip = label,
    badge,
    active = false,
    disabled = false,
    tabindex = 0,
    tooltipSide = 'bottom',
    ariaHasPopup,
    ariaExpanded,
    ariaPressed,
    onElementReady,
    onclick,
    onkeydown,
  }: Props = $props();

  let buttonEl: HTMLButtonElement | null = $state(null);

  $effect(() => {
    onElementReady?.(buttonEl);
  });
</script>

<!-- A trigger that has opened its menu/popup keeps its tooltip closed while that stays open. -->
<button
  bind:this={buttonEl}
  type="button"
  class="icon-button"
  class:active
  aria-label={label}
  aria-haspopup={ariaHasPopup}
  aria-expanded={ariaHasPopup ? ariaExpanded : undefined}
  aria-pressed={ariaPressed}
  {disabled}
  {tabindex}
  {onclick}
  {onkeydown}
  use:tooltipAction={{
    text: tooltip,
    side: tooltipSide,
    disabled: ariaHasPopup !== undefined && ariaExpanded === true,
  }}
>
  <Icon size={20} />
  {#if badge !== undefined}
    <Badge count={badge} />
  {/if}
</button>

<style>
  .icon-button {
    position: relative;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--target-min);
    height: var(--target-min);
    padding: 0;
    border-radius: var(--radius-icon-btn);
    border: 1px solid transparent;
    background: transparent;
    color: var(--p-mut);
    cursor: pointer;
    transition:
      color var(--motion-menu-duration) var(--motion-menu-easing),
      background-color var(--motion-menu-duration) var(--motion-menu-easing),
      border-color var(--motion-menu-duration) var(--motion-menu-easing);
  }

  /* Hover only where there is a real hover. A touch browser applies :hover to the last tapped
     element and keeps it there, so a toolbar button stayed highlighted after the panel it
     opened had closed. */
  @media (hover: hover) {
    .icon-button:hover:not(:disabled) {
      color: var(--p-ink);
      background: color-mix(in oklab, var(--p-ink) 8%, transparent);
      border-color: var(--p-line);
    }
  }

  .icon-button.active {
    color: var(--p-acc);
    background: color-mix(in oklab, var(--p-acc) 12%, transparent);
    border-color: color-mix(in oklab, var(--p-acc) 40%, transparent);
  }

  .icon-button:focus-visible {
    outline: 2px solid var(--p-acc);
    outline-offset: 2px;
  }

  .icon-button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
</style>

<!--
  ux-foundations.md §4.5 — an inline superscript reference. Hovering or focusing it previews the
  source; clicking opens it: a new tab for a web URL, or the Attachments panel for a team document
  or an attachment (roadmap U4). Team documents and attachments have no URL, so they are buttons
  that call `onOpen`, which the app answers by opening that source's panel.

  The preview is `use:tooltip` with this component's own card as the content: it opens in the top
  layer and flips below the reference when there is no room above, so a citation in the first
  line on screen no longer opens its preview off the top of the window, clipped by the transcript.
-->
<script lang="ts">
  import type { Citation, Translate } from '@sofee/core';
  import { IconExternalLink } from '@sofee/icons';
  import { safeHref } from '../markdown/safe-href.js';
  import { tooltip } from '../actions/tooltip.js';

  interface Props {
    citation: Citation;
    t: Translate;
    /** Opens a team document or attachment. `trigger` is the element to return focus to. */
    onOpen?: (citation: Citation, trigger: HTMLElement) => void;
  }

  let { citation, t, onOpen }: Props = $props();

  let href = $derived(safeHref(citation.url));
  let isLocal = $derived(citation.kind === 'kb' || citation.kind === 'attachment');
  let kindLabel = $derived(
    citation.kind === 'attachment'
      ? t('agent.sources.attachment')
      : t('agent.sources.teamDocument'),
  );
  let buttonEl: HTMLButtonElement | null = $state(null);
  let previewEl: HTMLSpanElement | null = $state(null);
  // Unique per reference: the same [1] can appear in several replies on screen at once.
  const previewId = `citation-preview-${Math.random().toString(36).slice(2, 8)}`;
</script>

<span class="citation-host" use:tooltip={{ content: previewEl, side: 'top' }}>
  {#if href}
    <a
      class="citation-ref"
      {href}
      target="_blank"
      rel="noreferrer noopener"
      aria-describedby={previewId}
    >
      <sup>[{citation.index}]</sup>
    </a>
  {:else if isLocal && onOpen}
    <button
      bind:this={buttonEl}
      type="button"
      class="citation-ref citation-button"
      aria-describedby={previewId}
      aria-label={t('citation.source', { index: citation.index })}
      onclick={() => {
        if (buttonEl) onOpen?.(citation, buttonEl);
      }}
    >
      <sup>[{citation.index}]</sup>
    </button>
  {:else}
    <span class="citation-ref">
      <sup>[{citation.index}]</sup>
    </span>
  {/if}
  <span
    bind:this={previewEl}
    class="citation-preview"
    id={previewId}
    role="tooltip"
    popover="manual"
  >
    <strong>{t('citation.source', { index: citation.index })}</strong>
    <span>{citation.title}</span>
    {#if isLocal}<span class="citation-kind">{kindLabel}</span>{/if}
    {#if citation.snippet}<span class="citation-snippet">{citation.snippet}</span>{/if}
    {#if href}
      <span class="citation-url">
        {href}
        <IconExternalLink size={12} />
      </span>
    {/if}
  </span>
</span>

<style>
  .citation-host {
    display: inline-block;
  }

  .citation-ref {
    color: var(--p-acc);
    text-decoration: none;
    padding: 0 1px;
    border-radius: 3px;
  }

  /* Rendered as a button for team documents and attachments: reset the button chrome so the
     reference still reads as a superscript link, and keep the focus ring visible. Inline text
     keeps its own size, so the reference never pushes the line it sits on. */
  .citation-button {
    border: none;
    background: none;
    font: inherit;
    line-height: inherit;
    cursor: pointer;
    padding: 0 1px;
  }

  .citation-ref:hover,
  .citation-ref:focus-visible {
    text-decoration: underline;
  }

  .citation-ref:focus-visible {
    outline: 2px solid var(--p-acc);
    outline-offset: 2px;
  }

  /* Hidden until the tooltip action shows it as a popover in the top layer. The popover UA sheet
     centres and pads it; both are undone here. */
  .citation-preview {
    position: fixed;
    inset: auto;
    margin: 0;
    z-index: 1000;
    display: none;
    flex-direction: column;
    gap: 2px;
    width: max-content;
    max-width: min(260px, calc(100vw - 2 * var(--space-2)));
    overflow: visible;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-menu);
    background: var(--p-surf-2);
    border: 1px solid var(--p-line);
    box-shadow: var(--p-shadow-menu);
    font-size: 12px;
    line-height: 1.4;
    color: var(--p-ink);
    pointer-events: none;
  }

  .citation-preview:popover-open {
    display: flex;
    animation: citation-preview-in var(--motion-menu-duration) var(--motion-menu-easing);
  }

  @keyframes citation-preview-in {
    from {
      opacity: 0;
    }
  }

  .citation-kind {
    color: var(--p-mut);
    font-family: 'IBM Plex Mono', ui-monospace, monospace;
    font-size: 11px;
    letter-spacing: 0.02em;
  }

  .citation-snippet {
    color: var(--p-mut);
    line-height: 1.4;
  }

  .citation-url {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--p-mut);
    word-break: break-all;
  }
</style>

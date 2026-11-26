/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { Translate } from '@sofee/core';
import ShortcutsDialog from './ShortcutsDialog.svelte';

const t: Translate = (path) => path;
const styleOf = (name: string) => {
  const text = readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
  return text.slice(text.indexOf('<style>')).replace(/\/\*[\s\S]*?\*\//g, '');
};

describe('floating surfaces', () => {
  it('no longer centres the context card on the window (it docks beside its rail button)', () => {
    const css = styleOf('OverlayPanel.svelte');
    expect(css).not.toMatch(/margin-block:\s*auto/);
    expect(css).not.toMatch(/inset-block:\s*0;/);
  });

  it('gives the keyboard shortcuts dialog a visible close button', () => {
    const out = render(ShortcutsDialog, { props: { t, onClose: () => undefined } }).body;
    expect(out).toContain('aria-label="shortcuts.close"');
  });

  it('does not draw the accent focus ring around a whole dialog or panel focused as a fallback', () => {
    expect(styleOf('Dialog.svelte')).toMatch(/\.dialog:focus-visible\s*{\s*outline:\s*none/);
    expect(styleOf('OverlayPanel.svelte')).toMatch(/\.panel:focus-visible\s*{\s*outline:\s*none/);
    expect(styleOf('DropdownPanel.svelte')).toMatch(
      /\.dropdown-panel:focus-visible\s*{\s*outline:\s*none/,
    );
  });
});

describe('source list rhythm', () => {
  it('gives a team document title the same one-line height as a web source title', () => {
    // min-height: 44px on the button made a team document entry 22 px taller than a web one.
    const css = styleOf('SourceList.svelte');
    expect(css).not.toMatch(/\.as-button\s*{[^}]*min-height/);
    expect(css).toMatch(/\.as-button::after/);
  });
});

describe('message actions', () => {
  it('pulls the action row out so the glyphs line up with the text edges', () => {
    const css = styleOf('MessageItem.svelte');
    expect(css).toMatch(/\.message\.assistant \.actions\s*{\s*margin-inline-start:/);
    expect(css).toMatch(/\.message\.user \.actions\s*{[^}]*margin-inline-end:/);
  });

  it('does not keep a tapped action highlighted on a touch screen', () => {
    const css = styleOf('MessageItem.svelte');
    expect(css).toMatch(/@media \(hover: hover\)\s*{\s*\.action-btn:hover/);
  });
});

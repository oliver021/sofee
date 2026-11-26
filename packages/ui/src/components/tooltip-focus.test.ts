/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  openDelay,
  opensOnPointer,
  TOOLTIP_DELAY_MS,
  TOOLTIP_WARM_MS,
} from '../actions/tooltip.js';

// Tooltips are `use:tooltip` (src/actions/tooltip.ts). The SSR-only test setup cannot hover or
// focus anything, so this guards the rules that kept them from sticking open, plus the source
// shape where a rule only exists as CSS. Comments are stripped so explanations are not matched.
const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const styleOf = (name: string) => {
  const text = source(`./${name}`);
  return text.slice(text.indexOf('<style>')).replace(/\/\*[\s\S]*?\*\//g, '');
};
const scriptOf = (path: string) =>
  source(path)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

describe('tooltip opening rules', () => {
  it('never opens for a touch pointer: a tap is not a hover, and it would stay open', () => {
    expect(opensOnPointer('touch')).toBe(false);
    expect(opensOnPointer('mouse')).toBe(true);
    expect(opensOnPointer('pen')).toBe(true);
  });

  it('waits for hover intent, except right after another tooltip', () => {
    expect(openDelay(10_000, 0, false)).toBe(TOOLTIP_DELAY_MS);
    expect(openDelay(10_000, 10_000 - TOOLTIP_WARM_MS / 2, false)).toBe(0);
    expect(openDelay(10_000, 0, true)).toBe(0);
  });

  it('opens on keyboard focus only, never on any focus', () => {
    const script = scriptOf('../actions/tooltip.ts');
    expect(script).toMatch(/matches\(':focus-visible'\)/);
    expect(script).not.toMatch(/focus-within/);
    // A press closes it and keeps it closed until the pointer leaves.
    expect(script).toMatch(/addEventListener\('pointerdown'/);
  });
});

describe('tooltip call sites', () => {
  it('IconButton has no CSS tooltip of its own any more', () => {
    const css = styleOf('IconButton.svelte');
    expect(css).not.toMatch(/\.tooltip/);
    expect(css).not.toMatch(/focus-within/);
    expect(source('./IconButton.svelte')).toMatch(/use:tooltipAction=/);
  });

  it('IconButton hover styles only apply where there is a real hover', () => {
    const css = styleOf('IconButton.svelte');
    expect(css).toMatch(/@media \(hover: hover\)\s*{\s*\.icon-button:hover/);
    expect(css.replace(/@media \(hover: hover\)\s*{[^}]*{[^}]*}\s*}/g, '')).not.toMatch(/:hover/);
  });

  it('CitationRef previews through the action, not a CSS hover that a click left stuck', () => {
    const css = styleOf('CitationRef.svelte');
    expect(css).not.toMatch(/:hover \.citation-preview/);
    expect(css).not.toMatch(/focus-within/);
    expect(source('./CitationRef.svelte')).toMatch(/use:tooltip=\{\{ content: previewEl/);
  });

  it('panel and dialog close buttons put their tooltip beside them, not over the content', () => {
    for (const name of ['DropdownPanel.svelte', 'OverlayPanel.svelte', 'Dialog.svelte']) {
      expect(source(`./${name}`)).toMatch(/icon=\{IconClose\}[\s\S]*?tooltipSide="left"/);
    }
  });
});

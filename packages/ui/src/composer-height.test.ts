/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { composerHeight } from './composer-height.js';

describe('composerHeight', () => {
  it('keeps an empty composer at one row even when its placeholder wraps', () => {
    // At 375 px the placeholder wrapped to four lines and scrollHeight was 106.
    expect(composerHeight('', 106)).toBe('');
  });

  it('grows to fit what is typed', () => {
    expect(composerHeight('A longer draft', 61)).toBe('61px');
  });
});

describe('composer placeholder', () => {
  it('stays on one line, ellipsised, instead of wrapping', () => {
    const source = readFileSync(new URL('./components/Composer.svelte', import.meta.url), 'utf8');
    const css = source.slice(source.indexOf('<style>')).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toMatch(/\.composer-input::placeholder\s*{[^}]*white-space:\s*nowrap/);
    expect(css).toMatch(/\.composer-input\s*{\s*text-overflow:\s*ellipsis/);
  });

  it('measures again when the window width changes, not only on a keystroke', () => {
    const source = readFileSync(new URL('./components/Composer.svelte', import.meta.url), 'utf8');
    expect(source).toMatch(/addEventListener\('resize', onResize\)/);
  });
});

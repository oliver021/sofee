/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { Translate } from '@sofee/core';
import MessageItem from './MessageItem.svelte';

const t: Translate = (path) => path;
const noop = () => undefined;

function html(props: Record<string, unknown>): string {
  return render(MessageItem, {
    props: {
      id: 'm1',
      role: 'assistant',
      status: 'complete',
      text: 'Hello',
      t,
      onCopy: noop,
      onRegenerate: noop,
      onGoodResponse: noop,
      onBadResponse: noop,
      onRetry: noop,
      ...props,
    },
  }).body;
}

describe('MessageItem actions', () => {
  it('offers rating and regenerate on a finished reply', () => {
    const out = html({});
    expect(out).toContain('message.goodResponse');
    expect(out).toContain('message.badResponse');
    expect(out).toContain('message.regenerate');
    expect(out).toContain('message.copy');
  });

  it('does not offer rating, regenerate or copy on a failed reply with no text', () => {
    const out = html({ status: 'error', text: '', errorCode: 'internal' });
    // The error box carries its own Retry; rating an error or copying nothing makes no sense.
    expect(out).toContain('thread.retry');
    expect(out).not.toContain('message.goodResponse');
    expect(out).not.toContain('message.badResponse');
    expect(out).not.toContain('message.regenerate');
    expect(out).not.toContain('message.copy');
  });

  it('still lets the reader copy the partial text of a failed reply', () => {
    const out = html({ status: 'error', text: 'Partial answer', errorCode: 'internal' });
    expect(out).toContain('message.copy');
    expect(out).not.toContain('message.goodResponse');
  });
});

// The SSR-only setup cannot evaluate media queries, so this guards the stylesheet instead: the
// actions are hidden until hover, and a touch screen has no hover, so they must be visible there.
describe('MessageItem actions on touch screens', () => {
  it('shows the actions when the device cannot hover', () => {
    const source = readFileSync(new URL('./MessageItem.svelte', import.meta.url), 'utf8');
    const css = source.slice(source.indexOf('<style>')).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toMatch(/@media \(hover: none\)\s*\{\s*\.actions\s*\{\s*opacity:\s*1;?\s*\}/);
  });
});

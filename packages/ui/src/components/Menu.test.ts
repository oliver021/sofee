import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { IconChevronLeft, IconSettings } from '@sofee/icons';
import Menu from './Menu.svelte';
import type { MenuItemConfig } from '../types.js';

const noop = () => undefined;

function html(items: MenuItemConfig[]): string {
  return render(Menu, {
    props: { items, label: 'More', open: true, anchor: null, onClose: noop },
  }).body;
}

const count = (text: string, needle: string) => text.split(needle).length - 1;

describe('Menu items line up', () => {
  it('keeps an empty icon slot for an item without an icon when others have one', () => {
    // "Sign out" used to start 26 px left of "Settings" in the header's More menu.
    const out = html([
      { id: 'settings', label: 'Settings', icon: IconSettings, onActivate: noop },
      { id: 'logout', label: 'Sign out', onActivate: noop },
    ]);
    expect(count(out, 'class="icon-slot')).toBe(1);
  });

  it('adds no slot when no item has an icon', () => {
    const out = html([
      { id: 'en', label: 'English', checked: true, onActivate: noop },
      { id: 'es', label: 'Español', checked: false, onActivate: noop },
    ]);
    expect(out).not.toContain('icon-slot');
  });

  it('marks a drill-down item with a chevron, and only that one', () => {
    const out = html([
      { id: 'back', label: 'Back', icon: IconChevronLeft, keepOpen: true, onActivate: noop },
      { id: 'language', label: 'Language', keepOpen: true, submenu: true, onActivate: noop },
    ]);
    expect(count(out, 'class="menu-item-chevron')).toBe(1);
  });
});

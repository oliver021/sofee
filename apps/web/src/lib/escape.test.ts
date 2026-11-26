import { describe, expect, it } from 'vitest';
import { escapeAction, type EscapeState } from './escape.js';

const idle: EscapeState = {
  handled: false,
  commandPaletteOpen: false,
  settingsOpen: false,
  shortcutsOpen: false,
  leavePending: false,
  panelOpen: false,
  menuOpen: false,
  busy: false,
};

describe('escapeAction', () => {
  it('does not stop a running reply when a menu or panel already handled the Escape', () => {
    // The menu closes itself before the window listener runs, so by then nothing looks open.
    expect(escapeAction({ ...idle, busy: true, handled: true })).toBe('none');
  });

  it('stops a running reply when nothing is open', () => {
    expect(escapeAction({ ...idle, busy: true })).toBe('stop');
  });

  it('closes what is open before it ever stops anything', () => {
    expect(escapeAction({ ...idle, busy: true, menuOpen: true })).toBe('closeMenus');
    expect(escapeAction({ ...idle, busy: true, panelOpen: true, menuOpen: true })).toBe(
      'closePanel',
    );
    expect(escapeAction({ ...idle, settingsOpen: true, panelOpen: true })).toBe('closeSettings');
    expect(escapeAction({ ...idle, commandPaletteOpen: true, settingsOpen: true })).toBe(
      'closeCommandPalette',
    );
  });

  it('does nothing when idle', () => {
    expect(escapeAction(idle)).toBe('none');
  });
});

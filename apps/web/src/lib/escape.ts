/**
 * ux-foundations.md §6: "Esc — close panel or menu; if none open, stop generation." What the
 * app-level Escape does, given what is open, in that priority order.
 *
 * `handled` is the event's `defaultPrevented`. Menus, panels and dialogs handle their own Escape
 * first (they sit below the window listener) and close themselves before this runs, so without
 * the check every Escape that closed a menu or a panel during a reply found "nothing open" here
 * and stopped the reply as well.
 */
export type EscapeAction =
  | 'none'
  | 'closeCommandPalette'
  | 'closeSettings'
  | 'closeShortcuts'
  | 'cancelLeave'
  | 'closePanel'
  | 'closeMenus'
  | 'stop';

export interface EscapeState {
  readonly handled: boolean;
  readonly commandPaletteOpen: boolean;
  readonly settingsOpen: boolean;
  readonly shortcutsOpen: boolean;
  readonly leavePending: boolean;
  readonly panelOpen: boolean;
  readonly menuOpen: boolean;
  readonly busy: boolean;
}

export function escapeAction(state: EscapeState): EscapeAction {
  if (state.handled) return 'none';
  if (state.commandPaletteOpen) return 'closeCommandPalette';
  if (state.settingsOpen) return 'closeSettings';
  if (state.shortcutsOpen) return 'closeShortcuts';
  if (state.leavePending) return 'cancelLeave';
  if (state.panelOpen) return 'closePanel';
  if (state.menuOpen) return 'closeMenus';
  if (state.busy) return 'stop';
  return 'none';
}

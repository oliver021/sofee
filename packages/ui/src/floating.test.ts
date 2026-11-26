import { describe, expect, it } from 'vitest';
import { anchorBox, placeFloating, type Box } from './floating.js';

// Geometry measured in the browser at 1280x720 and 375x812 (see the UI polish notes): the header
// capsule spans 16..213 x 16..69 with its buttons at 21/69/117/165, and the context rail spans
// 1211..1264 x 16..213 with its buttons at 21/69/117/165 from the top.
const desktop = { width: 1280, height: 720 };
const phone = { width: 375, height: 812 };
const header: Box = { left: 16, top: 16, right: 213, bottom: 69 };
const rail: Box = { left: 1211, top: 16, right: 1264, bottom: 213 };
const button = (left: number, top: number): Box => ({
  left,
  top,
  right: left + 44,
  bottom: top + 44,
});

describe('placeFloating — tooltips', () => {
  it('keeps the first header tooltip inside the viewport instead of 22 px off its left edge', () => {
    const newButton = button(21, 21);
    const placement = placeFloating(
      anchorBox(newButton, header, 'bottom'),
      { width: 135, height: 26 },
      desktop,
      { side: 'bottom' },
    );
    expect(placement.left).toBe(8);
    // 8 px below the capsule, not 8 px below the button (which is 4 px below the capsule).
    expect(placement.top).toBe(header.bottom + 8);
    expect(placement.side).toBe('bottom');
  });

  it('centres a tooltip on its trigger when there is room', () => {
    const chats = button(69, 21);
    const placement = placeFloating(
      anchorBox(chats, header, 'bottom'),
      { width: 136, height: 26 },
      desktop,
      { side: 'bottom' },
    );
    expect(placement.left + 136 / 2).toBe(69 + 22);
  });

  it('opens a rail tooltip to the left of the rail capsule, centred on its button', () => {
    const toolCalls = button(1216, 21);
    const placement = placeFloating(
      anchorBox(toolCalls, rail, 'left'),
      { width: 147, height: 26 },
      desktop,
      { side: 'left' },
    );
    expect(placement.left + 147).toBe(rail.left - 8);
    expect(placement.top).toBe(21 + (44 - 26) / 2);
  });

  it('flips a preview below its reference when there is no room above', () => {
    const reference: Box = { left: 967, top: 90, right: 982, bottom: 117 };
    const placement = placeFloating(reference, { width: 260, height: 124 }, desktop, {
      side: 'top',
    });
    expect(placement.side).toBe('bottom');
    expect(placement.top).toBe(117 + 8);
  });

  it('flips a tooltip above its trigger near the bottom of the window', () => {
    const send: Box = { left: 944, top: 655, right: 988, bottom: 699 };
    const placement = placeFloating(send, { width: 120, height: 26 }, desktop, {
      side: 'bottom',
    });
    expect(placement.side).toBe('top');
    expect(placement.top + 26).toBe(655 - 8);
  });
});

describe('placeFloating — menus and panels', () => {
  it('keeps the header More menu inside a phone screen instead of 10 px past its right edge', () => {
    const more = button(165, 21);
    const placement = placeFloating(
      anchorBox(more, header, 'bottom'),
      { width: 220, height: 245 },
      phone,
      { side: 'bottom', align: 'start' },
    );
    expect(placement.left + 220).toBe(phone.width - 8);
  });

  it('opens the rail More menu beside the rail, so it no longer covers the context meter', () => {
    const more = button(1216, 165);
    const meter: Box = { left: 1226, top: 221, right: 1249, bottom: 359 };
    const placement = placeFloating(
      anchorBox(more, rail, 'left'),
      { width: 220, height: 107 },
      desktop,
      { side: 'left', align: 'start' },
    );
    expect(placement.top).toBe(165);
    expect(placement.left + 220).toBeLessThan(meter.left);
  });

  it('docks a context card beside the button that opened it, not centred on the window', () => {
    const mcp = button(1216, 69);
    const placement = placeFloating(
      anchorBox(mcp, rail, 'left'),
      { width: 360, height: 141 },
      desktop,
      { side: 'left', align: 'start' },
    );
    // Before: top 281 for every card, a couple of hundred pixels below the icon.
    expect(placement.top).toBe(69);
    expect(placement.left + 360).toBe(rail.left - 8);
    expect(placement.maxHeight).toBe(720 - 8 - 69);
  });

  it('shifts a card taller than the room below its button up, and caps it to the viewport', () => {
    const attachments = button(1216, 117);
    const placement = placeFloating(
      anchorBox(attachments, rail, 'left'),
      { width: 360, height: 900 },
      desktop,
      { side: 'left', align: 'start' },
    );
    expect(placement.top).toBe(8);
    expect(placement.maxHeight).toBe(720 - 16);
  });

  it('keeps a dropdown below its button on a short window and caps its height instead', () => {
    const chats = button(69, 21);
    const placement = placeFloating(
      anchorBox(chats, header, 'bottom'),
      { width: 400, height: 520 },
      { width: 1280, height: 400 },
      { side: 'bottom', align: 'start' },
    );
    expect(placement.side).toBe('bottom');
    expect(placement.top).toBe(header.bottom + 8);
    expect(placement.maxHeight).toBe(400 - 8 - (header.bottom + 8));
  });

  it('right-aligns a menu with its trigger when asked', () => {
    const context = button(310, 21);
    const surface: Box = { left: 305, top: 16, right: 359, bottom: 69 };
    const placement = placeFloating(
      anchorBox(context, surface, 'bottom'),
      { width: 220, height: 246 },
      phone,
      { side: 'bottom', align: 'end' },
    );
    expect(placement.left + 220).toBe(context.right);
  });
});

describe('anchorBox', () => {
  it('uses the control itself when it is not inside a toolbar', () => {
    const close = button(412, 85);
    expect(anchorBox(close, null, 'left')).toBe(close);
  });
});

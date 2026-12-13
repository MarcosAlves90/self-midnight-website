import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CANVAS_MENU_HOLD_MS, createCanvasMenuGesture } from "./tabletop-menu-gesture";

const down = { id: 7, x: 400, y: 230, type: "touch", primary: true, button: 0 };
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("accepts one stationary hold, suppressing the native duplicate and exactly one release click", () => {
  const gesture = createCanvasMenuGesture();
  const open = vi.fn(() => true);
  gesture.begin(down, open);
  vi.advanceTimersByTime(CANVAS_MENU_HOLD_MS - 1);
  expect(open).not.toHaveBeenCalled();
  expect(gesture.suppressNativeContext({ ...down })).toBe(true);
  vi.advanceTimersByTime(1);
  expect(open.mock.calls).toEqual([[down]]);
  gesture.end(down.id);
  expect(gesture.suppressReleaseFocus({ ...down, firesTouchEvents: true })).toBe(true);
  expect(gesture.suppressReleaseFocus({ ...down, firesTouchEvents: false })).toBe(false);
  expect(gesture.suppressReleaseFocus({ ...down, x: down.x + 100 })).toBe(false);
  expect(gesture.suppressReleaseClick({ ...down, detail: 0 })).toBe(false);
  expect(gesture.suppressReleaseClick({ ...down, detail: 1 })).toBe(true);
  expect(gesture.suppressReleaseClick({ ...down, detail: 1 })).toBe(false);
  expect(gesture.suppressNativeContext({ ...down, type: "mouse" })).toBe(false);
});

it.each(["drag", "pinch", "pointer-up", "lost-capture", "scope-reset"])("does not open on %s", (reason) => {
  const gesture = createCanvasMenuGesture();
  const open = vi.fn(() => true);
  gesture.begin(down, open);
  vi.advanceTimersByTime(250);
  if (reason === "drag") gesture.move({ ...down, y: down.y + 3 });
  if (reason === "pinch") gesture.observeDown({ ...down, id: 8, primary: false });
  if (reason === "pointer-up" || reason === "lost-capture") gesture.end(down.id);
  if (reason === "scope-reset") gesture.reset();
  vi.advanceTimersByTime(CANVAS_MENU_HOLD_MS);
  expect(open).not.toHaveBeenCalled();
  expect(gesture.suppressReleaseClick({ ...down, detail: 1 })).toBe(false);
});

it("ignores a secondary contact, mouse and rejected touch holds", () => {
  const gesture = createCanvasMenuGesture();
  const open = vi.fn(() => false);
  gesture.begin({ ...down, primary: false }, open);
  gesture.begin({ ...down, type: "mouse" }, open);
  vi.advanceTimersByTime(CANVAS_MENU_HOLD_MS);
  expect(open).not.toHaveBeenCalled();
  gesture.begin(down, open);
  vi.advanceTimersByTime(CANVAS_MENU_HOLD_MS);
  expect(open).toHaveBeenCalledOnce();
  expect(gesture.suppressReleaseClick({ ...down, detail: 1 })).toBe(false);
});

it("leaves a genuine new mouse press and its focus transfer alone", () => {
  const gesture = createCanvasMenuGesture();
  gesture.begin(down, () => true);
  vi.advanceTimersByTime(CANVAS_MENU_HOLD_MS);
  gesture.end(down.id);
  gesture.observeDown({ ...down, id: 1, type: "mouse" });
  expect(gesture.suppressReleaseFocus({ ...down })).toBe(false);
  expect(gesture.suppressReleaseClick({ ...down, detail: 1 })).toBe(false);
});

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getPageVisibilitySnapshot,
  getServerPageVisibilitySnapshot,
  subscribePageVisibility,
} from "./use-page-visibility";

const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");

afterEach(() => {
  vi.restoreAllMocks();
  if (previousDocument) {
    Object.defineProperty(globalThis, "document", previousDocument);
  } else {
    Reflect.deleteProperty(globalThis, "document");
  }
});

describe("page visibility source", () => {
  it("uses a visible server snapshot", () => {
    expect(getServerPageVisibilitySnapshot()).toBe(true);
  });

  it("reports the current visible or hidden document state", () => {
    const fakeDocument = { visibilityState: "hidden" } as unknown as Document;
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: fakeDocument,
    });

    expect(getPageVisibilitySnapshot()).toBe(false);

    Object.defineProperty(fakeDocument, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    expect(getPageVisibilitySnapshot()).toBe(true);
  });

  it("subscribes, notifies and unsubscribes through visibilitychange", () => {
    const listeners = new Set<EventListener>();
    const addEventListener = vi.fn((_type: string, listener: EventListener) => {
      listeners.add(listener);
    });
    const removeEventListener = vi.fn(
      (_type: string, listener: EventListener) => {
        listeners.delete(listener);
      },
    );
    const fakeDocument = {
      visibilityState: "visible",
      addEventListener,
      removeEventListener,
    } as unknown as Document;
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: fakeDocument,
    });

    const listener = vi.fn();
    const unsubscribe = subscribePageVisibility(listener);
    expect(addEventListener).toHaveBeenCalledWith(
      "visibilitychange",
      listener,
    );
    listeners.forEach((registered) => registered(new Event("visibilitychange")));
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    expect(removeEventListener).toHaveBeenCalledWith(
      "visibilitychange",
      listener,
    );
    expect(listeners).toHaveLength(0);
  });
});

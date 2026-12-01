// Vitest polyfill for Web Locks API.
// jsdom does not provide navigator.locks natively; serialise concurrent
// operations with an in-process Promise queue so production code paths
// exercised by tests can call navigator.locks.request() without error.
let lockTail = Promise.resolve();
const originalNavigator = globalThis.navigator;

Object.defineProperty(globalThis, "navigator", {
  value: {
    ...originalNavigator,
    get locks() {
      return {
        request(
          _name: string,
          operation: () => Promise<unknown>,
        ): Promise<unknown> {
          const result = lockTail.then(operation);
          lockTail = result.then(
            () => undefined,
            () => undefined,
          );
          return result;
        },
      };
    },
  },
  configurable: true,
});

// jsdom has no layout observer. Radix uses it only to size the hidden native
// input behind a checkbox button; form events and checked state remain real.
if (typeof window !== "undefined" && typeof ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

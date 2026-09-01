import { afterEach, describe, expect, it, vi } from "vitest";
import { AutoSaveService } from "./auto-save";

describe("AutoSaveService.flush", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("waits for an active save before flushing newer data", async () => {
    vi.useFakeTimers();

    let releaseFirst: (() => void) | undefined;
    let activeHandlers = 0;
    let maxActiveHandlers = 0;
    const handler = vi.fn(async (data: { value: string }) => {
      activeHandlers += 1;
      maxActiveHandlers = Math.max(maxActiveHandlers, activeHandlers);

      if (data.value === "first") {
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
      }

      activeHandlers -= 1;
      return data;
    });
    const service = new AutoSaveService(handler, { debounceMs: 100 });

    service.schedule({ value: "first" });
    const firstFlush = service.flush();
    await vi.advanceTimersByTimeAsync(0);

    service.schedule({ value: "second" });
    const secondFlush = service.flush();
    await vi.advanceTimersByTimeAsync(0);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(maxActiveHandlers).toBe(1);

    releaseFirst?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(handler).toHaveBeenCalledTimes(2);
    expect(maxActiveHandlers).toBe(1);

    await Promise.all([firstFlush, secondFlush]);
  });

  it("keeps data pending when a flushed save fails", async () => {
    vi.useFakeTimers();

    const handler = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ ok: true });
    const service = new AutoSaveService(handler, { debounceMs: 100 });

    service.schedule({ value: "draft" });
    const flushPromise = service.flush();
    await vi.advanceTimersByTimeAsync(0);
    await flushPromise;

    expect(handler).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(100);
    await vi.runOnlyPendingTimersAsync();
    expect(handler).toHaveBeenCalledTimes(2);
    expect(handler).toHaveBeenLastCalledWith({ value: "draft" });
  });
});

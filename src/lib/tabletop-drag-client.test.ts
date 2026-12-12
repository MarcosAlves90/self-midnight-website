import { afterEach, expect, it, vi } from "vitest";
import { createDropFence, createTabletopDragPublisher } from "./tabletop-drag-client";
import { dragPublishIntervalMs, type DragMessage } from "./tabletop-drag";

const target = { kind: "participant", id: "placed", revision: 2 } as const;
afterEach(() => vi.useRealTimers());

it("coalesces intermediate points and serializes the terminal sample after an in-flight move", async () => {
  vi.useFakeTimers({ now: 1000 });
  let release!: (accepted: boolean) => void;
  const transmit = vi.fn<(tableId: string, message: DragMessage) => Promise<boolean>>()
    .mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }))
    .mockResolvedValue(true);
  const publisher = createTabletopDragPublisher("table", target, transmit);
  const first = { x: 5, y: 0 };
  const final = { x: 20, y: 5 };
  publisher.move(first);
  publisher.move({ x: 10, y: 0 });
  publisher.move({ x: 15, y: 0 });
  await vi.advanceTimersByTimeAsync(dragPublishIntervalMs * 2);
  expect(transmit).toHaveBeenCalledOnce();
  const drop = publisher.drop(final);
  release(true);
  await drop;
  expect(transmit.mock.calls.map(([, message]) => message)).toEqual([
    { type: "move", gesture: publisher.gesture, sequence: 0, target, position: first },
    { type: "drop", gesture: publisher.gesture, sequence: 1, target, position: final },
  ]);
  await vi.advanceTimersByTimeAsync(2000);
  expect(transmit).toHaveBeenCalledTimes(2);
});

it("abandons timers on cancel and sends a terminal cancellation once", async () => {
  vi.useFakeTimers({ now: 1000 });
  const transmit = vi.fn<(tableId: string, message: DragMessage) => Promise<boolean>>().mockResolvedValue(true);
  const publisher = createTabletopDragPublisher("table", target, transmit);
  publisher.move({ x: 5, y: 0 });
  publisher.cancel();
  publisher.cancel();
  publisher.move({ x: 10, y: 0 });
  await vi.advanceTimersByTimeAsync(2000);
  expect(transmit.mock.calls.map(([, message]) => message.type)).toEqual(["move", "cancel"]);
});

it.each(["grid", "art"])("fences a %s canonical write when canceled during the deferred terminal preview", async () => {
  let release!: () => void;
  const publisher = { gesture: "gesture", move: vi.fn(), confirm: vi.fn(), cancel: vi.fn(),
    drop: vi.fn(() => new Promise<void>((resolve) => { release = resolve; })) };
  const write = vi.fn().mockResolvedValue(undefined);
  const fence = createDropFence(publisher, { x: 10, y: 5 });
  const result = fence.commit(write);
  expect(fence.cancel()).toBe(true);
  release();
  expect(await result).toBe(false);
  expect(write).not.toHaveBeenCalled();
  expect(publisher.confirm).not.toHaveBeenCalled();
  expect(publisher.cancel).toHaveBeenCalledOnce();
});

it("makes no rollback promise after the canonical request starts, and confirms only after success", async () => {
  const publisher = { gesture: "gesture", move: vi.fn(), confirm: vi.fn(), cancel: vi.fn(),
    drop: vi.fn().mockResolvedValue(undefined) };
  let finish!: () => void;
  const write = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
  const fence = createDropFence(publisher, { x: 10, y: 5 });
  const result = fence.commit(write);
  await Promise.resolve();
  expect(write).toHaveBeenCalledOnce();
  expect(fence.cancel()).toBe(false);
  expect(publisher.confirm).not.toHaveBeenCalled();
  finish();
  expect(await result).toBe(true);
  expect(publisher.confirm).toHaveBeenCalledOnce();
});

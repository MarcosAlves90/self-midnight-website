import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchDiscoveredTables } from "./discovered-tables-watch";

describe("authorized table discovery subscriptions", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("only watches approved IDs and ignores a late snapshot after access removal", async () => {
    let allowed = ["one", "two"];
    const sinks = new Map<string, (value: string | null) => void>();
    const update = vi.fn(), stop = vi.fn();
    const watch = vi.fn((id: string, given: (value: string | null) => void) => {
      sinks.set(id, given);
      return () => stop(id);
    });
    const close = watchDiscoveredTables({
      discover: async () => allowed, watch, update, intervalMs: 50,
    });
    await Promise.resolve();
    expect(watch.mock.calls.map(([id]) => id)).toEqual(["one", "two"]);
    sinks.get("one")?.("table one");
    sinks.get("two")?.("table two");
    expect(update).toHaveBeenLastCalledWith(["table one", "table two"]);

    allowed = ["two", "new"];
    await vi.advanceTimersByTimeAsync(50);
    expect(update).toHaveBeenLastCalledWith(["table two"]);
    expect(stop).toHaveBeenCalledWith("one");
    sinks.get("one")?.("stale table one");
    expect(update).toHaveBeenLastCalledWith(["table two"]);
    sinks.get("new")?.("new table");
    expect(update).toHaveBeenLastCalledWith(["table two", "new table"]);
    close();
  });

  it("waits for initial snapshots and publishes ordered changes only once", async () => {
    const sinks = new Map<string, (value: object | null) => void>();
    const update = vi.fn();
    const first = { label: "first" }, third = { label: "third" }, second = { label: "second" };
    const close = watchDiscoveredTables<object>({
      discover: async () => ["first", "second", "third"],
      watch: (id, value) => {
        sinks.set(id, value);
        return () => undefined;
      },
      update,
      intervalMs: 50,
    });
    await Promise.resolve();

    sinks.get("third")?.(third);
    sinks.get("second")?.(null);
    expect(update).not.toHaveBeenCalled();
    sinks.get("first")?.(first);
    expect(update).toHaveBeenLastCalledWith([first, third]);

    sinks.get("first")?.(first);
    sinks.get("second")?.(null);
    expect(update).toHaveBeenCalledTimes(1);
    sinks.get("second")?.(second);
    expect(update).toHaveBeenLastCalledWith([first, second, third]);
    sinks.get("first")?.(null);
    expect(update).toHaveBeenLastCalledWith([second, third]);
    expect(update).toHaveBeenCalledTimes(3);
    close();
  });

  it("publishes shared snapshots independently without retaining revoked views", async () => {
    type Table = { version: number };
    let guestIds = ["shared"];
    const connect = (discover: () => string[]) => {
      const listeners = new Map<string, (value: Table | null) => void>();
      const update = vi.fn();
      const close = watchDiscoveredTables<Table>({
        discover: async () => discover(),
        watch: (id, value) => {
          listeners.set(id, value);
          return () => { listeners.delete(id); };
        },
        update,
        intervalMs: 50,
      });
      return { listeners, update, close };
    };
    const host = connect(() => ["shared", "private"]);
    const guest = connect(() => guestIds);
    try {
      await Promise.resolve();
      const first = { version: 1 }, shared = { version: 2 }, privateTable = { version: 10 };
      const formerGuestListener = guest.listeners.get("shared")!;
      expect(guest.listeners.has("private")).toBe(false);
      host.listeners.get("shared")?.(first);
      host.listeners.get("private")?.(privateTable);
      formerGuestListener(first);
      host.listeners.get("shared")?.(shared);
      formerGuestListener(shared);
      expect(host.update).toHaveBeenLastCalledWith([shared, privateTable]);
      expect(guest.update).toHaveBeenLastCalledWith([shared]);

      guestIds = [];
      await vi.advanceTimersByTimeAsync(50);
      expect(guest.listeners.size).toBe(0);
      expect(guest.update).toHaveBeenLastCalledWith([]);
      formerGuestListener({ version: 3 });
      expect(guest.update).toHaveBeenLastCalledWith([]);
      expect(host.update).toHaveBeenLastCalledWith([shared, privateTable]);
    } finally {
      host.close();
      guest.close();
    }
  });

  it("drops a denied doc and clears already-published data if discovery fails", async () => {
    let fails = false;
    const update = vi.fn(), error = vi.fn();
    const sinks = new Map<string, { value: (next: string | null) => void; unavailable: () => void }>();
    const close = watchDiscoveredTables<string>({
      discover: async () => {
        if (fails) throw new Error("expired");
        return ["one", "two"];
      },
      watch: (id, value, unavailable) => {
        sinks.set(id, { value, unavailable });
        return () => undefined;
      },
      update, error, intervalMs: 50,
    });
    await Promise.resolve();
    sinks.get("one")?.value("table one");
    sinks.get("two")?.value("table two");
    sinks.get("one")?.unavailable();
    expect(update).toHaveBeenLastCalledWith(["table two"]);
    fails = true;
    await vi.advanceTimersByTimeAsync(50);
    expect(update).toHaveBeenLastCalledWith([]);
    expect(error).toHaveBeenCalledWith(new Error("expired"));
    close();
  });

  it("publishes a successful empty list after a failed discovery", async () => {
    const update = vi.fn(), error = vi.fn();
    const discover = vi.fn().mockRejectedValueOnce(new Error("temporary")).mockResolvedValue([]);
    const close = watchDiscoveredTables<string>({
      discover, watch: vi.fn(), update, error, intervalMs: 50,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(error).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(50);
    expect(update).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenLastCalledWith([]);
    close();
  });

  it("never opens a listener from discovery completing after cleanup", async () => {
    let answer: (ids: string[]) => void = () => undefined;
    const watch = vi.fn();
    const close = watchDiscoveredTables<string>({
      discover: () => new Promise(resolve => { answer = resolve; }),
      watch, update: vi.fn(),
    });
    close();
    answer(["one"]);
    await Promise.resolve();
    expect(watch).not.toHaveBeenCalled();
  });
});
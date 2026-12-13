// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useTabletopTextManifest } from "./use-tabletop-text-manifest";
import type { MapArtTextManifest } from "@/lib/tabletop-map-art";

type Watch = {
  table: string; update: (data?: MapArtTextManifest) => void; fail: (error: unknown) => void; cacheOnly: () => void; stop: () => void;
};
vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
const streams = vi.hoisted(() => [] as Watch[]);
vi.mock("@/lib/tabletop-map-art-client", () => ({
  watchMapArt: vi.fn(async (table: string, _kind: string, update: Watch["update"], fail: Watch["fail"], cacheOnly: Watch["cacheOnly"]) => {
    const stop = vi.fn();
    streams.push({ table, update, fail, cacheOnly, stop });
    return stop;
  }),
}));
const texts = { texts: [{ id: "fictional", text: "Rótulo", anchor: { x: 0, y: 0 } }] };

it("keeps only a previously verified snapshot on a recoverable error and replaces it after retry", async () => {
  streams.length = 0;
  const { result } = renderHook(() => useTabletopTextManifest("table", "viewer", true));
  expect(result.current).toMatchObject({ status: "loading", data: undefined });
  const first = streams[0];
  await act(() => first.update(texts));
  expect(result.current).toMatchObject({ status: "ready", data: texts });
  await act(() => first.fail({ code: "unavailable" }));
  expect(result.current).toMatchObject({ status: "stale", data: texts });
  await act(() => result.current.retry());
  expect(first.stop).toHaveBeenCalledOnce();
  await act(() => first.update({ texts: [] }));
  expect(result.current).toMatchObject({ status: "stale", data: texts });
  await act(() => streams[1].update());
  expect(result.current).toMatchObject({ status: "ready", data: { texts: [] } });
});

it("clears denied data immediately and never transfers snapshots to a new viewer or reopened scope", async () => {
  streams.length = 0;
  const { result, rerender } = renderHook(({ table, viewer, enabled }) =>
    useTabletopTextManifest(table, viewer, enabled), { initialProps: { table: "one", viewer: "a", enabled: true } });
  const first = streams[0];
  await act(() => first.update(texts));
  await act(() => first.fail({ code: "firestore/permission-denied" }));
  expect(result.current).toMatchObject({ status: "denied", data: undefined });
  rerender({ table: "one", viewer: "b", enabled: true });
  await act(() => first.update(texts));
  expect(result.current).toMatchObject({ status: "loading", data: undefined });
  await act(() => streams[1].update(texts));
  rerender({ table: "one", viewer: "b", enabled: false });
  expect(result.current.data).toBeUndefined();
  rerender({ table: "one", viewer: "b", enabled: true });
  expect(result.current).toMatchObject({ status: "loading", data: undefined });
});


it("marks a cache-only transition stale without reading cached data; a verified event restores freshness", async () => {
  streams.length = 0;
  const { result } = renderHook(() => useTabletopTextManifest("table", "viewer", true));
  const stream = streams[0];
  await act(() => stream.cacheOnly());
  expect(result.current).toMatchObject({ status: "loading", data: undefined });
  await act(() => stream.update(texts));
  await act(() => stream.cacheOnly());
  expect(result.current).toMatchObject({ status: "stale", data: texts });
  await act(() => stream.update({ texts: [] }));
  expect(result.current).toMatchObject({ status: "ready", data: { texts: [] } });
});

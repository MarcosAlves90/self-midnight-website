// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MapArtBackdrop } from "./tabletop-map-art-layer";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
afterEach(cleanup);

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  streams: new Map<string, (value: unknown) => void>(),
}));
vi.mock("@/lib/tabletop-map-art-client", () => ({
  requestMapArt: mocks.request,
  watchMapArt: async (table: string, _: string, update: (value: unknown) => void) => {
    mocks.streams.set(table, update);
    return () => mocks.streams.delete(table);
  },
}));

const view = { originX: 10, originY: 20, cellSize: 25 };
const respond = () => ({ blob: async () => new Blob() });

beforeEach(() => {
  mocks.request.mockReset();
  mocks.streams.clear();
  Object.defineProperty(Image.prototype, "decode", { configurable: true, value: vi.fn().mockResolvedValue(undefined) });
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:map-image") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
});

it("retries a failed upload read once, then gives the viewer a way to recover", async () => {
  mocks.request.mockRejectedValueOnce(new Error("temporary"))
    .mockRejectedValueOnce(new Error("temporary")).mockResolvedValue(respond());
  const { container } = render(<MapArtBackdrop tableId="board" view={view} />);
  act(() => mocks.streams.get("board")?.({ id: "art-v1", width: 200, height: 100 }));
  expect((await screen.findByRole("alert", undefined, { timeout: 4000 })).textContent).toContain("Não foi possível carregar");
  expect(mocks.request).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  await waitFor(() => expect(container.querySelector("[data-map-art-image]")).not.toBeNull());
  expect(screen.queryByRole("alert")).toBeNull();
});

it("does not display an old table response after switching tables", async () => {
  let finish: (response: ReturnType<typeof respond>) => void = () => undefined;
  mocks.request.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const { container, rerender } = render(<MapArtBackdrop tableId="old-table" view={view} />);
  act(() => mocks.streams.get("old-table")?.({ id: "old-art", width: 200, height: 100 }));
  expect(mocks.request).toHaveBeenCalledTimes(1);
  rerender(<MapArtBackdrop tableId="new-table" view={view} />);
  await act(async () => finish(respond()));
  expect(container.querySelector("[data-map-art-image]")).toBeNull();
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

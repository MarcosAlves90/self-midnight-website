// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MapArtBackdrop, MapArtMarks } from "./tabletop-map-art-layer";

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

it("reserves the exact projected frame from initial read through decoding, without intercepting the map", async () => {
  let finish: (response: ReturnType<typeof respond>) => void = () => undefined;
  let finishDecode: () => void = () => undefined;
  mocks.request.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  vi.spyOn(Image.prototype, "decode").mockImplementationOnce(() => new Promise<void>((resolve) => { finishDecode = resolve; }));
  const { container } = render(<MapArtBackdrop tableId="board" view={view}
    snapshot={{ data: { id: "pending", width: 200, height: 100, placement: { x: 0, y: 0, width: 8 } } }} />);
  const frame = container.querySelector<HTMLElement>('[data-map-art-image-state="loading"]')!;
  const geometry = [frame.style.left, frame.style.top, frame.style.width, frame.style.height];
  expect(geometry).toEqual(["10px", "20px", "200px", "100px"]);
  expect(frame.classList.contains("pointer-events-none")).toBe(true);
  expect(frame.getAttribute("aria-hidden")).toBe("true");
  await act(async () => finish(respond()));
  expect(container.querySelector('[data-map-art-image-state="loading"]')).not.toBeNull();
  await act(async () => finishDecode());
  const loaded = container.querySelector<HTMLElement>('[data-map-art-image-state="loaded"]')!;
  expect([loaded.style.left, loaded.style.top, loaded.style.width, loaded.style.height]).toEqual(geometry);
  expect(loaded.style.backgroundImage).toContain("blob:map-image");
});

it("reuses decoded art for moves but never displays old art in its replacement frame", async () => {
  mocks.request.mockResolvedValueOnce(respond()).mockImplementationOnce(() => new Promise(() => undefined));
  const panel = (id: string, x: number, tableId = "board") => <MapArtBackdrop tableId={tableId} view={view}
    snapshot={{ data: { id, width: 200, height: 100, placement: { x, y: 0, width: 8 }, revision: x } }} />;
  const { container, rerender } = render(panel("first", 0));
  await waitFor(() => expect(container.querySelector('[data-map-art-image-state="loaded"]')).not.toBeNull());
  rerender(panel("first", 2));
  expect(container.querySelector<HTMLElement>('[data-map-art-image-state="loaded"]')?.style.left).toBe("60px");
  expect(mocks.request).toHaveBeenCalledOnce();

  rerender(panel("second", 4));
  const loading = container.querySelector<HTMLElement>('[data-map-art-image-state="loading"]')!;
  expect(loading.style.left).toBe("110px");
  expect(loading.style.backgroundImage).toBe("");
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:map-image");
  expect(mocks.request).toHaveBeenCalledTimes(2);
});

it("does not reuse even the same artwork ID when the table changes", async () => {
  mocks.request.mockResolvedValueOnce(respond()).mockImplementationOnce(() => new Promise(() => undefined));
  const panel = (tableId: string) => <MapArtBackdrop tableId={tableId} view={view}
    snapshot={{ data: { id: "same-id", width: 200, height: 100 } }} />;
  const { container, rerender } = render(panel("first-table"));
  await waitFor(() => expect(container.querySelector('[data-map-art-image-state="loaded"]')).not.toBeNull());
  rerender(panel("second-table"));
  expect(container.querySelector('[data-map-art-image-state="loaded"]')).toBeNull();
  expect(container.querySelector('[data-map-art-image-state="loading"]')).not.toBeNull();
  expect(mocks.request).toHaveBeenLastCalledWith("second-table", "same-id", expect.any(AbortSignal));
});

it("retries a failed upload read once, then gives the viewer a way to recover", async () => {
  mocks.request.mockRejectedValueOnce(new Error("temporary"))
    .mockRejectedValueOnce(new Error("temporary")).mockResolvedValue(respond());
  const { container } = render(<MapArtBackdrop tableId="board" view={view} />);
  act(() => mocks.streams.get("board")?.({ id: "art-v1", width: 200, height: 100 }));
  expect((await screen.findByRole("alert", undefined, { timeout: 4000 })).textContent).toContain("Não foi possível carregar");
  expect(container.querySelector('[data-map-art-image-state="error"]')).not.toBeNull();
  expect(mocks.request).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  expect(container.querySelector('[data-map-art-image-state="loading"]')).not.toBeNull();
  await waitFor(() => expect(container.querySelector("[data-map-art-image]")).not.toBeNull());
  expect(screen.queryByRole("alert")).toBeNull();
});

it("keeps the existing GM art target and removal menu usable while bytes load or fail", async () => {
  mocks.request.mockRejectedValueOnce(new Error("missing")).mockRejectedValueOnce(new Error("missing")).mockResolvedValue({});
  const metadata = { data: { id: "broken", width: 200, height: 100, revision: 2 } };
  const panel = (editing: boolean) => <MapArtBackdrop tableId="board" view={view} editing={editing} snapshot={metadata} />;
  const { container, rerender } = render(panel(true));
  const surface = container.querySelector('[data-art-select-key="image:broken"]')!;
  expect(container.querySelector('[data-map-art-image-state="loading"]')).not.toBeNull();
  await screen.findByRole("alert");
  expect(container.querySelector('[data-art-select-key="image:broken"]')).toBe(surface);
  fireEvent.contextMenu(surface);
  fireEvent.keyDown(await screen.findByRole("menuitem", { name: /Mestre/ }), { key: "ArrowRight" });
  fireEvent.click(await screen.findByRole("menuitem", { name: /Remover da mesa/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Confirmar remoção" }));
  await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("board", {
    type: "delete-object", target: { kind: "image", id: "broken", revision: 2 },
  }));
  rerender(panel(false));
  expect(container.querySelector('[data-art-select-key="image:broken"]')).toBeNull();
  expect(screen.queryByRole("button", { name: "Opções da imagem" })).toBeNull();
});

it("reuses the board's catalog snapshots without opening a duplicate art subscription", async () => {
  mocks.request.mockResolvedValue(respond());
  const view = { originX: 10, originY: 20, cellSize: 25 };
  const { container } = render(<>
    <MapArtBackdrop tableId="shared-catalog" view={view}
      snapshot={{ data: { id: "managed-image", width: 200, height: 100 } }} />
    <MapArtMarks tableId="shared-catalog-drawing" view={view} tool={null} stopTool={vi.fn()}
      snapshot={{ data: { strokes: [] } }} />
  </>);
  await waitFor(() => expect(container.querySelector("[data-map-art-image]")).not.toBeNull());
  expect(mocks.streams.has("shared-catalog")).toBe(false);
  // Pointer subscription still existing; it does not provide art metadata.
  expect(mocks.streams.has("shared-catalog-drawing")).toBe(true);
  expect(mocks.request).toHaveBeenCalledTimes(1);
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

function artGesture(
  surface: HTMLElement,
  type: string,
  x: number,
  y: number,
  options: { id?: number; primary?: boolean; button?: number } = {},
) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: options.button ?? 0 });
  Object.defineProperties(event, {
    pointerId: { value: options.id ?? 1 },
    isPrimary: { value: options.primary ?? true },
  });
  fireEvent(surface, event);
}

function configureSurface(surface: HTMLElement) {
  let captured: number | undefined;
  vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(new DOMRect(20, 40, 200, 150));
  Object.assign(surface, {
    setPointerCapture: vi.fn((id: number) => { captured = id; }),
    hasPointerCapture: (id: number) => captured === id,
    releasePointerCapture: vi.fn(() => { captured = undefined; }),
  });
}

it("owns the primary drawing gesture, clamps to the map edge, and never bubbles to camera handlers", async () => {
  mocks.request.mockResolvedValue(respond());
  const camera = vi.fn();
  render(<div onPointerDown={camera} onPointerMove={camera} onPointerUp={camera}>
    <MapArtMarks tableId="board" view={view} tool="draw" stopTool={vi.fn()} />
  </div>);
  const surface = screen.getByRole("group");
  configureSurface(surface);
  expect(document.activeElement).toBe(surface);
  artGesture(surface, "pointerdown", 55, 85);
  artGesture(surface, "pointercancel", 60, 90, { id: 2, primary: false });
  artGesture(surface, "pointermove", 260, 300);
  artGesture(surface, "pointerup", 260, 300);
  expect(surface.setPointerCapture).toHaveBeenCalledWith(1);
  expect(surface.releasePointerCapture).toHaveBeenCalledWith(1);
  expect(camera).not.toHaveBeenCalled();
  await waitFor(() => expect(mocks.request).toHaveBeenCalledOnce());
  expect(mocks.request.mock.calls[0][1].stroke.points).toEqual([{ x: 1, y: 1 }, { x: 7.6, y: 5.2 }]);
});

it.each(["pointercancel", "lostpointercapture", "blur", "Escape", "tool-change", "focus-moved", "viewport-change"])(
  "cancels unfinished strokes on %s without sending or trapping the next gesture",
  async (interruption) => {
    mocks.request.mockResolvedValue(respond());
    const stop = vi.fn();
    const marks = (tool: "draw" | "pointer", mapView = view) =>
      <><button>Other control</button><MapArtMarks tableId="board" view={mapView} tool={tool} stopTool={stop} /></>;
    const { rerender } = render(marks("draw"));
    const surface = screen.getByRole("group");
    configureSurface(surface);
    artGesture(surface, "pointerdown", 55, 85);
    artGesture(surface, "pointermove", 100, 105);
    if (interruption === "Escape") fireEvent.keyDown(surface, { key: "Escape" });
    else if (interruption === "blur") fireEvent.blur(window);
    else if (interruption === "focus-moved") act(() => screen.getByRole("button").focus());
    else if (interruption === "tool-change") rerender(marks("pointer"));
    else if (interruption === "viewport-change") rerender(marks("draw", { ...view, originX: 42 }));
    else artGesture(surface, interruption, 100, 105);
    artGesture(surface, "pointerup", 100, 105);
    expect(surface.releasePointerCapture).toHaveBeenCalledWith(1);
    expect(mocks.request).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalledTimes(interruption === "Escape" ? 1 : 0);

    rerender(marks("pointer"));
    artGesture(surface, "pointerdown", 55, 85, { primary: false });
    artGesture(surface, "pointerdown", 55, 85, { button: 2 });
    expect(mocks.request).not.toHaveBeenCalled();
    await act(async () => fireEvent.keyDown(surface, { key: "Enter" }));
    expect(mocks.request).toHaveBeenCalledOnce();
    expect(mocks.request).toHaveBeenCalledWith("board", { type: "pointer", point: { x: 3.6, y: 2.2 } }, expect.any(AbortSignal));
  },
);

it("keeps authored and legacy styles apart and snapshots brush settings for the gesture", async () => {
  let finish: () => void = () => undefined;
  mocks.request.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
  const points = [{ x: 0, y: 0 }, { x: 1, y: 1 }];
  const snapshot = { data: { strokes: [
    { id: "legacy", points },
    { id: "new", points, brush: { color: "#60a5fa", width: 2 } },
  ] } };
  const panel = (color: string, width: number) => <MapArtMarks tableId="board" view={view}
    tool="draw" stopTool={vi.fn()} snapshot={snapshot} brush={{ color, width }} />;
  const { container, rerender } = render(panel("#f87171", 12));
  const surface = screen.getByRole("group");
  configureSurface(surface);
  const count = (color: string, width: number) => container.querySelectorAll('polyline[stroke="' + color + '"][stroke-width="' + width + '"]').length;
  expect(count("#60a5fa", 2)).toBe(1);
  expect(container.querySelector("polyline.stroke-primary")?.getAttribute("stroke-width")).toBe("4");
  artGesture(surface, "pointerdown", 55, 85);
  artGesture(surface, "pointermove", 110, 125);
  rerender(panel("#4ade80", 6));
  expect(count("#f87171", 12)).toBe(1);
  expect(count("#4ade80", 6)).toBe(0);
  artGesture(surface, "pointerup", 110, 125);
  expect(mocks.request).toHaveBeenCalledWith("board", {
    type: "stroke", stroke: expect.objectContaining({ brush: { color: "#f87171", width: 12 } }),
  }, expect.any(AbortSignal));
  expect(count("#f87171", 12)).toBe(1);
  await act(async () => finish());
  expect(count("#60a5fa", 2)).toBe(1);
});

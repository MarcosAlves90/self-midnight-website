// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { requestMapArt } from "@/lib/tabletop-map-art-client";
import { defaultMapArtBrush, maxMapImageBytes } from "@/lib/tabletop-map-art";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { TabletopMapArtControls, type MapArtTool } from "./tabletop-map-art-controls";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
vi.mock("@/lib/tabletop-map-art-client", () => ({ requestMapArt: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

function Tools() {
  const [tool, setTool] = useState<MapArtTool>(null);
  const [brush, setBrush] = useState(defaultMapArtBrush);
  return <TabletopMapArtControls tableId="test-table" tool={tool} setTool={setTool} brush={brush} setBrush={setBrush} />;
}

it("shows the default cursor and always marks exactly one tool as selected", () => {
  render(<Tools />);
  const pressed = () => screen.getAllByRole("button", { pressed: true }).map((button) => button.getAttribute("aria-label"));
  expect(pressed()).toEqual(["Cursor"]);
  fireEvent.click(screen.getByRole("button", { name: "Lápis" }));
  expect(pressed()).toEqual(["Lápis"]);
  fireEvent.click(screen.getByRole("button", { name: "Ponteiro" }));
  expect(pressed()).toEqual(["Ponteiro"]);
  fireEvent.click(screen.getByRole("button", { name: "Ponteiro" }));
  expect(pressed()).toEqual(["Cursor"]);
  fireEvent.click(screen.getByRole("button", { name: "Lápis" }));
  fireEvent.click(screen.getByRole("button", { name: "Cursor" }));
  expect(pressed()).toEqual(["Cursor"]);
});

it("shows seven named radio swatches and keeps thickness independent", () => {
  render(<Tools />);
  expect(screen.queryByRole("group", { name: "Cor do pincel" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Lápis" }));
  const palette = screen.getByRole("group", { name: "Cor do pincel" });
  const colors = screen.getAllByRole<HTMLInputElement>("radio");
  const defaultColor = screen.getByRole<HTMLInputElement>("radio", { name: "Padrão" });
  const red = screen.getByRole<HTMLInputElement>("radio", { name: "Vermelho" });
  const width = screen.getByLabelText<HTMLSelectElement>("Grossura do pincel");
  expect(colors).toHaveLength(7);
  expect(palette.textContent).not.toContain("Vermelho");
  expect(defaultColor.checked).toBe(true);
  expect(width.value).toBe("4");
  fireEvent.click(red);
  expect(red.checked).toBe(true);
  expect(colors.filter(({ checked }) => checked)).toEqual([red]);
  expect(width.value).toBe("4");
  fireEvent.change(width, { target: { value: "12" } });
  expect(red.checked).toBe(true);
  fireEvent.click(defaultColor);
  expect(defaultColor.checked).toBe(true);
  expect(width.value).toBe("12");
  fireEvent.click(screen.getByRole("button", { name: "Ponteiro" }));
  expect(screen.queryAllByRole("radio")).toHaveLength(0);
  expect(screen.queryByLabelText("Grossura do pincel")).toBeNull();
});

it("shares the rail between selected modes and separate image and layers menus", () => {
  const toggle = vi.fn();
  const setTool = vi.fn();
  const ref = { current: null };
  const { rerender } = render(<TabletopMapArtControls tableId="test-table" tool="draw"
    setTool={setTool} disabled layerBrowser={{ ref, open: false, toggle }} />);
  expect(screen.getByRole("button", { name: "Lápis", pressed: true })).toHaveProperty("disabled", true);
  expect(screen.getByRole("button", { name: "Ponteiro" })).toHaveProperty("disabled", true);
  expect(screen.getByRole("button", { name: "Texto" })).toHaveProperty("disabled", true);
  expect(screen.getByRole("button", { name: "Imagem e desenhos", expanded: false }).hasAttribute("aria-pressed")).toBe(false);
  const layers = screen.getByRole("button", { name: "Camadas", expanded: false });
  expect(layers.hasAttribute("aria-pressed")).toBe(false);
  fireEvent.click(layers);
  expect(toggle).toHaveBeenCalledOnce();
  expect(setTool).not.toHaveBeenCalled();
  rerender(<TabletopMapArtControls tableId="test-table" tool={null} setTool={setTool}
    canEdit={false} layerBrowser={{ ref, open: true, toggle }} />);
  expect(screen.queryByRole("button", { name: "Lápis" })).toBeNull();
  expect(screen.getAllByRole("button")).toEqual([screen.getByRole("button", { name: "Camadas", expanded: true })]);
});

it("keeps upload feedback and cancellation separate from the selected tool", async () => {
  const send = vi.mocked(requestMapArt);
  send.mockResolvedValue(new Response(null, { status: 204 }));
  render(<Tools />);
  const field = screen.getByLabelText("Arquivo da imagem do mapa");
  fireEvent.change(field, { target: { files: [new File(["synthetic"], "fixture.txt", { type: "text/plain" })] } });
  expect((await screen.findByRole("alert")).textContent).toContain("Escolha um arquivo");
  expect(send).not.toHaveBeenCalled();

  const image = new File(["synthetic"], "fixture.png", { type: "image/png" });
  fireEvent.change(field, { target: { files: [image] } });
  expect(await screen.findByText("Imagem adicionada perto do centro do grid.")).toBeTruthy();
  expect(send).toHaveBeenCalledWith("test-table", image, expect.any(AbortSignal));
  send.mockClear();

  let rejectDecode!: (reason: Error) => void;
  vi.stubGlobal("createImageBitmap", vi.fn(() => new Promise((_resolve, reject) => { rejectDecode = reject; })));
  const large = new File([new Uint8Array(maxMapImageBytes + 1)], "large.png", { type: "image/png" });
  fireEvent.change(field, { target: { files: [large] } });
  expect(screen.getByRole("status").textContent).toContain("Preparando imagem");
  fireEvent.click(screen.getByRole("button", { name: "Cancelar preparação" }));
  await act(async () => rejectDecode(new Error("Synthetic decoder stop")));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByRole("status")).toBeNull();
  expect(send).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Cursor", pressed: true })).toBeTruthy();
});

it("keeps desktop tools icon-only and preserves visible labels for the mobile tools panel", () => {
  const props = { tableId: "test-table", tool: null, setTool: vi.fn(),
    layerBrowser: { ref: { current: null }, open: false, toggle: vi.fn() } };
  const view = render(<TabletopMapArtControls {...props} />);
  const buttons = screen.getAllByRole("button");
  expect(buttons.map((button) => button.getAttribute("aria-label")))
    .toEqual(["Cursor", "Ponteiro", "Lápis", "Texto", "Imagem e desenhos", "Camadas"]);
  expect(buttons.every((button) => button.textContent === "" && !button.hasAttribute("title"))).toBe(true);
  expect(screen.getByRole("button", { name: "Cursor" }).getAttribute("aria-pressed")).toBe("true");
  view.rerender(<TabletopMapArtControls {...props} mobile />);
  expect(screen.getByRole("button", { name: "Imagem e desenhos" }).textContent).toBe("Imagem");
  expect(screen.getByRole("button", { name: "Camadas" }).textContent).toBe("Camadas");
});

it("suppresses a touch-held menu and layer control before their own handlers run", () => {
  vi.useFakeTimers();
  const toggle = vi.fn();
  render(<TabletopMapArtControls tableId="test-table" tool={null} setTool={vi.fn()} mobile
    layerBrowser={{ ref: { current: null }, open: false, toggle }} />);
  const pointer = (node: HTMLElement, type: string, x = 10) => fireEvent(node,
    Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x }),
      { pointerType: "touch", pointerId: 1, isPrimary: true }));
  const held = (node: HTMLElement) => {
    pointer(node, "pointerdown");
    act(() => vi.advanceTimersByTime(520));
    pointer(node, "pointerup");
    fireEvent.click(node, { detail: 1 });
  };
  const image = screen.getByRole("button", { name: "Imagem e desenhos" });
  held(image);
  expect(image.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("menu")).toBeNull();
  const layers = screen.getByRole("button", { name: "Camadas" });
  held(layers);
  expect(toggle).not.toHaveBeenCalled();
  pointer(layers, "pointerdown");
  pointer(layers, "pointerup");
  fireEvent.click(layers, { detail: 1 });
  expect(toggle).toHaveBeenCalledOnce();
  pointer(image, "pointerdown");
  pointer(image, "pointermove", 25);
  act(() => vi.advanceTimersByTime(520));
  pointer(image, "pointercancel", 25);
  fireEvent.click(image, { detail: 1 });
  expect(screen.queryByRole("menu")).toBeNull();
});

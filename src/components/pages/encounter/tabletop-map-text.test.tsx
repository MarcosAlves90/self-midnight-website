// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TabletopMapText } from "./tabletop-map-text";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tabletop-map-art-client", () => ({ requestMapArt: request }));
beforeEach(() => request.mockReset());
afterEach(cleanup);

const view = { originX: 10, originY: 20, cellSize: 25, viewport: { width: 320, height: 600 } };
const locateSurface = () => screen.getByRole("group", { name: /Texto no mapa. Clique/ });
function useBounds(surface: HTMLElement) {
  vi.spyOn(surface, "getBoundingClientRect").mockReturnValue({
    x: 10, y: 20, left: 10, top: 20, width: 320, height: 600, right: 330, bottom: 620, toJSON: () => ({}),
  });
}

it("opens with Enter at the viewport center, writes nothing on cancel, and restores the caller's focus", async () => {
  const stopTool = vi.fn(() => screen.getByRole("button", { name: /^Texto$/ }).focus());
  render(<><button>Texto</button><TabletopMapText tableId="board" view={view} texts={[]}
    placing editing={false} stopTool={stopTool} select={vi.fn()} /></>);
  const surface = locateSurface();
  useBounds(surface);
  expect(document.activeElement).toBe(surface);
  fireEvent.keyDown(surface, { key: "Enter" });
  const field = screen.getByRole("textbox", { name: "Texto do mapa" });
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: "Biblioteca" } });
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Texto$/ })));
  expect(request).not.toHaveBeenCalled();
});

it("uses the exact map point for a tap, not a snapped cell, and trims only on save", async () => {
  request.mockResolvedValue({});
  render(<TabletopMapText tableId="board" view={view} texts={[]}
    placing editing={false} stopTool={vi.fn()} select={vi.fn()} />);
  const surface = locateSurface();
  useBounds(surface);
  fireEvent.click(surface, { clientX: 81, clientY: 98 });
  fireEvent.change(screen.getByRole("textbox", { name: "Texto do mapa" }), { target: { value: "  Entrada  " } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar texto" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(request).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledWith("board", {
    type: "create-text", id: expect.any(String), anchor: { x: 2.44, y: 2.32 }, text: "Entrada",
  }, expect.any(AbortSignal));
});

it("renders received labels literally at the projected anchor without exposing player editing controls", () => {
  const text = "<b>Sala 1</b>";
  const { container, rerender } = render(<TabletopMapText tableId="board" view={view}
    texts={[{ id: "room", anchor: { x: 2, y: 3 }, text }]} placing={false} editing={false} stopTool={vi.fn()} select={vi.fn()} />);
  const label = screen.getByText(text);
  expect([label.style.left, label.style.top]).toEqual(["60px", "95px"]);
  expect(container.querySelector("b")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<TabletopMapText tableId="board" view={{ ...view, cellSize: 40 }}
    texts={[{ id: "room", anchor: { x: 2, y: 3 }, text: "Revisado", revision: 1 }]}
    placing={false} editing={false} stopTool={vi.fn()} select={vi.fn()} />);
  const updated = screen.getByText("Revisado");
  expect([updated.style.left, updated.style.top]).toEqual(["90px", "140px"]);
});

it("discards a draft if permission or the authoring mode is lost", async () => {
  const stopTool = vi.fn();
  const scene = (placing: boolean, editing: boolean) => <TabletopMapText tableId="board" view={view} texts={[]}
    placing={placing} editing={editing} stopTool={stopTool} select={vi.fn()} />;
  const { rerender } = render(scene(true, false));
  useBounds(locateSurface());
  fireEvent.keyDown(locateSurface(), { key: "Enter" });
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Não compartilhar" } });
  rerender(scene(false, false));
  expect(screen.queryByRole("dialog")).toBeNull();
  rerender(scene(true, false));
  useBounds(locateSurface());
  fireEvent.keyDown(locateSurface(), { key: "Enter" });
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("");
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("textbox")));
  expect(stopTool).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EditableMapArt } from "./tabletop-map-art-object";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tabletop-map-art-client", () => ({ requestMapArt: request }));
beforeEach(() => { request.mockReset(); });
afterEach(cleanup);

const view = { originX: 50, originY: 20, cellSize: 30 };
const target = { kind: "image" as const, id: "art", revision: 0 };
const frame = { x: 1, y: 2, width: 3, height: 6 };
function object(revision = 0, editing = true) {
  return <EditableMapArt tableId="board" view={view} target={{ ...target, revision }} frame={frame} editing={editing}
    selected select={() => undefined}>{({ x, y, width, height }) => <code>{[x, y, width, height].join(",")}</code>}</EditableMapArt>;
}

it("moves and proportionately resizes a selected image using the keyboard", async () => {
  request.mockResolvedValue({});
  const { rerender } = render(object());
  fireEvent.keyDown(screen.getByRole("button", { name: "Selecionar e mover imagem" }), { key: "ArrowLeft" });
  await waitFor(() => expect(request).toHaveBeenCalledWith("board", {
    type: "place-object", target, placement: { ...frame, x: 0.75 },
  }));
  expect(screen.getByText("0.75,2,3,6")).toBeTruthy();
  rerender(object(1));
  await waitFor(() => expect(screen.getByText("1,2,3,6")).toBeTruthy());
  fireEvent.keyDown(screen.getByRole("button", { name: "Redimensionar imagem" }), { key: "ArrowDown" });
  expect(screen.getByText("1,2,3.25,6.5")).toBeTruthy();
  expect(request).toHaveBeenLastCalledWith("board", { type: "place-object", target: { ...target, revision: 1 },
    placement: { ...frame, width: 3.25, height: 6.5 } });
});

it("shows a failed update and retains authoritative position", async () => {
  request.mockRejectedValue(new Error("Este elemento mudou. Selecione-o novamente."));
  render(object());
  await act(async () => fireEvent.keyDown(screen.getByRole("button", { name: "Selecionar e mover imagem" }), { key: "ArrowDown" }));
  expect(screen.getByRole("alert").textContent).toContain("Este elemento mudou");
  expect(screen.getByText("1,2,3,6")).toBeTruthy();
});

it("renders a non-interactive object outside edit mode", () => {
  render(object(0, false));
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByText("1,2,3,6")).toBeTruthy();
});

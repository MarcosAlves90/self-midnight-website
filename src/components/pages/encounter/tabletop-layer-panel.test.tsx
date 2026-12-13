// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useState } from "react";
import { TabletopLayerPanel } from "./tabletop-layer-panel";
import { TabletopLayerScope, useTabletopLayer } from "./tabletop-layer-scope";
import { describeLayerRows, type LayerDescription } from "./tabletop-layer-labels";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" }, configurable: true,
  });
});
vi.mock("firebase/auth", () => ({ getAuth: () => ({ currentUser: { getIdToken: async () => "fixture" } }) }));

const ink = { kind: "stroke", id: "drawing-id" } as const;
const image = { kind: "image", id: "image-id" } as const;
const phantom = { kind: "participant", id: "unplaced-id" } as const;
const order = [image, ink];
const descriptions = describeLayerRows(order.map((target): LayerDescription => ({ ...target, location: { column: 1, row: 1 } })));
const json = (order: readonly object[], version = 1, expected?: string) => Response.json({ version, order, expected });
const noop = () => {};
function fixtureFetch() {
  const queue: Array<{ method?: string; resolve: (response: Response) => void }> = [];
  const fetch = vi.fn((_path: string, init: RequestInit) => new Promise<Response>(resolve => queue.push({ method: init.method, resolve })));
  vi.stubGlobal("fetch", fetch);
  return queue;
}
function Console({ isGm = true, inventory = order, locate = () => true, restore = noop, version = 1 }: {
  isGm?: boolean; inventory?: typeof order; locate?: (row: unknown) => boolean; restore?: () => void; version?: number;
}) {
  const [open, setOpen] = useState(false);
  return <TabletopLayerScope tableId="synthetic" version={version} isGm={isGm} inventory={inventory} overlay={null}>
    <Controls open={() => setOpen(true)} />
    <TabletopLayerPanel descriptions={descriptions} open={open} close={() => setOpen(false)} locate={locate} restoreFocus={restore} />
  </TabletopLayerScope>;
}
function Controls({ open }: { open: () => void }) {
  const layer = useTabletopLayer();
  return <>
    <button onClick={open}>Show Layers</button>
    <button onClick={() => layer?.actions(image)?.submenu?.find(({ id }) => id === "layer-forward")?.onSelect?.()}>Raise image</button>
  </>;
}
const rows = () => within(screen.getByRole("list", { name: /Camadas da frente/ })).getAllByRole("listitem").map(row =>
  within(row).getByRole("button").textContent);

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("distinguishes loading from empty, allows a read-only retry, and does not refetch on opening", async () => {
  const reads = fixtureFetch();
  render(<Console inventory={[]} isGm={false} />);
  await waitFor(() => expect(reads).toHaveLength(1));
  fireEvent.click(screen.getByRole("button", { name: "Show Layers" }));
  const panel = screen.getByRole("dialog", { name: "Camadas" });
  expect(within(panel).getByRole("status").textContent).toContain("Carregando");
  expect(reads).toHaveLength(1);
  await act(async () => reads[0].resolve(Response.json({}, { status: 503 })));
  expect(within(panel).getByRole("status").textContent).toContain("Não foi possível");
  fireEvent.click(within(panel).getByRole("button", { name: "Buscar camadas novamente" }));
  await waitFor(() => expect(reads.map(({ method })=>method)).toEqual(["GET", "GET"]));
  await act(async () => reads[1].resolve(json([])));
  expect(within(panel).getByRole("status").textContent).toContain("Não há objetos colocados");
});

it("shares the projected stack, omits foreign/duplicated entry keys, and only locates from a row", async () => {
  const requests = fixtureFetch();
  const locate = vi.fn(() => true);
  const restore = vi.fn();
  render(<Console locate={locate} restore={restore} />);
  await waitFor(() => expect(requests).toHaveLength(1));
  await act(async () => requests[0].resolve(json([image, phantom, ink, ink], 1, "fixture")));
  fireEvent.click(screen.getByRole("button", {name:"Raise image"}));
  await waitFor(() => expect(requests.map(({ method })=>method)).toEqual(["GET", "POST"]));
  fireEvent.click(screen.getByRole("button", { name: "Show Layers" }));
  expect(rows()).toEqual(["Imagem 1", "Desenho 1"]);
  expect(screen.getByRole("dialog").textContent).not.toContain("unplaced-id");
  await act(async () => requests[1].resolve(json([ink, image], 2, "next")));
  expect(rows()).toEqual(["Imagem 1", "Desenho 1"]);
  const first = within(screen.getByRole("dialog")).getByRole("button", { name: "Imagem 1" });
  const second = within(screen.getByRole("dialog")).getByRole("button", { name: "Desenho 1" });
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowDown" });
  expect(document.activeElement).toBe(second);
  fireEvent.click(second);
  expect(locate).toHaveBeenCalledWith(expect.objectContaining({ kind: ink.kind, id: ink.id }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(restore).toHaveBeenCalledTimes(1));
  expect(requests).toHaveLength(2);
});

it("keeps the last visible stack during a failed refresh and permits retry inside the open modal", async () => {
  const reads = fixtureFetch();
  const view = render(<Console isGm={false} />);
  await waitFor(() => expect(reads).toHaveLength(1));
  await act(async () => reads[0].resolve(json(order)));
  fireEvent.click(screen.getByRole("button", { name: "Show Layers" }));
  expect(rows()).toEqual(["Desenho 1", "Imagem 1"]);
  view.rerender(<Console isGm={false} version={2} />);
  await waitFor(() => expect(reads).toHaveLength(2));
  await act(async () => reads[1].resolve(Response.json({}, { status: 503 })));
  const dialog = screen.getByRole("dialog", {name:"Camadas"});
  expect(rows()).toEqual(["Desenho 1", "Imagem 1"]);
  fireEvent.click(within(dialog).getByRole("button", {name:"Buscar camadas novamente"}));
  await waitFor(() => expect(reads.map(({ method })=>method)).toEqual(["GET","GET","GET"]));
  await act(async () => reads[2].resolve(json([ink,image], 2)));
  expect(rows()).toEqual(["Imagem 1", "Desenho 1"]);
  expect(within(dialog).queryByRole("button", {name:"Buscar camadas novamente"})).toBeNull();
});

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { TabletopLayerObject } from "@/modules/encounter-state/domain/tabletop-layer-order";
import { TabletopLayerPlane, TabletopLayerScope, useTabletopLayer } from "./tabletop-layer-scope";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" }, configurable: true,
  });
});
vi.mock("firebase/auth", () => ({ getAuth: () => ({ currentUser: { getIdToken: async () => "test" } }) }));

const layers = [
  { kind: "image", id: "map" },
  { kind: "participant", id: "hero" },
  { kind: "stroke", id: "ink" },
  { kind: "text", id: "caption" },
  { kind: "marker", id: "note" },
] as const satisfies readonly TabletopLayerObject[];
const ink = layers[2];
const snapshot = (version: number, order: readonly TabletopLayerObject[] = layers, expected = "revision-" + version) =>
  Response.json({ version, order, expected });

function fakeTransport() {
  const requests: { url: string; init: RequestInit; respond: (response: Response) => void; fail: (error: Error) => void }[] = [];
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) =>
    new Promise<Response>((respond, fail) => { requests.push({ url, init, respond, fail }); })));
  return { requests, read: () => requests.filter(({ init }) => init.method === "GET"),
    writes: () => requests.filter(({ init }) => init.method === "POST") };
}

function setup() {
  const transport = fakeTransport();
  let layerUi: ReturnType<typeof useTabletopLayer>;
  function Probe({ inventory }: { inventory: readonly TabletopLayerObject[] }) {
    const layer = useTabletopLayer();
    useLayoutEffect(() => { layerUi = layer; }, [layer]);
    return inventory.map((target) => <TabletopLayerPlane key={target.id} target={target} data-piece={target.id} />);
  }
  const scene = (inventory: readonly TabletopLayerObject[], version: number) =>
    <TabletopLayerScope tableId="test-board" version={version} inventory={inventory} isGm overlay={null}>
      <Probe inventory={inventory} />
    </TabletopLayerScope>;
  const view = render(scene(layers, 1));
  return { ...transport, change: (inventory: readonly TabletopLayerObject[], version = 1) => view.rerender(scene(inventory, version)),
    command: (name: string) => layerUi?.actions(ink)?.submenu?.find(({ id }) => id === "layer-" + name)?.onSelect,
    order: () => Array.from(view.container.querySelectorAll<HTMLElement>("[data-piece]"))
      .sort((a, b) => Number(a.style.zIndex) - Number(b.style.zIndex)).map(({ dataset }) => dataset.piece),
    projected: () => layerUi?.order.map(({ id }) => id), alert: () => view.queryByRole("alert")?.textContent };
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it.each([
  ["forward", [0, 1, 3, 2, 4]],
  ["backward", [0, 2, 1, 3, 4]],
  ["to-front", [0, 1, 3, 4, 2]],
  ["to-back", [2, 0, 1, 3, 4]],
] as const)("paints %s before transport resolves and submits the committed token once", async (name, indexes) => {
  const s = setup();
  await waitFor(() => expect(s.read()).toHaveLength(1));
  await act(async () => s.read()[0].respond(snapshot(1)));
  const command = s.command(name)!;
  expect(command).toBeDefined();
  act(() => { command(); command(); });
  const reordered = indexes.map((index) => layers[index]);
  expect(s.order()).toEqual(reordered.map(({ id }) => id));
  expect(s.projected()).toEqual(s.order());
  await waitFor(() => expect(s.writes()).toHaveLength(1));
  expect(JSON.parse(String(s.writes()[0].init.body))).toEqual({ target: ink, command: name, expected: "revision-1" });
  await act(async () => s.writes()[0].respond(snapshot(2, reordered)));
  expect(s.order()).toEqual(reordered.map(({ id }) => id));
});

it("rolls back a conflict, refreshes the token, and never resubmits the write automatically", async () => {
  const s = setup();
  await waitFor(() => expect(s.read()).toHaveLength(1));
  await act(async () => s.read()[0].respond(snapshot(1)));
  act(() => s.command("to-front")!());
  await waitFor(() => expect(s.writes()).toHaveLength(1));
  const canonical = [layers[4], ...layers.slice(0, 4)];
  await act(async () => s.writes()[0].respond(Response.json({ message: "Order changed" }, { status: 409 })));
  expect(s.order()).toEqual(layers.map(({ id }) => id));
  expect(s.alert()).toBe("Order changed");
  expect(s.command("to-front")).toBeUndefined();
  await waitFor(() => expect(s.read()).toHaveLength(2));
  await act(async () => s.read()[1].respond(snapshot(2, canonical)));
  expect(s.order()).toEqual(canonical.map(({ id }) => id));
  expect(s.writes()).toHaveLength(1);
});

it("lets a newer canonical snapshot supersede a pending move without recomputing it or accepting a late POST", async () => {
  const s = setup();
  await waitFor(() => expect(s.read()).toHaveLength(1));
  await act(async () => s.read()[0].respond(snapshot(1)));
  act(() => s.command("to-front")!());
  await waitFor(() => expect(s.writes()).toHaveLength(1));
  s.change(layers, 3);
  await waitFor(() => expect(s.read()).toHaveLength(2));
  const canonical = [layers[4], ...layers.slice(0, 4)];
  await act(async () => s.read()[1].respond(snapshot(3, canonical)));
  await act(async () => s.writes()[0].respond(snapshot(2, [layers[0], layers[1], layers[3], layers[4], layers[2]])));
  expect(s.order()).toEqual(canonical.map(({ id }) => id));
});

it("does not resurrect a deleted target after a late success and refreshes after reconnect", async () => {
  const s = setup();
  await waitFor(() => expect(s.read()).toHaveLength(1));
  await act(async () => s.read()[0].respond(snapshot(1)));
  act(() => s.command("to-front")!());
  await waitFor(() => expect(s.writes()).toHaveLength(1));
  const surviving = layers.filter((layer) => layer !== ink);
  s.change(surviving, 2);
  expect(s.order()).toEqual(surviving.map(({ id }) => id));
  await waitFor(() => expect(s.read()).toHaveLength(2));
  await act(async () => s.writes()[0].respond(snapshot(2, [layers[0], layers[1], layers[3], layers[4], ink])));
  expect(s.order()).toEqual(surviving.map(({ id }) => id));
  act(() => window.dispatchEvent(new Event("online")));
  await waitFor(() => expect(s.read()).toHaveLength(3));
});


it("rolls back on offline, then accepts the recovered server order without adopting the abandoned response", async () => {
  const s = setup();
  await waitFor(() => expect(s.read()).toHaveLength(1));
  await act(async () => s.read()[0].respond(snapshot(1)));
  act(() => s.command("to-front")!());
  await waitFor(() => expect(s.writes()).toHaveLength(1));
  expect(s.order().at(-1)).toBe("ink");
  act(() => window.dispatchEvent(new Event("offline")));
  expect(s.writes()[0].init.signal?.aborted).toBe(true);
  expect(s.order()).toEqual(layers.map(({ id }) => id));
  expect(s.command("to-front")).toBeUndefined();
  await act(async () => s.writes()[0].respond(snapshot(2, [layers[0], layers[1], layers[3], layers[4], ink])));
  expect(s.order()).toEqual(layers.map(({ id }) => id));
  act(() => window.dispatchEvent(new Event("online")));
  await waitFor(() => expect(s.read()).toHaveLength(2));
  await act(async () => s.read()[1].respond(snapshot(2, [layers[0], layers[1], layers[3], layers[4], ink])));
  expect(s.order().at(-1)).toBe("ink");
  expect(s.writes()).toHaveLength(1);
});

it("recovers from a rejected network request without blindly replaying the command", async () => {
  const s = setup();
  await waitFor(() => expect(s.read()).toHaveLength(1));
  await act(async () => s.read()[0].respond(snapshot(1)));
  act(() => s.command("to-front")!());
  await waitFor(() => expect(s.writes()).toHaveLength(1));
  await act(async () => s.writes()[0].fail(new TypeError("Failed to fetch")));
  expect(s.alert()).toMatch(/Não foi possível confirmar a ordem/);
  expect(s.order()).toEqual(layers.map(({ id }) => id));
  expect(s.command("to-front")).toBeUndefined();
  await waitFor(() => expect(s.read()).toHaveLength(2));
  await act(async () => s.read()[1].respond(snapshot(1)));
  expect(s.command("to-front")).toBeDefined();
  expect(s.writes()).toHaveLength(1);
});

it("accepts current equal-version reads, rejecting abandoned earlier reads with a different stack", async () => {
  const s = setup();
  await waitFor(() => expect(s.read()).toHaveLength(1));
  await act(async () => s.read()[0].respond(snapshot(1)));
  act(() => window.dispatchEvent(new Event("online")));
  await waitFor(() => expect(s.read()).toHaveLength(2));
  act(() => window.dispatchEvent(new Event("online")));
  await waitFor(() => expect(s.read()).toHaveLength(3));
  const current = [layers[4], ...layers.slice(0, 4)];
  await act(async () => s.read()[2].respond(snapshot(1, current, "fresh")));
  await act(async () => s.read()[1].respond(snapshot(1, layers, "stale")));
  expect(s.order()).toEqual(current.map(({ id }) => id));
  act(() => s.command("to-back")!());
  await waitFor(() => expect(s.writes()).toHaveLength(1));
  expect(JSON.parse(String(s.writes()[0].init.body)).expected).toBe("fresh");
});

it("offers a recovery read retry after the first canonical refresh fails without another POST", async () => {
  const s = setup();
  await waitFor(() => expect(s.read()).toHaveLength(1));
  await act(async () => s.read()[0].respond(snapshot(1)));
  act(() => s.command("to-front")!());
  await waitFor(() => expect(s.writes()).toHaveLength(1));
  await act(async () => s.writes()[0].fail(new TypeError("Failed to fetch")));
  await waitFor(() => expect(s.read()).toHaveLength(2));
  await act(async () => s.read()[1].respond(Response.json({}, { status: 503 })));
  expect(s.command("to-front")).toBeUndefined();
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  await waitFor(() => expect(s.read()).toHaveLength(3));
  await act(async () => s.read()[2].respond(snapshot(2)));
  expect(s.command("to-front")).toBeDefined();
  expect(s.writes()).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Tentar novamente" })).toBeNull();
});

it("ends the projection when an equal-version inventory change produces a different canonical token", async () => {
  const s = setup();
  await waitFor(() => expect(s.read()).toHaveLength(1));
  await act(async () => s.read()[0].respond(snapshot(1)));
  act(() => s.command("to-front")!());
  await waitFor(() => expect(s.writes()).toHaveLength(1));
  expect(s.order().at(-1)).toBe("ink");
  const remaining = layers.filter(({ id }) => id !== "caption");
  s.change(remaining, 1);
  expect(s.order()).not.toContain("caption");
  expect(s.order().at(-1)).toBe("ink");
  await waitFor(() => expect(s.read()).toHaveLength(2));
  await act(async () => s.read()[1].respond(snapshot(1, remaining, "inventory-updated")));
  expect(s.order()).toEqual(remaining.map(({ id }) => id));
  await act(async () => s.writes()[0].respond(Response.json({ message: "Order changed" }, { status: 409 })));
  expect(s.order()).toEqual(remaining.map(({ id }) => id));
  expect(s.writes()).toHaveLength(1);
});

it("never lets a lower-version reconnect read replace a newer committed order", async () => {
  const s = setup();
  await waitFor(() => expect(s.read()).toHaveLength(1));
  const newer = [layers[4], ...layers.slice(0, 4)];
  await act(async () => s.read()[0].respond(snapshot(2, newer)));
  act(() => window.dispatchEvent(new Event("online")));
  await waitFor(() => expect(s.read()).toHaveLength(2));
  await act(async () => s.read()[1].respond(snapshot(1)));
  expect(s.order()).toEqual(newer.map(({ id }) => id));
  expect(s.projected()).toEqual(s.order());
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { EditableMapArt } from "./tabletop-map-art-object";
import { TabletopLayerScope } from "./tabletop-layer-scope";
import { MapArtMarks } from "./tabletop-map-art-layer";

vi.hoisted(() => { Object.defineProperty(globalThis, "navigator", { value: { ...globalThis.navigator, userAgent: "Node.js/26" }, configurable: true }); });
vi.mock("firebase/auth", () => ({ getAuth: () => ({ currentUser: { getIdToken: async () => "fixture" } }) }));
vi.mock("@/lib/tabletop-map-art-client", () => ({ requestMapArt: vi.fn(), watchMapArt: vi.fn(async () => () => undefined) }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("offers the GM image layer menu in the normal cursor mode", async () => {
  const image = { kind: "image" as const, id: "art" };
  const inventory = [image, { kind: "participant" as const, id: "token" }];
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ order: inventory, version: 1, expected: "fixture" })));
  const { container } = render(<TabletopLayerScope tableId="board" version={1} inventory={inventory} isGm overlay={null}>
    <EditableMapArt tableId="board" view={{ originX: 0, originY: 0, cellSize: 30 }} target={{ ...image, revision: 0 }} frame={{ x: 1, y: 1, width: 3, height: 3 }} editing={false} selected={false} select={() => undefined}>
      {() => <span>Artwork</span>}
    </EditableMapArt>
  </TabletopLayerScope>);
  await waitFor(() => expect(container.querySelector('[data-map-art-image-surface]')).not.toBeNull());
  fireEvent.contextMenu(container.querySelector('[data-map-art-image-surface]')!);
  expect(await screen.findByRole("menuitem", { name: /Mestre/ })).toBeTruthy();
});

it("offers the GM stroke layer menu in the normal cursor mode", async () => {
  const stroke = { kind: "stroke" as const, id: "ink" };
  const inventory = [stroke, { kind: "participant" as const, id: "token" }];
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ order: inventory, version: 1, expected: "fixture" })));
  const { container } = render(<TabletopLayerScope tableId="board" version={1} inventory={inventory} isGm overlay={null}>
    <MapArtMarks tableId="board" view={{ originX: 0, originY: 0, cellSize: 30 }} tool={null} stopTool={() => undefined}
      snapshot={{ data: { strokes: [{ id: "ink", points: [{ x: 1, y: 1 }, { x: 4, y: 4 }] }] } }} />
  </TabletopLayerScope>);
  const hit = container.querySelector('[data-art-select-key="stroke:ink"]');
  expect(hit).not.toBeNull();
  await waitFor(() => expect(container.querySelector('[aria-label="Opções da marcação"]')).not.toBeNull());
  fireEvent.contextMenu(hit!);
  expect(await screen.findByRole("menuitem", { name: /Mestre/ })).toBeTruthy();
});

it("does not expose art layer commands to a non-GM in normal cursor mode", async () => {
  const image = { kind: "image" as const, id: "art" };
  const inventory = [image, { kind: "participant" as const, id: "token" }];
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ order: inventory, version: 1, expected: "fixture" })));
  const { container } = render(<TabletopLayerScope tableId="board" version={1} inventory={inventory} isGm={false} overlay={null}>
    <EditableMapArt tableId="board" view={{ originX: 0, originY: 0, cellSize: 30 }} target={{ ...image, revision: 0 }} frame={{ x: 1, y: 1, width: 3, height: 3 }} editing={false} selected={false} select={() => undefined}>
      {() => <span>Artwork</span>}
    </EditableMapArt>
  </TabletopLayerScope>);
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  fireEvent.contextMenu(container.querySelector('[data-map-art-image-surface]')!);
  expect(screen.queryByRole("menuitem", { name: /Mestre/ })).toBeNull();
  expect(screen.queryByRole("button", { name: /Opções da imagem/ })).toBeNull();
});

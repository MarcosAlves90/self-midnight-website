// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TabletopLayerGrid, TabletopLayerPlane, TabletopLayerScope, useTabletopLayer } from "./tabletop-layer-scope";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" }, configurable: true,
  });
});
vi.mock("firebase/auth", () => ({ getAuth: () => ({ currentUser: { getIdToken: async () => "fixture" } }) }));
const image = { kind: "image", id: "image" } as const;
const stroke = { kind: "stroke", id: "stroke" } as const;
const token = { kind: "participant", id: "token" } as const;
const known = [image, stroke, token];
const request = vi.fn<typeof fetch>();

beforeEach(() => { request.mockReset(); vi.stubGlobal("fetch", request); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function Controls() {
  const front = useTabletopLayer()?.actions(image)?.submenu?.find(({ id }) => id === "layer-to-front");
  return front && <button onClick={front.onSelect}>Bring photo to front</button>;
}
function board(version: number, isGm = true, id = "room") {
  return <TabletopLayerScope tableId={id} version={version} inventory={known} isGm={isGm} overlay={null}>
    <TabletopLayerPlane target={image} data-testid="image" />
    <TabletopLayerPlane target={stroke} data-testid="stroke" />
    <TabletopLayerPlane target={token} data-testid="token" />
    <TabletopLayerGrid style={{ backgroundSize: "32px 32px" }} />
    <Controls />
  </TabletopLayerScope>;
}
function json(order: unknown, version: number, expected?: string) {
  return Response.json({ order, version, expected });
}

it("changes shared paint ranks on GM submit, then resolves external changes from the table version", async () => {
  request.mockResolvedValueOnce(json(known, 2, "marker"));
  request.mockResolvedValueOnce(json([stroke, token, image], 3, "next"));
  request.mockResolvedValueOnce(json([token, image, stroke], 4, "latest"));
  const { rerender, container } = render(board(2));
  const action = await screen.findByRole("button", { name: "Bring photo to front" });
  expect(screen.getByTestId("image").style.zIndex).toBe("2");
  expect(container.querySelector<HTMLElement>("[data-map-grid-lines]")?.style.zIndex).toBe("3");
  fireEvent.click(action);
  await waitFor(() => expect(screen.getByTestId("image").style.zIndex).toBe("6"));
  const submitted = request.mock.calls[1][1]!;
  expect(submitted.method).toBe("POST");
  expect(JSON.parse(submitted.body as string)).toEqual({ target: image, command: "to-front", expected: "marker" });
  expect(screen.queryByRole("button", { name: "Bring photo to front" })).toBeNull();
  expect(container.querySelector<HTMLElement>("[data-map-grid-lines]")?.style.zIndex).toBe("1");
  rerender(board(4));
  await waitFor(() => expect(screen.getByTestId("stroke").style.zIndex).toBe("6"));
});

it("never offers GM commands to players and ignores references not in the viewer's mounted inventory", async () => {
  request.mockResolvedValueOnce(json([token, { kind: "marker", id: "hidden" }, image, stroke], 2, "ignore"));
  render(board(2, false));
  await waitFor(() => expect(screen.getByTestId("token").style.zIndex).toBe("2"));
  expect(screen.getByTestId("image").style.zIndex).toBe("4");
  expect(screen.getByTestId("stroke").style.zIndex).toBe("6");
  expect(screen.queryByRole("button", { name: "Bring photo to front" })).toBeNull();
});

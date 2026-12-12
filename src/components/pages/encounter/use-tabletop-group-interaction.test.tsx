// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { createEncounterDocument } from "@/services/repository/encounter-repo";
import type { CanvasGroupBoard } from "@/lib/tabletop-group-members";
import type { TabletopGroup } from "@/lib/tabletop-groups";
import { useTabletopGroupInteraction } from "./use-tabletop-group-interaction";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
vi.mock("firebase/auth", () => ({ getAuth: () => ({ currentUser: { getIdToken: async () => "fixture" } }) }));

const group: TabletopGroup = { id: "mixed", members: [
  { kind: "participant", id: "token" }, { kind: "text", id: "note" },
] };
const viewport = { current: null };
const view = { originX: 0, originY: 0, cellSize: 40 };
function board(): CanvasGroupBoard {
  const encounter = createEncounterDocument({ title: "Fixture", tabletop: true, participants: [] }, "board", "gm");
  const state = applyEncounterEvent(encounter.state, { type: "add-participant",
    participant: { id: "token", label: "Token", initiative: 1, position: { x: 5, y: 10 } } }).state;
  return { encounter: { ...encounter, version: 1, state }, images: [], strokes: [],
    texts: [{ id: "note", text: "Room", anchor: { x: 2, y: 3 }, revision: 0 }] };
}

function mount(initialProps: CanvasGroupBoard) {
  return renderHook((props) => useTabletopGroupInteraction(props, true, true, view, viewport, () => {}), { initialProps });
}
const response = (version: number, groups: TabletopGroup[]) => Response.json({ version, groups });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("keeps only the delayed art projection and clears it on ungroup before the art feed catches up", async () => {
  let version = 1, groups = [group];
  const fetch = vi.fn(async (_url: string, init: RequestInit) => {
    if (init.method === "POST") {
      version++;
      if (JSON.parse(String(init.body)).type === "ungroup") groups = [];
    }
    return response(version, groups);
  });
  vi.stubGlobal("fetch", fetch);
  const original = board();
  const { result, rerender } = mount(original);
  await waitFor(() => expect(result.current.groups).toHaveLength(1));
  act(() => result.current.select("mixed"));
  await act(async () => result.current.nudge("mixed", { columns: 2, rows: -1 }));
  expect(result.current.preview?.members.map(({kind}) => kind)).toEqual(["participant", "text"]);
  rerender({ ...original, encounter: { ...original.encounter, version: 2 } });
  expect(result.current.preview?.members.map(({kind}) => kind)).toEqual(["text"]);
  expect(result.current.artOffsets.get("text:note")?.offset).toEqual({ columns: 2, rows: -1 });
  await act(async () => result.current.remove());
  expect(result.current.groups).toHaveLength(0);
  expect(result.current.artOffsets.size).toBe(0);
  expect(result.current.preview).toBeUndefined();
  expect(fetch.mock.calls.filter(([, init]) => init.method === "POST").map(([, init]) =>
    JSON.parse(String(init.body)).type)).toEqual(["move-group", "ungroup"]);
});

it("expires an unanswered artwork projection even without another group command", async () => {
  let version = 1;
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) =>
    response(init.method === "POST" ? ++version : version, [group])));
  const { result } = mount(board());
  await waitFor(() => expect(result.current.groups).toHaveLength(1));
  vi.useFakeTimers();
  act(() => result.current.select("mixed"));
  await act(async () => result.current.nudge("mixed", { columns: 1, rows: 0 }));
  expect(result.current.artOffsets.get("text:note")).toBeDefined();
  act(() => vi.advanceTimersByTime(10_001));
  expect(result.current.artOffsets.size).toBe(0);
});

it("invalidates a cached group and refetches after art membership changes without a table revision", async () => {
  const pending: Array<(r: Response) => void> = [];
  const fetch = vi.fn(() => new Promise<Response>((resolve) => pending.push(resolve)));
  vi.stubGlobal("fetch", fetch);
  const original = board();
  const { result, rerender } = mount(original);
  await waitFor(() => expect(pending).toHaveLength(1));
  await act(async () => pending[0](response(1, [group])));
  expect(result.current.groups).toHaveLength(1);

  rerender({ ...original, texts: [] });
  expect(result.current.groups).toHaveLength(0);
  await waitFor(() => expect(pending).toHaveLength(2));

  // The same identity returns before the removal request completes.
  rerender(original);
  expect(result.current.groups).toHaveLength(0);
  await waitFor(() => expect(pending).toHaveLength(3));
  await act(async () => pending[2](response(1, [])));
  await act(async () => pending[1](response(1, [group])));
  expect(result.current.groups).toHaveLength(0);
  expect(result.current.busy).toBe(false);
});

it("keeps invalidated membership hidden after a transient read failure and revalidates on reconnect", async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(response(1, [group]))
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce(response(1, []));
  vi.stubGlobal("fetch", fetch);
  const original = board();
  const { result, rerender } = mount(original);
  await waitFor(() => expect(result.current.groups).toHaveLength(1));
  rerender({ ...original, texts: [] });
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(result.current.groups).toHaveLength(0);
  expect(result.current.busy).toBe(true);
  await act(async () => window.dispatchEvent(new Event("online")));
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(result.current.groups).toHaveLength(0);
  expect(result.current.busy).toBe(false);
});

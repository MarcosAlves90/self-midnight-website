// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createEncounterDocument } from "@/services/repository/encounter-repo";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { defaultMapArtBrush } from "@/lib/tabletop-map-art";
import { EncounterSpatialPosition } from "./encounter-spatial-position";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" }, configurable: true,
  });
});
vi.mock("firebase/auth", () => ({ getAuth: () => ({ currentUser: { getIdToken: async () => "fixture" } }) }));
vi.mock("@/lib/tabletop-map-art-client", () => ({ watchMapArt: async () => () => {}, requestMapArt: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function mountBoard(input: "desktop" | "touch" | "hybrid" = "desktop") {
  let primary = input === "touch", any = input !== "desktop";
  const listeners = new Map<string, Set<() => void>>();
  const matchMedia = vi.fn((media: string) => {
    const callbacks = listeners.get(media) ?? new Set<() => void>();
    listeners.set(media, callbacks);
    return {
      media,
      get matches() { return media === "(pointer: coarse)" ? primary : media === "(any-pointer: coarse)" ? any : false; },
      addEventListener: (_: string, fn: () => void) => { callbacks.add(fn); },
      removeEventListener: (_: string, fn: () => void) => { callbacks.delete(fn); },
    };
  });
  function changeInput(nextPrimary: boolean, nextAny: boolean) {
    act(() => {
      primary = nextPrimary;
      any = nextAny;
      for (const callbacks of listeners.values()) callbacks.forEach((fn) => fn());
    });
  }
  vi.stubGlobal("matchMedia", matchMedia);
  const encounter = createEncounterDocument({ title: "Fixture", tabletop: true, participants: [] }, "board", "gm");
  const state = applyEncounterEvent(encounter.state, { type: "add-participant",
    participant: { id: "token", label: "Test token", initiative: 1, position: { x: 0, y: 0 } },
  }).state;
  const savedGroup = { id: "saved", members: [{ kind: "participant", id: "token" }, { kind: "marker", id: "note" }] };
  let saved = false;
  let hold = false;
  let releaseGroup: (() => void) | undefined;
  const fetch = vi.fn(async (_url: string, init: RequestInit) => {
    if (init.method === "POST") {
      saved = true;
      if (hold) await new Promise<void>((release) => { releaseGroup = release; });
      return Response.json({ version: 2, createdId: "saved", groups: [savedGroup] });
    }
    return Response.json(saved ? { version: 2, groups: [savedGroup] } : { version: 1, groups: [] });
  });
  vi.stubGlobal("fetch", fetch);
  const apply = vi.fn(async () => {});
  const perspective = vi.fn();
  const select = vi.fn();
  const snapshot = { ...encounter, state: { ...state,
    tabletopAssets: { library: [], markers: [{ id: "note", kind: "note" as const, text: "Test note",
      color: "yellow" as const, position: { x: 10, y: 0 } }] },
  } };
  const mapArt = { tool: null, brush: defaultMapArtBrush, stopTool: vi.fn() };
  const tree = (doc: typeof snapshot = snapshot, user = "gm", isAdministrator = true) =>
    <EncounterSpatialPosition encounter={doc} currentUserId={user} isAdministrator={isAdministrator}
      onApplyEvent={apply} onSelectParticipant={select} onSheetPerspectiveChange={perspective} mapArt={mapArt} />;
  const view = render(tree());
  const viewport = screen.getByRole("group", { name: "Área interativa do mapa" });
  const grid = viewport.querySelector("[data-map-grid]")!;
  const token = viewport.querySelector('[data-encounter-participant-id="token"]')!;
  const note = viewport.querySelector("[data-scene-marker-surface]")!;
  const choose = () => screen.queryByRole("button", { name: "Selecionar várias" });
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  // JSDOM does not provide pointer capture or a layout hit-test.
  Object.assign(viewport, { setPointerCapture: vi.fn(), hasPointerCapture: () => true, releasePointerCapture: vi.fn() });
  const elementFromPoint = vi.fn<() => Element | null>(() => grid);
  const previous = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  Object.defineProperty(document, "elementFromPoint", { value: elementFromPoint, configurable: true, writable: true });
  const pointer = (target: Element, type: string, x = 100, id = 1, primary = true, pointerType = "touch") => fireEvent(target,
    Object.assign(new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: 100 }),
      { pointerId: id, isPrimary: primary, pointerType }));
  function picks(mobile: boolean) {
    if (mobile) fireEvent.click(choose()!);
    fireEvent.click(token, { shiftKey: !mobile });
    fireEvent.click(note, { shiftKey: !mobile });
    expect(view.container.querySelectorAll("[data-group-member-selected]")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Agrupar" })).toBeTruthy();
  }
  return { ...view, viewport, grid, token, note, choose, pointer, picks, elementFromPoint, apply, changeInput,
    select, perspective, snapshot, holdGroup: () => {hold = true;},
    groupPending: () => !!releaseGroup, releaseGroup: () => releaseGroup?.(), update: (doc = snapshot, user = "gm", admin = true) => view.rerender(tree(doc, user, admin)),
    writes: () => fetch.mock.calls.filter(([, init]) => init.method === "POST"),
    restore: () => {
      if (previous) Object.defineProperty(document, "elementFromPoint", previous);
      else Reflect.deleteProperty(document, "elementFromPoint");
    },
  };
}

it.each([false, true])("clears the mixed choice and not the selection-mode setting on background tap (mobile=%s)", async (mobile) => {
  const board = await mountBoard(mobile ? "touch" : "desktop");
  try {
    board.picks(mobile);
    board.pointer(board.grid, "pointerdown");
    board.pointer(board.viewport, "pointerup");
    expect(board.container.querySelectorAll("[data-group-member-selected]")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Agrupar" })).toBeNull();
    if (mobile) expect(board.choose()?.getAttribute("aria-pressed")).toBe("true");
    expect(board.writes()).toEqual([]);
    expect(board.apply).not.toHaveBeenCalled();
  } finally { board.restore(); }
});

it("leaves choices armed after pans, a second touch, cancellation, and a control at the release point", async () => {
  const board = await mountBoard("touch");
  try {
    board.picks(true);
    const outlines = () => board.container.querySelectorAll("[data-group-member-selected]");
    const backgroundBefore = (board.grid as HTMLElement).style.backgroundPosition;
    board.pointer(board.grid, "pointerdown", 100);
    board.pointer(board.viewport, "pointermove", 110);
    board.pointer(board.viewport, "pointermove", 100);
    board.pointer(board.viewport, "pointerup", 100);
    expect(outlines()).toHaveLength(2);

    board.pointer(board.grid, "pointerdown", 100);
    board.pointer(board.viewport, "pointermove", 140);
    board.pointer(board.viewport, "pointerup", 140);
    expect((board.grid as HTMLElement).style.backgroundPosition).not.toBe(backgroundBefore);
    expect(outlines()).toHaveLength(2);

    board.pointer(board.grid, "pointerdown", 100);
    board.pointer(board.grid, "pointerdown", 118, 2, false);
    board.pointer(board.viewport, "pointerup", 118, 2, false);
    board.pointer(board.viewport, "pointerup", 100);
    expect(outlines()).toHaveLength(2);

    board.pointer(board.grid, "pointerdown");
    board.pointer(board.viewport, "pointercancel");
    expect(outlines()).toHaveLength(2);

    board.elementFromPoint.mockReturnValue(screen.getByRole("button", { name: "Agrupar" }));
    board.pointer(board.grid, "pointerdown");
    board.pointer(board.viewport, "pointerup");
    expect(outlines()).toHaveLength(2);
    expect(board.writes()).toEqual([]);
    expect(board.apply).not.toHaveBeenCalled();
  } finally { board.restore(); }
});

it("lets Group commit exactly once and keeps a saved group when clicking empty space", async () => {
  const board = await mountBoard();
  try {
    board.picks(false);
    const groupAction = screen.getByRole("button", { name: "Agrupar" });
    board.pointer(groupAction, "pointerdown");
    board.pointer(groupAction, "pointerup");
    fireEvent.click(groupAction);
    await screen.findByRole("button", { name: "Desagrupar" });
    expect(board.writes()).toHaveLength(1);
    expect(JSON.parse(String(board.writes()[0]?.[1].body))).toMatchObject({
      type: "group", expectedVersion: 1, members: [
        { kind: "participant", id: "token" }, { kind: "marker", id: "note" },
      ],
    });

    board.pointer(board.grid, "pointerdown");
    board.pointer(board.viewport, "pointerup");
    expect(screen.queryByRole("button", { name: "Desagrupar" })).toBeNull();
    fireEvent.click(board.token);
    expect(screen.getByRole("button", { name: "Desagrupar" })).toBeTruthy();
    expect(board.writes()).toHaveLength(1);
  } finally { board.restore(); }
});

it("uses Shift and shows Group on desktop without a permanent touch toggle", async () => {
  const board = await mountBoard();
  try {
    expect(board.choose()).toBeNull();
    board.picks(false);
    expect(board.choose()).toBeNull();
    expect(screen.getByRole("button", { name: "Agrupar" })).toBeTruthy();
  } finally { board.restore(); }
});

it("gives a mouse-led hybrid a reachable touch toggle and never restores a hidden armed mode", async () => {
  const board = await mountBoard("hybrid");
  try {
    const tapBackground = (input: "touch" | "mouse") => {
      board.pointer(board.grid, "pointerdown", 100, 1, true, input);
      board.pointer(board.viewport, "pointerup", 100, 1, true, input);
    };
    expect(board.choose()).toBeNull();
    tapBackground("touch");
    expect(board.choose()?.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(board.choose()!);
    expect(board.choose()?.getAttribute("aria-pressed")).toBe("true");

    tapBackground("mouse");
    expect(board.choose()).toBeNull();
    // A browser can deliver the touch activation without a matching pointerdown.
    fireEvent(board.grid, Object.assign(new MouseEvent("click", { bubbles: true }), { pointerType: "touch" }));
    expect(board.choose()?.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(board.choose()!);
    expect(board.choose()?.getAttribute("aria-pressed")).toBe("true");
    board.changeInput(false, false);
    expect(board.choose()).toBeNull();
    board.changeInput(false, true);
    expect(board.choose()?.getAttribute("aria-pressed")).toBe("false");
    expect(board.writes()).toEqual([]);
    expect(board.apply).not.toHaveBeenCalled();
  } finally { board.restore(); }
});

it("selects nothing initially and never resurrects a token after selecting and clearing a note", async () => {
  const board = await mountBoard();
  try {
    const token = board.token.matches("button") ? board.token : board.token.querySelector("button")!;
    expect(token.getAttribute("aria-pressed")).toBe("false");
    expect(board.container.querySelector("[data-canvas-selection-toolbar]")).toBeNull();
    fireEvent.click(token);
    expect(token.getAttribute("aria-pressed")).toBe("true");
    expect(board.select).toHaveBeenLastCalledWith("token");
    board.perspective.mockClear();
    fireEvent.click(board.note);
    expect(token.getAttribute("aria-pressed")).toBe("false");
    expect(board.select).toHaveBeenLastCalledWith(null);
    board.pointer(board.grid, "pointerdown");
    board.pointer(board.viewport, "pointerup");
    expect(token.getAttribute("aria-pressed")).toBe("false");
    expect(board.container.querySelector("[data-canvas-selection-toolbar]")).toBeNull();
    expect(board.perspective).not.toHaveBeenCalled();
    expect(board.writes()).toEqual([]);
    expect(board.apply).not.toHaveBeenCalled();
  } finally { board.restore(); }
});

it("retains an explicitly selected token through normal updates and pan, but clears on Escape and viewer changes", async () => {
  const board = await mountBoard();
  try {
    const token = board.token.matches("button") ? board.token : board.token.querySelector("button")!;
    fireEvent.click(token);
    board.update({ ...board.snapshot, version: 2 });
    expect(token.getAttribute("aria-pressed")).toBe("true");
    board.pointer(board.grid, "pointerdown", 100);
    board.pointer(board.viewport, "pointermove", 120);
    board.pointer(board.viewport, "pointerup", 120);
    expect(token.getAttribute("aria-pressed")).toBe("true");
    fireEvent.keyDown(token, { key: "Escape" });
    expect(token.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(token);
    expect(token.getAttribute("aria-pressed")).toBe("true");
    board.update({ ...board.snapshot, version: 2 }, "guest", false);
    expect(token.getAttribute("aria-pressed")).toBe("false");
    expect(board.select).toHaveBeenLastCalledWith(null);
    board.update({ ...board.snapshot, version: 2 });
    expect(token.getAttribute("aria-pressed")).toBe("false");
    expect(board.apply).not.toHaveBeenCalled();
  } finally { board.restore(); }
});

it("does not auto-select an acknowledged group after its pending local choice was cleared", async () => {
  const board = await mountBoard();
  try {
    board.picks(false);
    board.holdGroup();
    fireEvent.click(screen.getByRole("button", { name: "Agrupar" }));
    await waitFor(() => expect(board.groupPending()).toBe(true));
    board.pointer(board.grid, "pointerdown");
    board.pointer(board.viewport, "pointerup");
    await act(async () => board.releaseGroup());
    expect(screen.queryByRole("button", { name: "Desagrupar" })).toBeNull();
    expect(board.container.querySelector("[data-canvas-selection-toolbar]")).toBeNull();
    expect(board.writes()).toHaveLength(1);
    expect(board.apply).not.toHaveBeenCalled();
  } finally { board.restore(); }
});

it.each([false, true])("returns focus to the map when Escape removes the focused Group action (touch=%s)", async (mobile) => {
  const board = await mountBoard(mobile ? "touch" : "desktop");
  try {
    board.picks(mobile);
    const action = screen.getByRole("button", { name: "Agrupar" });
    action.focus();
    expect(document.activeElement).toBe(action);
    fireEvent.keyDown(action, { key: "Escape" });
    expect(board.container.querySelectorAll("[data-group-member-selected]")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Agrupar" })).toBeNull();
    expect(document.activeElement).toBe(board.viewport);
    if (mobile) expect(board.choose()?.getAttribute("aria-pressed")).toBe("true");
    expect(board.writes()).toEqual([]);
    expect(board.apply).not.toHaveBeenCalled();
  } finally { board.restore(); }
});

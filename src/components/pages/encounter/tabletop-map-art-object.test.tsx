// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EditableMapArt } from "./tabletop-map-art-object";
import { TabletopArtDragContext } from "./use-tabletop-drag-preview";
import { TabletopGroupArtContext } from "./use-tabletop-group-interaction";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
const { request, publish } = vi.hoisted(() => ({ request: vi.fn(), publish: vi.fn() }));
vi.mock("@/lib/tabletop-drag-client", async (original) => ({
  ...await original<typeof import("@/lib/tabletop-drag-client")>(),
  createTabletopDragPublisher: publish,
}));
vi.mock("@/lib/tabletop-map-art-client", () => ({ requestMapArt: request }));
beforeEach(() => { request.mockReset(); publish.mockReset(); });
afterEach(cleanup);

const view = { originX: 50, originY: 20, cellSize: 30 };
const target = { kind: "image" as const, id: "art", revision: 0 };
const frame = { x: 1, y: 2, width: 3, height: 6 };
function object(revision = 0, editing = true, projection = view, kind: "image" | "stroke" = "image") {
  return <EditableMapArt tableId="board" view={projection} target={{ ...target, revision, kind }} frame={frame} editing={editing}
    selected select={() => undefined}>{({ x, y, width, height }) => <code>{[x, y, width, height].join(",")}</code>}</EditableMapArt>;
}

it("moves and proportionately resizes a selected image using the keyboard", async () => {
  request.mockResolvedValue({});
  const { rerender } = render(object());
  const keyboardTarget = screen.getByRole("button", { name: "Selecionar e mover imagem" });
  expect(keyboardTarget.classList.contains("pointer-events-none")).toBe(true);
  expect(keyboardTarget.childElementCount).toBe(0);
  keyboardTarget.focus();
  fireEvent.keyDown(keyboardTarget, { key: "ArrowLeft" });
  await waitFor(() => expect(request).toHaveBeenCalledWith("board", {
    type: "place-object", target, placement: { ...frame, x: 0.75 },
  }));
  expect(screen.getByText("0.75,2,3,6")).toBeTruthy();
  expect(document.activeElement).toBe(keyboardTarget);
  rerender(object(1));
  await waitFor(() => expect(screen.getByText("1,2,3,6")).toBeTruthy());
  fireEvent.keyDown(screen.getByRole("button", { name: "Redimensionar imagem" }), { key: "ArrowDown" });
  expect(screen.getByText("1,2,3.25,6.5")).toBeTruthy();
  expect(request).toHaveBeenLastCalledWith("board", { type: "place-object", target: { ...target, revision: 1 },
    placement: { ...frame, width: 3.25, height: 6.5 } });
});

it("uses full-cell Shift movement without losing focus or repeating a pending write", async () => {
  let settle!: () => void;
  request.mockImplementation(() => new Promise<void>((resolve) => { settle = resolve; }));
  render(object());
  const focus = screen.getByRole("button", { name: "Selecionar e mover imagem" });
  focus.focus();
  fireEvent.keyDown(focus, { key: "ArrowDown", shiftKey: true });
  expect(request).toHaveBeenCalledWith("board", { type: "place-object", target, placement: { ...frame, y: 3 } });
  expect(document.activeElement).toBe(focus);
  expect(focus.getAttribute("aria-disabled")).toBe("true");
  fireEvent.keyDown(focus, { key: "ArrowDown", shiftKey: true });
  expect(request).toHaveBeenCalledTimes(1);
  await act(async () => settle());
  expect(focus.hasAttribute("aria-disabled")).toBe(false);
  expect(document.activeElement).toBe(focus);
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

function pressPointer(element: Element, type: string, pointerId: number, x: number, y: number,
  isPrimary = true, pointerType = "mouse") {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperties(event, { pointerId: { value: pointerId }, isPrimary: { value: isPrimary }, pointerType: { value: pointerType } });
  fireEvent(element, event);
}

it("ignores unrelated pointer up, cancel and lost capture during the originating gesture", async () => {
  request.mockResolvedValue({});
  const { container } = render(object());
  const move = container.querySelector<HTMLElement>("[data-map-art-image-surface]")!;
  move.setPointerCapture = vi.fn();
  move.hasPointerCapture = vi.fn((id: number) => id === 7);
  move.releasePointerCapture = vi.fn();
  pressPointer(move, "pointerdown", 7, 10, 10);
  pressPointer(move, "pointermove", 7, 40, 10);
  expect(screen.getByText("2,2,3,6")).toBeTruthy();
  for (const kind of ["pointerup", "pointercancel", "lostpointercapture"]) pressPointer(move, kind, 11, 45, 10, false);
  expect(move.releasePointerCapture).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
  expect(screen.getByText("2,2,3,6")).toBeTruthy();
  await act(async () => { pressPointer(move, "pointerup", 7, 70, 10); });
  expect(move.releasePointerCapture).toHaveBeenCalledTimes(1);
  expect(move.releasePointerCapture).toHaveBeenCalledWith(7);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith("board", { type: "place-object", target, placement: { ...frame, x: 3 } });
});

it("does not commit a pointer from an edit mode left and re-entered, after blur, or after a camera change", () => {
  const { rerender, container } = render(object());
  const surface = () => container.querySelector<HTMLElement>("[data-map-art-image-surface]")!;
  pressPointer(surface(), "pointerdown", 7, 10, 10);
  pressPointer(surface(), "pointermove", 7, 50, 10);
  rerender(object(0, false));
  rerender(object());
  pressPointer(surface(), "pointerup", 7, 70, 10);
  pressPointer(surface(), "pointerdown", 8, 10, 10);
  pressPointer(surface(), "pointermove", 8, 50, 10);
  fireEvent(window, new Event("blur"));
  pressPointer(surface(), "pointerup", 8, 70, 10);
  pressPointer(surface(), "pointerdown", 9, 10, 10);
  pressPointer(surface(), "pointermove", 9, 50, 10);
  rerender(object(0, true, { ...view, cellSize: 60 }));
  pressPointer(surface(), "pointerup", 9, 70, 10);
  expect(request).not.toHaveBeenCalled();
  expect(screen.getByText("1,2,3,6")).toBeTruthy();
});

it("does not delete a newer object when an older version is already in the removal dialog", async () => {
  const { rerender } = render(object());
  fireEvent.keyDown(screen.getByRole("button", { name: "Selecionar e mover imagem" }), { key: "ContextMenu" });
  fireEvent.keyDown(await screen.findByRole("menuitem", { name: /Mestre/ }), { key: "ArrowRight" });
  fireEvent.click(await screen.findByRole("menuitem", { name: /Remover da mesa/ }));
  const confirm = await screen.findByRole<HTMLButtonElement>("button", { name: "Confirmar remoção" });
  expect(confirm.disabled).toBe(false);
  rerender(object(1));
  expect(screen.getByRole("status").textContent).toContain("O elemento mudou");
  expect(confirm.disabled).toBe(true);
  fireEvent.click(confirm);
  expect(request).not.toHaveBeenCalled();
});

it("claims shared board input for the first pointer and releases it only on its own cancellation", () => {
  const release = vi.fn();
  const pointerOwnership = { claim: vi.fn(() => release), hasOwner: vi.fn(() => false) };
  const { container } = render(
    <EditableMapArt tableId="board" view={view} target={target} frame={frame} editing selected select={() => undefined}
      pointerOwnership={pointerOwnership}>{({ x }) => <code>{x}</code>}</EditableMapArt>,
  );
  const grip = container.querySelector<HTMLElement>("[data-map-art-image-surface]")!;
  pressPointer(grip, "pointerdown", 9, 10, 10, false);
  expect(pointerOwnership.claim).not.toHaveBeenCalled();
  pressPointer(grip, "pointerdown", 7, 10, 10);
  expect(pointerOwnership.claim).toHaveBeenCalledWith(7);
  pressPointer(grip, "pointercancel", 9, 55, 10, false);
  expect(release).not.toHaveBeenCalled();
  pressPointer(grip, "pointercancel", 7, 55, 10);
  expect(release).toHaveBeenCalledTimes(1);
  expect(request).not.toHaveBeenCalled();
});


it.each([
  ["image", "imagem", "Opções da imagem"],
  ["stroke", "desenho", "Opções da marcação"],
] as const)("keeps resize on the visible handle, not the %s context menu", async (kind, label, menuLabel) => {
  request.mockResolvedValue({});
  render(object(0, true, view, kind));
  const options = screen.getByRole("button", { name: menuLabel });
  options.focus();
  fireEvent.click(options);
  const master = await screen.findByRole("menuitem", { name: /Mestre/ });
  expect(screen.queryByRole("menuitem", { name: /Redimensionar/ })).toBeNull();
  fireEvent.keyDown(master, { key: "ArrowRight" });
  const remove = await screen.findByRole("menuitem", { name: /Remover da mesa/ });
  expect(screen.queryByRole("menuitem", { name: /^Mover/ })).toBeNull();
  expect(screen.queryByRole("menuitem", { name: /Redimensionar/ })).toBeNull();
  fireEvent.keyDown(remove, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(options));

  const handle = screen.getByRole("button", { name: "Redimensionar " + label });
  handle.focus();
  expect(document.activeElement).toBe(handle);
  pressPointer(handle, "pointerdown", 5, 0, 0);
  pressPointer(handle, "pointermove", 5, 30, 60);
  expect(screen.getByText("1,2,4,8")).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
  await act(async () => { pressPointer(handle, "pointerup", 5, 30, 60); });
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith("board", {
    type: "place-object", target: { ...target, kind }, placement: { ...frame, width: 4, height: 8 },
  });
});

it("keeps the undocked precision, options and resize targets separate for a thin stroke", () => {
  render(<EditableMapArt tableId="board" view={{ ...view, originY: 0 }} target={{ ...target, kind: "stroke" }}
    frame={{ x: 1, y: 0, width: 3, height: 0.25 }} editing selected select={vi.fn()}>{() => null}</EditableMapArt>);
  const buttons = [
    screen.getByRole("button", { name: "Redimensionar desenho" }),
    screen.getByRole("button", { name: "Opções da marcação" }),
    screen.getByRole("button", { name: "Ajustar posição de desenho no mapa" }),
  ];
  const left = buttons.map(button => Number.parseFloat(button.style.left));
  expect(left[1] - left[0]).toBeGreaterThanOrEqual(44);
  expect(left[2] - left[1]).toBeGreaterThanOrEqual(44);
});

it("shows the same noninteractive position lock for selected art and guests", () => {
  const locked = (editing: boolean) => <EditableMapArt tableId="board" view={view} target={target} frame={frame}
    editing={editing} selected positionLocked select={() => undefined}>{() => null}</EditableMapArt>;
  const { rerender } = render(locked(true));
  const selection = screen.getByRole("button", { name: "Selecionar imagem" });
  expect(within(selection).queryByRole("img", { name: "Posição travada" })).toBeNull();
  const badge = screen.getByRole("img", { name: "Posição travada" });
  expect(badge.closest("[data-canvas-art-indicator]")).toBeTruthy();
  fireEvent.keyDown(selection, { key: "ArrowRight" });
  expect(request).not.toHaveBeenCalled();
  rerender(locked(false));
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByRole("img", { name: "Posição travada" })).toBeTruthy();
});

it.each(["image", "stroke", "text"] as const)("anchors the placed %s lock to its painted frame", (kind) => {
  const { container } = render(<EditableMapArt tableId="board" view={view} target={{ ...target, kind }} frame={frame}
    paintedFrame={() => ({ x: 5, y: 3, width: 4, height: 0.5 })}
    editing={false} selected={false} positionLocked select={() => undefined}>{() => null}</EditableMapArt>);
  const surface = container.querySelector<HTMLElement>('[data-canvas-art-indicator="'+kind+'"]');
  const badge = surface?.querySelector<HTMLElement>('[data-canvas-indicator="positionLock"]');
  expect(surface?.style.width).toBe(4 * view.cellSize + "px");
  expect(surface?.style.height).toBe(0.5 * view.cellSize + "px");
  expect(badge?.dataset.indicatorAnchor).toBe("top-right");
  expect(Number.parseFloat(badge?.style.width ?? "")).toBeCloseTo(view.cellSize * 0.5 * 0.42);
  expect(screen.getByRole("img", { name: "Posição travada" })).toBeTruthy();
});

function trackedDrop(kind: "image" | "stroke" | "text") {
  let open = () => {};
  const publisher = { gesture: "gesture", move: vi.fn(), cancel: vi.fn(), confirm: vi.fn(),
    drop: vi.fn(() => new Promise<void>((resolve) => { open = resolve; })) };
  publish.mockReturnValue(publisher);
  const scene = ({ selected = true, projection = view, revision = 0, editing = true, groupsReady = true } = {}) =>
    <TabletopGroupArtContext.Provider value={{ ready: groupsReady, offsets: new Map(), grouped: new Map() }}>
    <TabletopArtDragContext.Provider value={{ enabled: true, previews: [] }}>
      <EditableMapArt tableId="board" view={projection} target={{ ...target, kind, revision }} frame={frame}
        editing={editing} selected={selected} select={() => {}}>
        {({ x }, menu, drag) => <output data-test-art-painted="" {...(kind === "image" ? {} : drag)}
          {...menu} aria-label="Posição visual">{x}</output>}
      </EditableMapArt>
    </TabletopArtDragContext.Provider>
    </TabletopGroupArtContext.Provider>;
  const rendered = render(scene());
  const handle = rendered.container.querySelector(kind === "image" ? "[data-map-art-image-surface]" : "[data-test-art-painted]")!;
  pressPointer(handle, "pointerdown", 7, 10, 10);
  pressPointer(handle, "pointermove", 7, 40, 10);
  expect(screen.getByLabelText("Posição visual").textContent).toBe("2");
  pressPointer(handle, "pointerup", 7, 70, 10);
  expect(screen.getByLabelText("Posição visual").textContent).toBe("3");
  expect(publisher.drop).toHaveBeenCalledWith(expect.objectContaining({ x: 3, y: 2 }));
  expect(request).not.toHaveBeenCalled();
  return { rendered, scene, publisher, open: () => act(async () => { open(); }) };
}

it.each(["image", "stroke", "text"] as const)("keeps a released %s move visible and commits once after deselection and pan", async (kind) => {
  request.mockResolvedValue(new Response());
  const { rendered, scene, publisher, open } = trackedDrop(kind);
  rendered.rerender(scene({ selected: false }));
  rendered.rerender(scene({ selected: false, projection: { ...view, originX: 30 } }));
  expect(screen.getByLabelText("Posição visual").textContent).toBe("3");
  expect(publisher.cancel).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
  await open();
  expect(request).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledWith("board", {
    type: "place-object", target: { ...target, kind }, placement: { ...frame, x: 3 },
  });
  expect(screen.getByLabelText("Posição visual").textContent).toBe("3");
  expect(publisher.confirm).toHaveBeenCalledOnce();
});

it.each(["Escape", "offline", "revision", "permissions", "unknown membership"] as const)("still rejects an uncommitted release on %s", async (cancelWith) => {
  request.mockResolvedValue(new Response());
  const { rendered, scene, publisher, open } = trackedDrop("image");
  rendered.rerender(scene({ selected: false }));
  if (cancelWith === "Escape") fireEvent.keyDown(window, { key: "Escape" });
  if (cancelWith === "offline") fireEvent(window, new Event("offline"));
  if (cancelWith === "revision") rendered.rerender(scene({ selected: false, revision: 1 }));
  if (cancelWith === "permissions") rendered.rerender(scene({ selected: false, editing: false }));
  if (cancelWith === "unknown membership") rendered.rerender(scene({ selected: false, groupsReady: false }));
  expect(screen.getByLabelText("Posição visual").textContent).toBe("1");
  expect(publisher.cancel).toHaveBeenCalledOnce();
  await open();
  expect(request).not.toHaveBeenCalled();
  expect(publisher.confirm).not.toHaveBeenCalled();
});

it("rolls back on conflict instead of keeping an unconfirmed artwork position", async () => {
  request.mockRejectedValue(new Error("Este elemento mudou (409)."));
  const { open, publisher } = trackedDrop("text");
  await open();
  expect(screen.getByLabelText("Posição visual").textContent).toBe("1");
  expect(screen.getByRole("alert").textContent).toContain("409");
  expect(request).toHaveBeenCalledOnce();
  expect(publisher.cancel).toHaveBeenCalledOnce();
  expect(publisher.confirm).not.toHaveBeenCalled();
});

it("drags an unselected image directly from its surface without snapping its grab offset", async () => {
  request.mockResolvedValue(new Response());
  const select = vi.fn();
  const { container } = render(<EditableMapArt tableId="board" view={view} target={target} frame={frame} editing
    selected={false} select={select}>{({ x, y }) => <output aria-label="Posição direta">{x + "," + y}</output>}</EditableMapArt>);
  const surface = container.querySelector<HTMLElement>("[data-map-art-image-surface]")!;
  pressPointer(surface, "pointerdown", 3, 80, 95);
  pressPointer(surface, "pointermove", 3, 81, 96);
  expect(screen.getByLabelText("Posição direta").textContent).toBe("1,2");
  expect(request).not.toHaveBeenCalled();
  pressPointer(surface, "pointermove", 3, 110, 125);
  expect(screen.getByLabelText("Posição direta").textContent).toBe("2,3");
  await act(async () => { pressPointer(surface, "pointerup", 3, 110, 125); });
  expect(select).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledWith("board", { type: "place-object", target, placement: { ...frame, x: 2, y: 3 } });
});

it.each(["lock", "group", "view-only", "membership pending"] as const)("does not start an individual artwork move for %s", (reason) => {
  const group = reason === "group" ? new Map([["image:art", "fixture-group"]]) : new Map<string, string>();
  const { container } = render(<TabletopGroupArtContext.Provider value={{
    grouped: group, offsets: new Map(), ready: reason !== "membership pending",
  }}><EditableMapArt tableId="board" view={view} target={target} frame={frame} editing={reason !== "view-only"}
    positionLocked={reason === "lock"} selected select={vi.fn()}>{({ x }) =>
      <div data-test-art-paint="" aria-label="Posição direta">{x}</div>}</EditableMapArt></TabletopGroupArtContext.Provider>);
  const surface = container.querySelector("[data-map-art-image-surface]") ?? container.querySelector("[data-test-art-paint]")!;
  pressPointer(surface, "pointerdown", 3, 88, 100);
  pressPointer(surface, "pointermove", 3, 118, 120);
  pressPointer(surface, "pointerup", 3, 118, 120);
  expect(screen.getByLabelText("Posição direta").textContent).toBe("1");
  expect(request).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Selecionar e mover imagem" })).toBeNull();
});

it("a tap selects, while a second touch cancels the active artwork gesture without a write", () => {
  const select = vi.fn();
  const { container } = render(<EditableMapArt tableId="board" view={view} target={target} frame={frame} editing
    selected select={select}>{({ x }) => <output aria-label="Posição direta">{x}</output>}</EditableMapArt>);
  const surface = container.querySelector("[data-map-art-image-surface]")!;
  pressPointer(surface, "pointerdown", 1, 80, 95, true, "touch");
  pressPointer(surface, "pointerup", 1, 81, 96, true, "touch");
  expect(select).toHaveBeenCalledOnce();
  expect(request).not.toHaveBeenCalled();
  pressPointer(surface, "pointerdown", 2, 80, 95, true, "touch");
  pressPointer(surface, "pointermove", 2, 110, 95, true, "touch");
  expect(screen.getByLabelText("Posição direta").textContent).toBe("2");
  pressPointer(surface, "pointerdown", 3, 115, 110, false, "touch");
  pressPointer(surface, "pointerup", 2, 140, 95, true, "touch");
  expect(screen.getByLabelText("Posição direta").textContent).toBe("1");
  expect(request).not.toHaveBeenCalled();
});

it("does not write a direct drop that ends over another control", () => {
  const { container } = render(<div data-map-viewport="">
    <EditableMapArt tableId="board" view={view} target={target} frame={frame} editing selected select={vi.fn()}>
      {({ x }) => <output aria-label="Posição direta">{x}</output>}
    </EditableMapArt>
    <button data-map-control="true">Controle de outra ação</button>
  </div>);
  const old = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  Object.defineProperty(document, "elementFromPoint", { configurable: true,
    value: () => screen.getByRole("button", { name: "Controle de outra ação" }) });
  try {
    const surface = container.querySelector("[data-map-art-image-surface]")!;
    pressPointer(surface, "pointerdown", 4, 80, 95);
    pressPointer(surface, "pointermove", 4, 110, 95);
    expect(screen.getByLabelText("Posição direta").textContent).toBe("2");
    pressPointer(surface, "pointerup", 4, 140, 95);
    expect(request).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Posição direta").textContent).toBe("1");
  } finally {
    if (old) Object.defineProperty(document, "elementFromPoint", old);
    else Reflect.deleteProperty(document, "elementFromPoint");
  }
});

it("releases the art pointer when membership becomes unknown mid-drag and permits the next gesture", async () => {
  request.mockResolvedValue(new Response());
  let owned = false;
  const release = vi.fn(() => { owned = false; });
  const ownership = { claim: vi.fn(() => {
    if (owned) return null;
    owned = true;
    return release;
  }), hasOwner: () => owned };
  const board = (ready: boolean) => <TabletopGroupArtContext.Provider value={{ ready, offsets: new Map(), grouped: new Map() }}>
    <EditableMapArt tableId="board" view={view} target={target} frame={frame} editing selected
      pointerOwnership={ownership} select={() => {}}>{({ x }) => <output aria-label="Posição direta">{x}</output>}</EditableMapArt>
  </TabletopGroupArtContext.Provider>;
  const mounted = render(board(true));
  const surface = mounted.container.querySelector<HTMLElement>("[data-map-art-image-surface]")!;
  let captured: number | undefined;
  surface.setPointerCapture = vi.fn((pointerId) => { captured = pointerId; });
  surface.hasPointerCapture = vi.fn((pointerId) => captured === pointerId);
  surface.releasePointerCapture = vi.fn(() => { captured = undefined; });
  pressPointer(surface, "pointerdown", 31, 90, 100);
  pressPointer(surface, "pointermove", 31, 120, 100);
  expect(screen.getByLabelText("Posição direta").textContent).toBe("2");
  mounted.rerender(board(false));
  pressPointer(surface, "pointerup", 31, 120, 100);
  pressPointer(surface, "lostpointercapture", 31, 120, 100);
  expect(release).toHaveBeenCalledOnce();
  expect(surface.releasePointerCapture).toHaveBeenCalledWith(31);
  expect(ownership.hasOwner()).toBe(false);
  expect(screen.getByLabelText("Posição direta").textContent).toBe("1");
  expect(request).not.toHaveBeenCalled();

  mounted.rerender(board(true));
  pressPointer(surface, "pointerdown", 32, 90, 100);
  pressPointer(surface, "pointermove", 32, 120, 100);
  await act(async () => { pressPointer(surface, "pointerup", 32, 120, 100); });
  expect(request).toHaveBeenCalledOnce();
  expect(ownership.hasOwner()).toBe(false);
});

it("does not cancel an active resize when only group membership readiness changes", async () => {
  request.mockResolvedValue(new Response());
  const board = (ready: boolean) => <TabletopGroupArtContext.Provider value={{ ready, offsets: new Map(), grouped: new Map() }}>
    {object()}
  </TabletopGroupArtContext.Provider>;
  const mounted = render(board(true));
  const handle = screen.getByRole("button", { name: "Redimensionar imagem" });
  pressPointer(handle, "pointerdown", 14, 0, 0);
  pressPointer(handle, "pointermove", 14, 30, 60);
  mounted.rerender(board(false));
  expect(screen.getByText("1,2,4,8")).toBeTruthy();
  await act(async () => { pressPointer(handle, "pointerup", 14, 30, 60); });
  expect(request).toHaveBeenCalledOnce();
});

it("uses a dedicated position control outside the artwork menu and restores its focus", async () => {
  request.mockResolvedValue(new Response());
  render(object());
  const trigger = screen.getByRole("button", { name: "Ajustar posição de imagem no mapa" });
  trigger.focus();
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("button", { name: "Baixo" }));
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar movimento" }));
  await waitFor(() => expect(request).toHaveBeenCalledOnce());
  expect(request).toHaveBeenCalledWith("board", { type: "place-object", target, placement: { x: frame.x, width: frame.width, y: 3 } });
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

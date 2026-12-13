// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Wrench } from "lucide-react";
import { afterEach, expect, it, vi } from "vitest";
import { canvasMountedEntries, canvasObjectActions, compactCanvasObjectActions, CanvasObjectMenu, CanvasObjectMenuScope, CanvasSelectedActionButton, CanvasSelectionToolbar, CanvasPositionDockContext, useCanvasObjectMenu, createCanvasMenuOwner, isCanvasObjectDropSurface, CanvasObjectMoveDialog } from "./tabletop-canvas-object";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
afterEach(cleanup);

it("keeps position lock and removal but does not offer generic Move in the context menu", () => {
  const obsoleteAdapter = { move: vi.fn(), remove: vi.fn(), positionLock: { locked: false, toggle: vi.fn() } };
  expect(canvasObjectActions([], obsoleteAdapter)[0].submenu?.map(({ id }) => id)).toEqual([
    "toggle-position-lock", "remove-piece",
  ]);
  expect(canvasObjectActions([])).toEqual([]);
  expect(canvasObjectActions([{ id: "gm-tools", label: "Mestre", icon: Wrench, submenu: [] }])).toEqual([]);
});

it("confirms the proposed offset once and refuses a stale target or cancelled move", async () => {
  const commit = vi.fn().mockResolvedValue(undefined);
  const close = vi.fn();
  const move = { position: { x: 5, y: 15 }, version: 3, step: 5, commit };
  const { rerender } = render(<CanvasObjectMoveDialog name="Bilhete" move={move} currentVersion={3} close={close} />);
  fireEvent.click(screen.getByRole("button", { name: "Direita" }));
  expect(commit).not.toHaveBeenCalled();
  const confirm = screen.getByRole<HTMLButtonElement>("button", { name: "Confirmar movimento" });
  rerender(<CanvasObjectMoveDialog name="Bilhete" move={move} currentVersion={4} close={close} />);
  expect(confirm.disabled).toBe(true);
  fireEvent.click(confirm);
  expect(commit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(close).toHaveBeenCalledTimes(1);
  rerender(<CanvasObjectMoveDialog name="Bilhete" move={move} currentVersion={3} close={close} />);
  fireEvent.click(confirm);
  await waitFor(() => expect(close).toHaveBeenCalledTimes(2));
  expect(commit).toHaveBeenCalledTimes(1);
  expect(commit).toHaveBeenCalledWith({ x: 10, y: 15 }, 3);
});

it("indexes overlapping canvas entries by kind and ID without exposing hidden tokens", () => {
  const board = document.createElement("div");
  board.innerHTML = `
    <button data-encounter-participant-id="same" aria-label="Ver Escudo no mapa"></button>
    <button data-encounter-participant-id="hidden" style="visibility:hidden" aria-label="Ficha escondida"></button>
    <button data-remote-vehicle-id="same" aria-label="Veículo remoto"></button>
    <div data-map-art-object="image" data-map-art-id="same" aria-label="Imagem no mapa"></div>
    <div data-map-art-object="image" data-map-art-id="neighbor" aria-label="Imagem no mapa"></div>
    <div data-scene-marker-id="note"><button aria-label="Bilhete no mapa"></button></div>
    <div data-map-art-hit-area aria-label="Ponteiro temporário"></div>
  `;
  board.setAttribute("aria-hidden", "true"); // Radix hides the board while the picker modal is open.
  document.body.append(board);
  expect(canvasMountedEntries(board).map(({ kind, id }) => ({ kind, id }))).toEqual([
    { kind: "participant", id: "same" }, { kind: "remote-vehicle", id: "same" }, { kind: "image", id: "same" },
    { kind: "image", id: "neighbor" }, { kind: "marker", id: "note" },
  ]);
  board.remove();
});


it("keeps only the latest context owner even if the old Radix surface reports a late close", () => {
  const owner = createCanvasMenuOwner();
  const listener = vi.fn();
  const unsubscribe = owner.subscribe(listener);
  owner.open("token");
  owner.open("image");
  owner.close("token");
  expect(owner.get()).toBe("image");
  expect(listener).toHaveBeenCalledTimes(2);
  owner.close("image");
  expect(owner.get()).toBeUndefined();
  unsubscribe();
  owner.open("marker");
  expect(listener).toHaveBeenCalledTimes(3);
});

it("switches from a native token context to art and back without leaving a second root open", async () => {
  function ImageContext() {
    const menu = useCanvasObjectMenu();
    return <>
      <button type="button" onContextMenu={(event) => { event.preventDefault(); menu.onOpenChange(true); }}>Imagem</button>
      {menu.open && <button type="button" onKeyDown={(event) => { if (event.key === "Escape") menu.onOpenChange(false); }}>Opções da imagem</button>}
    </>;
  }
  render(<CanvasObjectMenuScope tableId="test">
    <CanvasObjectMenu title="Menu da ficha" actions={canvasObjectActions([], { remove: vi.fn() })}>
      <button type="button">Ficha</button>
    </CanvasObjectMenu>
    <ImageContext />
  </CanvasObjectMenuScope>);
  const token = screen.getByRole("button", { name: "Ficha" });
  const image = screen.getByRole("button", { name: "Imagem" });
  fireEvent.contextMenu(token);
  expect(await screen.findByRole("menu")).toBeTruthy();
  fireEvent.contextMenu(image);
  expect(screen.getByRole("button", { name: "Opções da imagem" })).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  fireEvent.contextMenu(token);
  expect(await screen.findByRole("menu")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Opções da imagem" })).toBeNull();
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
  fireEvent.contextMenu(image);
  expect(screen.getByRole("button", { name: "Opções da imagem" })).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
});


it("accepts actual grid and piece surfaces but rejects in-viewport controls and nested piece menu triggers", () => {
  const viewport = document.createElement("div");
  viewport.innerHTML = `
    <button data-map-control="true"><span id="camera-icon"></span></button>
    <div data-map-art-image-surface><span id="art-body"></span></div>
    <div data-map-grid="true">
      <div id="ground"></div>
      <button data-encounter-token="true"><span id="token-body"></span></button>
      <div data-map-control="true" data-scene-marker-id="note">
        <button data-scene-marker-surface><span id="marker-body"></span></button>
        <button id="marker-menu"></button>
      </div>
      <div data-map-control="true"><button id="resize"></button></div>
    </div>
  `;
  for (const name of ["ground", "token-body", "marker-body", "art-body"])
    expect(isCanvasObjectDropSurface(viewport, viewport.querySelector("#" + name))).toBe(true);
  for (const name of ["camera-icon", "marker-menu", "resize", "missing"])
    expect(isCanvasObjectDropSurface(viewport, viewport.querySelector("#" + name))).toBe(false);
  expect(isCanvasObjectDropSurface(viewport, document.createElement("div"))).toBe(false);
});

it("lists an explicitly supplied lock action in the GM menu without adding movement", () => {
  const toggle = vi.fn();
  const actions = canvasObjectActions([], { positionLock: { locked: true, toggle } });
  expect(actions[0]).toMatchObject({ label: "Mestre", submenu: [{ label: "Destravar posição", badge: "Só GM" }] });
  actions[0].submenu?.[0].onSelect?.();
  expect(toggle).toHaveBeenCalledOnce();
  expect(canvasObjectActions([], { positionLock: { locked: false, toggle } })[0].submenu?.[0].label).toBe("Travar posição");
});

it("keeps the lock reachable without a cascading GM submenu on a narrow canvas", () => {
  const toggle = vi.fn();
  const actions = canvasObjectActions([], { positionLock: { locked: false, toggle } });
  const compact = compactCanvasObjectActions(actions);
  expect(compact.map(({ id }) => id)).toEqual(["toggle-position-lock"]);
  expect(compact[0].separatorBefore).toBe(true);
  expect(compact[0].badge).toBe(actions[0].badge);
  expect(actions[0].submenu).toHaveLength(1);
  compact[0].onSelect?.();
  expect(toggle).toHaveBeenCalledOnce();
  expect(compactCanvasObjectActions([])).toEqual([]);
});

it("uses one accessible action list and restores the exact keyboard or HUD opener", async () => {
  const select = vi.fn();
  render(<CanvasObjectMenuScope tableId="board" showObjectActionButtons={false}>
    <CanvasObjectMenu title="Anotação" actions={[{ id: "read", label: "Ler", icon: Wrench, onSelect: select }]}>
      <div>
        <button type="button">Anotação no mapa</button>
        <CanvasSelectedActionButton label="Ações da anotação" />
      </div>
    </CanvasObjectMenu>
  </CanvasObjectMenuScope>);
  const surface = screen.getByRole("button", { name: "Anotação no mapa" });
  const hud = screen.getByRole("button", { name: "Ações da anotação" });
  for (const key of ["pointer", "ContextMenu", "F10", "button"]) {
    const opener = key === "button" ? hud : surface;
    opener.focus();
    if (key === "button") fireEvent.click(opener);
    else if (key === "pointer") fireEvent.contextMenu(opener, { button: 2, clientX: 0, clientY: 0 });
    else fireEvent.keyDown(opener, { key, shiftKey: key === "F10" });
    const menu = await screen.findByRole("menu", { name: "Anotação" });
    expect(hud.getAttribute("aria-controls")).toBe(menu.id);
    expect(menu.getAttribute("data-canvas-menu-origin")).toBe(key === "pointer" ? "context" : key === "button" ? "button" : "keyboard");
    expect(screen.getAllByRole("menuitem").map((el) => el.textContent)).toEqual(["Ler"]);
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(opener));
  }
  expect(select).not.toHaveBeenCalled();
});

it("keeps one dock row, orders the available actions, and removes it when no actions remain", () => {
  const dock = document.createElement("div");
  document.body.append(dock);
  const move = { position: { x: 0, y: 0 }, step: 1, version: 2, commit: vi.fn() };
  const scene = (name: string, canMove: boolean, canRead: boolean, toolOwnsCanvas = false) =>
    <CanvasPositionDockContext.Provider value={dock}>
      <CanvasObjectMenuScope tableId="board" disabled={toolOwnsCanvas}>
        <CanvasSelectionToolbar name={name} move={canMove ? move : undefined}>
          {canRead && <button type="button">Ler peça</button>}
        </CanvasSelectionToolbar>
      </CanvasObjectMenuScope>
    </CanvasPositionDockContext.Provider>;
  const { rerender, unmount } = render(scene("Título integral da peça", true, true));
  expect(dock.children).toHaveLength(1);
  expect(screen.getByRole("group", { name: "Peça selecionada: Título integral da peça" })).toBe(dock.firstChild);
  expect([...dock.querySelectorAll("button")].map((button) => button.getAttribute("aria-label") ?? button.textContent))
    .toEqual(["Ajustar posição de Título integral da peça", "Ler peça"]);
  rerender(scene("Peça de outro jogador", false, true));
  expect(dock.children).toHaveLength(1);
  expect(screen.queryByRole("button", { name: /Ajustar posição/ })).toBeNull();
  expect(dock.textContent).not.toContain("Título integral");
  rerender(scene("Peça de outro jogador", false, true, true));
  expect(dock.children).toHaveLength(0);
  rerender(scene("Peça de outro jogador", false, true));
  expect(dock.children).toHaveLength(1);
  rerender(scene("Sem ações", false, false));
  expect(dock.children).toHaveLength(0);
  unmount();
  dock.remove();
});

it("does not turn nested text inputs, position controls or an inactive board into context triggers", () => {
  const prepare = vi.fn(() => true);
  const content = (disabled: boolean) => <CanvasObjectMenuScope tableId="board" disabled={disabled}>
    <CanvasObjectMenu title="Imagem" actions={[{ id: "test", label: "Opção", icon: Wrench, onSelect: vi.fn() }]} prepare={prepare}>
      <div>
        <input aria-label="Rascunho" />
        <button type="button" data-canvas-position-trigger="">Posição</button>
        <button type="button">Imagem</button>
      </div>
    </CanvasObjectMenu>
  </CanvasObjectMenuScope>;
  const { rerender } = render(content(false));
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "ContextMenu" });
  fireEvent.contextMenu(screen.getByRole("button", { name: "Posição" }));
  rerender(content(true));
  fireEvent.contextMenu(screen.getByRole("button", { name: "Imagem" }));
  expect(prepare).not.toHaveBeenCalled();
  expect(screen.queryByRole("menu")).toBeNull();
});

it("hides an action button created by an opted-in caller while the canvas scope is unavailable", async () => {
  const action = { id: "read", label: "Ler", icon: Wrench, onSelect: vi.fn() };
  const scene = (disabled: boolean) => <CanvasObjectMenuScope tableId="board" disabled={disabled}>
    <CanvasObjectMenu title="Veículo" actions={[action]}>
      <div><button type="button">Veículo</button>
        <CanvasSelectedActionButton embedded label="Mais ações do veículo" />
      </div>
    </CanvasObjectMenu>
  </CanvasObjectMenuScope>;
  const { rerender } = render(scene(false));
  fireEvent.click(screen.getByRole("button", { name: "Mais ações do veículo" }));
  expect(await screen.findByRole("menu")).toBeTruthy();
  rerender(scene(true));
  expect(screen.queryByRole("button", { name: "Mais ações do veículo" })).toBeNull();
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  rerender(scene(false));
  expect(screen.getByRole("button", { name: "Mais ações do veículo" })).toBeTruthy();
  expect(screen.queryByRole("menu")).toBeNull();
});

it("does not revive an open menu if all actions were revoked and then restored", async () => {
  const action = { id: "read", label: "Ler", icon: Wrench, onSelect: vi.fn() };
  const content = (allowed: boolean) => <CanvasObjectMenuScope tableId="board">
    <CanvasObjectMenu title="Anotação" actions={allowed ? [action] : []}><button type="button">Objeto</button></CanvasObjectMenu>
  </CanvasObjectMenuScope>;
  const { rerender } = render(content(true));
  fireEvent.contextMenu(screen.getByRole("button", { name: "Objeto" }));
  expect(await screen.findByRole("menu", { name: "Anotação" })).toBeTruthy();
  rerender(content(false));
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  rerender(content(true));
  expect(screen.queryByRole("menu")).toBeNull();
});

it("does not take focus from the next control after dismissing a context menu", async () => {
  const dismissed = vi.fn();
  render(<>
    <CanvasObjectMenu title="Objeto" onCloseAutoFocus={dismissed} actions={[{ id: "read", label: "Ler", icon: Wrench, onSelect: vi.fn() }]}>
      <button type="button">Objeto no mapa</button>
    </CanvasObjectMenu>
    <button type="button">Próximo controle</button>
  </>);
  const next = screen.getByRole("button", { name: "Próximo controle" });
  fireEvent.contextMenu(screen.getByRole("button", { name: "Objeto no mapa" }));
  fireEvent.keyDown(await screen.findByRole("menu"), { key: "Escape" });
  next.focus();
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  await waitFor(() => expect(dismissed).toHaveBeenCalledOnce());
  expect(document.activeElement).toBe(next);
});

it("returns focus to a placed button when a nested SVG path opened the context menu", async () => {
  const { container } = render(
    <CanvasObjectMenu title="Grupo" actions={[{ id: "read", label: "Ler", icon: Wrench, onSelect: vi.fn() }]}>
      <div><button type="button">Grupo no mapa<svg aria-hidden="true"><path d="M0,0 L1,1" /></svg></button></div>
    </CanvasObjectMenu>
  );
  fireEvent.contextMenu(container.querySelector("path")!);
  fireEvent.keyDown(await screen.findByRole("menu", { name: "Grupo" }), { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Grupo no mapa" })));
});

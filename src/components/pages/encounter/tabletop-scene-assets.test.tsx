// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { TabletopSceneNoteEditor, type SceneNoteDraft } from "./tabletop-scene-note-editor";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SceneAssetTray, SceneMarkerControl } from "./tabletop-scene-assets";
import { CanvasObjectMenuScope, CanvasPositionDockContext } from "./tabletop-canvas-object";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Scene assets test" }, configurable: true,
  });
});
afterEach(cleanup);

describe("scene assets UI", () => {
  it("uses clear library creation and can select the saved object without opening the account picker", async () => {
    const create = vi.fn().mockResolvedValue(undefined);
    const pick = vi.fn();
    const props = { actions: { pick, drag: vi.fn() }, create, piecePositioned: () => false };
    const view = render(<SceneAssetTray category="objects" {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Criar objeto" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Nome" }), { target: { value: "Coluna" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Material" }), { target: { value: "stone" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar na mesa" }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ kind: "object", label: "Coluna", material: "stone" }));
    await waitFor(() => expect(dialog.isConnected).toBe(false));
    view.rerender(<SceneAssetTray category="objects" {...props} assets={{
      library: [{ id: "column", kind: "object", label: "Coluna", material: "stone" }], markers: [],
    }} />);
    fireEvent.click(screen.getByRole("button", { name: "Coluna" }));
    expect(pick).toHaveBeenCalledWith({ id: "asset:object:column", label: "Coluna" });
  });

  it("only offers the saved object for placement again after it leaves the map", () => {
    const pick = vi.fn();
    const props = {
      category: "objects" as const,
      assets: { library: [{ id: "column", kind: "object", label: "Coluna", material: "stone" } as const], markers: [] },
      actions: { pick, drag: vi.fn() },
      create: vi.fn(),
    };
    const { rerender } = render(<SceneAssetTray {...props} piecePositioned={() => true} />);
    const placed = screen.getByRole("button", { name: /Coluna/ }) as HTMLButtonElement;
    expect(placed.disabled).toBe(true);
    expect(placed.draggable).toBe(false);
    rerender(<SceneAssetTray {...props} piecePositioned={() => false} />);
    const parked = screen.getByRole("button", { name: "Coluna" }) as HTMLButtonElement;
    expect(parked.disabled).toBe(false);
    expect(parked.draggable).toBe(true);
    fireEvent.click(parked);
    expect(pick).toHaveBeenCalledTimes(1);
    expect(pick).toHaveBeenCalledWith({ id: "asset:object:column", label: "Coluna" });
  });

  it("keeps a zoomed note's position lock outside the clipped text surface", () => {
    const { container } = render(<SceneMarkerControl marker={{ id: "locked", kind: "note", color: "green",
      position: { x: 0, y: 0 }, text: "Nota sintética", positionLocked: true }}
      version={1} noteFrame={{ size: 18, fontSize: 10 }} />);
    const note = screen.getByRole("button", { name: "Anotação: Nota sintética, posição travada" });
    const cue = container.querySelector<HTMLElement>('[data-canvas-indicator="positionLock"]');
    expect(note.contains(cue)).toBe(false);
    expect(note.parentElement?.contains(cue)).toBe(true);
    expect(cue?.dataset.indicatorAnchor).toBe("top-right");
    expect(cue?.dataset.indicatorForm).toBe("compact");
    expect(Number.parseFloat(cue?.style.width ?? "")).toBeCloseTo(18 * 0.42);
  });

  const note = { id: "note", kind: "note", color: "green", position: { x: 10, y: 5 }, text: "" } as const;
  const noteView = { originX: 10, originY: 20, cellSize: 25, viewport: { width: 320, height: 600 } };
  function NoteHarness({ version, commit }: { version: number; commit: ReturnType<typeof vi.fn> }) {
    const [draft, setDraft] = useState<SceneNoteDraft>();
    return <>
      <SceneMarkerControl marker={note} version={version} noteFrame={{ size: 75, fontSize: 14 }}
        onEdit={() => setDraft({ tableId: "mesa", authorId: "gm", expectedVersion: version,
          position: note.position, color: note.color, original: note,
          restoreFocus: () => screen.getByRole("button", { name: "Anotação vazia" }).focus() })} />
      {draft && <TabletopSceneNoteEditor draft={draft} view={noteView} anchor={{ x: 2, y: 1 }}
        stale={version !== draft.expectedVersion} close={() => setDraft(undefined)} commit={commit} />}
    </>;
  }
  async function openNote() {
    fireEvent.contextMenu(screen.getByRole("button", { name: "Anotação vazia" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Editar anotação" }));
    return screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Texto da anotação" });
  }

  it("edits an empty legacy square inline and keeps the draft after a rejected write", async () => {
    const commit = vi.fn().mockRejectedValueOnce(new Error("Sem conexão.")).mockResolvedValueOnce(undefined);
    render(<NoteHarness version={8} commit={commit} />);
    const field = await openNote();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: "Entrada" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect((await screen.findByRole("alert")).textContent).toBe("Sem conexão.");
    expect(field.value).toBe("Entrada");
    fireEvent.keyDown(field, { key: "Enter" });
    await waitFor(() => expect(!field.isConnected).toBe(true));
    expect(commit).toHaveBeenLastCalledWith({ type: "edit-scene-note", markerId: "note", expectedVersion: 8,
      text: "Entrada", color: "green", style: { size: 3, fontSize: 16 } });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Anotação vazia" }));
  });

  it("keeps the draft readable on revision conflict and does not submit from a stale editor", async () => {
    const commit = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(<NoteHarness version={8} commit={commit} />);
    const field = await openNote();
    fireEvent.change(field, { target: { value: "Meu rascunho" } });
    rerender(<NoteHarness version={9} commit={commit} />);
    expect((screen.getByRole("button", { name: "Salvar anotação" }) as HTMLButtonElement).disabled).toBe(true);
    expect(field.value).toBe("Meu rascunho");
    fireEvent.keyDown(field, { key: "Enter" });
    expect(commit).not.toHaveBeenCalled();
  });

  it("creates one styled square, with independent font and size, only after text confirmation", async () => {
    const commit = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn();
    const draft = { tableId: "mesa", authorId: "gm", expectedVersion: 8, position: note.position,
      color: "pink", restoreFocus: vi.fn() } as const;
    const editor = () => <TabletopSceneNoteEditor draft={draft} view={{ ...noteView, cellSize: 64 }} anchor={{ x: 2, y: 1 }}
      close={close} stale={false} commit={commit} />;
    const { unmount } = render(editor());
    const field = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Texto da anotação" });
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(close).toHaveBeenCalledOnce();
    expect(commit).not.toHaveBeenCalled();
    unmount();
    render(editor());
    const details = screen.getByText("Estilo da anotação").closest("details")!;
    details.open = true;
    const original = field().style.width;
    fireEvent.change(screen.getByLabelText("Tamanho da anotação"), { target: { value: "4" } });
    const larger = field().style.width;
    expect(parseFloat(larger)).toBeGreaterThan(parseFloat(original));
    fireEvent.change(screen.getByLabelText("Tamanho da fonte"), { target: { value: "24" } });
    expect(field().style.width).toBe(larger);
    expect(field().style.fontSize).toBe("24px");
    fireEvent.click(screen.getByRole("radio", { name: "Azul" }));
    fireEvent.change(field(), { target: { value: "  Entrada do leste  " } });
    expect(commit).not.toHaveBeenCalled();
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(commit).toHaveBeenCalledOnce();
    expect(commit).toHaveBeenCalledWith({ type: "place-scene-note", expectedVersion: 8, position: note.position,
      color: "blue", style: { size: 4, fontSize: 24 }, text: "Entrada do leste" });
  });

  it("shows the full note to a player but allows neither saving nor removing it", async () => {
    const longText = "O grupo pode entrar por aqui.\n" + "Conteúdo integral <literal>. ".repeat(11);
    render(<SceneMarkerControl version={3} marker={{ id: "note", kind: "note", color: "yellow",
      position: { x: 0, y: 0 }, text: longText }} />);
    fireEvent.click(screen.getByRole("button", { name: /O grupo pode entrar/ }));
    expect(screen.getByRole("dialog").textContent).toContain(longText);
    expect(screen.getByRole("dialog").querySelector("literal")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /remover/i })).toBeNull();
  });
  it("uses a separate position control, restores its focus, and keeps a locked marker fixed", async () => {
    const move = vi.fn().mockResolvedValue(undefined);
    const marker = { id: "focus-note", kind: "note", color: "yellow", position: { x: 5, y: 5 }, text: "Bilhete de foco" } as const;
    const view = render(<div data-map-viewport="true" tabIndex={0}><SceneMarkerControl version={3} move={move} selected
      marker={marker} /></div>);
    fireEvent.contextMenu(screen.getByRole("button", { name: "Anotação: Bilhete de foco" }));
    expect(await screen.findByRole("menuitem", { name: "Ler anotação" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: /^Mover$/ })).toBeNull();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    const control = screen.getByRole("button", { name: "Ajustar posição de Anotação: Bilhete de foco" });
    control.focus();
    fireEvent.click(control);
    fireEvent.click(screen.getByRole("button", { name: "Direita" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(document.activeElement).toBe(control));
    expect(move).not.toHaveBeenCalled();

    fireEvent.click(control);
    fireEvent.click(screen.getByRole("button", { name: "Direita" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar movimento" }));
    await waitFor(() => expect(move).toHaveBeenCalledWith({ x: 10, y: 5 }, 3));
    view.rerender(<SceneMarkerControl version={4} move={move} selected marker={{ ...marker, positionLocked: true }} />);
    expect(screen.queryByRole("button", { name: /Ajustar posição/ })).toBeNull();
  });
});

it("selects a read-only note without opening a dialog and exposes the same read action in the HUD", async () => {
  const note = { id: "reader-note", kind: "note", color: "yellow", text: "Texto", position: { x: 0, y: 0 } } as const;
  function Player({ extras = false }: { extras?: boolean }) {
    const [selected, select] = useState(false);
    const [dock, setDock] = useState<HTMLDivElement | null>(null);
    return <CanvasObjectMenuScope tableId="reader" showObjectActionButtons={extras}>
      <CanvasPositionDockContext.Provider value={dock}>
        <div ref={setDock} />
        <SceneMarkerControl marker={note} version={5} readOnly selected={selected} select={() => select(true)} />
      </CanvasPositionDockContext.Provider>
    </CanvasObjectMenuScope>;
  }
  const { rerender } = render(<Player />);
  const surface = screen.getByRole("button", { name: "Anotação: Texto" });
  expect(screen.queryByRole("button", { name: /Abrir ações/ })).toBeNull();
  fireEvent.click(surface);
  expect(surface.getAttribute("aria-pressed")).toBe("true");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("button", { name: /Mais ações/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Abrir ações: Anotação: Texto" }));
  expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual(["Ler anotação"]);
  fireEvent.click(screen.getByRole("menuitem", { name: "Ler anotação" }));
  expect(await screen.findByRole("dialog", { name: "Anotação" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /remover|editar/i })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^Fechar$/ }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  rerender(<Player extras />);
  fireEvent.click(screen.getByRole("button", { name: "Mais ações: Anotação: Texto" }));
  expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual(["Ler anotação"]);
});

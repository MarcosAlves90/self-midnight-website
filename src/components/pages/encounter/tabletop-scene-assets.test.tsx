// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SceneAssetTray, SceneMarkerControl } from "./tabletop-scene-assets";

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

  it("keeps the note text in the dialog when a save fails, then lets the GM retry", async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error("Sem conexão.")).mockResolvedValueOnce(undefined);
    const marker = { id: "note", kind: "note", color: "green", position: { x: 10, y: 5 }, text: "" } as const;
    render(<SceneMarkerControl marker={marker} version={8} save={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Anotação vazia" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Texto" }), { target: { value: "Entrada" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar anotação" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Sem conexão.");
    expect((screen.getByRole("textbox", { name: "Texto" }) as HTMLTextAreaElement).value).toBe("Entrada");
    fireEvent.click(screen.getByRole("button", { name: "Salvar anotação" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(save).toHaveBeenLastCalledWith("Entrada", 8);
  });

  it("requires the GM to review a newer note rather than overwriting it", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const marker = { id: "note", kind: "note", color: "green", position: { x: 10, y: 5 }, text: "Original" } as const;
    const { rerender } = render(<SceneMarkerControl marker={marker} version={8} save={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Anotação: Original" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Texto" }), { target: { value: "Meu rascunho" } });
    rerender(<SceneMarkerControl marker={{ ...marker, text: "Outra versão" }} version={9} save={save} />);
    expect((screen.getByRole("button", { name: "Salvar anotação" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("textbox", { name: "Texto" }) as HTMLTextAreaElement).value).toBe("Meu rascunho");
    fireEvent.click(screen.getByRole("button", { name: "Carregar versão atual" }));
    expect((screen.getByRole("textbox", { name: "Texto" }) as HTMLTextAreaElement).value).toBe("Outra versão");
    fireEvent.change(screen.getByRole("textbox", { name: "Texto" }), { target: { value: "Revisada" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar anotação" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith("Revisada", 9));
  });

  it("shows the full note to a player but allows neither saving nor removing it", async () => {
    render(<SceneMarkerControl version={3} marker={{ id: "note", kind: "note", color: "yellow",
      position: { x: 0, y: 0 }, text: "O grupo pode entrar por aqui." }} />);
    fireEvent.click(screen.getByRole("button", { name: /O grupo pode entrar/ }));
    expect(screen.getByRole("dialog").textContent).toContain("O grupo pode entrar por aqui.");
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

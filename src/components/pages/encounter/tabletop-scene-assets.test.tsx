// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SceneAssetTray, SceneMarkerControl } from "./tabletop-scene-assets";

describe("scene assets UI", () => {
  it("uses clear library creation and can select the saved object without opening the account picker", async () => {
    const user = userEvent.setup();
    const create = vi.fn().mockResolvedValue(undefined);
    const pick = vi.fn();
    const props = { actions: { pick, drag: vi.fn() }, create, piecePositioned: () => false };
    const view = render(<SceneAssetTray category="objects" {...props} />);
    await user.click(screen.getByRole("button", { name: "Criar objeto" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Nome" }), "Coluna");
    await user.selectOptions(screen.getByRole("combobox", { name: "Material" }), "stone");
    await user.click(screen.getByRole("button", { name: "Guardar na mesa" }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ kind: "object", label: "Coluna", material: "stone" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    view.rerender(<SceneAssetTray category="objects" {...props} assets={{
      library: [{ id: "column", kind: "object", label: "Coluna", material: "stone" }], markers: [],
    }} />);
    await user.click(screen.getByRole("button", { name: "Coluna" }));
    expect(pick).toHaveBeenCalledWith({ id: "asset:object:column", label: "Coluna" });
  });

  it("keeps the note text in the dialog when a save fails, then lets the GM retry", async () => {
    const user = userEvent.setup();
    const save = vi.fn().mockRejectedValueOnce(new Error("Sem conexão.")).mockResolvedValueOnce(undefined);
    const marker = { id: "note", kind: "note", color: "green", position: { x: 10, y: 5 }, text: "" } as const;
    render(<SceneMarkerControl marker={marker} version={8} save={save} />);
    await user.click(screen.getByRole("button", { name: "Anotação vazia" }));
    await user.type(screen.getByRole("textbox", { name: "Texto" }), "Entrada");
    await user.click(screen.getByRole("button", { name: "Salvar anotação" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sem conexão.");
    expect(screen.getByRole("textbox", { name: "Texto" })).toHaveValue("Entrada");
    await user.click(screen.getByRole("button", { name: "Salvar anotação" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(save).toHaveBeenLastCalledWith("Entrada", 8);
  });

  it("shows the full note to a player but allows neither saving nor removing it", async () => {
    const user = userEvent.setup();
    render(<SceneMarkerControl version={3} marker={{ id: "note", kind: "note", color: "yellow",
      position: { x: 0, y: 0 }, text: "O grupo pode entrar por aqui." }} />);
    await user.click(screen.getByRole("button", { name: /O grupo pode entrar/ }));
    expect(screen.getByRole("dialog")).toHaveTextContent("O grupo pode entrar por aqui.");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /remover/i })).toBeNull();
  });
});


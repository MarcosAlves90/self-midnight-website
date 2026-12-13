// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getPieceDestinationStatus, TABLE_PIECE_MIME, TablePieceTray } from "./table-piece-tray";

// Preserve the jsdom user agent in React after the shared Web Locks shim.
vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...originalNavigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});

afterEach(cleanup);

const options = [
  { id: "own", label: "Alfa" },
  { id: "offered", label: "Maré" },
  { id: "used", label: "Montanha" },
];
const mount = (load = vi.fn(async () => options)) => {
  const onSelect = vi.fn();
  const source = { load, place: vi.fn() };
  const props = { source, revision: 1, present: [{
    id: "used", label: "Montanha", positioned: false, placeable: true,
  }], onSelect, onCancel: vi.fn(), disabled: false, token: () => <button type="button">Ver peça</button> };
  return { ...render(<TablePieceTray {...props} />), props, onSelect, load };
};

describe("table piece tray", () => {
  it("collapses an expanded dock with Escape and keeps its focus on the toggle", async () => {
    const view = mount();
    const toggle = screen.getByRole("button", { name: "Peças da mesa" });
    if (toggle.closest("[data-tray-mode]")?.getAttribute("data-tray-mode") === "closed") fireEvent.click(toggle);
    fireEvent.click(toggle);
    const search = screen.getByRole("textbox", { name: "Buscar peças" });
    search.focus();
    fireEvent.keyDown(search, { key: "Escape" });
    expect(view.container.querySelector("[data-tray-mode]")?.getAttribute("data-tray-mode")).toBe("compact");
    expect(screen.queryByRole("textbox", { name: "Buscar peças" })).toBeNull();
    expect(document.activeElement).toBe(toggle);
    await act(async () => {});
  });

  it.each([false, true])("temporarily retracts the catalog during keyboard placement and handles Escape (saving: %s)", async (placingBusy) => {
    const view = mount();
    const toggle = screen.getByRole("button", { name: "Peças da mesa" });
    if (toggle.closest("[data-tray-mode]")?.getAttribute("data-tray-mode") === "closed") fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(screen.getByRole("textbox", { name: "Buscar peças" })).toBeTruthy();
    view.rerender(<TablePieceTray {...view.props} selected={options[0]} placingBusy={placingBusy} />);
    const cancel = screen.getByRole("button", { name: "Cancelar" });
    expect(screen.queryByRole("textbox", { name: "Buscar peças" })).toBeNull();
    fireEvent.keyDown(cancel, { key: "Escape" });
    expect(view.props.onCancel).toHaveBeenCalledTimes(placingBusy ? 0 : 1);
    expect(view.container.querySelector("[data-tray-mode]")?.getAttribute("data-tray-mode")).toBe("closed");
    await act(async () => {});
  });

  it("keeps tray portraits decorative and the row interactive through loading and failure", async () => {
    const safe = { id: "portrait", label: "Farol", image: "https://res.cloudinary.com/demo/image/upload/photo.png" };
    const blocked = { id: "unknown", label: "Bruma", image: "https://unlisted.example/tracker.png" };
    const view = mount(vi.fn(async () => [safe, blocked]));
    fireEvent.click(screen.getByRole("button", { name: "Personagens" }));
    const row = await screen.findByRole("button", { name: "Posicionar Farol" });
    const img = row.querySelector("img")!;
    expect(row.querySelector('[data-tabletop-portrait="loading"]')).not.toBeNull();
    expect(row.getAttribute("draggable")).toBe("true");
    fireEvent.error(img);
    expect(row.querySelector('[data-tabletop-portrait="error"]')).not.toBeNull();
    const disallowed = screen.getByRole("button", { name: "Posicionar Bruma" });
    expect(disallowed.querySelector('[data-tabletop-portrait="empty"]')).not.toBeNull();
    expect(disallowed.querySelector("img")).toBeNull();
    fireEvent.click(row);
    expect(view.onSelect).toHaveBeenCalledWith(safe);
  });

  it("keeps availability provisional for a sheet without a known footprint", () => {
    const destination = "Coluna 1, linha 2.";
    const { props } = mount();
    cleanup();
    render(<TablePieceTray {...props} selected={options[0]} destinationLabel={destination}
      destinationStatus={getPieceDestinationStatus(false)} />);
    const liveText = screen.getByRole("status").textContent;
    expect(liveText).toContain(destination);
    expect(liveText).toContain("Posição a confirmar");
    expect(liveText).not.toContain("Posição disponível");
    expect(getPieceDestinationStatus(true)).toBe("Posição disponível.");
    expect(getPieceDestinationStatus(false, "Esta posição está ocupada.")).toBe("Esta posição está ocupada.");
  });

  it("starts with four categories, opens just the selected category, and does not refresh on combat revisions", async () => {
    const view = mount();
    const tray = within(screen.getByRole("region", { name: "Peças da mesa" }));
    const row = within(tray.getByRole("group", { name: "Categorias de peças" }));
    expect(row.getAllByRole("button").map((button) => button.textContent?.trim()))
      .toEqual(["Personagens", "Objetos", "Montarias", "Anotações"]);
    expect(view.load).not.toHaveBeenCalled();
    expect(tray.queryByRole("textbox")).toBeNull();
    fireEvent.click(row.getByRole("button", { name: "Anotações" }));
    await act(async () => {});
    expect(tray.getByText("Nenhuma peça disponível nesta categoria.")).toBeTruthy();
    expect(view.load).not.toHaveBeenCalled();
    fireEvent.click(row.getByRole("button", { name: "Personagens" }));
    await tray.findByRole("button", { name: "Posicionar Alfa" });
    for (let revision = 2; revision <= 30; revision++) view.rerender(<TablePieceTray {...view.props} revision={revision} />);
    expect(view.load).toHaveBeenCalledTimes(1);
    const available = within(screen.getByLabelText("Disponíveis"));
    expect(available.queryByText("Montanha")).toBeNull();
    expect(within(screen.getByLabelText("Já na mesa")).getByText("Montanha")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar peças" }), { target: { value: "mare" } });
    expect(available.queryByText("Alfa")).toBeNull();
    fireEvent.click(available.getByRole("button", { name: "Posicionar Maré" }));
    expect(view.onSelect).toHaveBeenCalledWith(options[1]);
  });

  it("groups different accounts from lazy pages and retries without duplicating rows", async () => {
    const { props } = mount();
    cleanup();
    const a = { id: "red-1", label: "Alfa", ownerId: "red", owner: "Mesmo nome", ownerCode: "A1B2" };
    const b = { id: "green-1", label: "Alfa", ownerId: "green", owner: "Mesmo nome", ownerCode: "C3D4" };
    const loadPage = vi.fn()
      .mockResolvedValueOnce({ pieces: [a], nextCursor: "more" })
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce({ pieces: [a, b] });
    render(<TablePieceTray {...props} source={{ ...props.source, loadPage }} />);
    fireEvent.click(screen.getByRole("button", { name: "Personagens" }));
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: "Carregar mais fichas" }));
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await act(async () => {});
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Posicionar Alfa, de Mesmo nome" })).toHaveLength(2));
    expect(screen.getByText(/A1B2/)).toBeTruthy();
    expect(screen.getByText(/C3D4/)).toBeTruthy();
    expect(loadPage.mock.calls.map((args) => args.slice(0, 3))).toEqual([
      ["characters", "", undefined], ["characters", "", "more"], ["characters", "", "more"],
    ]);
    expect(props.source.load).not.toHaveBeenCalled();
  });

  it("aborts stale pages when the search changes and ignores a late result", async () => {
    const { props } = mount();
    cleanup();
    let release!: (value: { pieces: typeof options }) => void;
    const loadPage = vi.fn()
      .mockImplementationOnce(() => new Promise<{ pieces: typeof options }>((resolve) => { release = resolve; }))
      .mockResolvedValueOnce({ pieces: [{ id: "new", label: "Escudo", owner: "Lívia" }] });
    render(<TablePieceTray {...props} source={{ ...props.source, loadPage }} />);
    fireEvent.click(screen.getByRole("button", { name: "Personagens" }));
    await waitFor(() => expect(loadPage).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar peças" }), { target: { value: "LÍVIA" } });
    const current = await screen.findByRole("button", { name: "Posicionar Escudo, de Lívia" });
    await act(async () => release({ pieces: options }));
    expect(loadPage.mock.calls[0][3].aborted).toBe(true);
    expect(loadPage.mock.calls[1][1]).toBe("livia");
    expect(screen.queryByText("Alfa")).toBeNull();
    expect(current).toBeTruthy();
  });

  it("only opens the authorized sheet catalog for mounts after explicit selection", async () => {
    const { props } = mount();
    cleanup();
    const mountPiece = { category: "mounts" as const, id: "creature", label: "Corcel" };
    const loadPage = vi.fn(async () => ({ pieces: [mountPiece] }));
    render(<TablePieceTray {...props} source={{ ...props.source, loadPage }}
      renderCategory={(category) => category === "mounts" ? <button>Criar montaria simples</button> : null} />);
    fireEvent.click(screen.getByRole("button", { name: "Montarias" }));
    expect(screen.getByRole("button", { name: "Criar montaria simples" })).toBeTruthy();
    expect(loadPage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Fichas" }));
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "Criar montaria simples" })).toBeNull();
    expect(loadPage.mock.calls).toHaveLength(1);
    expect(loadPage).toHaveBeenCalledWith("mounts", "", undefined, expect.any(AbortSignal));
    expect(screen.getByText(/sem vincular um cavaleiro/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Posicionar Corcel" }));
    expect(props.onSelect).toHaveBeenCalledWith(mountPiece);
  });

  it("exposes a versioned drag identity without adding a piece until the map handles a destination", async () => {
    const { props, onSelect } = mount();
    fireEvent.click(screen.getByRole("button", { name: "Personagens" }));
    const button = await screen.findByRole("button", { name: "Posicionar Alfa" });
    const setData = vi.fn();
    fireEvent.dragStart(button, { dataTransfer: { effectAllowed: "", setData } });
    fireEvent.dragEnd(button);
    expect(setData).toHaveBeenCalledWith(TABLE_PIECE_MIME, "1|own");
    expect(onSelect).not.toHaveBeenCalled();
    expect(props.source.place).not.toHaveBeenCalled();
  });
  it("uses a single disclosure and retains the same catalog without refetching on close and reopen", async () => {
    const { load } = mount();
    const toggle = screen.getByRole("button", { name: "Peças da mesa" });
    const tray = screen.getByRole("region", { name: "Peças da mesa" });
    expect(tray.dataset.trayMode).toBe("compact");
    fireEvent.click(toggle);
    expect(tray.dataset.trayMode).toBe("expanded");
    await screen.findByRole("button", { name: "Posicionar Alfa" });
    fireEvent.click(toggle);
    expect(tray.dataset.trayMode).toBe("closed");
    expect(screen.queryByRole("group", { name: "Categorias de peças" })).toBeNull();
    fireEvent.click(toggle);
    expect(tray.dataset.trayMode).toBe("compact");
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Posicionar Alfa" })).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("keeps account disclosure independent and reveals matches while searching", async () => {
    const { load } = mount(vi.fn(async () => [
      { id: "a", label: "Maré", ownerId: "acc1", owner: "Conta Fictícia" },
    ]));
    fireEvent.click(screen.getByRole("button", { name: "Personagens" }));
    await screen.findByRole("button", { name: "Posicionar Maré, de Conta Fictícia" });
    const group = screen.getByRole("button", { name: /Conta Fictícia.*1 carregada/ });
    fireEvent.click(group);
    expect(group.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: "Posicionar Maré, de Conta Fictícia" })).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar peças" }), { target: { value: "maré" } });
    expect(screen.getByRole("button", { name: "Posicionar Maré, de Conta Fictícia" })).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar peças" }), { target: { value: "" } });
    expect(group.getAttribute("aria-expanded")).toBe("false");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("restores a canceled native drag and clears an internal drop even without a dragend event", async () => {
    const view = mount();
    const tray = screen.getByRole("region", { name: "Peças da mesa" });
    fireEvent.click(screen.getByRole("button", { name: "Personagens" }));
    const row = await screen.findByRole("button", { name: "Posicionar Alfa" });
    const dataTransfer = { effectAllowed: "", setData: vi.fn() };
    fireEvent.dragStart(row, { dataTransfer });
    await waitFor(() => expect(tray.dataset.pieceDragging).toBe("true"));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(tray.dataset.pieceDragging).toBeUndefined();
    expect(tray.dataset.trayMode).toBe("expanded");
    fireEvent.dragStart(row, { dataTransfer });
    await waitFor(() => expect(tray.dataset.pieceDragging).toBe("true"));
    const target = document.createElement("div");
    target.dataset.mapViewport = "true";
    view.container.appendChild(target);
    fireEvent.drop(target, { dataTransfer });
    expect(tray.dataset.pieceDragging).toBeUndefined();
    expect(tray.dataset.trayMode).toBe("closed");
    expect(view.onSelect).not.toHaveBeenCalled();
  });

  it("does not apply the sheet filter to unpositioned objects or simple mounts", async () => {
    const view = mount(vi.fn(async () => [{ id: "ficha", label: "Ficha" }]));
    view.rerender(<TablePieceTray {...view.props} present={[
      { id: "wall", label: "Parede", category: "objects", positioned: false, placeable: true },
      { id: "horse", label: "Cavalo", category: "mounts", positioned: false, placeable: true },
    ]} />);
    fireEvent.click(screen.getByRole("button", { name: "Personagens" }));
    await screen.findByRole("button", { name: "Posicionar Ficha" });
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar peças" }), { target: { value: "não combina" } });
    fireEvent.click(screen.getByRole("button", { name: "Objetos" }));
    expect(screen.getByRole("button", { name: "Posicionar Parede" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Montarias" }));
    fireEvent.click(screen.getByRole("button", { name: "Fichas" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar peças" }), { target: { value: "também não combina" } });
    fireEvent.click(screen.getByRole("button", { name: "Simples" }));
    expect(screen.getByRole("button", { name: "Posicionar Cavalo" })).toBeTruthy();
  });

  it("replays fresh paginated rows before restoring a revisited character or mount catalog", async () => {
    const view = mount();
    const loadPage = vi.fn(async (category: string, _query: string, cursor?: string) => {
      const page = cursor ? "segunda" : "primeira";
      return { pieces: [{ id: page, label: page, category: category === "mounts" ? "mounts" as const : "characters" as const }],
        nextCursor: cursor ? undefined : category + "-page-2" };
    });
    const source = { ...view.props.source, loadPage };
    view.rerender(<TablePieceTray {...view.props} source={source} />);
    for (const [category, away] of [["Personagens", "Objetos"], ["Montarias", "Simples"]] as const) {
      fireEvent.click(screen.getByRole("button", { name: category }));
      if (category === "Montarias") fireEvent.click(screen.getByRole("button", { name: "Fichas" }));
      fireEvent.click(await screen.findByRole("button", { name: "Carregar mais fichas" }));
      await screen.findByRole("button", { name: "Posicionar segunda" });
      fireEvent.click(screen.getByRole("button", { name: away }));
      fireEvent.click(screen.getByRole("button", { name: category === "Montarias" ? "Fichas" : category }));
      expect(await screen.findByRole("button", { name: "Posicionar segunda" })).toBeTruthy();
      expect(screen.getAllByRole("button", { name: "Posicionar primeira" })).toHaveLength(1);
    }
    expect(loadPage.mock.calls.map(([category, , cursor]) => [category, cursor])).toEqual([
      ["characters", undefined], ["characters", "characters-page-2"],
      ["characters", undefined], ["characters", "characters-page-2"],
      ["mounts", undefined], ["mounts", "mounts-page-2"],
      ["mounts", undefined], ["mounts", "mounts-page-2"],
    ]);
  });

  it("reports one visible pending status even when drop did not create a keyboard selection", () => {
    const view = mount();
    view.rerender(<TablePieceTray {...view.props} placingBusy />);
    const tray = screen.getByRole("region", { name: "Peças da mesa" });
    const status = within(tray).getByRole("status");
    expect(status.className).not.toContain("sr-only");
    expect(within(tray).getAllByText("Posicionando peça…")).toHaveLength(1);
    expect(tray.dataset.piecePlacing).toBe("true");
    expect(within(tray).queryByRole("button", { name: "Cancelar" })).toBeNull();
    view.rerender(<TablePieceTray {...view.props} error="Posição recusada." />);
    expect(within(tray).getByRole("alert").textContent).toBe("Posição recusada.");
  });

  it("describes the next disclosure action and keeps the same controlled target in all modes", () => {
    const view = mount();
    const toggle = screen.getByRole("button", { name: "Peças da mesa" });
    const controls = toggle.getAttribute("aria-controls")!;
    const body = document.getElementById(controls)!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(body.hidden).toBe(true);
    expect(document.getElementById(toggle.getAttribute("aria-describedby")!)?.textContent).toContain("abrir a biblioteca");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(body.hidden).toBe(false);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-controls")).toBe(controls);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.getElementById(toggle.getAttribute("aria-describedby")!)?.textContent).toContain("mostrar categorias");
    view.rerender(<TablePieceTray {...view.props} source={undefined} />);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(toggle.getAttribute("aria-describedby")!)?.textContent).toContain("fechar");
    expect(screen.getByLabelText("Já na mesa")).toBeTruthy();
  });

});

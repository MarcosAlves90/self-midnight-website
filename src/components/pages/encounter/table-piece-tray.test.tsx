// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getPieceDestinationStatus, PIECE_CATALOG_REFRESH_INTERVAL_MS, TABLE_PIECE_MIME, TablePieceTray } from "./table-piece-tray";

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
    if (toggle.getAttribute("aria-expanded") === "false") fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("button", { name: "Expandir bandeja" }));
    const search = screen.getByRole("textbox", { name: "Buscar peças" });
    search.focus();
    fireEvent.keyDown(search, { key: "Escape" });
    expect(view.container.querySelector("[data-tray-mode]")?.getAttribute("data-tray-mode")).toBe("compact");
    expect(screen.queryByRole("textbox", { name: "Buscar peças" })).toBeNull();
    expect(document.activeElement).toBe(toggle);
    await act(async () => {});
  });

  it.each([false, true])("handles Escape from expanded search with a selected piece (saving: %s)", async (placingBusy) => {
    const view = mount();
    const toggle = screen.getByRole("button", { name: "Peças da mesa" });
    if (toggle.getAttribute("aria-expanded") === "false") fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("button", { name: "Expandir bandeja" }));
    const search = screen.getByRole("textbox", { name: "Buscar peças" });
    view.rerender(<TablePieceTray {...view.props} selected={options[0]} placingBusy={placingBusy} />);
    search.focus();
    fireEvent.keyDown(search, { key: "Escape" });
    expect(view.props.onCancel).toHaveBeenCalledTimes(placingBusy ? 0 : 1);
    expect(document.activeElement).toBe(search);
    expect(view.container.querySelector("[data-tray-mode]")?.getAttribute("data-tray-mode")).toBe("expanded");
    await act(async () => {});
  });

  it("coalesces turn and movement revisions, then still refreshes the latest offered sheets", async () => {
    vi.useFakeTimers();
    try {
      const load = vi.fn()
        .mockResolvedValueOnce([{ id: "old", label: "Oferta inicial" }])
        .mockResolvedValueOnce([{ id: "latest", label: "Oferta atual" }]);
      const view = mount(load);
      const toggle = screen.getByRole("button", { name: "Peças da mesa" });
      if (toggle.getAttribute("aria-expanded") === "false") fireEvent.click(toggle);
      await act(async () => {});
      expect(load).toHaveBeenCalledTimes(1);
      for (let revision = 2; revision <= 30; revision++) {
        view.rerender(<TablePieceTray {...view.props} revision={revision} />);
      }
      await act(async () => { await vi.advanceTimersByTimeAsync(PIECE_CATALOG_REFRESH_INTERVAL_MS - 1); });
      expect(load).toHaveBeenCalledTimes(1);
      await act(async () => { await vi.advanceTimersByTimeAsync(1); });
      expect(load).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("button", { name: "Posicionar Oferta atual" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Posicionar Oferta inicial" })).toBeNull();
      view.rerender(<TablePieceTray {...view.props} revision={31} />);
      fireEvent.click(toggle);
      await act(async () => { await vi.advanceTimersByTimeAsync(PIECE_CATALOG_REFRESH_INTERVAL_MS * 2); });
      expect(load).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps availability provisional for a sheet without a known footprint", () => {
    const destination = "Coluna 1, linha 2.";
    const { props } = mount();
    cleanup();
    render(<TablePieceTray {...props} selected={options[0]} destinationLabel={destination}
      destinationStatus={getPieceDestinationStatus(false)} />);
    const liveText = screen.getByText(destination).closest('[role="status"]')?.textContent;
    expect(liveText).toContain(destination);
    expect(liveText).toContain("Posição a confirmar");
    expect(liveText).not.toContain("Posição disponível");
    expect(getPieceDestinationStatus(true)).toBe("Posição disponível.");
    expect(getPieceDestinationStatus(false, "Esta posição está ocupada.")).toBe("Esta posição está ocupada.");
  });

  it("starts closed at a narrow width, accent-folds expanded search, and keeps separate piece groups", async () => {
    const { load, onSelect } = mount();
    const toggle = screen.getByRole("button", { name: "Peças da mesa" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(load).not.toHaveBeenCalled();
    fireEvent.click(toggle);
    await screen.findByRole("button", { name: "Posicionar Alfa" });
    const available = within(screen.getByLabelText("Disponíveis"));
    expect(available.queryByText("Montanha")).toBeNull();
    expect(within(screen.getByLabelText("Já na mesa")).getByText("Montanha")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Expandir bandeja" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar peças" }), { target: { value: "mare" } });
    expect(available.queryByText("Alfa")).toBeNull();
    fireEvent.click(available.getByRole("button", { name: "Posicionar Maré" }));
    expect(onSelect).toHaveBeenCalledWith(options[1]);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("searches an account by name only in the expanded GM tray and keeps same-name pieces distinct", async () => {
    const { props } = mount();
    cleanup();
    const echo = { id: "different-owner", label: "Alfa", owner: "Casa Verde · A1B2" };
    const owner = { userId: "green", displayName: "Casa Verde", identifier: "A1B2", member: false };
    const list = vi.fn(async (name: string, cursor?: string) => {
      if (!name) return { accounts: [] };
      return cursor ? { accounts: [owner, { ...owner, userId: "other", identifier: "C3D4" }] } : { accounts: [], nextCursor: "more" };
    });
    const loadSheets = vi.fn(async () => ({ owner: echo.owner, pieces: [echo] }));
    render(<TablePieceTray {...props} source={{ ...props.source, accounts: { list, loadSheets } }} />);
    fireEvent.click(screen.getByRole("button", { name: /Peças da mesa/ }));
    expect(screen.queryByLabelText("Buscar pelo nome")).toBeNull();
    expect(list).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Expandir bandeja" }));
    fireEvent.change(screen.getByLabelText("Buscar pelo nome"), { target: { value: "verde" } });
    fireEvent.click(screen.getByRole("button", { name: /^Buscar$/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Ver mais contas" }));
    const accounts = within(await screen.findByRole("list", { name: "Contas do MidNight" }));
    expect(accounts.getByRole("button", { name: /Casa Verde.*C3D4/ })).toBeTruthy();
    expect(loadSheets).not.toHaveBeenCalled();
    fireEvent.click(accounts.getByRole("button", { name: /Casa Verde.*A1B2/ }));

    const entry = await screen.findByRole("button", { name: "Posicionar Alfa, de Casa Verde · A1B2" });
    expect(list).toHaveBeenCalledWith("verde", "more");
    expect(loadSheets).toHaveBeenCalledWith(owner);
    expect(screen.getByRole("button", { name: /^Posicionar Alfa$/ })).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: /Buscar peças/ }), { target: { value: "casa verde" } });
    expect(screen.queryByRole("button", { name: /^Posicionar Alfa$/ })).toBeNull();
    fireEvent.click(entry);
    expect(props.onSelect).toHaveBeenCalledWith(echo);
  });

  it("ignores delayed sheets when the GM changes the name search", async () => {
    const { props } = mount();
    cleanup();
    let release!: (value: { owner: string; pieces: typeof options }) => void;
    const loadSheets = vi.fn(() => new Promise<{ owner: string; pieces: typeof options }>((resolve) => { release = resolve; }));
    const list = vi.fn(async () => ({
      accounts: [{ userId: "first", displayName: "Primeira pessoa", identifier: "A1", member: false }],
    }));
    render(<TablePieceTray {...props} source={{ ...props.source, accounts: { list, loadSheets } }} />);
    fireEvent.click(screen.getByRole("button", { name: /Peças da mesa/ }));
    fireEvent.click(screen.getByRole("button", { name: "Expandir bandeja" }));
    fireEvent.click(await screen.findByRole("button", { name: /Primeira pessoa/ }));
    fireEvent.change(screen.getByLabelText("Buscar pelo nome"), { target: { value: "Segunda" } });
    await act(async () => release({ owner: "Resultado antigo", pieces: [{ id: "old", label: "Ficha antiga" }] }));
    expect(screen.queryByText(/Resultado antigo|Ficha antiga/)).toBeNull();
    expect((screen.getByRole("button", { name: /^Buscar$/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("exposes a versioned drag identity without adding a piece until the map handles a destination", async () => {
    const { props, onSelect } = mount();
    fireEvent.click(screen.getByRole("button", { name: "Peças da mesa" }));
    const button = await screen.findByRole("button", { name: "Posicionar Alfa" });
    const setData = vi.fn();
    fireEvent.dragStart(button, { dataTransfer: { effectAllowed: "", setData } });
    fireEvent.dragEnd(button);
    expect(setData).toHaveBeenCalledWith(TABLE_PIECE_MIME, "1|own");
    expect(onSelect).not.toHaveBeenCalled();
    expect(props.source.place).not.toHaveBeenCalled();
  });
});

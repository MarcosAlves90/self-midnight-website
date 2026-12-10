// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

  it("looks up another account only in the expanded GM tray and labels same-name pieces with their owner", async () => {
    const { props } = mount();
    cleanup();
    const echo = { id: "different-owner", label: "Alfa", owner: "Casa Verde · A1B2" };
    const lookupAccount = vi.fn(async () => ({ owner: echo.owner, pieces: [echo] }));
    render(<TablePieceTray {...props} source={{ ...props.source, lookupAccount }} />);
    fireEvent.click(screen.getByRole("button", { name: /Peças da mesa/ }));
    expect(screen.queryByRole("button", { name: "Buscar conta" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Expandir bandeja" }));
    fireEvent.change(screen.getByLabelText("Fichas de outra conta"), { target: { value: "verde@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar conta" }));

    const entry = await screen.findByRole("button", { name: "Posicionar Alfa, de Casa Verde · A1B2" });
    expect(lookupAccount).toHaveBeenCalledWith("verde@example.test");
    expect(screen.getByRole("button", { name: "Posicionar Alfa", exact: true })).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: /Buscar peças/ }), { target: { value: "casa verde" } });
    expect(screen.queryByRole("button", { name: "Posicionar Alfa", exact: true })).toBeNull();
    fireEvent.click(entry);
    expect(props.onSelect).toHaveBeenCalledWith(echo);
  });

  it("ignores a delayed lookup after the GM changes the account email", async () => {
    const { props } = mount();
    cleanup();
    let release!: (value: { owner: string; pieces: typeof options }) => void;
    const lookupAccount = vi.fn(() => new Promise<{ owner: string; pieces: typeof options }>((resolve) => { release = resolve; }));
    render(<TablePieceTray {...props} source={{ ...props.source, lookupAccount }} />);
    fireEvent.click(screen.getByRole("button", { name: /Peças da mesa/ }));
    fireEvent.click(screen.getByRole("button", { name: "Expandir bandeja" }));
    fireEvent.change(screen.getByLabelText("Fichas de outra conta"), { target: { value: "first@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar conta" }));
    fireEvent.change(screen.getByLabelText("Fichas de outra conta"), { target: { value: "next@example.test" } });
    await act(async () => release({ owner: "Resultado antigo", pieces: [{ id: "old", label: "Ficha antiga" }] }));
    expect(screen.queryByText(/Resultado antigo|Ficha antiga/)).toBeNull();
    expect((screen.getByRole("button", { name: "Buscar conta" }) as HTMLButtonElement).disabled).toBe(false);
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

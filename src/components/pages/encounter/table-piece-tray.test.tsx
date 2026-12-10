// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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


// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TabletopParticipantManager } from "./tabletop-participant-manager";

vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...originalNavigator, userAgent: "Node.js/26" }, configurable: true,
  });
});

const calls = vi.hoisted(() => ({ directory: vi.fn(), list: vi.fn(), open: vi.fn(), add: vi.fn() }));
vi.mock("@/lib/tabletop-account-client", () => ({
  addTabletopAccount: calls.add, listTabletopAccounts: calls.directory,
  listTabletopAccountSheets: calls.list, openTabletopAccountSheet: calls.open,
}));

const summary = { displayName: "Pessoa sintética", userId: "guest", identifier: "1199AACC4F", characterId: "hero", label: "Vega" };
beforeEach(() => {
  vi.resetAllMocks();
  calls.directory.mockResolvedValue({ accounts: [{ ...summary, member: false }] });
  calls.list.mockResolvedValue([summary]);
  calls.open.mockResolvedValue({ ...summary, powerLevel: 10, attributes: [{ label: "Força", rank: 2 }], defenses: [], skills: [], powers: [], advantages: [] });
  calls.add.mockResolvedValue(true);
});
afterEach(cleanup);

async function find() {
  const entry = await screen.findByRole("button", { name: /1199AACC4F/ });
  fireEvent.click(entry);
  return screen.findByRole("button", { name: "Adicionar participante" });
}

it("lets the GM choose a listed name without email and keeps sheet access separate", async () => {
  render(<TabletopParticipantManager encounterId="table" creatorId="gm" memberIds={[]} />);
  await find();
  expect(calls.directory).toHaveBeenCalledWith("table", "");
  expect(screen.queryByLabelText(/e-mail/i)).toBeNull();
  expect(screen.getAllByText("Pessoa sintética").length).toBeGreaterThan(0);
  expect(screen.getAllByText(/1199AACC4F/)).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Consultar fichas" }));
  fireEvent.click(await screen.findByRole("button", { name: "Abrir ficha de Vega" }));
  const preview = await screen.findByRole("article", { name: "Vega (somente leitura)" });
  expect(preview.textContent).toContain("Nível de poder 10");
  expect(preview.querySelector("input, form, button")).toBeNull();
  expect(calls.open).toHaveBeenCalledWith("table", "guest", "hero");
  expect(calls.add).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Adicionar participante" }));
  expect(await screen.findByText(/Nenhuma peça foi colocada no mapa/)).toBeTruthy();
  expect((await screen.findByRole("button", { name: "Já tem acesso" }) as HTMLButtonElement).disabled).toBe(true);
  expect(calls.add).toHaveBeenCalledTimes(1);
});

it("shows missing sheets, stale freeze, and revoke without silently placing anything", async () => {
  const view = render(<TabletopParticipantManager encounterId="table" creatorId="gm" memberIds={[]} />);
  await find();
  calls.list.mockResolvedValueOnce([]);
  fireEvent.click(screen.getByRole("button", { name: "Consultar fichas" }));
  expect(await screen.findByText("Esta conta não tem fichas disponíveis.")).toBeTruthy();
  calls.add.mockRejectedValueOnce(new Error("Esta conta está congelada."));
  fireEvent.click(screen.getByRole("button", { name: "Adicionar participante" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Esta conta está congelada.");
  view.rerender(<TabletopParticipantManager encounterId="table" creatorId="gm" memberIds={["guest"]} />);
  expect(screen.getByRole("button", { name: "Já tem acesso" })).toBeTruthy();
  view.rerender(<TabletopParticipantManager encounterId="table" creatorId="gm" memberIds={[]} />);
  expect(screen.getByRole("button", { name: "Adicionar participante" })).toBeTruthy();
});


it("submits a typed name and can continue a bounded directory search", async () => {
  calls.directory.mockResolvedValueOnce({ accounts: [] })
    .mockResolvedValueOnce({ accounts: [], nextCursor: "next" })
    .mockResolvedValueOnce({ accounts: [{ ...summary, member: false }] });
  render(<TabletopParticipantManager encounterId="table" creatorId="gm" memberIds={[]} />);
  await screen.findByText("Nenhuma conta encontrada.");
  const input = screen.getByLabelText("Buscar pelo nome");
  fireEvent.change(input, { target: { value: "Pessoa" } });
  fireEvent.submit(input.closest("form")!);
  fireEvent.click(await screen.findByRole("button", { name: "Ver mais contas" }));
  await screen.findByRole("button", { name: /1199AACC4F/ });
  expect(calls.directory).toHaveBeenLastCalledWith("table", "Pessoa", "next");
});

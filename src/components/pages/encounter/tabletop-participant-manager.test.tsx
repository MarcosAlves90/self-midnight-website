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

const calls = vi.hoisted(() => ({ find: vi.fn(), list: vi.fn(), open: vi.fn(), add: vi.fn() }));
vi.mock("@/lib/tabletop-account-client", () => ({
  addTabletopAccount: calls.add, findTabletopAccount: calls.find,
  listTabletopAccountSheets: calls.list, openTabletopAccountSheet: calls.open,
}));

const summary = { displayName: "Pessoa sintética", userId: "guest", identifier: "1199AACC4F", characterId: "hero", label: "Vega" };
beforeEach(() => {
  vi.resetAllMocks();
  calls.find.mockResolvedValue({ ...summary, member: false });
  calls.list.mockResolvedValue([summary]);
  calls.open.mockResolvedValue({ ...summary, powerLevel: 10, attributes: [{ label: "Força", rank: 2 }], defenses: [], skills: [], powers: [], advantages: [] });
  calls.add.mockResolvedValue(true);
});
afterEach(cleanup);

async function find() {
  const email = screen.getByLabelText("E-mail exato da conta");
  fireEvent.change(email, { target: { value: "guest@example.test" } });
  fireEvent.submit(email.closest("form")!);
  return screen.findByRole("button", { name: "Adicionar participante" });
}

it("keeps the keyboard-submittable lookup and sheet open independent of membership", async () => {
  render(<TabletopParticipantManager encounterId="table" creatorId="gm" memberIds={[]} />);
  await find();
  expect(calls.find).toHaveBeenCalledWith("table", "guest@example.test");
  expect(screen.getByText("Pessoa sintética")).toBeTruthy();
  expect(screen.getByText(/1199AACC4F/)).toBeTruthy();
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

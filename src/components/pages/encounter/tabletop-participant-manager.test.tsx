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


const calls = vi.hoisted(() => ({ directory: vi.fn(), add: vi.fn() }));
vi.mock("@/lib/tabletop-account-client", () => ({
  addTabletopAccount: calls.add, listTabletopInviteCandidates: calls.directory,
}));

const guest = { displayName: "Pessoa sintética", userId: "guest", identifier: "1199AACC4F", member: false };
const props = { encounterId: "table", creatorId: "gm", memberIds: [], onAdded: vi.fn() };
beforeEach(() => {
  vi.resetAllMocks();
  calls.directory.mockResolvedValue({ accounts: [guest, { ...guest, userId: "invited", member: true, displayName: "Já convidado" }] });
  calls.add.mockResolvedValue(true);
});
afterEach(cleanup);

function open() {
  const trigger = screen.getByRole("button", { name: "Adicionar participante" });
  trigger.focus();
  fireEvent.click(trigger);
  return trigger;
}

it("keeps the directory behind the modal and adds a named account without exposing email or placing pieces", async () => {
  render(<TabletopParticipantManager {...props} />);
  expect(calls.directory).not.toHaveBeenCalled();
  const trigger = open();
  const dialog = await screen.findByRole("dialog", { name: "Adicionar participante" });
  expect(screen.queryByLabelText(/e-mail/i)).toBeNull();
  expect(screen.getByText(/Administradores têm acesso pelo cargo/)).toBeTruthy();
  expect((screen.getByRole("button", { name: "Confirmar acesso" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(await screen.findByRole("button", { name: /Pessoa sintética/ }));
  expect(screen.queryByText("Já convidado")).toBeNull();
  expect(calls.add).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar acesso" }));
  expect(await screen.findByText("Pessoa sintética agora tem acesso à mesa.")).toBeTruthy();
  expect(dialog.isConnected).toBe(false);
  expect(calls.add).toHaveBeenCalledTimes(1);
  expect(calls.add).toHaveBeenCalledWith("table", "guest");
  expect(props.onAdded).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(trigger);
});

it("shows a freeze detected between selection and confirmation without closing the modal", async () => {
  render(<TabletopParticipantManager {...props} />);
  open();
  fireEvent.click(await screen.findByRole("button", { name: /Pessoa sintética/ }));
  calls.add.mockRejectedValueOnce(new Error("Esta conta está congelada."));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar acesso" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Esta conta está congelada.");
  expect(props.onAdded).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog")).toBeTruthy();
});

it("finds a name beyond a filtered first page", async () => {
  calls.directory.mockResolvedValueOnce({ accounts: [] })
    .mockResolvedValueOnce({ accounts: [], nextCursor: "next" })
    .mockResolvedValueOnce({ accounts: [guest] });
  render(<TabletopParticipantManager {...props} />);
  open();
  await screen.findByText("Nenhuma conta encontrada.");
  const input = screen.getByLabelText("Buscar pelo nome");
  fireEvent.change(input, { target: { value: "Pessoa" } });
  fireEvent.submit(input.closest("form")!);
  fireEvent.click(await screen.findByRole("button", { name: "Ver mais contas" }));
  await screen.findByRole("button", { name: /1199AACC4F/ });
  expect(calls.directory).toHaveBeenLastCalledWith("table", "Pessoa", "next");
});

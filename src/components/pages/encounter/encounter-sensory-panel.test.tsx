// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } }, configurable: true,
  });
});
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { EncounterSensoryPanel } from "./encounter-sensory-panel";

function services() {
  const { encounter: state, session } = disarmFixture();
  const encounter: EncounterDocument = {
    id: state.id, state, session, status: "active", version: 4, title: "Teste",
    adminId: "gm", participantUserIds: ["actor", "holder"], createdAt: new Date(0), updatedAt: new Date(0),
  };
  const repository = {
    listSensoryActionOptions: vi.fn().mockResolvedValue({ actorId: "actor", encounterVersion: 4,
      powers: [{ powerId: "mental", name: "Contato telepático", effect: "comunicacao", rank: 1 }] }),
    listSensoryReceipts: vi.fn().mockResolvedValue([]),
    executeSensoryAction: vi.fn().mockResolvedValue({ encounterVersion: 5, actorId: "actor", targetId: "holder",
      outcome: { kind: "communication", text: "Mensagem de teste" } }),
  };
  return { encounter, repository };
}

it("asks the GM for an accepting recipient and submits only the versioned point-to-point action", async () => {
  const { encounter, repository } = services();
  const view = render(<EncounterSensoryPanel encounter={encounter} userId="gm" repository={repository} />);
  const details = view.container.querySelector("details")!;
  details.open = true;
  fireEvent.click(screen.getByRole("button", { name: "Consultar ficha" }));
  const select = await screen.findByRole("combobox", { name: "Poder" });
  fireEvent.change(select, { target: { value: "mental" } });
  fireEvent.change(screen.getByRole("combobox", { name: "Destinatário" }), { target: { value: "holder" } });
  fireEvent.change(screen.getByRole("combobox", { name: "Canal de comunicação" }), { target: { value: "clear" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Mensagem privada" }), { target: { value: "Mensagem de teste" } });
  const submit = screen.getByRole("button", { name: "Enviar mensagem" }) as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox", { name: /destinatário aceita/i }));
  fireEvent.click(submit);
  expect(repository.executeSensoryAction).toHaveBeenCalledWith(encounter.id, {
    kind: "communicate", actorId: "actor", targetId: "holder", powerId: "mental", expectedVersion: 4,
    channel: "clear", accepts: true, sharedLanguage: false, message: "Mensagem de teste",
  });
  const inbox = screen.getByRole("region", { name: "Resultados privados" });
  expect(await within(inbox).findByText("Mensagem de teste")).toBeTruthy();
});

it("does not show another person's power controls to a participant or an uninvited user", () => {
  const { encounter, repository } = services();
  const view = render(<EncounterSensoryPanel encounter={encounter} userId="holder" repository={repository} />);
  expect(view.container.querySelector("details")).toBeTruthy();
  expect(view.container.textContent).not.toContain("Consultar ficha");
  view.rerender(<EncounterSensoryPanel encounter={encounter} userId="stranger" repository={repository} />);
  expect(view.container.querySelector("details")).toBeNull();
  expect(repository.listSensoryActionOptions).not.toHaveBeenCalled();
});

it("offers the versioned remote point control and requires both coordinates", async () => {
  const { encounter, repository } = services();
  repository.listSensoryActionOptions.mockResolvedValue({ actorId: "actor", encounterVersion: 4,
    powers: [{ powerId: "remote", name: "Sentido remoto", effect: "sentido-remoto", rank: 1 }] });
  const view = render(<EncounterSensoryPanel encounter={encounter} userId="gm" repository={repository} />);
  view.container.querySelector("details")!.open = true;
  fireEvent.click(within(view.container).getByRole("button", { name: "Consultar ficha" }));
  fireEvent.change(await within(view.container).findByRole("combobox", { name: "Poder" }), { target: { value: "remote" } });
  const action = within(view.container).getByRole("button", { name: "Definir ponto remoto" }) as HTMLButtonElement;
  expect(action.disabled).toBe(true);
  fireEvent.change(within(view.container).getByRole("spinbutton", { name: "Coordenada X" }), { target: { value: "58" } });
  fireEvent.change(within(view.container).getByRole("spinbutton", { name: "Coordenada Y" }), { target: { value: "0" } });
  fireEvent.click(action);
  expect(repository.executeSensoryAction).toHaveBeenCalledWith(encounter.id, {
    kind: "set-remote-origin", actorId: "actor", powerId: "remote", expectedVersion: 4, origin: { x: 58, y: 0 },
  });
});

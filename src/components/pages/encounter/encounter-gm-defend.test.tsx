// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { createEncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterCrossAccountTurnActions } from "./encounter-cross-account-turn-actions";

const resolve = vi.hoisted(() => vi.fn());
vi.mock("@/lib/runtime-mode", () => ({ isLocalMode: false }));
vi.mock("@/lib/tabletop-account-client", () => ({ resolveTabletopGmActiveSheet: resolve }));

vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...originalNavigator, userAgent: "Node.js", get locks() { return originalNavigator.locks; } },
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("shows Defender only with matching approval and forgets it on a table version change", async () => {
  const initial = createEncounterDocument({ title: "Mesa", tabletop: true, participants: [
    { participantId: "active-piece", userId: "owner", characterId: "sheet", label: "Oráculo", initiative: 10 },
    { participantId: "target-piece", userId: "other", characterId: "other-sheet", label: "Farol", initiative: 3 },
  ] }, "table", "host");
  const encounter = {
    ...initial, participantUserIds: [], state: applyEncounterEvent(initial.state, { type: "start-encounter" }).state,
  };
  const apply = vi.fn(async () => {});
  const attack = vi.fn(async (): Promise<never> => { throw new Error("Synthetic rejection"); });
  let complete!: (id: string | null) => void;
  resolve.mockImplementationOnce(() => new Promise<string | null>((accept) => { complete = accept; }));
  resolve.mockResolvedValue(null);
  const props = { table: encounter, selectedParticipantId: null, currentUserId: "unrelated-gm", isGm: true, disabled: false, apply, attack };
  const view = render(<EncounterCrossAccountTurnActions {...props} />);
  expect(screen.getByText(/Selecione no mapa/)).toBeTruthy();
  expect(resolve).not.toHaveBeenCalled();
  view.rerender(<EncounterCrossAccountTurnActions {...props} selectedParticipantId="active-piece" />);
  expect(screen.queryByRole("button", { name: "Começar a defender" })).toBeNull();
  await act(async () => complete("active-piece"));
  expect(screen.getByText("Só GM · Oráculo")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Começar a defender" }));
  expect(apply).toHaveBeenCalledWith({ type: "begin-defend", participantId: "active-piece", expectedVersion: encounter.version });
  fireEvent.click(screen.getByRole("button", { name: "Começar a mirar" }));
  expect(apply).toHaveBeenCalledWith({ type: "begin-aim", participantId: "active-piece", expectedVersion: encounter.version });
  fireEvent.change(screen.getByLabelText("Alvo no mapa"), { target: { value: "target-piece" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Atacar sem arma" })));
  expect(attack).toHaveBeenCalledWith({ powerId: "scene-ordinary-unarmed", effectId: "dano",
    targetId: "target-piece", gmActiveSheetVersion: encounter.version });
  view.rerender(<EncounterCrossAccountTurnActions {...props} selectedParticipantId="active-piece" table={{ ...encounter, version: encounter.version + 1 }} />);
  expect(screen.queryByRole("button", { name: "Começar a defender" })).toBeNull();
});

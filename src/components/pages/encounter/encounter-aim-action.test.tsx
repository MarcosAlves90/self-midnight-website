// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...navigator,
      userAgent: "Node.js/26",
      get locks() {
        return navigator.locks;
      },
    },
    configurable: true,
  });
});
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { changeEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import { setEncounterReady } from "@/modules/encounter-state/domain/ready-maneuver";
import { EncounterReadyAction } from "./encounter-ready-action";
import { EncounterGrabAction } from "./encounter-grab-action";
import { EncounterFeintAction } from "./encounter-feint-action";
import { EncounterAimAction } from "./encounter-aim-action";

afterEach(cleanup);

function fixture(): EncounterDocument {
  const { encounter: state, session } = disarmFixture();
  return {
    id: "demo",
    state,
    session,
    version: 3,
    title: "Demo",
    adminId: "gm",
    participantUserIds: ["actor", "holder"],
    status: "active",
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

it("sends only a versioned command for the active character and renders maintenance from persisted state", () => {
  let encounter = fixture();
  const onApply = vi.fn().mockResolvedValue(undefined);
  const view = () => (
    <EncounterAimAction
      encounter={encounter}
      onApply={onApply}
      currentUserId="gm"
      isAdministrator
    />
  );
  const { rerender } = render(view());
  fireEvent.click(screen.getByRole("button", { name: "Começar a mirar" }));
  expect(onApply).toHaveBeenCalledWith({
    type: "begin-aim",
    participantId: "actor",
    expectedVersion: 3,
  });
  encounter = {
    ...encounter,
    version: 4,
    state: applyEncounterEvent(encounter.state, {
      type: "begin-aim",
      participantId: "actor",
    }).state,
  };
  rerender(view());
  expect(screen.getByText(/Vulnerável enquanto mira/)).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Manter mira" }));
  expect(onApply).toHaveBeenLastCalledWith({
    type: "maintain-aim",
    participantId: "actor",
    expectedVersion: 4,
  });
});

it("does not offer the action to an unrelated user", () => {
  render(
    <EncounterAimAction
      encounter={fixture()}
      onApply={vi.fn()}
      currentUserId="stranger"
      isAdministrator
    />,
  );
  expect(screen.queryByRole("button", { name: /mirar/i })).toBeNull();
});

it("submits Feint with target selected and the current version", () => {
  const encounter = fixture();
  const onApply = vi.fn().mockResolvedValue(undefined);
  render(
    <EncounterFeintAction
      encounter={encounter}
      onApply={onApply}
      currentUserId="actor"
      isAdministrator={false}
    />,
  );
  const button = screen.getByRole("button", { name: "Fintar" });
  expect(button).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByLabelText("Alvo da finta"), {
    target: { value: "holder" },
  });
  fireEvent.click(button);
  expect(onApply).toHaveBeenCalledWith({
    type: "feint",
    actorId: "actor",
    targetId: "holder",
    expectedVersion: 3,
  });
});

it("submits the explicit Sobressaltar option without offering Redirecionar", () => {
  const onApply = vi.fn().mockResolvedValue(undefined);
  render(
    <EncounterFeintAction
      encounter={fixture()}
      onApply={onApply}
      currentUserId="actor"
      isAdministrator={false}
    />,
  );
  fireEvent.change(screen.getByLabelText("Alvo da finta"), {
    target: { value: "holder" },
  });
  fireEvent.click(screen.getByText("Usar outra perícia ou movimento"));
  fireEvent.change(screen.getByLabelText("Método da finta"), {
    target: { value: "startle" },
  });
  expect(screen.queryByText("Enganar para Redirecionar")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Fintar" }));
  expect(onApply).toHaveBeenCalledWith({
    type: "feint",
    actorId: "actor",
    targetId: "holder",
    expectedVersion: 3,
    method: "startle",
  });
});

it("submits only a versioned Grab and exposes Escape for the grabbed active player", () => {
  const original = fixture();
  const onApply = vi.fn().mockResolvedValue(undefined);
  const view = (encounter: EncounterDocument, currentUserId: string) => (
    <EncounterGrabAction
      encounter={encounter}
      onApply={onApply}
      currentUserId={currentUserId}
      isAdministrator={false}
    />
  );
  const renderer = render(view(original, "actor"));
  const details = screen.getByText("Agarrar e escapar").closest("details");
  if (details) details.open = true;
  fireEvent.change(screen.getByLabelText("Alvo próximo"), {
    target: { value: "holder" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Agarrar" }));
  expect(onApply).toHaveBeenLastCalledWith({
    type: "grab-maneuver",
    kind: "grab",
    actorId: "actor",
    targetId: "holder",
    expectedVersion: 3,
  });

  const held = changeEncounterGrabHold(original.state, "actor", {
    targetId: "holder",
    rank: 3,
    degree: 1,
    startedRound: 1,
    maintainedRound: 1,
    improvedGrab: false,
    improvedHold: false,
  });
  const next = {
    ...original,
    version: 4,
    state: applyEncounterEvent(held, { type: "advance-turn" }).state,
  };
  renderer.rerender(view(next, "stranger"));
  expect(screen.queryByRole("button", { name: "Escapar" })).toBeNull();
  renderer.rerender(view(next, "holder"));
  fireEvent.change(screen.getByLabelText("Perícia para escapar"), {
    target: { value: "acrobatics" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Escapar" }));
  expect(onApply).toHaveBeenLastCalledWith({
    type: "grab-maneuver",
    kind: "escape",
    actorId: "holder",
    holderId: "actor",
    skill: "acrobatics",
    expectedVersion: 4,
  });
});

it("renders the declaration for the active owner and restricts manual confirmation to the encounter GM", () => {
  const original = fixture();
  const onApply = vi.fn().mockResolvedValue(undefined);
  const view = (
    encounter: EncounterDocument,
    userId: string,
    isAdministrator = false,
  ) => (
    <EncounterReadyAction
      encounter={encounter}
      onApply={onApply}
      currentUserId={userId}
      isAdministrator={isAdministrator}
    />
  );
  const renderer = render(view(original, "actor"));
  const details = screen.getByText("Preparar ação").closest("details");
  if (details) details.open = true;
  fireEvent.change(screen.getByLabelText("Tipo de ação"), {
    target: { value: "move" },
  });
  fireEvent.change(screen.getByLabelText("O que você fará?"), {
    target: { value: "Ir à porta" },
  });
  fireEvent.change(screen.getByLabelText("Quando?"), {
    target: { value: "Ao ouvir o alarme" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Preparar" }));
  expect(onApply).toHaveBeenLastCalledWith({
    type: "ready-maneuver",
    operation: "declare",
    actorId: "actor",
    actionKind: "move",
    action: "Ir à porta",
    trigger: "Ao ouvir o alarme",
    expectedVersion: 3,
  });

  const next = {
    ...original,
    version: 4,
    state: applyEncounterEvent(
      setEncounterReady(original.state, "actor", {
        actionKind: "move",
        action: "Ir à porta",
        trigger: "Ao ouvir o alarme",
      }),
      { type: "advance-turn" },
    ).state,
  };
  renderer.rerender(view(next, "actor"));
  expect(
    screen.queryByRole("button", { name: "Registrar reação resolvida" }),
  ).toBeNull();
  renderer.rerender(view(next, "gm", true));
  fireEvent.click(
    screen.getByRole("button", { name: "Registrar reação resolvida" }),
  );
  expect(onApply).toHaveBeenLastCalledWith({
    type: "ready-maneuver",
    operation: "confirm-adjudicated",
    actorId: "actor",
    activeId: "holder",
    expectedVersion: 4,
  });
});

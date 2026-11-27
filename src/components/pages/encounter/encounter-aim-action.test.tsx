// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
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
import { fireEvent, render, screen } from "@testing-library/react";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterFeintAction } from "./encounter-feint-action";
import { EncounterAimAction } from "./encounter-aim-action";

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

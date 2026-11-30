// @vitest-environment jsdom
import React from "react";
import { render, screen } from "@testing-library/react";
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
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { createSessionState } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterTakedownAction } from "./encounter-takedown-action";

it("explains that a non-minion Interposer ended the chain without reporting a successful save", () => {
  const ready = applyEncounterEvent(createEncounterState("chain"), {
    type: "add-participant",
    participant: { id: "hero", userId: "owner", characterId: "sheet", label: "Herói", initiative: 10 },
  }).state;
  const state = applyEncounterEvent(ready, { type: "start-encounter" }).state;
  const encounter: EncounterDocument = {
    id: "chain",
    title: "Teste",
    state: {
      ...state,
      lastTakedown: {
        actorId: "hero", targetId: "guard", round: state.round,
        outcome: "hit", incapacitated: false, nonMinionTarget: true,
      },
    },
    session: createSessionState(),
    status: "active",
    version: 5,
    adminId: "gm",
    participantUserIds: ["owner"],
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
  render(<EncounterTakedownAction encounter={encounter} currentUserId="owner"
    isAdministrator={false} isApplying={false} onApply={vi.fn()} />);
  expect(screen.getByRole("status").textContent).toBe(
    "A sequência terminou porque o alvo atingido não era um capanga.",
  );
  expect(screen.queryByRole("button", { name: "Continuar ataque" })).toBeNull();
});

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
import { SESSION_EQUIPMENT_PRESETS } from "@/modules/character-assets/domain/session-equipment";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterDrawWeaponAction } from "./encounter-draw-weapon-action";

it("shows a stored weapon only to the active sheet owner and submits a versioned reference", () => {
  const preStart = applyEncounterEvent(createEncounterState("draw"), {
    type: "add-participant",
    participant: { id: "hero", userId: "owner", characterId: "sheet", label: "Hero", initiative: 10 },
  }).state;
  const state = applyEncounterEvent(preStart, { type: "start-encounter" }).state;
  const { profile, pointCost } = SESSION_EQUIPMENT_PRESETS["light-pistol"];
  const inventory = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero",
    kind: "character",
    equipmentAssets: [{ id: "asset", kind: "equipment", name: "Equipamento de treino", pointCost, profile }],
  }).state;
  const session = applySessionEvent(inventory, {
    type: "adjudicate-session-equipment",
    participantId: "hero",
    assetId: "asset",
    mode: "put-away",
  }).state;
  const encounter: EncounterDocument = {
    id: "draw",
    title: "Teste",
    state,
    session,
    status: "active",
    version: 3,
    adminId: "gm",
    participantUserIds: ["owner", "observer"],
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
  const apply = vi.fn().mockResolvedValue(undefined);
  const control = (currentUserId: string, isApplying = false) => (
    <EncounterDrawWeaponAction encounter={encounter} currentUserId={currentUserId}
      isAdministrator={false} isApplying={isApplying} onApply={apply} />
  );
  const { rerender } = render(control("observer"));
  expect(screen.queryByRole("button")).toBeNull();
  rerender(control("owner", true));
  expect(screen.getByRole("button", { name: "Sacar Equipamento de treino" }))
    .toHaveProperty("disabled", true);
  rerender(control("owner"));
  fireEvent.click(screen.getByRole("button", { name: "Sacar Equipamento de treino" }));
  expect(apply).toHaveBeenCalledTimes(1);
  expect(apply).toHaveBeenCalledWith({
    type: "draw-session-weapon",
    participantId: "hero",
    assetId: "asset",
    expectedVersion: 3,
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import type { User } from "firebase/auth";
import { describe, expect, it } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import {
  EncounterDevicePanel,
  getDeviceAdjudicationOptions,
} from "./encounter-device-panel";

describe("EncounterDevicePanel", () => {
  it("shows only character-backed session participants to the encounter GM", () => {
    const seed = applyEncounterEvent(createEncounterState("demo"), {
      type: "add-participant",
      participant: {
        id: "hero",
        characterId: "sheet",
        label: "Heroína",
        initiative: 10,
      },
    }).state;
    const state = applyEncounterEvent(seed, {
      type: "add-participant",
      participant: {
        id: "object",
        kind: "object",
        label: "Objeto de cenário",
        initiative: 0,
      },
    }).state;
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero",
      kind: "character",
    }).state;
    const markup = renderToStaticMarkup(
      <EncounterDevicePanel
        encounter={{
          id: "demo",
          state,
          session,
          adminId: "gm",
          title: "Demo",
          status: "active",
          participantUserIds: [],
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        }}
        user={{ uid: "gm" } as User}
      />,
    );
    expect(markup).toContain("Devices do encontro");
    expect(markup).toContain("Heroína");
    expect(markup).not.toContain("Objeto de cenário");
  });

  it("keeps the UI choices aligned with ordinary, easily removable, damaged and destroyed states", () => {
    const row = {
      id: "d",
      name: "D",
      condition: "intact" as const,
      removability: "removable" as const,
      indestructible: false,
    };
    expect(getDeviceAdjudicationOptions(row, true)).not.toContain(
      "disarm-or-grab",
    );
    expect(
      getDeviceAdjudicationOptions(
        { ...row, removability: "easily-removable", indestructible: true },
        true,
      ),
    ).toEqual(["off-action-loss", "defeated-removal", "disarm-or-grab"]);
    expect(
      getDeviceAdjudicationOptions({ ...row, condition: "lost" }, true),
    ).toEqual(["recover", "repair-or-replace"]);
    expect(
      getDeviceAdjudicationOptions({ ...row, condition: "destroyed" }, true),
    ).toEqual(["repair-or-replace"]);
  });
});

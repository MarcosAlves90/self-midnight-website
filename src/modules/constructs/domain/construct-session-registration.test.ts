import { describe, expect, it } from "vitest";

import {
  applySessionEvent,
  createSessionState,
  getSessionAbsentAbilityIds,
  type BaseAbilityRankSnapshot,
} from "@/modules/session-state";
import { createConstructParticipantRegistrationEvent } from "./construct-session-registration";
import type { CharacterConstructProfile } from "./types";

const automaton: CharacterConstructProfile = {
  kind: "construct",
  absentAbilities: "intellect-presence",
  noStamina: true,
  fortitudeImmunity: true,
};

const immobileIntellect: CharacterConstructProfile = {
  kind: "construct",
  absentAbilities: "strength-agility",
  noStamina: true,
  fortitudeImmunity: true,
};

const baseAbilityRanks = {
  FOR: 1,
  VIG: 0,
  AGI: 1,
  DES: 2,
  LUT: 3,
  INT: 4,
  PRO: 5,
  PRE: 6,
} satisfies BaseAbilityRankSnapshot;

describe("createConstructParticipantRegistrationEvent", () => {
  it("creates a character registration that feeds automaton absences to session-state", () => {
    const event = createConstructParticipantRegistrationEvent({
      participantId: "construct-automaton",
      profile: automaton,
    });

    expect(event).toEqual({
      type: "register-participant",
      participantId: "construct-automaton",
      kind: "character",
      noStamina: true,
      absentAbilities: ["VIG", "INT", "PRE"],
    });
    const state = applySessionEvent(createSessionState(), event).state;
    expect(getSessionAbsentAbilityIds(state, "construct-automaton")).toEqual([
      "VIG",
      "INT",
      "PRE",
    ]);
  });

  it("preserves base ranks while registering an immobile intellect", () => {
    const event = createConstructParticipantRegistrationEvent({
      participantId: "construct-computer",
      profile: immobileIntellect,
      baseAbilityRanks,
    });

    expect(event).toMatchObject({
      type: "register-participant",
      kind: "character",
      absentAbilities: ["FOR", "VIG", "AGI"],
      baseAbilityRanks,
    });
    expect(baseAbilityRanks).toEqual({
      FOR: 1,
      VIG: 0,
      AGI: 1,
      DES: 2,
      LUT: 3,
      INT: 4,
      PRO: 5,
      PRE: 6,
    });
  });

  it("rejects invalid profiles before creating a session event", () => {
    expect(() =>
      createConstructParticipantRegistrationEvent({
        participantId: "construct-invalid",
        profile: {
          kind: "construct",
          absentAbilities: "presence-only",
          noStamina: false,
          fortitudeImmunity: false,
        },
      }),
    ).toThrow("construct profile is invalid");
  });
});

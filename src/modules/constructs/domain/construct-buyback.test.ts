import { describe, expect, it } from "vitest";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { calculatePowerPointBreakdown } from "@/modules/character-build";
import { applySessionEvent, createSessionState, getSessionMovementRestriction } from "@/modules/session-state";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import { getRegisteredConstructProfile } from "@/modules/encounter-session-state/domain/execute-encounter-construct-command";
import { createConstructParticipantRegistrationEvent } from "./construct-session-registration";
import { purchaseConstructAbility } from "./construct-buyback";
import type { CharacterConstructProfile } from "./types";

const profile: CharacterConstructProfile = { kind: "construct", absentAbilities: "strength-agility", noStamina: true, fortitudeImmunity: true };

function getSession(construct: CharacterConstructProfile) {
  return applySessionEvent(createSessionState(), createConstructParticipantRegistrationEvent({
    participantId: "construct", profile: construct,
  })).state;
}

describe("Construct ability buyback", () => {
  it("buys from −5 atomically and cannot purchase Vigor or an existing trait", () => {
    const attributes = INITIAL_ATTRIBUTES.map((row) => ({ ...row, value: row.id === "FOR" ? 17 : 0 }));
    const patch = purchaseConstructAbility(profile, attributes, "FOR")!;
    expect(patch.attributes.find(({ id }) => id === "FOR")?.value).toBe(-4);
    expect(patch.constructProfile.restoredAbilities).toEqual(["FOR"]);
    expect(attributes.find(({ id }) => id === "FOR")?.value).toBe(17);
    expect(purchaseConstructAbility(patch.constructProfile, patch.attributes, "FOR")).toBeUndefined();
    expect(purchaseConstructAbility(profile, attributes, "VIG" as never)).toBeUndefined();
    expect(purchaseConstructAbility(profile, attributes.filter(({ id }) => id !== "FOR"), "FOR")).toBeUndefined();
    const budget = {
      powerLevel: 1, extraPoints: 0, defenses: { esquiva: 0, aparar: 0, fortitude: 0, resistencia: 0, vontade: 0 },
      skills: [], advantages: [], powers: [],
    };
    expect(calculatePowerPointBreakdown({ ...budget, constructProfile: profile, attributes }).spentByCategory.attributes).toBe(0);
    expect(calculatePowerPointBreakdown({ ...budget, ...patch }).spentByCategory.attributes).toBe(2);
  });

  it.each(["FOR", "AGI"] as const)("keeps a construct immobile after restoring %s alone", (id) => {
    const entered = JSON.parse(JSON.stringify(getSession({ ...profile, restoredAbilities: [id] })));
    expect(getRegisteredConstructProfile(entered, "construct")?.restoredAbilities).toEqual([id]);
    expect(getSessionMovementRestriction(entered, "construct")).toBe("immobile");
    expect(() => assertSessionActionAllowed(entered, "construct", "standard", "physical")).toThrow("physical actions");
    expect(() => assertSessionActionAllowed(entered, "construct", "move", "mental")).not.toThrow();
  });

  it("allows physical actions after both abilities are bought, but retains no Stamina", () => {
    const entered = getSession({ ...profile, restoredAbilities: ["FOR", "AGI"] });
    expect(getRegisteredConstructProfile(entered, "construct")).toMatchObject({ noStamina: true, fortitudeImmunity: true, restoredAbilities: ["FOR", "AGI"] });
    expect(getSessionMovementRestriction(entered, "construct")).toBe("normal");
    expect(() => assertSessionActionAllowed(entered, "construct", "move", "physical")).not.toThrow();
  });
});

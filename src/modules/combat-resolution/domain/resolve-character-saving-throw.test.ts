import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import type { SessionState } from "../../session-state";
import { resolveCharacterSavingThrowOutcome } from "./resolve-character-saving-throw";
import type { CharacterSavingThrowRequest } from "./types";

const character = {
  attributes: [
    { id: "VIG", value: 3 },
    { id: "PRO", value: 2 },
    { id: "INT", value: 1 },
    { id: "PRE", value: 1 },
  ],
  defenses: {
    aparar: 2,
    esquiva: 1,
    fortitude: 2,
    resistencia: 3,
    vontade: 2,
  },
};

function sessionWithAbsentAbilities(
  absentAbilities: readonly (
    | "FOR"
    | "VIG"
    | "AGI"
    | "DES"
    | "LUT"
    | "INT"
    | "PRO"
    | "PRE"
  )[],
): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
    absentAbilities,
  }).state;
}

function request(
  save: CharacterSavingThrowRequest["save"],
  session?: SessionState,
): CharacterSavingThrowRequest {
  return {
    attackerId: "villain-1",
    targetId: "hero-1",
    effectId: "affliction-1",
    save,
    difficulty: { label: "CD", value: 15, kind: "cd" },
    modifiers: [{ label: "Efeito", value: 1 }],
    character,
    ...(session === undefined ? {} : { session, participantId: "hero-1" }),
  };
}

describe("resolveCharacterSavingThrowOutcome", () => {
  it("fails Fortitude automatically when Vigor is absent without rolling", () => {
    const session = sessionWithAbsentAbilities(["VIG"]);
    let rolls = 0;

    const result = resolveCharacterSavingThrowOutcome(
      request("fortitude", session),
      () => {
        rolls += 1;
        return 20;
      },
    );

    expect(result).toMatchObject({
      kind: "automatic-failure",
      absentAbilities: ["VIG"],
      outcome: "failed",
    });
    expect(result).not.toHaveProperty("result.savingThrow.check");
    expect(rolls).toBe(0);
  });

  it.each(["INT", "PRO", "PRE"] as const)(
    "fails Will automatically when %s is absent without rolling",
    (abilityId) => {
      const session = sessionWithAbsentAbilities([abilityId]);
      let rolls = 0;

      const result = resolveCharacterSavingThrowOutcome(
        request("vontade", session),
        () => {
          rolls += 1;
          return 20;
        },
      );

      expect(result).toMatchObject({
        kind: "automatic-failure",
        absentAbilities: [abilityId],
        outcome: "failed",
      });
      expect(rolls).toBe(0);
    },
  );

  it("keeps Resistance eligible when Vigor is absent because Toughness remains available", () => {
    const result = resolveCharacterSavingThrowOutcome(
      request("resistencia", sessionWithAbsentAbilities(["VIG"])),
      () => 20,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      expect(result.result.savingThrow.outcome).toBe("resisted");
      expect(result.result.savingThrow.check.request.d20).toBe(20);
    }
  });

  it("delegates an eligible saving throw to the legacy resolver", () => {
    const result = resolveCharacterSavingThrowOutcome(
      request("fortitude", sessionWithAbsentAbilities([])),
      () => 20,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      expect(result.result.savingThrow.request.save).toBe("fortitude");
      expect(result.result.savingThrow.outcome).toBe("resisted");
    }
  });
});

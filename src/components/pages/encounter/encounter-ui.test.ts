import { describe, expect, it } from "vitest";
import { createCharacterEncounterParticipantId } from "@/modules/encounter-state";
import {
  getEncounterActorParticipantId,
  getUserDisplayName,
  parseEncounterInitiative,
} from "./encounter-ui";

describe("encounter UI adapter", () => {
  it("prefers the display name and falls back to email or id", () => {
    expect(
      getUserDisplayName({
        id: "user-1",
        displayName: " Jogador ",
        email: "jogador@example.com",
      }),
    ).toBe("Jogador");
    expect(
      getUserDisplayName({
        id: "user-2",
        displayName: "",
        email: "jogador2@example.com",
      }),
    ).toBe("jogador2@example.com");
  });

  it("parses signed integer initiative values and rejects invalid input", () => {
    expect(parseEncounterInitiative(" 12 ")).toBe(12);
    expect(parseEncounterInitiative("-2")).toBe(-2);
    expect(parseEncounterInitiative("12.5")).toBeNull();
    expect(parseEncounterInitiative(" ")).toBeNull();
    expect(parseEncounterInitiative("NaN")).toBeNull();
  });

  it("resolves the active participant key for an account-owned character", () => {
    const participantId = createCharacterEncounterParticipantId(
      "user-1",
      "character-a",
    );
    expect(
      getEncounterActorParticipantId(
        {
          activeParticipantId: participantId,
          participants: {
            [participantId]: {
              id: participantId,
              userId: "user-1",
              label: "Hero A",
              initiative: 10,
            },
          },
        },
        "user-1",
      ),
    ).toBe(participantId);
  });
});

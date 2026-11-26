/* @vitest-environment jsdom */
import { LocalCharacterRepository } from "./local-character-repo";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LocalEncounterRepository,
  resetLocalEncounterRepositoryForTests,
} from "./local-encounter-repo";
import {
  resistanceCommand,
  resistanceFixture,
  resistanceCharacter,
} from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";

const storageKey = "midnight-local-encounters";
afterEach(() => {
  localStorage.removeItem(storageKey);
  resetLocalEncounterRepositoryForTests();
});

describe("Extra Effort resistance local repository", () => {
  it("persists a single paid result and rejects concurrent and reopened replay", async () => {
    const before = resistanceFixture();
    await new LocalCharacterRepository("owner-1").saveCharacter(
      resistanceCharacter(),
      "char-target",
    );
    localStorage.setItem(storageKey, JSON.stringify([before]));
    const owner = new LocalEncounterRepository("owner-1", false);
    const other = new LocalEncounterRepository("admin", true);
    const roll = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      await expect(
        other.applyEvent(before.id, resistanceCommand),
      ).rejects.toThrow();
      expect(roll).not.toHaveBeenCalled();
      const results = await Promise.allSettled([
        owner.applyEvent(before.id, resistanceCommand),
        owner.applyEvent(before.id, resistanceCommand),
      ]);
      expect(results.map(({ status }) => status)).toEqual([
        "fulfilled",
        "rejected",
      ]);
      expect(roll).toHaveBeenCalledTimes(1);
      const persisted = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      expect(persisted[0]).toMatchObject({
        version: 4,
        state: { afflictionRecoverySchedule: { pending: [] } },
        session: {
          participants: {
            target: {
              extraEffort: { usedTurnKey: "1:target", pendingFatigue: 1 },
            },
          },
        },
      });
      localStorage.setItem(storageKey, JSON.stringify(persisted, null, 2));
      resetLocalEncounterRepositoryForTests();
      const reopened = new LocalEncounterRepository("owner-1", false);
      await expect(
        reopened.applyEvent(before.id, resistanceCommand),
      ).rejects.toThrow();
      expect(roll).toHaveBeenCalledTimes(1);
    } finally {
      roll.mockRestore();
    }
  });
});

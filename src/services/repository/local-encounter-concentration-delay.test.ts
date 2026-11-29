/* @vitest-environment jsdom */
import { concentrationDelayFixture } from "@/test/fixtures/concentration-delay";
import { afterEach, describe, expect, it } from "vitest";
import {
  LocalEncounterRepository,
  resetLocalEncounterRepositoryForTests,
} from "./local-encounter-repo";

const storageKey = "midnight-local-encounters";
afterEach(() => {
  localStorage.removeItem(storageKey);
  resetLocalEncounterRepositoryForTests();
});

describe("local concentration deadlines on Delay", () => {
  it.each([true, false])(
    "persistently retires only missed deadlines (wraps=%s)",
    async (wraps) => {
      const { document, owner, caster, targetId, delay, activate } =
        concentrationDelayFixture(wraps);
      localStorage.setItem(storageKey, JSON.stringify([document]));
      const encounter = await new LocalEncounterRepository(
        caster,
        false,
      ).applyEvent(document.id, delay);
      expect(encounter.state.round).toBe(wraps ? 3 : 2);
      expect(encounter.state.activeParticipantId).toBe(targetId);
      expect(encounter.state.nullifySuppressions).toHaveLength(wraps ? 0 : 1);
      expect(encounter.state.concentrationWeakens).toHaveLength(wraps ? 0 : 1);
      expect(encounter.state.concentrationAfflictions).toHaveLength(
        wraps ? 0 : 1,
      );
      expect(encounter.session?.participants[targetId]).toEqual(
        document.session?.participants[targetId],
      );
      const persisted = JSON.parse(localStorage.getItem(storageKey)!)[0];
      expect(persisted.state.nullifySuppressions).toEqual(
        encounter.state.nullifySuppressions,
      );
      const protection = new LocalEncounterRepository(owner, false).applyEvent(
        document.id,
        activate,
      );
      if (wraps) {
        const updated = await protection;
        expect(
          updated.session?.participants[targetId].protectionEffects?.[0].status,
        ).toBe("active");
      } else {
        await expect(protection).rejects.toThrow(/suprimida/);
      }
    },
  );
});

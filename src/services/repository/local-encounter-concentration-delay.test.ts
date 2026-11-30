/* @vitest-environment jsdom */
import { concentrationDelayFixture } from "@/test/fixtures/concentration-delay";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LocalEncounterRepository,
  resetLocalEncounterRepositoryForTests,
} from "./local-encounter-repo";

const storageKey = "midnight-local-encounters";
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem(storageKey);
  resetLocalEncounterRepositoryForTests();
});

describe("local concentration deadlines on Delay", () => {
  it.each([true, false])(
    "persistently retires only missed deadlines (wraps=%s)",
    async (wraps) => {
      const { document, owner, caster, targetId, delay, activate, reactivate } =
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
      const ownerRepo = new LocalEncounterRepository(owner, false);
      if (!wraps) {
        await expect(
          ownerRepo.applyEvent(document.id, activate),
        ).rejects.toThrow(/suprimida/);
        const roll = vi
          .spyOn(Math, "random")
          .mockReturnValueOnce(0)
          .mockReturnValueOnce(0.99);
        const released = await ownerRepo.applyEvent(document.id, reactivate);
        expect(released.state.nullifySuppressions).toEqual([]);
        expect(
          released.session?.participants[targetId].extraEffort.usedTurnKey,
        ).toBe(reactivate.turnKey);
        expect(released.version).toBe(encounter.version + 1);
        const replay = await ownerRepo.applyEvent(document.id, reactivate);
        expect(replay.version).toBe(released.version);
        expect(roll).toHaveBeenCalledTimes(2);
      }
      const updated = await ownerRepo.applyEvent(document.id, activate);
      expect(
        updated.session?.participants[targetId].protectionEffects?.[0].status,
      ).toBe("active");
    },
  );
});

it.each([true, false])("reconciles movement after local Delay without charging anybody (wraps=%s)", async (wraps) => {
  const { movementDelayFixture } = await import("@/test/fixtures/concentration-delay");
  const { listChargeMovementModes, getGroundMovementRank } =
    await import("@/modules/encounter-session-state/application/prepare-ground-charge");
  const { document, caster, targetId, delay } = movementDelayFixture(wraps);
  localStorage.setItem(storageKey, JSON.stringify([document]));
  const updated = await new LocalEncounterRepository(caster, false).applyEvent(document.id, delay);
  expect(updated.state.actionsByParticipant[targetId]).toMatchObject({ standard: 1, move: 1, free: 1 });
  const sheet = { powers: [] };
  expect(listChargeMovementModes(sheet, { session: updated.session!, participantId: targetId }).map(({ mode }) => mode))
    .toEqual(["ground", "flight"]);
  expect(getGroundMovementRank(sheet, { session: updated.session!, participantId: delay.participantId }))
    .toBe(wraps ? 0 : 2);
  const persisted = JSON.parse(localStorage.getItem(storageKey)!)[0];
  expect(persisted.session.participants[targetId].movementEffects[0].status).toBe("active");
});

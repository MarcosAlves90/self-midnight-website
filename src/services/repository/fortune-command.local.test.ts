import { afterEach, describe, expect, it, vi } from "vitest";
import {
  resistanceCharacter, resistanceFixture,
} from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";
import { LocalCharacterRepository } from "./local-character-repo";
import { LocalEncounterRepository, resetLocalEncounterRepositoryForTests } from "./local-encounter-repo";

const key = "midnight-local-encounters";

afterEach(() => {
  resetLocalEncounterRepositoryForTests();
  vi.unstubAllGlobals();
});

describe("Fortune in the local repository", () => {
  it("rejects mismatched owners, permits exactly one concurrent commit and rehydrates the saved benefit", async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("localStorage", {
      getItem: (name: string) => storage.get(name) ?? null,
      setItem: (name: string, value: string) => storage.set(name, value),
      removeItem: (name: string) => storage.delete(name),
    });
    const encounter = resistanceFixture(false, false);
    const sheet = resistanceCharacter();
    await new LocalCharacterRepository("owner-1").saveCharacter({
      ...sheet, advantages: [{ id: "luck", advantageId: "sortudo_iniciante", ranks: 1 }],
      skills: [{ id: "TECNOLOGIA", name: "Tecnologia", attribute: "INT", value: 0 }],
    }, sheet.id);
    storage.set(key, JSON.stringify([encounter], null, 2));
    resetLocalEncounterRepositoryForTests();
    const owner = new LocalEncounterRepository("owner-1", false);
    const other = new LocalEncounterRepository("caster-1", false);
    const command = { type: "beginners-luck", actorId: "target", skillId: "TECNOLOGIA", expectedVersion: encounter.version } as const;
    await expect(other.applyFortuneCommand(encounter.id, command)).rejects.toThrow(/titular/);
    expect((await owner.listFortuneOptions(encounter.id, "target")).beginnersLuckSkills.find(({ id }) => id === "TECNOLOGIA"))
      .toBeDefined();
    const results = await Promise.allSettled([
      owner.applyFortuneCommand(encounter.id, command), owner.applyFortuneCommand(encounter.id, command),
    ]);
    expect(results.map((entry) => entry.status).sort()).toEqual(["fulfilled", "rejected"]);
    const saved = JSON.parse(storage.get(key)!) as Array<typeof encounter>;
    expect(saved[0].session?.participants.target.heroPoints).toBe(0);
    expect(saved[0].session?.fortuneScene?.beginnersLuck).toEqual([{ participantId: "target", skillId: "TECNOLOGIA" }]);
    storage.set(key, JSON.stringify(saved, null, 2));
    resetLocalEncounterRepositoryForTests();
    const reopened = new LocalEncounterRepository("owner-1", false);
    expect((await reopened.listFortuneOptions(encounter.id, "target")).beginnersLuckSkills.find(({ id }) => id === "TECNOLOGIA"))
      .toBeUndefined();
    await expect(reopened.applyFortuneCommand(encounter.id, command)).rejects.toThrow(/mudou/);
  });
});

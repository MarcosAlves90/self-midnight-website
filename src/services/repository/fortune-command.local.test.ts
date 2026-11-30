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

it("uses the greatest Inspire bonus once after local reload and expires it when its source begins a turn", async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("window", { addEventListener: () => undefined });
  vi.stubGlobal("localStorage", {
    getItem: (name: string) => storage.get(name) ?? null,
    setItem: (name: string, value: string) => storage.set(name, value),
    removeItem: (name: string) => storage.delete(name),
  });
  const { applyEncounterEvent, createEncounterState } = await import("@/modules/encounter-state");
  const { applySessionEvent } = await import("@/modules/session-state");
  const encounter = resistanceFixture(false, false);
  const sheet = resistanceCharacter();
  const caster = { ...sheet, id: "char-caster", userId: "caster-1", defenses: {
    ...sheet.defenses!, resistencia: 5,
  } };
  let state = createEncounterState(encounter.id);
  for (const [participantId, position] of [
    ["target", { x: 0, y: 0 }], ["caster", { x: 10, y: 0 }],
  ] as const) {
    state = applyEncounterEvent(state, { type: "add-participant",
      participant: { ...encounter.state.participants[participantId], position },
    }).state;
  }
  state = applyEncounterEvent(state, { type: "add-participant",
    participant: { id: "friend", userId: "friend-uid", characterId: "friend-sheet", label: "Amigo", initiative: 0 },
  }).state;
  encounter.state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  encounter.participantUserIds = [...encounter.participantUserIds, "friend-uid"];
  encounter.session = applySessionEvent(encounter.session!, {
    type: "register-participant", kind: "character", participantId: "friend",
  }).state;
  encounter.session = { ...encounter.session, fortuneScene: { inspirations: [
    { actorId: "friend", allyIds: ["caster"], rank: 3, active: true },
    { actorId: "minor-support", allyIds: ["caster"], rank: 2, active: true },
  ] } };
  await new LocalCharacterRepository("owner-1").saveCharacter({ ...sheet, powers: [{
    id: "blast", name: "Rajada", rank: 5, modifiers: [], descriptors: [], effects: [
      { id: "dano", name: "Dano", baseCost: 1, description: "", category: "ataque", action: "padrao", range: "distancia", duration: "instantaneo" },
    ],
  }] }, sheet.id);
  await new LocalCharacterRepository("caster-1").saveCharacter(caster, caster.id);
  await new LocalCharacterRepository("friend-uid").saveCharacter(sheet, "friend-sheet");
  storage.set(key, JSON.stringify([encounter], null, 2));
  resetLocalEncounterRepositoryForTests();
  const owner = new LocalEncounterRepository("owner-1", false);
  const roll = vi.spyOn(Math, "random").mockReturnValueOnce(0.75).mockReturnValueOnce(0.45).mockReturnValue(0.6);
  try {
    const result = await owner.executeDamageAttack(encounter.id, {
      powerId: "blast", effectId: "dano", targetId: "caster",
    });
    expect(result.summary).toMatchObject({ resistance: { total: 18, outcome: "failed", difficultyClass: 20 } });
    const saved = JSON.parse(storage.get(key)!) as Array<typeof encounter>;
    expect(saved[0].session?.fortuneScene?.inspirations).toHaveLength(2);
    storage.set(key, JSON.stringify(saved, null, 2));
    resetLocalEncounterRepositoryForTests();
    const gm = new LocalEncounterRepository("admin", true);
    await gm.applyEvent(encounter.id, { type: "advance-turn" });
    const advanced = await gm.applyEvent(encounter.id, { type: "advance-turn" });
    expect(advanced.state.activeParticipantId).toBe("friend");
    expect(advanced.session?.fortuneScene?.inspirations?.map(({ active }) => active)).toEqual([false, true]);
  } finally {
    roll.mockRestore();
  }
});

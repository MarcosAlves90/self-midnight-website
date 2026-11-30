import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Power } from "@/modules/powers";
import { applyEncounterEvent } from "@/modules/encounter-state";
import {
  resistanceCharacter, resistanceFixture,
} from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";
import { LocalCharacterRepository } from "./local-character-repo";
import { LocalEncounterRepository, resetLocalEncounterRepositoryForTests } from "./local-encounter-repo";

const power: Power = {
  id: "pulse", name: "Pulso Neural", rank: 5, descriptors: [], modifiers: [],
  effects: [{ id: "aflicao", name: "Aflição", description: "", category: "ataque", baseCost: 1,
    action: "padrao", range: "distancia", duration: "instantaneo" }],
  effectOptions: { aflicao: {
    aflicaoResistencia: "vontade", aflicaoGrau1: "tonto", aflicaoGrau2: "atordoado", aflicaoGrau3: "incapacitado",
  } },
};
const input = { powerId: "pulse", effectId: "aflicao", targetId: "caster" };
const key = "midnight-local-encounters";
let storage: Map<string, string>;

beforeEach(() => {
  storage = new Map<string, string>();
  vi.stubGlobal("window", { addEventListener: () => undefined });
  vi.stubGlobal("localStorage", {
    getItem: (name: string) => storage.get(name) ?? null,
    setItem: (name: string, value: string) => storage.set(name, value),
    removeItem: (name: string) => storage.delete(name),
  });
});
afterEach(() => {
  resetLocalEncounterRepositoryForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function load(blocked: boolean) {
  const encounter = resistanceFixture(false, false);
  for (const [participantId, x] of [["target", 0], ["caster", 150]] as const) {
    encounter.state = applyEncounterEvent(encounter.state, {
      type: "set-position", participantId, position: { x, y: 0 },
    }).state;
  }
  encounter.state = applyEncounterEvent(encounter.state, {
    type: "set-direct-attack-visibility", attackerId: "target", targetId: "caster",
    expectedVersion: encounter.version, cover: blocked ? "complete" : "partial", concealment: "none",
  }).state;
  const character = resistanceCharacter();
  await new LocalCharacterRepository("owner-1").saveCharacter({
    ...character, powers: [power], attributes: character.attributes.map((attribute) =>
      attribute.id === "DES" ? { ...attribute, value: 4 } : attribute),
  }, "char-target");
  await new LocalCharacterRepository("caster-1").saveCharacter(character, "char-caster");
  storage.set(key, JSON.stringify([encounter], null, 2));
  resetLocalEncounterRepositoryForTests();
  const repository = new LocalEncounterRepository("owner-1", false);
  return { id: encounter.id, repository };
}

describe("local spatial parity", () => {
  it("uses the rehydrated map exactly once and saves a verified medium-range check", async () => {
    const { id, repository } = await load(false);
    const die = vi.spyOn(Math, "random").mockReturnValueOnce(0.85).mockReturnValueOnce(0.8);
    const result = await repository.executeAfflictionAttack(id, input);
    expect(result.summary).toMatchObject({ spatialAssessment: "verified", attackTotal: 18 });
    expect(die).toHaveBeenCalledTimes(2);
    expect(JSON.parse(storage.get(key)!)[0].state.directAttackVisibility).toEqual(result.encounter.state.directAttackVisibility);
  });

  it("does not write or spend a die behind complete cover after reload", async () => {
    const { id, repository } = await load(true);
    const before = storage.get(key);
    const die = vi.spyOn(Math, "random");
    await expect(repository.executeAfflictionAttack(id, input)).rejects.toThrow(/alvo não está disponível/);
    expect(die).not.toHaveBeenCalled();
    expect(storage.get(key)).toBe(before);
  });
});

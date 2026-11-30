import { describe, expect, it } from "vitest";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { collectSessionAttackModifiers, endSessionScene } from "@/modules/session-state";
import { createCharacterDefenseTarget } from "@/modules/combat-resolution";
import { projectCharacterDefenses } from "@/modules/character-defense";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { advanceEncounterTurn } from "../domain/advance-encounter-turn";
import { executeFavoredEnvironment, type FavoredEnvironmentCommand } from "./execute-favored-environment";

const choice = {
  type: "favored-environment", expectedVersion: 3, participantId: "actor", operation: "choose",
  mode: "attack", confirmedEnvironment: { environment: "underwater" },
} as const satisfies FavoredEnvironmentCommand;

function fixture() {
  const f = disarmFixture();
  return { ...f, actor: { ...f.actor, advantages: [{ id: "water", advantageId: "ambiente_favorito", ranks: 1,
    favoredEnvironmentFocus: { environment: "underwater" as const } }] } };
}

describe("Favored Environment (Deluxe p. 136)", () => {
  it("adds +2 on attacks only, preserves it during other turns, expires before actor's new turn", () => {
    const f = fixture();
    const applied = executeFavoredEnvironment(f.encounter, f.session, choice, f.actor);
    const request = { attackerId: "actor", targetId: "holder", range: "close" } as const;
    const bonus = { label: "Ambiente Favorito", value: 2 };
    expect(collectSessionAttackModifiers(applied, request)).toContainEqual(bonus);
    expect(collectSessionAttackModifiers(applied, { ...request, attackerId: "holder" })).not.toContainEqual(bonus);
    expect(createCharacterDefenseTarget({ character: f.actor, defense: "aparar",
      participantId: "actor", session: applied }).value).toBe(16);
    let next = advanceEncounterTurn(f.encounter, JSON.parse(JSON.stringify(applied)));
    expect(collectSessionAttackModifiers(next.session, request)).toContainEqual(bonus);
    for (let steps = 0; next.encounter.activeParticipantId !== "actor" && steps < 5; steps += 1)
      next = advanceEncounterTurn(next.encounter, next.session);
    expect(next.encounter.activeParticipantId).toBe("actor");
    expect(collectSessionAttackModifiers(next.session, request)).not.toContainEqual(bonus);
    expect(endSessionScene(applied).participants.actor.favoredEnvironmentStance).toBeUndefined();
  });

  it("uses +2 only for active defenses including Defend, never Dodge resistance or defenseless", () => {
    const f = fixture();
    const applied = executeFavoredEnvironment(f.encounter, f.session, { ...choice, mode: "active-defense" }, f.actor);
    const shared = { character: f.actor, session: applied, participantId: "actor" };
    expect(createCharacterDefenseTarget({ ...shared, defense: "aparar", encounterDefending: true }))
      .toMatchObject({ value: 18, defendCheck: { rank: 8 } });
    expect(createCharacterDefenseTarget({ ...shared, defense: "esquiva" }).value).toBe(12);
    expect(createCharacterDefenseTarget({ ...shared, defense: "fortitude" }).value).toBe(10);
    expect(createCharacterDefenseTarget({ ...shared, defense: "aparar", encounterDefenseless: true }).value).toBe(10);
    expect(projectCharacterDefenses({ attributes: f.actor.attributes, ...shared }).esquiva.total).toBe(0);
    expect(collectSessionAttackModifiers(applied, { attackerId: "actor", targetId: "holder", range: "close" }))
      .not.toContainEqual({ label: "Ambiente Favorito", value: 2 });
  });

  it("enforces an exact match, natural start of turn and one choice even after leaving", () => {
    const f = fixture();
    expect(() => executeFavoredEnvironment(f.encounter, f.session,
      { ...choice, confirmedEnvironment: { environment: "space" } }, f.actor)).toThrow(/corresponder/);
    expect(() => executeFavoredEnvironment(f.encounter, f.session, choice, { ...f.actor, userId: "other" }))
      .toThrow(/vinculada/);
    const spent = applyEncounterEvent(f.encounter, { type: "spend-action", participantId: "actor", actionType: "standard" }, f.session).state;
    expect(() => executeFavoredEnvironment(spent, f.session, choice, f.actor)).toThrow(/antes de agir/);
    const applied = executeFavoredEnvironment(f.encounter, f.session, choice, f.actor);
    const abandoned = executeFavoredEnvironment({ ...f.encounter, activeParticipantId: "holder" }, applied,
      { type: "favored-environment", operation: "leave", expectedVersion: 4, participantId: "actor" }, f.actor);
    expect(abandoned.participants.actor.favoredEnvironmentStance).toEqual({ mode: "attack", round: f.encounter.round, present: false });
    expect(() => executeFavoredEnvironment(f.encounter, abandoned, { ...choice, mode: "active-defense" }, f.actor))
      .toThrow(/já foi escolhido/);
  });
});

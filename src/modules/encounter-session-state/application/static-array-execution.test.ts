import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { describe, expect, it, vi } from "vitest";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { EFFECTS } from "@/lib/powers/effects";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import { selectStaticArray } from "@/modules/power-uses/domain/static-alternate-effects";
import type { Power } from "@/modules/powers";
import { executeCharacterCure, listCharacterCureOptions } from "./execute-character-cure";
import { listCharacterDamageAttackOptions } from "./execute-character-damage-attack";
import { projectEncounterPowerOptions } from "./project-encounter-power-options";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const power = (effectId: string, rank: number): Power => ({
  id: effectId + "-member", name: effectId, rank,
  effects: [EFFECTS.find((row) => row.id === effectId)!], modifiers: [], descriptors: ["energia"],
});

describe("the same static selection gates lists and actual encounter consumers", () => {
  it("admits Cure only when its member is active, uses normal action and permits return on next turn", () => {
    const fixture = disarmFixture();
    const f = { ...fixture, session: applySessionEvent(fixture.session, {
      type: "apply-condition",
      condition: { id: "holder-staggered", participantId: "holder", conditionId: "abatido",
        label: "Abatido", duration: { kind: "until-recovery" }, components: ["condition"] },
    }).state };
    const main = { ...power("dano", 8), alternatives: [power("cura", 3)] };
    const actor = { ...f.actor, skills: INITIAL_SKILLS.filter(({ id }) => id === "TRATAMENTO")
      .map((skill) => ({ ...skill, value: 4 })), powers: [main] };
    const choice = {
      type: "select-static-array", expectedVersion: 3, participantId: "actor",
      arrayId: main.id, memberId: "cura-member",
    } as const;
    const get = (state = f.encounter) => projectEncounterPowerOptions(state, f.session, "actor", actor);
    expect(listCharacterDamageAttackOptions(get()).map(({ powerId }) => powerId)).toEqual([main.id]);
    expect(listCharacterCureOptions(get()).cures).toEqual([]);
    const dice = vi.fn(() => 15);
    const target = { actorId: "actor", targetId: "holder", powerId: "cura-member", effectId: "cura" };
    expect(() => executeCharacterCure(f.encounter, f.session, { ...target, actorCharacter: get() }, dice)).toThrow();
    expect(dice).not.toHaveBeenCalled();

    const selected = selectStaticArray(f.encounter, f.session, actor, choice);
    const active = get(JSON.parse(JSON.stringify(selected)));
    expect(listCharacterDamageAttackOptions(active)).toEqual([]);
    expect(listCharacterCureOptions(active).cures.map(({ powerId }) => powerId)).toEqual(["cura-member"]);
    const used = executeCharacterCure(selected, f.session, { ...target, actorCharacter: active }, dice);
    expect(used.summary).toMatchObject({ outcome: "success", difficultyClass: 10 });
    expect(used.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(dice).toHaveBeenCalledTimes(1);
    expect(() => selectStaticArray(used.encounter, used.session, actor, { ...choice, memberId: main.id })).toThrow(/já trocou/);

    let turn = used.encounter;
    for (let i = 0; i < 4; i++) {
      turn = applyEncounterEvent(turn, { type: "advance-turn" }).state;
      if (turn.activeParticipantId === "actor") break;
    }
    expect(turn.activeParticipantId).toBe("actor");
    const returned = selectStaticArray(turn, used.session, actor, { ...choice, memberId: main.id });
    expect(get(returned).powers.map(({ id }) => id)).toEqual([main.id]);
    expect(actor.powers[0].alternatives).toHaveLength(1);
  });
});

it("projects only the active array member with shared and its own descriptors", () => {
  const { encounter, session, actor } = disarmFixture();
  const fire = { ...power("dano", 8), descriptors: ["Magia"], effectDescriptors: { dano: ["Fogo", "magia"] } };
  const ice = { ...power("cura", 3), descriptors: ["Fonte legada"], effectDescriptors: { cura: ["Gelo"] } };
  const sheet = { ...actor, powers: [{ ...fire, alternatives: [ice] }] };
  const start = projectEncounterPowerOptions(encounter, session, "actor", sheet).powers;
  expect(start.map(({ id }) => id)).toEqual([fire.id]);
  expect(getEffectDescriptors(start[0], "dano")).toEqual(["Magia", "Fogo"]);
  const changed = selectStaticArray(encounter, session, sheet, {
    type: "select-static-array", expectedVersion: 3, participantId: "actor", arrayId: fire.id, memberId: ice.id,
  });
  const active = projectEncounterPowerOptions(changed, session, "actor", sheet).powers;
  expect(active.map(({ id }) => id)).toEqual([ice.id]);
  expect(getEffectDescriptors(active[0], "cura")).toEqual(["Magia", "Fonte legada", "Gelo"]);
  expect(sheet.powers[0].alternatives[0].descriptors).toEqual(["Fonte legada"]);
});

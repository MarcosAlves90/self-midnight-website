import { advanceEncounterTurn } from "../domain/advance-encounter-turn";
import { reconcileLoadedTraitSources, rehydrateEnhancedTraits } from "./reconcile-sustained-personal-effects";
import { listPersonalPowerOptions } from "./personal-power-options";
import { executeCharacterDamageAttack } from "./execute-character-damage-attack";
import { activateProjectedDexterity, enhancedAttackCapFixture } from "./enhanced-attack-cap.fixture";
import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { getEnhancedTraitRank, reconcileSessionEnhancedTraits, setEnhancedTraitSources } from "@/modules/power-uses/domain/enhanced-trait-session";
import { setPersonalSizeSnapshot } from "@/modules/power-uses/domain/personal-size-session";
import { executeEnhancedTrait, type EnhancedTraitCommand } from "./execute-enhanced-trait";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const effectId = "caracteristica-aumentada";
const source = (id: string, traitId: string, rank: number, ppCost = 2) => ({
  id, name: "Aumentar", rank, effects: EFFECTS.filter((row) => row.id === effectId),
  modifiers: [], descriptors: [],
  effectOptions: { [effectId]: { ppCost, selections: { [traitId]: rank } } },
});
const activate: EnhancedTraitCommand = {
  type: "manage-enhanced-trait", participantId: "actor", powerId: "strength", operation: "activate", expectedVersion: 4,
};

it("activates the exact typed source, permits disjoint traits and never stacks a second source for the same trait", () => {
  const { encounter, actor, session } = disarmFixture();
  const character = { ...actor, powers: [source("strength", "FOR", 2), source("same", "FOR", 1), source("luck", "PRE", 1)] };
  const first = executeEnhancedTrait(encounter, session, 4, activate, character);
  expect(getEnhancedTraitRank(first.session, "actor", "ability", "FOR")).toBe(2);
  expect(first.encounter.actionsByParticipant.actor).toEqual(encounter.actionsByParticipant.actor);
  const second = executeEnhancedTrait(first.encounter, first.session, 4, { ...activate, powerId: "luck" }, character);
  expect(getEnhancedTraitRank(second.session, "actor", "ability", "PRE")).toBe(1);
  expect(() => executeEnhancedTrait(second.encounter, second.session, 4, { ...activate, powerId: "same" }, character)).toThrow(/sobreposto/);
  const dropped = executeEnhancedTrait(second.encounter, second.session, 4, { ...activate, operation: "end" }, character);
  expect(getEnhancedTraitRank(dropped.session, "actor", "ability", "FOR")).toBe(0);
  expect(getEnhancedTraitRank(dropped.session, "actor", "ability", "PRE")).toBe(1);
  expect(session.participants.actor.activeEnhancedTraits).toBeUndefined();
  expect(() => executeEnhancedTrait(first.encounter, first.session, 4, { ...activate, operation: "maintain" },
    { ...character, powers: [source("strength", "FOR", 3)] })).toThrow(/mudou/);
});

it("rejects ineffective assumptions about size stacking, direct skill caps, and a different owner's sheet", () => {
  const { encounter, actor, session } = disarmFixture();
  const character = { ...actor, powers: [source("strength", "FOR", 2), source("skill", "ATLETISMO", 20, 0.5)] };
  const size = setPersonalSizeSnapshot(session, "actor", {
    powerId: "size", effect: "crescimento", rank: 3, normalSizeRank: -2, maintainedRound: encounter.round,
  });
  expect(() => executeEnhancedTrait(encounter, size, 4, activate, character)).toThrow(/tamanho/);
  expect(() => executeEnhancedTrait(encounter, session, 4, { ...activate, powerId: "skill" }, character)).toThrow(/perícia/);
  expect(() => executeEnhancedTrait(encounter, session, 4, activate, { ...character, userId: "foreign" })).toThrow(/ficha/);
});

it("blocks Enhanced DES +1 only beyond the actual purchased attack boundary and rolls +10 exactly once when legal", () => {
  const blocked = enhancedAttackCapFixture(5);
  expect(() => executeEnhancedTrait(blocked.encounter, blocked.session, 4, activateProjectedDexterity, blocked.actor))
    .toThrow(/Nível de Poder de um ataque direto/);
  const legal = enhancedAttackCapFixture(4);
  const ready = executeEnhancedTrait(legal.encounter, legal.session, 4, activateProjectedDexterity, legal.actor);
  const tryAttack = (actor: typeof legal.actor) => executeCharacterDamageAttack(ready.encounter, ready.session, {
    actorId: "actor", targetId: "holder", powerId: "blast", effectId: "dano",
    actorCharacter: actor, targetCharacter: legal.holder,
  }, () => 12);
  expect(tryAttack(legal.actor).summary.attackTotal).toBe(22);
  // Trusted sheet changed after activation: stale projection must still obey the new sheet cap.
  expect(() => tryAttack(blocked.actor)).toThrow(/Nível de Poder/);
});


it("includes the linked combat specialty before activating an ability increase", () => {
  const f = enhancedAttackCapFixture(0);
  const actor = { ...f.actor, powers: f.actor.powers.map((entry) => entry.id === "blast"
    ? { ...entry, effectOptions: { ...entry.effectOptions, dano: { ...entry.effectOptions?.dano, attackProfileSkillId: "solar" } } }
    : entry),
    skills: [{ id: "solar", name: "Solar", specialization: "Solar",
      parentId: "COMBATE_DISTANCIA", attribute: "DES", value: 5 }],
  };
  expect(() => executeEnhancedTrait(f.encounter, f.session, 4, activateProjectedDexterity, actor))
    .toThrow(/Nível de Poder de um ataque direto/);
});

it("validates the active alternate rather than the inactive primary before increasing Fighting", () => {
  const { actor, encounter, session } = disarmFixture();
  const damage = EFFECTS.find(({ id }) => id === "dano")!;
  const main = { id: "array-base", name: "Base", rank: 10, effects: [damage], modifiers: [], descriptors: [] };
  const character = {
    ...actor,
    attributes: actor.attributes.map((a) => a.id === "LUT" ? { ...a, value: 5 } : a.id === "FOR" ? { ...a, value: 0 } : a),
    skills: [{ id: "focus", name: "Pulso", specialization: "Pulso",
      parentId: "COMBATE_CORPO_A_CORPO", attribute: "LUT", value: 5 }],
    powers: [source("fighting", "LUT", 1), { ...main, alternatives: [{
      ...main, id: "array-alt", effectOptions: { dano: { attackProfileSkillId: "focus" } },
    }] }],
  };
  const command = { ...activate, powerId: "fighting" };
  expect(() => executeEnhancedTrait(encounter, session, 4, command, character)).not.toThrow();
  const alternate = { ...encounter, staticArraySelections: [
    { actorId: "actor", arrayId: "array-base", memberId: "array-alt", round: encounter.round },
  ] };
  expect(() => executeEnhancedTrait(alternate, session, 4, command, character)).toThrow(/Nível de Poder de um ataque direto/);
});

it("applies mixed increases and the linked reduction atomically and clears just that source", () => {
  const { encounter, actor, session } = disarmFixture();
  const original = JSON.stringify(actor.attributes);
  const form = {
    ...source("strength", "FOR", 3),
    effectOptions: { [effectId]: { rank: 3, enhancedTraitRows: [
      { traitId: "FOR", rank: 2, reductions: [{ traitId: "VIG", rank: 1 }] },
      { traitId: "INTIMIDACAO", rank: 1, reductions: [] },
    ] } },
  };
  const character = { ...actor, powers: [form, source("other", "PRE", 1)] };
  const ready = executeEnhancedTrait(encounter, session, 4, activate, character);
  const alongside = executeEnhancedTrait(ready.encounter, ready.session, 4, { ...activate, powerId: "other" }, character);
  const restored = JSON.parse(JSON.stringify(alongside.session));
  expect(getEnhancedTraitRank(restored, "actor", "ability", "FOR")).toBe(2);
  expect(getEnhancedTraitRank(restored, "actor", "ability", "VIG")).toBe(-1);
  expect(getEnhancedTraitRank(restored, "actor", "skill", "INTIMIDACAO")).toBe(1);
  const ended = executeEnhancedTrait(alongside.encounter, restored, 4, { ...activate, operation: "end" }, character);
  expect(getEnhancedTraitRank(ended.session, "actor", "ability", "FOR")).toBe(0);
  expect(getEnhancedTraitRank(ended.session, "actor", "ability", "VIG")).toBe(0);
  expect(getEnhancedTraitRank(ended.session, "actor", "skill", "INTIMIDACAO")).toBe(0);
  expect(getEnhancedTraitRank(ended.session, "actor", "ability", "PRE")).toBe(1);
  expect(JSON.stringify(character.attributes)).toBe(original);
});

it("does not automate an unadjudicated Limited condition", () => {
  const { encounter, actor, session } = disarmFixture();
  const form = {
    ...source("strength", "FOR", 3),
    modifiers: [{ id: "night", modifierId: "limitado", modifier: {
      id: "limitado", name: "Limitado", type: "falha" as const, costPerRank: -1, description: "",
    }, options: { enhancedTraitCondition: "Apenas à noite" } }],
    effectOptions: { [effectId]: { rank: 3, enhancedTraitRows: [
      { traitId: "FOR", rank: 3, reductions: [{ traitId: "VIG", rank: 1 }] },
    ] } },
  };
  const character = { ...actor, powers: [form] };
  expect(() => executeEnhancedTrait(encounter, session, 4, activate, character)).toThrow(/não está disponível/);
  expect(listPersonalPowerOptions(encounter, session, character)).toContainEqual({
    powerId: "strength", name: "Aumentar", kind: "manual-enhanced-trait",
    hint: "Aplicação manual com o mestre. Condição: Apenas à noite",
  });
});

it("checks defensive PL against the combined signed offsets, not their individual maxima", () => {
  const { encounter, actor, session } = disarmFixture();
  const sheet = {
    ...actor,
    status: { ...actor.status, powerLevel: 5 },
    attributes: actor.attributes.map((attribute) => ({
      ...attribute, value: attribute.id === "VIG" ? 6 : attribute.id === "LUT" ? 3 : 0,
    })),
    defenses: { esquiva: 0, aparar: 1, fortitude: 0, vontade: 0, resistencia: 0 },
    skills: [], assets: [], advantages: [],
  };
  const form = (reductions: readonly { traitId: string; rank: number }[]) => ({
    ...source("strength", "APARAR", 2),
    effectOptions: { [effectId]: { rank: 2, enhancedTraitRows: [
      { traitId: "APARAR", rank: 2, reductions },
    ] } },
  });
  expect(() => executeEnhancedTrait(encounter, session, 4, activate, { ...sheet, powers: [form([])] }))
    .toThrow(/Nível de Poder/);
  const result = executeEnhancedTrait(encounter, session, 4, activate, {
    ...sheet, powers: [form([{ traitId: "VIG", rank: 2 }])],
  });
  expect(getEnhancedTraitRank(result.session, "actor", "defense", "APARAR")).toBe(2);
  expect(getEnhancedTraitRank(result.session, "actor", "ability", "VIG")).toBe(-2);
});


it("does not let another trait borrow a reduction that can expire independently", async () => {
  const { encounter, actor, session } = disarmFixture();
  const losing = {
    ...source("strength", "PRE", 1),
    effectOptions: { [effectId]: { rank: 1, enhancedTraitRows: [
      { traitId: "PRE", rank: 1, reductions: [{ traitId: "VIG", rank: 2 }] },
    ] } },
  };
  const character = {
    ...actor,
    status: { ...actor.status, powerLevel: 5 },
    attributes: actor.attributes.map((a) => ({ ...a, value: a.id === "VIG" ? 6 : a.id === "LUT" ? 3 : 0 })),
    defenses: { esquiva: 0, aparar: 1, fortitude: 0, vontade: 0, resistencia: 0 },
    skills: [], assets: [], advantages: [],
    powers: [losing, source("parry", "APARAR", 2, 1), source("insight", "INT", 1)],
  };
  const withLoss = executeEnhancedTrait(encounter, session, 4, activate, character);
  expect(() => executeEnhancedTrait(withLoss.encounter, withLoss.session, 4, { ...activate, powerId: "parry" }, character))
    .toThrow(/se outra redução temporária terminasse/);

  const stable = executeEnhancedTrait(withLoss.encounter, withLoss.session, 4, { ...activate, powerId: "insight" }, character);
  const voluntary = executeEnhancedTrait(stable.encounter, stable.session, 4, { ...activate, operation: "end" }, character);
  expect(getEnhancedTraitRank(voluntary.session, "actor", "ability", "VIG")).toBe(0);
  expect(getEnhancedTraitRank(voluntary.session, "actor", "ability", "INT")).toBe(1);

  const restored = JSON.parse(JSON.stringify(stable.session)) as typeof stable.session;
  const sources = restored.participants.actor.activeEnhancedTraits!;
  const carried = setEnhancedTraitSources(restored, "actor", sources.map((entry) =>
    entry.powerId === "insight" ? { ...entry, maintainedRound: 2 } : entry));
  const expired = reconcileSessionEnhancedTraits(carried, {
    currentRound: 2, completedOwnTurn: { participantId: "actor", round: 2 },
  });
  expect(getEnhancedTraitRank(expired, "actor", "ability", "VIG")).toBe(0);
  expect(getEnhancedTraitRank(expired, "actor", "ability", "INT")).toBe(1);

  const stale = setEnhancedTraitSources(restored, "actor", [
    ...sources,
    { powerId: "parry", kind: "defense", pointsPerRank: 1, maintainedRound: 1, additions: [{ traitId: "APARAR", rank: 2 }] },
  ]);
  const loaded = JSON.parse(JSON.stringify(setEnhancedTraitSources(stale, "actor",
    stale.participants.actor.activeEnhancedTraits!.map((entry) =>
      entry.powerId === "strength" ? entry : { ...entry, maintainedRound: 2 })))) as typeof stale;
  const roundTwo = { ...stable.encounter, round: 2 };
  const synced = rehydrateEnhancedTraits(roundTwo, loaded, () => character);
  expect(getEnhancedTraitRank(synced, "actor", "defense", "APARAR")).toBe(0);
  const advanced = advanceEncounterTurn(roundTwo, loaded);
  expect(getEnhancedTraitRank(advanced.session, "actor", "ability", "VIG")).toBe(0);
  const persisted = await reconcileLoadedTraitSources(advanced.encounter, advanced.session,
    async (id) => id === "actor" ? character : null);
  expect(getEnhancedTraitRank(persisted, "actor", "defense", "APARAR")).toBe(0);
  expect(getEnhancedTraitRank(persisted, "actor", "ability", "INT")).toBe(1);
  const recovered = executeEnhancedTrait(stable.encounter, stale, 4, { ...activate, operation: "end" }, character);
  expect(getEnhancedTraitRank(recovered.session, "actor", "ability", "VIG")).toBe(0);
  expect(getEnhancedTraitRank(recovered.session, "actor", "defense", "APARAR")).toBe(0);
  expect(getEnhancedTraitRank(recovered.session, "actor", "ability", "INT")).toBe(1);
});

it("allows a linked reduction alongside an independently legal size effect", () => {
  const { encounter, actor, session } = disarmFixture();
  const size = setPersonalSizeSnapshot(session, "actor", {
    powerId: "size", effect: "crescimento", rank: 1, normalSizeRank: -2, maintainedRound: encounter.round,
  });
  const form = {
    ...source("strength", "PRE", 1),
    effectOptions: { [effectId]: { rank: 1, enhancedTraitRows: [
      { traitId: "PRE", rank: 1, reductions: [{ traitId: "VONTADE", rank: 1 }] },
    ] } },
  };
  const character = { ...actor, status: { ...actor.status, powerLevel: 10 }, powers: [form] };
  const result = executeEnhancedTrait(encounter, size, 4, activate, character);
  expect(getEnhancedTraitRank(result.session, "actor", "ability", "PRE")).toBe(1);
  expect(getEnhancedTraitRank(result.session, "actor", "defense", "VONTADE")).toBe(-1);
  expect(result.session.participants.actor.activePersonalSize?.powerId).toBe("size");
});

it.each(["strength", "will"])("allows two independent atomic linked sources and ends %s first", (first) => {
  const { encounter, actor, session } = disarmFixture();
  const form = (id: string, traitId: string, reducedId: string) => ({
    ...source(id, traitId, 2),
    effectOptions: { [effectId]: { rank: 2, enhancedTraitRows: [
      { traitId, rank: 2, reductions: [{ traitId: reducedId, rank: 2 }] },
    ] } },
  });
  const sheet = {
    ...actor, status: { ...actor.status, powerLevel: 5 },
    attributes: actor.attributes.map((a) => ({ ...a, value:
      a.id === "VIG" || a.id === "PRO" ? 5 : a.id === "LUT" || a.id === "AGI" ? 3 : 0 })),
    defenses: { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 }, skills: [], assets: [], advantages: [],
    powers: [form("strength", "FORTITUDE", "PRO"), form("will", "VONTADE", "VIG")],
  };
  const a = executeEnhancedTrait(encounter, session, 4, activate, sheet);
  const b = executeEnhancedTrait(a.encounter, a.session, 4, { ...activate, powerId: "will" }, sheet);
  expect(b.session.participants.actor.activeEnhancedTraits?.map(({ powerId }) => powerId)).toEqual(["strength", "will"]);
  const ended = executeEnhancedTrait(b.encounter, b.session, 4, { ...activate, powerId: first, operation: "end" }, sheet);
  const second = first === "will" ? "strength" : "will";
  expect(ended.session.participants.actor.activeEnhancedTraits?.map(({ powerId }) => powerId)).toEqual([second]);
  const empty = executeEnhancedTrait(ended.encounter, ended.session, 4, { ...activate, powerId: second, operation: "end" }, sheet);
  expect(empty.session.participants.actor.activeEnhancedTraits).toBeUndefined();
});

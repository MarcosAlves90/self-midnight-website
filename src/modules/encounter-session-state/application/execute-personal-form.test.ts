import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { getMorphDisguiseBonus, getSessionPersonalForm } from "@/modules/power-uses/domain/personal-form-session";
import { getSessionCheckRestriction } from "@/modules/session-state";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { executePersonalForm, type PersonalFormCommand } from "./execute-personal-form";
import { reconcileSustainedEncounterEffects } from "./reconcile-sustained-personal-effects";

const move: PersonalFormCommand = { type: "manage-personal-form", participantId: "actor", powerId: "mask", operation: "activate", expectedVersion: 2 };
const morph = { id: "mask", name: "Máscara", rank: 1, effects: EFFECTS.filter(({ id }) => id === "morfar"),
  modifiers: [], descriptors: [], effectOptions: { morfar: { alternateAppearance: "Guarda do Porto" } } };

it("assumes the bought appearance without rewriting the actor and grants only its exact disguise bonus", () => {
  const { actor, encounter, session } = disarmFixture();
  const result = executePersonalForm(encounter, session, 2, move, { ...actor, powers: [morph] });
  expect(result.encounter.participants.actor.label).toBe(encounter.participants.actor.label);
  expect(result.encounter.actionsByParticipant.actor).toEqual(encounter.actionsByParticipant.actor);
  expect(getMorphDisguiseBonus(result.session, "actor", "Guarda do Porto")).toBe(20);
  expect(getMorphDisguiseBonus(result.session, "actor", "Comerciante")).toBe(0);
  const expired = reconcileSustainedEncounterEffects({ ...encounter, round: 3 }, result.session);
  expect(getSessionPersonalForm(expired.session, "actor")).toBeUndefined();
});

it("makes a gas form's Strength unusable and refuses the second same-round transition", () => {
  const { actor, encounter, session } = disarmFixture();
  const gas = { id: "gas", name: "Gás", rank: 2, effects: EFFECTS.filter(({ id }) => id === "intangibilidade"), modifiers: [], descriptors: [] };
  const character = { ...actor, powers: [gas] };
  const command = { ...move, powerId: "gas" };
  const staged = executePersonalForm(encounter, session, 2, command, character);
  expect(getSessionCheckRestriction(staged.session, "actor", "FOR")).toBe("automatic-failure");
  expect(() => executePersonalForm(encounter, staged.session, 2, { ...command, operation: "end" }, character)).toThrow(/apenas uma vez/);
  const ended = executePersonalForm({ ...encounter, round: 2 }, staged.session, 2, { ...command, operation: "end" }, character);
  expect(getSessionCheckRestriction(ended.session, "actor", "FOR")).toBe("none");
});

it("does not accept a manufactured appearance from a remote event", async () => {
  const { parseEncounterEvent } = await import("@/app/api/encounters/encounter-api");
  expect(parseEncounterEvent({ event: move })).toEqual(move);
  expect(() => parseEncounterEvent({ event: { ...move, alternateAppearance: "fake" } })).toThrow(/campos/);
});

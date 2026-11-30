import { applyEncounterEvent } from "@/modules/encounter-state";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";
import { getGroundMovementRank } from "./prepare-ground-charge";
import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { applySessionEvent } from "@/modules/session-state";
import { getSessionPersonalSizeProjection } from "@/modules/power-uses/domain/personal-size-session";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { executePersonalSize, type PersonalSizeCommand } from "./execute-personal-size";

const power = { id: "growth", name: "Crescimento", rank: 4, effects: EFFECTS.filter(({ id }) => id === "crescimento"),
  modifiers: [], descriptors: [] };
const activate: PersonalSizeCommand = {
  type: "manage-personal-size", participantId: "actor", powerId: power.id, operation: "activate", expectedVersion: 3,
};

it("activates, maintains and drops only the exact source without buying or overwriting traits", () => {
  const { encounter, actor, session } = disarmFixture();
  const sheet = { ...actor, powers: [power] };
  const first = executePersonalSize(encounter, session, 3, activate, sheet);
  expect(first.encounter.actionsByParticipant.actor).toEqual(encounter.actionsByParticipant.actor);
  expect(first.encounter.participants.actor.sizeRank).toBeUndefined();
  expect(getSessionPersonalSizeProjection(first.session, "actor")).toMatchObject({ strength: 4, sizeRank: -1 });
  expect(session.participants.actor.activePersonalSize).toBeUndefined();
  expect(sheet.attributes).toBe(actor.attributes);
  const upkeep: PersonalSizeCommand = { ...activate, operation: "maintain" };
  expect(executePersonalSize(first.encounter, first.session, 3, upkeep, sheet).session).toBe(first.session);
  const round2 = executePersonalSize({ ...first.encounter, round: 2 }, first.session, 3, upkeep, sheet);
  expect(round2.session.participants.actor.activePersonalSize?.maintainedRound).toBe(2);
  const stopped = executePersonalSize(round2.encounter, round2.session, 3, { ...activate, operation: "end" }, sheet);
  expect(getSessionPersonalSizeProjection(stopped.session, "actor")).toBeUndefined();
  expect(() => executePersonalSize(first.encounter, first.session, 3, activate, sheet)).toThrow(/Encerre/);
  expect(() => executePersonalSize(first.encounter, first.session, 3, upkeep, { ...sheet, powers: [{ ...power, rank: 3 }] })).toThrow(/fonte ativa/);
});

it("validates current ownership, version and the full power-level cap even while vulnerable", () => {
  const { encounter, actor, session } = disarmFixture();
  const sheet = { ...actor, powers: [power] };
  const vulnerable = applySessionEvent(session, { type: "apply-condition", condition: {
    id: "vulnerable", participantId: "actor", conditionId: "vulnerable", label: "Vulnerável", components: ["vulnerable"],
  } }).state;
  expect(() => executePersonalSize(encounter, vulnerable, 3, activate, {
    ...sheet, status: { ...sheet.status, powerLevel: 3 }, defenses: { aparar: 0, fortitude: 0, resistencia: 0, vontade: 0, esquiva: 6 },
  })).toThrow(/Nível de Poder/);
  expect(() => executePersonalSize(encounter, session, 4, activate, sheet)).toThrow(/mudou/);
  expect(() => executePersonalSize(encounter, session, 3, activate, { ...sheet, userId: "foreign" })).toThrow(/ficha vinculada/);
});

it("takes rank and size from the sheet and limits remote management to the encounter GM or own active character", async () => {
  const { parseEncounterEvent } = await import("@/app/api/encounters/encounter-api");
  const { assertEncounterEventAuthorized } = await import("@/modules/encounter-state/application/encounter-event-policy");
  const { encounter } = disarmFixture();
  expect(parseEncounterEvent({ event: activate })).toEqual(activate);
  expect(() => parseEncounterEvent({ event: { ...activate, rank: 20 } })).toThrow(/campos/);
  expect(() => parseEncounterEvent({ event: { ...activate, normalSizeRank: 0 } })).toThrow(/campos/);
  const context = { state: encounter, adminId: "gm", participantUserIds: ["actor", "holder"], event: activate };
  expect(() => assertEncounterEventAuthorized({ ...context, actorId: "holder", isAdministrator: false })).toThrow(/titular/);
  expect(() => assertEncounterEventAuthorized({ ...context, actorId: "holder", isAdministrator: true })).toThrow(/titular/);
  expect(() => assertEncounterEventAuthorized({ ...context, actorId: "actor", isAdministrator: false })).not.toThrow();
  expect(() => assertEncounterEventAuthorized({ ...context, actorId: "gm", isAdministrator: true })).not.toThrow();
});

it("exposes only live size to skills and ground speed and blocks replacement of the normal rank mid-effect", () => {
  const { actor, session, encounter } = disarmFixture();
  const sheet = { ...actor, powers: [{ ...power, rank: 8 }] };
  const projected = executePersonalSize(encounter, session, 3, activate, sheet);
  expect(getGroundMovementRank(sheet, { session: projected.session, participantId: "actor" })).toBe(1);
  const value = (id: string) => getCharacterSkillCheckModifiers({
    skill: INITIAL_SKILLS.find((row) => row.id === id)!, attributes: sheet.attributes,
    session: projected.session, participantId: "actor",
  }).find(({ label }) => label === "Tamanho em efeito")?.value;
  expect(value("INTIMIDACAO")).toBe(4);
  expect(value("FURTIVIDADE")).toBe(-8);
  expect(value("ATLETISMO")).toBe(8);
  expect(() => applyEncounterEvent(projected.encounter, { type: "set-size-rank", participantId: "actor", sizeRank: 1 },
    projected.session)).toThrow(/Encerre/);
  expect(encounter.participants.actor.sizeRank).toBeUndefined();
  expect(() => executePersonalSize(encounter, session, 3, activate, {
    ...sheet, attributes: sheet.attributes.map((attr) => attr.id === "FOR" ? { ...attr, value: 12 } : attr),
  })).toThrow(/Dano de Força/);
});

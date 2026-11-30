import { describe, expect, it } from "vitest";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { advanceEncounterTurn, settleExtraEffortAfterDelay } from "@/modules/encounter-session-state/domain/advance-encounter-turn";
import { applySessionEvent, collectTemporaryModifiers, createSessionState, endSessionScene, type SessionState } from "@/modules/session-state";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";
import type { Attribute, Skill } from "@/lib/types/character";
import { executeBeginnersLuck, executeInspire } from "./execute-fortune-scene";

const technology: Skill = { id: "TECNOLOGIA", name: "Tecnologia", attribute: "INT", onlyTrained: true, value: 0 };
const skill: Skill = { id: "INTUICAO", name: "Intuição", attribute: "INT", value: 4 };
const intelligence: Attribute = { id: "INT", name: "Intelecto", abbreviation: "INT", color: "", value: 2, type: "attribute" };
const advantages = [
  { id: "luck", advantageId: "sortudo_iniciante", ranks: 1 },
  { id: "inspire", advantageId: "inspiracao", ranks: 3 },
];

function fixture() {
  let encounter = createEncounterState("fortuneScene");
  let session = createSessionState();
  for (const [id, initiative] of [["actor", 30], ["ally", 20], ["other", 10]] as const) {
    encounter = applyEncounterEvent(encounter, { type: "add-participant", participant: { id, initiative, label: id } }).state;
    session = applySessionEvent(session, { type: "register-participant", participantId: id, kind: "character" }).state;
  }
  encounter = applyEncounterEvent(encounter, { type: "start-encounter" }).state;
  return { encounter, session };
}

function modifiers(session: SessionState, target: Skill, participantId = "actor") {
  return getCharacterSkillCheckModifiers({ skill: target, attributes: [intelligence], session, participantId });
}

describe("Beginner's Luck", () => {
  it("charges the owner and makes an otherwise unusable skill trained, without changing the sheet", () => {
    const { session } = fixture();
    expect(() => modifiers(session, technology)).toThrow(/training/i);
    const next = executeBeginnersLuck(session, "actor", technology.id, [technology, skill], advantages);
    expect(next.participants.actor.heroPoints).toBe(session.participants.actor.heroPoints - 1);
    expect(next.participants.ally.heroPoints).toBe(session.participants.ally.heroPoints);
    expect(modifiers(next, technology)).toContainEqual({ label: "Sorte de Principiante", value: 5 });
    expect(modifiers(next, skill)).not.toContainEqual(expect.objectContaining({ label: "Sorte de Principiante" }));
    expect(() => modifiers(next, technology, "ally")).toThrow(/training/i);
    expect(() => executeBeginnersLuck(next, "actor", technology.id, [technology, skill], advantages)).toThrow(/já recebeu/);
    expect(technology.value).toBe(0);
    expect(() => modifiers(endSessionScene(next), technology)).toThrow(/training/i);
  });

  it("rejects an unknown skill, templates, a base of five, and an unowned benefit without payment", () => {
    const { session } = fixture();
    const run = (skills: Skill[], owned = advantages) =>
      executeBeginnersLuck(session, "actor", technology.id, skills, owned);
    expect(() => run([])).toThrow(/concreta/);
    expect(() => run([{ ...technology, isTemplate: true }])).toThrow(/concreta/);
    expect(() => run([{ ...technology, value: 5 }])).toThrow(/quatro/);
    expect(() => run([technology], [])).toThrow(/ficha/);
    expect(session.fortuneScene).toBeUndefined();
    expect(session.participants.actor.heroPoints).toBe(1);
  });
});

describe("Inspire", () => {
  it("applies to the confirmed ally's check kinds only and expires at the source's incoming turn", () => {
    const { encounter, session } = fixture();
    const cast = executeInspire(encounter, session, "actor", ["ally"], advantages);
    expect(cast.session.participants.actor.heroPoints).toBe(0);
    expect(cast.session.participants.ally.heroPoints).toBe(1);
    expect(cast.encounter.actionsByParticipant.actor.standard).toBe(0);
    for (const kind of ["ataque", "pericia", "defesa", "salvamento"] as const) {
      expect(collectTemporaryModifiers(cast.session, "ally", kind)).toContainEqual({ label: "Inspiração", value: 3 });
      expect(collectTemporaryModifiers(cast.session, "other", kind)).toEqual([]);
      expect(collectTemporaryModifiers(cast.session, "actor", kind)).toEqual([]);
    }
    expect(modifiers(cast.session, skill, "ally")).toContainEqual({ label: "Inspiração", value: 3 });
    const ally = advanceEncounterTurn(cast.encounter, cast.session);
    const other = advanceEncounterTurn(ally.encounter, ally.session);
    expect(collectTemporaryModifiers(other.session, "ally", "defesa")).toHaveLength(1);
    const source = advanceEncounterTurn(other.encounter, other.session);
    expect(collectTemporaryModifiers(source.session, "ally", "defesa")).toEqual([]);
    expect(() => executeInspire(source.encounter, source.session, "actor", ["ally"], advantages)).toThrow(/já foi usada/);
    const withDelay = settleExtraEffortAfterDelay(source.encounter, other.session)!;
    expect(collectTemporaryModifiers(withDelay, "ally", "defesa")).toEqual([]);
    expect(endSessionScene(source.session).fortuneScene).toBeUndefined();
  });

  it("rejects unconfirmed, duplicate and self targets, plus the wrong turn", () => {
    const { encounter, session } = fixture();
    for (const ids of [[], ["missing"], ["ally", "ally"], ["actor"]]) {
      expect(() => executeInspire(encounter, session, "actor", ids, advantages)).toThrow(/aliados distintos/);
    }
    expect(() => executeInspire(encounter, session, "ally", ["actor"], advantages)).toThrow(/turno/);
    expect(session.participants.actor.heroPoints).toBe(1);
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });
});

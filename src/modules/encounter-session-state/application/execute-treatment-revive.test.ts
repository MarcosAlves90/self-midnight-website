import { describe, expect, it, vi } from "vitest";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { applyEncounterEvent } from "@/modules/encounter-state";
import {
  applySessionEvent,
  DAMAGE_RESISTANCE_SOURCE,
  type SessionState,
} from "@/modules/session-state";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import {
  executeTreatmentRevive,
  listTreatmentReviveConditions,
  type TreatmentReviveCommand,
} from "./execute-treatment-revive";

const command: TreatmentReviveCommand = {
  type: "treatment-revive",
  participantId: "actor",
  targetId: "holder",
  conditionInstanceId: "candidate",
  withoutSupplies: false,
  expectedVersion: 3,
};
const training = {
  ...INITIAL_SKILLS.find(({ id }) => id === "TRATAMENTO")!,
  value: 2,
};
function add(
  base: SessionState,
  id: string,
  conditionId: string,
  source = "condition",
) {
  return applySessionEvent(base, {
    type: "apply-condition",
    condition: {
      id,
      conditionId,
      participantId: "holder",
      label: conditionId,
      components: [conditionId],
      source,
    },
  }).state;
}

describe("Reviver com Tratamento (Handbook p. 129)", () => {
  it("uses a trained standard action, removes only the chosen condition on a DC 15 success", () => {
    const f = disarmFixture();
    const session = add(
      add(f.session, "candidate", "stunned"),
      "other",
      "dazed",
    );
    const result = executeTreatmentRevive(
      f.encounter,
      session,
      command,
      { ...f.actor, skills: [training] },
      () => 16,
    );
    expect(result.encounter.actionsByParticipant.actor).toMatchObject({
      standard: 0,
      move: 1,
    });
    expect(
      result.session.participants.holder.conditions.map(({ id }) => id),
    ).toEqual(["other"]);
    expect(result.encounter.lastTreatmentRevive).toMatchObject({
      targetId: "holder",
      outcome: "revived",
      total: 18,
    });
  });

  it("retains existing conditions when lacking supplies makes the check miss", () => {
    const f = disarmFixture();
    const session = add(f.session, "candidate", "dazed");
    const r = executeTreatmentRevive(
      f.encounter,
      session,
      { ...command, withoutSupplies: true },
      { ...f.actor, skills: [training] },
      () => 17,
    );
    expect(r.session).toBe(session);
    expect(r.encounter.lastTreatmentRevive).toMatchObject({
      outcome: "failed",
      total: 14,
    });
    expect(r.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it.each([
    ["improvised", 19],
    ["none", 17],
  ] as const)("applies the sheet's advantage with supplies %s", (tools, total) => {
    const f = disarmFixture();
    const session = add(f.session, "candidate", "dazed");
    const result = executeTreatmentRevive(
      f.encounter, session,
      { type: "treatment-revive", participantId: "actor", targetId: "holder",
        conditionInstanceId: "candidate", expectedVersion: 3, tools },
      { ...f.actor, skills: [training],
        advantages: [{ id: "tools-1", advantageId: "ferramentas_improvisadas", ranks: 1 }] },
      () => 17,
    );
    expect(result.encounter.lastTreatmentRevive).toMatchObject({ outcome: "revived", total });
  });

  it("awakens damage incapacity as Staggered without removing penalties or unrelated conditions", () => {
    const f = disarmFixture();
    const session = add(
      add(f.session, "candidate", "incapacitado", DAMAGE_RESISTANCE_SOURCE),
      "other",
      "vulnerable",
    );
    const r = executeTreatmentRevive(
      f.encounter,
      session,
      command,
      { ...f.actor, skills: [training] },
      () => 18,
    );
    expect(r.session.participants.holder.conditions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "candidate",
          conditionId: "abatido",
          source: DAMAGE_RESISTANCE_SOURCE,
        }),
        expect.objectContaining({ id: "other", conditionId: "vulnerable" }),
      ]),
    );
  });

  it("awakens Extra Effort incapacity without clearing the remaining exhaustion", () => {
    const f = disarmFixture();
    const session = add(
      add(f.session, "candidate", "incapacitado", "extra-effort"),
      "other", "vulnerable",
    );
    expect(listTreatmentReviveConditions(session, "holder").map(({ id }) => id))
      .toEqual(["candidate"]);
    const trained = { ...f.actor, skills: [training] };
    const r = executeTreatmentRevive(f.encounter, session, command, trained, () => 18);
    expect(r.session.participants.holder.conditions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "candidate", conditionId: "exausto", source: "extra-effort" }),
        expect.objectContaining({ id: "other", conditionId: "vulnerable" }),
      ]),
    );
    expect(listTreatmentReviveConditions(r.session, "holder")).toEqual([]);
    expect(listTreatmentReviveConditions(
      add(f.session, "candidate", "incapacitado", "unrelated"), "holder",
    )).toEqual([]);
  });

  it("rejects dying, untrained, distant or stale condition before rolling", () => {
    const f = disarmFixture();
    const session = add(f.session, "candidate", "stunned");
    const roll = vi.fn(() => 20);
    const trained = { ...f.actor, skills: [training] };
    const dying = add(session, "dying", "moribundo");
    expect(listTreatmentReviveConditions(dying, "holder")).toEqual([]);
    expect(() =>
      executeTreatmentRevive(f.encounter, dying, command, trained, roll),
    ).toThrow(/Estabilize/);
    expect(() =>
      executeTreatmentRevive(f.encounter, session, command, f.actor, roll),
    ).toThrow(/graduação/);
    expect(() =>
      executeTreatmentRevive(
        f.encounter,
        session,
        { ...command, conditionInstanceId: "invalid" },
        trained,
        roll,
      ),
    ).toThrow();
    const far = applyEncounterEvent(f.encounter, {
      type: "set-position",
      participantId: "holder",
      position: { x: 100, y: 0 },
    }).state;
    expect(() =>
      executeTreatmentRevive(far, session, command, trained, roll),
    ).toThrow(/alcance/);
    expect(roll).not.toHaveBeenCalled();
  });
});

import { describe, expect, it, vi } from "vitest";
import { applySessionEvent, createSessionState, expireSceneEquipment } from "@/modules/session-state/domain/session-state";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { createCharacterEncounterSessionRegistration } from "@/modules/encounter-session-state/application/create-encounter-session";
import { getEquipmentEffectiveDamage } from "@/modules/equipment-lifecycle";
import { attemptEquipmentRepair, parseAttemptEquipmentRepairCommand, type AttemptEquipmentRepairCommand } from "./attempt-equipment-repair";

function fixture() {
  const { encounter, session, actor } = disarmFixture();
  const asset = { id: "training-kit", kind: "equipment", name: "Kit de treino", pointCost: 2 } as const;
  const admitted = applySessionEvent(createSessionState(), createCharacterEncounterSessionRegistration("actor", {
    ...actor, assets: [asset],
  })).state.participants.actor;
  const damaged = applySessionEvent({ ...session, participants: { ...session.participants, actor: admitted } }, {
    type: "damage-equipment", participantId: "actor", assetId: asset.id, mode: "circumstance-penalty", source: "gm-adjudication",
  }).state;
  const sheet = { ...actor, skills: [{ id: "TECNOLOGIA", name: "Tecnologia", attribute: "INT", value: 5,
    others: 0, onlyTrained: true }] };
  const common = {
    type: "attempt-equipment-repair", participantId: "actor", assetId: asset.id, expectedVersion: 4,
    buildDifficulty: 30, tools: "proper",
  } as const;
  const jury: AttemptEquipmentRepairCommand = { ...common, mode: "jury-rigged", damageMode: "circumstance-penalty" };
  const normal: AttemptEquipmentRepairCommand = { ...common, mode: "normal", elapsedConfirmed: true, buildTimeRank: 12, acceleratedTimeRanks: 1 };
  return { encounter, damaged, sheet, jury, normal, asset };
}

describe("attempt equipment repair using the authoritative Technology check", () => {
  it("spends one standard action on a failed improvisation and preserves damage", () => {
    const { encounter, damaged, sheet, jury } = fixture();
    const die = vi.fn(() => 2);
    const attempt = attemptEquipmentRepair(encounter, damaged, sheet, jury, die);
    expect(die).toHaveBeenCalledTimes(1);
    expect(attempt.summary).toEqual({ outcome: "failure", difficulty: 20, duration: { kind: "standard-action" } });
    expect(attempt.session).toBe(damaged);
    expect(attempt.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("improvises successfully without erasing damage and expires on scene end", () => {
    const { encounter, damaged, sheet, jury, asset } = fixture();
    const attempt = attemptEquipmentRepair(encounter, damaged, sheet, jury, () => 20);
    expect(attempt.summary.outcome).toBe("success");
    expect(getEquipmentEffectiveDamage(attempt.session.equipmentLifecycle!.actor, "actor", asset.id).circumstancePenalty).toBe(0);
    const expired = expireSceneEquipment(attempt.session);
    expect(getEquipmentEffectiveDamage(expired.equipmentLifecycle!.actor, "actor", asset.id).circumstancePenalty).toBe(1);
    expect(expired.equipmentLifecycle!.actor.entries[0].juryRigged?.status).toBe("expired");
  });

  it("applies permanent restoration only with elapsed narrative time and a successful check", () => {
    const { encounter, damaged, sheet, normal } = fixture();
    expect(() => attemptEquipmentRepair(encounter, damaged, sheet, normal, () => 20)).toThrow("fora do combate");
    const downtime = { ...encounter, started: false };
    const failure = attemptEquipmentRepair(downtime, damaged, sheet, normal, () => 2);
    expect(failure.summary.outcome).toBe("failure");
    expect(failure.session).toBe(damaged);
    const repaired = attemptEquipmentRepair(downtime, damaged, sheet, { ...normal, buildDifficulty: 25 }, () => 20);
    expect(repaired.summary).toEqual({ outcome: "success", difficulty: 20, duration: { kind: "time-rank", rank: 9 } });
    expect(repaired.session.equipmentLifecycle?.actor).toBeUndefined();
    expect(repaired.encounter).toBe(downtime);
    expect(() => parseAttemptEquipmentRepairCommand({ ...normal, elapsedConfirmed: false })).toThrow();
  });

  it("does not publish a half-applied standard action or repair if the roller fails", () => {
    const { encounter, damaged, sheet, jury } = fixture();
    const original = structuredClone({ encounter, damaged });
    expect(() => attemptEquipmentRepair(encounter, damaged, sheet, jury, () => { throw new Error("roller unavailable"); }))
      .toThrow("roller unavailable");
    expect({ encounter, damaged }).toEqual(original);
  });

  it("does not roll with untrained Technology, no action, or an inapplicable damage selection", () => {
    const { encounter, damaged, sheet, jury } = fixture();
    const die = vi.fn(() => 20);
    const untrained = { ...sheet, skills: sheet.skills.map((skill) => ({ ...skill, value: 0 })) };
    expect(() => attemptEquipmentRepair(encounter, damaged, untrained, jury, die)).toThrow("skill requires training");
    expect(() => attemptEquipmentRepair({ ...encounter, activeParticipantId: "holder" }, damaged, sheet, jury, die)).toThrow();
    expect(() => attemptEquipmentRepair(encounter, damaged, sheet, { ...jury, damageMode: "feature-loss" }, die)).toThrow();
    expect(die).not.toHaveBeenCalled();
  });
});

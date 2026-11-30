import { executeMeditativeTrance } from "./execute-meditative-trance";
import { describe, expect, it, vi } from "vitest";
import type { PrepObstacle } from "@/modules/gm-prep/prep";
import { hasEnvironmentalAirRestriction } from "@/modules/session-state/domain/air-restriction";
import { executeMoribundFortitudeCheck } from "@/modules/combat-consequences";
import { changeEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import { releaseUnlinkedGrabAirRestrictions } from "../domain/grab-suffocation-link";
import { parseEnvironmentHazardCommand } from "../domain/environment-hazard-command";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { executeEnvironmentHazard, type EnvironmentalHazardState } from "./execute-environment-hazard";
import { resistanceCharacter, resistanceFixture } from "./extra-effort-resistance.fixture";

const source: PrepObstacle = { id: "source", kind: "hazard", label: "Passagem", check: "sem efeito automático",
  difficulty: 1, trigger: "GM", effect: "registro" };
const start = { action: "start", sourceId: "source", participantId: "target", expectedVersion: 3,
  operationId: "exposure" } as const;

function setup() {
  const f = resistanceFixture();
  return { encounter: f.state, session: f.session!, target: resistanceCharacter(), source, version: 3,
    roll: vi.fn(() => 1) };
}

describe("adjudicated environmental hazards", () => {
  it("uses the active game's grapple and owned advantage, and cannot progress once released", () => {
    const f = disarmFixture();
    const encounter = changeEncounterGrabHold(f.encounter, "actor", {
      targetId: "holder", rank: 3, degree: 1, startedRound: 1, maintainedRound: 1,
      improvedGrab: false, improvedHold: false,
    });
    const command = { action: "start-grab-suffocation", holderId: "actor", expectedVersion: 3,
      operationId: "grapple-exposure" } as const;
    const roll = vi.fn(() => 1);
    const input = { encounter, session: f.session, target: f.holder, version: 3, roll };
    expect(parseEnvironmentHazardCommand({ ...command, holderId: "character:one:two" }))
      .toMatchObject({ holderId: "character:one:two" });
    expect(() => parseEnvironmentHazardCommand({ ...command, targetId: "another" })).toThrow();
    expect(() => executeEnvironmentHazard({ ...input, holder: f.actor, command })).toThrow(/vantagem/);
    const holder = { ...f.actor, advantages: [{ id: "choke", advantageId: "estrangulamento", ranks: 1 }] };
    const began = executeEnvironmentHazard({ ...input, holder, command });
    expect(roll).not.toHaveBeenCalled();
    expect(began.encounter!.participants.actor.grabHold?.suffocationExposureId).toBe(command.operationId);
    expect(began.hazards.exposures[command.operationId]).toMatchObject({ participantId: "holder", grabHolderId: "actor" });
    const due = { ...began.encounter!, round: 12 };
    const trial = { action: "resolve", operationId: "trial", expectedVersion: 4,
      exposureId: command.operationId } as const;
    const failed = executeEnvironmentHazard({ ...input, encounter: due, command: trial, version: 4, stored: began.hazards });
    expect(failed.receipt).toMatchObject({ outcome: "failed", difficulty: 10 });
    expect(hasEnvironmentalAirRestriction(failed.session, "holder")).toBe(true);
    const released = changeEncounterGrabHold(due, "actor", null);
    const recoveredAir = releaseUnlinkedGrabAirRestrictions(released, failed.session);
    expect(hasEnvironmentalAirRestriction(recoveredAir, "holder")).toBe(false);
    expect(recoveredAir.participants.holder.conditions.some((row) => row.conditionId === "incapacitado")).toBe(true);
    expect(() => executeEnvironmentHazard({
      ...input, encounter: released, session: recoveredAir, stored: failed.hazards, version: 5,
      command: { ...trial, expectedVersion: 5, operationId: "another-trial" },
    })).toThrow(/agarrão.*terminou/);
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("starts a recorded fall without rolling, resolves its canonical Damage and replays without another die", () => {
    const f = setup();
    const staged = executeEnvironmentHazard({ ...f, command: { ...start, profile: { kind: "fall", distanceRank: 6 } } });
    expect(f.roll).not.toHaveBeenCalled();
    const command = { action: "resolve", expectedVersion: 4, operationId: "resolve", exposureId: "exposure" } as const;
    const resolved = executeEnvironmentHazard({ ...f, stored: staged.hazards, version: 4, command });
    expect(resolved.receipt).toMatchObject({ difficulty: 31, outcome: "failed" });
    const count = f.roll.mock.calls.length;
    expect(count).toBeGreaterThan(0);
    expect(executeEnvironmentHazard({ ...f, source: undefined, target: undefined, session: resolved.session,
      version: 5, stored: resolved.hazards, command,
    })).toMatchObject({ repeated: true, receipt: resolved.receipt });
    expect(f.roll).toHaveBeenCalledTimes(count);
    expect(() => executeEnvironmentHazard({ ...f, version: 5, stored: resolved.hazards,
      command: { ...command, expectedVersion: 5 } })).toThrow(/já utilizado/);
  });

  it("applies only the best of two rolls for the exact chosen hazard, once per persisted operation", () => {
    const f = setup();
    const target = { ...f.target, advantages: [{
      id: "chance", advantageId: "segunda_chance", ranks: 1,
      secondChanceFocuses: [{ kind: "hazard", hazard: "cold" }] as const,
    }].map((entry) => ({...entry, secondChanceFocuses: [...entry.secondChanceFocuses] })) };
    const command = parseEnvironmentHazardCommand({ action: "resolve", expectedVersion: 4, operationId: "resolve",
      exposureId: "exposure", elapsedSeconds: 60, useSecondChance: true });
    expect(() => parseEnvironmentHazardCommand({ ...command, useSecondChance: 1 })).toThrow();
    const cold = executeEnvironmentHazard({ ...f, target,
      command: { ...start, profile: { kind: "temperature", direction: "cold", intensity: "extreme" } } });
    const heat = executeEnvironmentHazard({ ...f, target,
      command: { ...start, profile: { kind: "temperature", direction: "heat", intensity: "extreme" } } });
    expect(() => executeEnvironmentHazard({ ...f, target, command, stored: heat.hazards, version: 4 })).toThrow(/não se aplica/);
    expect(f.roll).not.toHaveBeenCalled();
    f.roll.mockReturnValueOnce(1).mockReturnValueOnce(18);
    const result = executeEnvironmentHazard({ ...f, target, command, stored: cold.hazards, version: 4 });
    expect(result.receipt).toMatchObject({ outcome: "resisted", total: 18, secondChance: { first: 1, second: 18 } });
    expect(result.session.participants.target.conditions).toEqual(f.session.participants.target.conditions);
    expect(f.roll).toHaveBeenCalledTimes(2);
    expect(executeEnvironmentHazard({ ...f, target, command, stored: result.hazards, version: 5 }).repeated).toBe(true);
    expect(f.roll).toHaveBeenCalledTimes(2);
  });

  it("redos fall before committing Damage, never applying the provisional consequences", () => {
    const f = setup();
    const target = { ...f.target, advantages: [{ id: "chance", advantageId: "segunda_chance", ranks: 1,
      secondChanceFocuses: [{ kind: "hazard" as const, hazard: "fall" as const }] }] };
    const staged = executeEnvironmentHazard({ ...f, target, command: { ...start,
      profile: { kind: "fall", distanceRank: 0 } } });
    f.roll.mockReturnValueOnce(2).mockReturnValueOnce(20);
    const result = executeEnvironmentHazard({ ...f, target, version: 4, stored: staged.hazards,
      command: { action: "resolve", expectedVersion: 4, operationId: "resolve",
        exposureId: "exposure", useSecondChance: true } });
    expect(result.receipt).toMatchObject({ outcome: "resisted", secondChance: { first: 2, second: 20 } });
    expect(result.session.participants.target.conditions).toEqual(f.session.participants.target.conditions);
    expect(f.roll).toHaveBeenCalledTimes(2);
  });

  it("uses Prontidão plus Vigor for breath and the higher live Will save during a genuine Trance", () => {
    const f = setup();
    const target = { ...resistanceCharacter(10),
      advantages: [{ id: "trance", advantageId: "transe", ranks: 1 }],
      attributes: f.target.attributes.map((attribute) => attribute.id === "PRO" ? { ...attribute, value: 2 } : attribute),
    };
    const meditating = executeMeditativeTrance(f.encounter, f.session, {
      type: "meditative-trance", operation: "enter", participantId: "target", expectedVersion: 3, uninterruptedSeconds: 60,
    }, target, undefined, () => 17);
    const began = executeEnvironmentHazard({ ...f, target, session: meditating.session, command: { ...start, profile: { kind: "suffocation" } } });
    const command = { action: "resolve", expectedVersion: 4, operationId: "resolve",
      exposureId: "exposure" } as const;
    const active = { ...f, target, session: meditating.session, version: 4, stored: began.hazards, command };
    expect(() => executeEnvironmentHazard({ ...active,
      encounter: { ...f.encounter, round: f.encounter.round + 11 },
    })).toThrow(/reserva de fôlego/);
    expect(f.roll).not.toHaveBeenCalled();
    const next = executeEnvironmentHazard({ ...active,
      encounter: { ...f.encounter, round: f.encounter.round + 15 },
    });
    expect(next.receipt).toMatchObject({ outcome: "resisted", difficulty: 10, total: 13, saveUsed: "vontade" });
    expect(f.roll).toHaveBeenCalledTimes(1);
    expect(next.hazards.exposures.exposure.progress).toMatchObject({ priorSuccesses: 1, breathRounds: 14 });
  });

  it("pauses typed poison before any check and resumes the same pending exposure on voluntary exit", () => {
    const f = setup();
    const target = { ...f.target, advantages: [{ id: "trance", advantageId: "transe", ranks: 1 }] };
    const meditating = executeMeditativeTrance(f.encounter, f.session, {
      type: "meditative-trance", operation: "enter", participantId: "target", expectedVersion: 3, uninterruptedSeconds: 60,
    }, target, undefined, () => 17);
    const began = executeEnvironmentHazard({ ...f, target, session: meditating.session, command: { ...start,
      profile: { kind: "poison-damage", rank: 2 } } });
    const command = { action: "resolve", expectedVersion: 4, operationId: "resolve", exposureId: "exposure" } as const;
    const active = { ...f, target, session: meditating.session, version: 4, stored: began.hazards, command };
    expect(() => executeEnvironmentHazard(active)).toThrow(/está suspensa/);
    expect(f.roll).not.toHaveBeenCalled();
    const left = executeMeditativeTrance(meditating.encounter, meditating.session, {
      type: "meditative-trance", operation: "leave", participantId: "target", expectedVersion: 4,
    }, target, undefined, vi.fn());
    const result = executeEnvironmentHazard({ ...active, session: left.session });
    expect(result.receipt).toMatchObject({ outcome: "failed", difficulty: 17 });
    expect(f.roll).toHaveBeenCalledTimes(1);
  });

  it("does not roll for a stale version or an untracked source", () => {
    const f = setup();
    const command = { ...start, profile: { kind: "suffocation" } } as const;
    expect(() => executeEnvironmentHazard({ ...f, version: 10, command })).toThrow(/mudou/);
    expect(() => executeEnvironmentHazard({ ...f, source: undefined, command })).toThrow(/preparação/);
    expect(f.roll).not.toHaveBeenCalled();
  });

  it("persists this scenario's adjudicated immunity without rolling or applying a condition", () => {
    const f = setup();
    const outcome = executeEnvironmentHazard({ ...f, command: { ...start,
      profile: { kind: "temperature", direction: "cold", intensity: "extreme" },
      immunityReason: "Imunidade ao frio confirmada pelo mestre para este perigo.",
    } });
    expect(outcome.receipt.outcome).toBe("immune");
    expect(outcome.hazards.exposures.exposure).toMatchObject({ status: "ended", immunityReason: expect.any(String) });
    expect(outcome.session).toEqual(f.session);
    expect(f.roll).not.toHaveBeenCalled();
  });

  it("uses Fortitude for the explicitly selected fictional poison Damage profile and never reapplies it", () => {
    const f = setup();
    const began = executeEnvironmentHazard({ ...f, command: { ...start, profile: { kind: "poison-damage", rank: 3 } } });
    const result = executeEnvironmentHazard({ ...f, version: 4, stored: began.hazards,
      command: { action: "resolve", operationId: "poison", expectedVersion: 4, exposureId: "exposure" } });
    expect(result.receipt).toMatchObject({ difficulty: 18, outcome: "failed" });
    expect(result.hazards.exposures.exposure.status).toBe("ended");
    expect(result.session.participants.target.conditions.some((row) => row.effectSource?.endsWith("poison-damage"))).toBe(true);
  });

  it("escalates temperature based on elapsed periods without rolling them twice", () => {
    const f = setup();
    const began = executeEnvironmentHazard({ ...f, command: { ...start,
      profile: { kind: "temperature", direction: "heat", intensity: "extreme" },
    } });
    const next = { action: "resolve", operationId: "temp-1", expectedVersion: 4, exposureId: "exposure", elapsedSeconds: 60 } as const;
    const first = executeEnvironmentHazard({ ...f, version: 4, stored: began.hazards, command: next });
    expect(first.receipt).toMatchObject({ difficulty: 10, condition: "Fatigado" });
    expect(() => executeEnvironmentHazard({ ...f, session: first.session, version: 5, stored: first.hazards,
      command: { ...next, expectedVersion: 5, operationId: "temp-2" } })).toThrow(/não terminou/);
    const second = executeEnvironmentHazard({ ...f, session: first.session, version: 5, stored: first.hazards,
      command: { ...next, expectedVersion: 5, operationId: "temp-2", elapsedSeconds: 120 } });
    expect(second.receipt).toMatchObject({ difficulty: 11, condition: "Exausto" });
    expect(f.roll).toHaveBeenCalledTimes(2);
  });

  it.each([
    [{ kind: "temperature", direction: "cold", intensity: "extreme" }, 5, 10, 8],
    [{ kind: "suffocation" }, 5, 10, 8],
    [{ kind: "poison-damage", rank: 3 }, 12, 18, 15],
  ] as const)("applies only the highest active Inspire once on %j", (profile, die, difficulty, total) => {
    const f = setup();
    f.roll.mockReturnValue(die);
    const session = { ...f.session, fortuneScene: {
      inspirations: [
        { actorId: "one", allyIds: ["target"], active: true, rank: 3 },
        { actorId: "two", allyIds: ["target"], active: true, rank: 2 },
        { actorId: "expired", allyIds: ["target"], active: false, rank: 5 },
      ],
    } };
    const began = executeEnvironmentHazard({ ...f, session, command: { ...start, profile } });
    const resolved = executeEnvironmentHazard({ ...f, session, version: 4, stored: began.hazards,
      encounter: { ...f.encounter, round: f.encounter.round + 11 },
      command: { action: "resolve", operationId: "resolve", expectedVersion: 4, exposureId: "exposure",
        ...(profile.kind === "temperature" ? { elapsedSeconds: 60 } : {}) },
    });
    expect(resolved.receipt).toMatchObject({ total, difficulty, outcome: "failed" });
    expect(f.roll).toHaveBeenCalledTimes(1);
  });

  const withReceipts = (count: number): EnvironmentalHazardState => ({ exposures: {},
    receipts: Object.fromEntries(Array.from({ length: count }, (_, index) => [`previous-${index}`, {
      signature: "old", receipt: { exposureId: "old", outcome: "ended" as const },
    }])),
  });

  it("allows safe closure and pending dying after 200 receipts, without new starts or duplicate dice", () => {
    const f = setup();
    const profile = { kind: "suffocation" } as const;
    const staged = executeEnvironmentHazard({ ...f, stored: withReceipts(198), command: { ...start, profile } });
    expect(Object.keys(staged.hazards.receipts)).toHaveLength(199);
    const fail = executeEnvironmentHazard({ ...f, version: 4, stored: staged.hazards,
      encounter: { ...f.encounter, round: f.encounter.round + 15 },
      command: { action: "resolve", operationId: "breath", expectedVersion: 4, exposureId: "exposure" },
    });
    expect(Object.keys(fail.hazards.receipts)).toHaveLength(200);
    expect(() => executeEnvironmentHazard({ ...f, version: 5, stored: fail.hazards,
      command: { ...start, profile, operationId: "extra-start", expectedVersion: 5 } })).toThrow(/Limite/);
    const dying = executeEnvironmentHazard({ ...f, version: 5, session: fail.session, stored: fail.hazards,
      encounter: { ...f.encounter, round: f.encounter.round + 15 },
      command: { action: "resolve", operationId: "late-dying", expectedVersion: 5, exposureId: "exposure" },
    });
    expect(dying.receipt.outcome).toBe("dying");
    const command = { action: "end", operationId: "return-to-air", expectedVersion: 6, exposureId: "exposure" } as const;
    const ended = executeEnvironmentHazard({ ...f, version: 6, session: dying.session, stored: dying.hazards, command });
    expect(hasEnvironmentalAirRestriction(ended.session, "target")).toBe(false);
    expect(executeMoribundFortitudeCheck(ended.session, { participantId: "target",
      modifiers: [{ label: "Fortitude", value: 10 }] }, () => 20).status).toBe("stabilized");
    expect(executeEnvironmentHazard({ ...f, version: 7, session: ended.session,
      stored: ended.hazards, command })).toMatchObject({ repeated: true, receipt: ended.receipt });
    expect(f.roll).toHaveBeenCalledTimes(1);
  });

  it("reserves end for an exposure started as the 200th normal operation", () => {
    const f = setup();
    const command = { ...start, profile: { kind: "fall", distanceRank: 0 } } as const;
    const staged = executeEnvironmentHazard({ ...f, stored: withReceipts(199), command });
    const late = { ...f, version: 4, stored: staged.hazards };
    expect(() => executeEnvironmentHazard({ ...late,
      command: { action: "resolve", operationId: "ran-out", exposureId: "exposure", expectedVersion: 4 } })).toThrow(/Limite/);
    expect(executeEnvironmentHazard({ ...late,
      command: { action: "end", operationId: "safe-end", exposureId: "exposure", expectedVersion: 4 } }).receipt.outcome)
      .toBe("ended");
    expect(f.roll).not.toHaveBeenCalled();
  });

  it("keeps the air restriction after dying; resumes the possibility of stabilization when air returns", () => {
    const f = setup();
    const begin = executeEnvironmentHazard({ ...f, command: { ...start, profile: { kind: "suffocation" } } });
    const resolve = { action: "resolve", operationId: "check-breath", exposureId: "exposure", expectedVersion: 4 } as const;
    const fail = executeEnvironmentHazard({ ...f, version: 4, stored: begin.hazards,
      encounter: { ...f.encounter, round: f.encounter.round + 11 }, command: resolve });
    expect(fail.receipt).toMatchObject({ outcome: "failed", condition: "Incapacitado", difficulty: 10 });
    const dying = executeEnvironmentHazard({ ...f, version: 5, stored: fail.hazards, session: fail.session,
      encounter: { ...f.encounter, round: f.encounter.round + 12 },
      command: { ...resolve, expectedVersion: 5, operationId: "become-dying" } });
    expect(dying.receipt.outcome).toBe("dying");
    expect(f.roll).toHaveBeenCalledTimes(1);
    expect(hasEnvironmentalAirRestriction(dying.session, "target")).toBe(true);
    const request = { participantId: "target", modifiers: [{ label: "Fortitude", value: 10 }] };
    expect(executeMoribundFortitudeCheck(dying.session, request, () => 20).status).toBe("continues");
    const air = executeEnvironmentHazard({ ...f, version: 6, stored: dying.hazards, session: dying.session,
      encounter: { ...f.encounter, round: f.encounter.round + 12 },
      command: { action: "end", exposureId: "exposure", expectedVersion: 6, operationId: "restore-air" } });
    expect(hasEnvironmentalAirRestriction(air.session, "target")).toBe(false);
    expect(executeMoribundFortitudeCheck(air.session, request, () => 20).status).toBe("stabilized");
  });
});

it.each([
  [{ kind: "temperature", direction: "cold", intensity: "extreme" }, 10, "resisted"],
  [{ kind: "suffocation" }, 10, "resisted"],
  [{ kind: "poison-damage", rank: 3 }, 5, "failed"],
] as const)("adds Great Endurance only to the adjudicated eligible hazard: %j", (profile, total, outcome) => {
  const f = setup();
  f.roll.mockReturnValue(5);
  const target = { ...f.target, advantages: [{ id: "adv-endurance", advantageId: "grande_resistencia", ranks: 1 }] };
  const started = executeEnvironmentHazard({ ...f, target, command: { ...start, profile } });
  const resolved = executeEnvironmentHazard({
    ...f, target, stored: started.hazards, version: 4,
    encounter: { ...f.encounter, round: f.encounter.round + 11 },
    command: { action: "resolve", operationId: "great-endurance", expectedVersion: 4,
      exposureId: "exposure", ...(profile.kind === "temperature" ? { elapsedSeconds: 60 } : {}) },
  });
  expect(resolved.receipt).toMatchObject({ total, outcome });
  expect(f.roll).toHaveBeenCalledTimes(1);
});

import { consumeEncounterAction } from "@/modules/combat-actions";
import type { EncounterState } from "@/modules/encounter-state";
import type { Attribute, Skill } from "@/lib/types/character";
import type { EquipmentDamageMode } from "@/modules/equipment-lifecycle";
import { applySessionEvent, type SessionState } from "@/modules/session-state";
import { resolveCharacterSkillCheckOutcome } from "@/modules/skill-resolution";
import { createEquipmentRepairLifecycleDecision } from "./create-equipment-repair-lifecycle-decision";
import { prepareEquipmentRepairCheck } from "./prepare-equipment-repair-check";

type RepairMode =
  | { mode: "normal"; buildTimeRank: number; acceleratedTimeRanks: number; elapsedConfirmed: true }
  | { mode: "jury-rigged"; damageMode: EquipmentDamageMode };

export type AttemptEquipmentRepairCommand = {
  type: "attempt-equipment-repair";
  participantId: string;
  assetId: string;
  expectedVersion: number;
  buildDifficulty: number;
  tools: "proper" | "missing" | "gm-approved-multi-tool";
} & RepairMode;

export interface EquipmentRepairAttemptSummary {
  outcome: "success" | "failure" | "automatic-failure";
  difficulty: number;
  duration: { kind: "standard-action" } | { kind: "time-rank"; rank: number };
}

function boundedInteger(value: unknown, low: number, high: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= low && value <= high;
}

export function parseAttemptEquipmentRepairCommand(raw: Record<string, unknown>): AttemptEquipmentRepairCommand {
  const { participantId, assetId, expectedVersion, buildDifficulty, tools } = raw;
  if (raw.type !== "attempt-equipment-repair" ||
      typeof participantId !== "string" || !participantId.trim() || participantId.length > 180 ||
      typeof assetId !== "string" || !assetId.trim() || assetId.length > 180 ||
      !boundedInteger(expectedVersion, 1, Number.MAX_SAFE_INTEGER) ||
      !boundedInteger(buildDifficulty, 5, 100) ||
      (tools !== "proper" && tools !== "missing" && tools !== "gm-approved-multi-tool"))
    throw new Error("Comando de reparo inválido.");
  const common = { type: "attempt-equipment-repair" as const, participantId, assetId, expectedVersion, buildDifficulty, tools: tools as AttemptEquipmentRepairCommand["tools"] };
  const expected = ["type", "participantId", "assetId", "expectedVersion", "buildDifficulty", "tools", "mode"];
  let mode: RepairMode;
  if (raw.mode === "normal" && raw.elapsedConfirmed === true &&
      boundedInteger(raw.buildTimeRank, -5, 25) && boundedInteger(raw.acceleratedTimeRanks, 0, 6)) {
    expected.push("elapsedConfirmed", "buildTimeRank", "acceleratedTimeRanks");
    mode = { mode: "normal", elapsedConfirmed: true, buildTimeRank: raw.buildTimeRank, acceleratedTimeRanks: raw.acceleratedTimeRanks };
  } else if (raw.mode === "jury-rigged" && (raw.damageMode === "feature-loss" || raw.damageMode === "circumstance-penalty")) {
    expected.push("damageMode");
    mode = { mode: "jury-rigged", damageMode: raw.damageMode };
  } else throw new Error("Confirme o tempo do reparo ou selecione um dano para improvisar.");
  if (Object.keys(raw).length !== expected.length || expected.some((key) => !Object.hasOwn(raw, key)))
    throw new Error("Comando de reparo inválido.");
  return { ...common, ...mode };
}

/** GM selects the build parameters and confirms narrative time; the server
 * resolves Technology using the linked sheet and applies only an actual success. */
export function attemptEquipmentRepair(
  encounter: EncounterState,
  session: SessionState,
  actor: { skills: readonly Skill[]; attributes: readonly Attribute[] },
  input: AttemptEquipmentRepairCommand,
  roll: () => number,
): { encounter: EncounterState; session: SessionState; summary: EquipmentRepairAttemptSummary } {
  const command = parseAttemptEquipmentRepairCommand(input);
  if (command.mode === "normal" && encounter.started)
    throw new Error("Reparos permanentes precisam de tempo fora do combate.");
  const { participantId, assetId } = command;
  const participant = Object.hasOwn(session.participants, participantId) ? session.participants[participantId] : undefined;
  const entry = session.equipmentLifecycle?.[participantId]?.entries.find((row) => row.assetId === assetId);
  if (participant?.kind !== "character" || entry?.condition !== "damaged")
    throw new Error("Selecione equipamento danificado de uma ficha desta mesa.");
  if (command.mode === "jury-rigged" && (entry.juryRigged !== undefined ||
      (command.damageMode === "feature-loss" ? (entry.damage?.lostFeatureCount ?? 0) : (entry.damage?.circumstancePenalty ?? 0)) < 1))
    throw new Error("O dano selecionado não admite outro reparo improvisado.");
  const preparation = prepareEquipmentRepairCheck({
    participantId, assetId, assets: participant.equipmentAssets ?? [],
    skills: actor.skills, attributes: actor.attributes, session,
    buildDifficulty: command.buildDifficulty,
    buildTimeRank: command.mode === "normal" ? command.buildTimeRank : 0,
    mode: command.mode,
    ...(command.mode === "normal" ? { acceleratedTimeRanks: command.acceleratedTimeRanks } : { juryRigDamageMode: command.damageMode }),
    withoutProperTools: command.tools !== "proper",
    gmAllowsMultiTool: command.tools === "gm-approved-multi-tool",
  });
  const nextEncounter = command.mode === "jury-rigged" && encounter.started
    ? consumeEncounterAction(encounter, participantId, "standard", session, undefined, "physical").encounter
    : encounter;
  const outcome = resolveCharacterSkillCheckOutcome(preparation.request, roll);
  const decision = createEquipmentRepairLifecycleDecision(preparation, outcome);
  return {
    encounter: nextEncounter,
    session: decision.kind === "event" ? applySessionEvent(session, decision.event).state : session,
    summary: {
      outcome: decision.kind === "event" ? "success" : outcome.kind === "automatic-failure" ? "automatic-failure" : "failure",
      difficulty: preparation.plan.target.value,
      duration: preparation.plan.duration,
    },
  };
}

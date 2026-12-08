import { hasVerifiedImmunity } from "@/modules/power-uses/domain/immunity-profile";
import { hasSecondChanceFocus, resolveSecondChance, type SecondChanceHazard } from "@/modules/advantages/domain/second-chance";
import { hasPositiveAdvantage } from "@/modules/advantages";
import { findEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import {
  bindGrabSuffocation, grabSuffocationSource, isGrabSuffocationLinked, unbindGrabSuffocation,
} from "../domain/grab-suffocation-link";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import { executeMoribundFortitudeCheck, getMoribundFortitudeModifiers, hasDiehardAdvantage } from "@/modules/combat-consequences";
import { isEncounterMinion } from "@/modules/encounter-state/domain/takedown";
import { applyEnvironmentalPoisonDamageConsequences } from "@/modules/combat-consequences/domain/apply-damage-resistance-consequences";
import { createCharacterSavingThrowModifier, getCharacterSavingThrowAutomaticFailureDetails, resolveCharacterSavingThrowOutcome } from "@/modules/combat-resolution";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import type { PrepObstacle } from "@/modules/gm-prep/prep";
import { getDamageResistanceRank, getTargetImpervious, resolvePowerDamageResistance } from "@/modules/power-uses/domain/execute-power-attack-damage-resistance";
import {
  applySessionEvent, consumeTemporaryModifiersForCheck, getSessionAbilityRankProjection, getSessionCheckRestriction,
  type SessionState,
} from "@/modules/session-state";
import type { EnvironmentHazardCommand } from "../domain/environment-hazard-command";
import { getDueHazardStep, recordHazardStep, type HazardExposure } from "../domain/environment-hazard-exposure";
import { getMeditativeTrance } from "@/modules/session-state/domain/meditative-trance";
import { getTranceAbilityRank } from "./execute-meditative-trance";
import { getSuffocationBreathRounds } from "../domain/environment-hazard-rules";

export type HazardReceipt = {
  exposureId: string;
  outcome: "started" | "ended" | "resisted" | "failed" | "immune" | "no-damage" | "dying";
  difficulty?: number;
  total?: number;
  condition?: string;
  secondChance?: { first: number; second: number };
  saveUsed?: "vontade";
};
export interface EnvironmentalHazardState {
  exposures: Readonly<Record<string, HazardExposure>>;
  receipts: Readonly<Record<string, { signature: string; receipt: HazardReceipt }>>;
}

const sourceKey = (id: string) => `hazard:${id}`;
const airRestriction = (id: string) => `${sourceKey(id)}:air`;
const empty = (): EnvironmentalHazardState => ({ exposures: {}, receipts: {} });
const own = <T>(record: Readonly<Record<string, T>>, key: string) =>
  Object.hasOwn(record, key) ? record[key] : undefined;

function applyCondition(session: SessionState, exposure: HazardExposure, conditionId: string, label: string) {
  const id = conditionId === "sem-ar" ? airRestriction(exposure.id) : `${sourceKey(exposure.id)}:${conditionId}`;
  return applySessionEvent(session, { type: "apply-condition", condition: {
    id, participantId: exposure.participantId, conditionId, label,
    source: "environmental-hazard",
    effectSource: conditionId === "sem-ar" && exposure.grabHolderId !== undefined
      ? grabSuffocationSource(exposure.id) : sourceKey(exposure.id),
    components: ["condition"], duration: { kind: "until-recovery" },
  } }).state;
}

function removeCondition(session: SessionState, participantId: string, conditionInstanceId: string) {
  if (!session.participants[participantId]?.conditions.some(({ id }) => id === conditionInstanceId)) return session;
  return applySessionEvent(session, { type: "remove-condition", participantId, conditionInstanceId }).state;
}

const conditionTiers = [
  { ids: ["fatigado", "fatigued"], label: "Fatigado" },
  { ids: ["exausto", "exhausted"], label: "Exausto" },
  { ids: ["incapacitado", "incapacitated"], label: "Incapacitado" },
  { ids: ["moribundo", "dying"], label: "Moribundo" },
] as const;
function applyTemperatureFailure(session: SessionState, exposure: HazardExposure) {
  const conditions = session.participants[exposure.participantId].conditions;
  const tier = conditionTiers.findLastIndex(({ ids }) => conditions.some(({ conditionId }) =>
    (ids as readonly string[]).includes(conditionId)));
  const next = conditionTiers[Math.min(conditionTiers.length - 1, tier + 1)];
  return { session: applyCondition(session, exposure, next.ids[0], next.label), condition: next.label };
}

export function executeEnvironmentHazard(input: {
  encounter: EncounterState;
  session: SessionState;
  stored?: EnvironmentalHazardState;
  version: number;
  command: EnvironmentHazardCommand;
  source?: PrepObstacle;
  target?: CharacterDocument;
  holder?: CharacterDocument;
  roll: D20Roller;
}): { encounter?: EncounterState; session: SessionState; hazards: EnvironmentalHazardState; receipt: HazardReceipt; repeated: boolean } {
  const { command, encounter, version, target: inputTarget, source, roll } = input;
  const stored = input.stored ?? empty();
  const signature = JSON.stringify(command);
  const original = own(stored.receipts, command.operationId);
  if (original) {
    if (original.signature !== signature) throw new Error("Identificador de operação já utilizado.");
    return { session: input.session, hazards: stored, receipt: original.receipt, repeated: true };
  }
  if (command.expectedVersion !== version) throw new Error("O encontro mudou. Atualize antes de resolver.");
  assertEncounterMutationAllowed(encounter);
  const receiptCount = Object.keys(stored.receipts).length;
  const atOperationalLimit = receiptCount >= 200;
  const limitMessage = "Limite de operações ambientais atingido. Exposições já registradas ainda podem ser encerradas.";
  if (atOperationalLimit && (command.action === "start" || command.action === "start-grab-suffocation")) throw new Error(limitMessage);

  let session = input.session;
  const save = (exposure: HazardExposure, receipt: HazardReceipt) => ({
    session, receipt, repeated: false,
    hazards: {
      exposures: { ...stored.exposures, [exposure.id]: exposure },
      receipts: { ...stored.receipts, [command.operationId]: { signature, receipt } },
    },
  });
  const checkCharacter = (participantId: string) => {
    const participant = encounter.participants[participantId];
    const status = session.participants[participantId];
    if (!participant || participant.kind === "object" || !status || status.kind === "object" ||
      !inputTarget || inputTarget.id !== participant.characterId || inputTarget.userId !== getEncounterParticipantUserId(participant)) {
      throw new Error("A ficha do participante não está vinculada ao perigo.");
    }
    if (status.conditions.some(({ conditionId }) => conditionId === "morto" || conditionId === "dead"))
      throw new Error("O participante não pode sofrer nova exposição.");
    return { target: inputTarget, status };
  };

  const isActiveExposure = (entry: HazardExposure) => entry.status === "active" &&
    (entry.grabHolderId === undefined ||
      isGrabSuffocationLinked(encounter, entry.grabHolderId, entry.participantId, entry.id));

  if (command.action === "start-grab-suffocation") {
    const holderId = command.holderId;
    const actor = Object.hasOwn(encounter.participants, holderId) ? encounter.participants[holderId] : undefined;
    const hold = findEncounterGrabHold(encounter, holderId);
    if (!encounter.started || encounter.activeParticipantId !== holderId || !actor || !hold ||
      !input.holder || actor.characterId !== input.holder.id ||
      getEncounterParticipantUserId(actor) !== input.holder.userId ||
      !hasPositiveAdvantage(input.holder.advantages, "estrangulamento"))
      throw new Error("Estrangulamento exige a vantagem na ficha ativa e um alvo agarrado.");
    assertSessionActionAllowed(session, holderId, "free", "physical");
    const { target, status } = checkCharacter(hold.targetId);
    const projected = getSessionAbilityRankProjection(session, hold.targetId, "VIG");
    const stamina = projected.status === "known" ? projected.effectiveRank :
      target.attributes.find(({ id }) => id === "VIG")?.value;
    if (status.noStamina || getSessionCheckRestriction(session, hold.targetId, "VIG") === "automatic-failure" || typeof stamina !== "number")
      throw new Error("O alvo não tem Vigor utilizável. Adjudique este caso na mesa.");
    if (Object.values(stored.exposures).some((entry) => isActiveExposure(entry) &&
      entry.participantId === hold.targetId && entry.profile.kind === "suffocation"))
      throw new Error("Já há uma exposição ativa de sufocamento para o alvo.");
    const next = bindGrabSuffocation(encounter, holderId, hold.targetId, command.operationId);
    const exposure: HazardExposure = {
      id: command.operationId, sourceId: command.operationId, sourceLabel: "Estrangulamento (Agarrar)",
      grabHolderId: holderId, participantId: hold.targetId, startRound: encounter.round, status: "active",
      profile: { kind: "suffocation" },
      progress: { kind: "suffocation", breathRounds: getSuffocationBreathRounds(Math.max(-5, stamina)),
        priorSuccesses: 0, lastElapsedRound: -1 },
    };
    return { ...save(exposure, { exposureId: exposure.id, outcome: "started" }), encounter: next };
  }

  if (command.action === "start") {
    if (!source || source.id !== command.sourceId || source.kind !== "hazard" ||
      typeof source.label !== "string" || !source.label.trim())
      throw new Error("Selecione um perigo registrado na preparação do encontro.");
    const { target, status } = checkCharacter(command.participantId);
    const verifiedImmunity = command.profile.kind === "suffocation"
      ? hasVerifiedImmunity({ encounter, session, targetId: command.participantId, targetPowers: target.powers, cause: "suffocation" })
      : command.profile.kind === "poison-damage"
        ? hasVerifiedImmunity({ encounter, session, targetId: command.participantId, targetPowers: target.powers, cause: "damage", descriptors: ["veneno"] })
        : false;
    const immunityReason = command.immunityReason ?? (verifiedImmunity ? "Imunidade comprada e disponível" : undefined);
    if (command.profile.kind === "suffocation" && !immunityReason && !encounter.started)
      throw new Error("Inicie as rodadas do encontro antes de acompanhar o fôlego.");
    if (!immunityReason && command.profile.kind !== "fall" && status.noStamina) {
      throw new Error("O alvo não possui Vigor. Adjudique a exposição na mesa.");
    }
    if (Object.values(stored.exposures).some((entry) => isActiveExposure(entry) &&
      entry.participantId === command.participantId &&
      (entry.sourceId === command.sourceId ||
        (entry.profile.kind === "suffocation" && command.profile.kind === "suffocation")))) {
      throw new Error("Já há uma exposição ativa deste perigo para o participante.");
    }
    const initial = { id: command.operationId, sourceId: command.sourceId,
      sourceLabel: source.label.slice(0, 160), participantId: command.participantId,
      startRound: encounter.round, status: "active" as const,
      ...(immunityReason ? { immunityReason: immunityReason } : {}) };
    let exposure: HazardExposure;
    if (command.profile.kind === "fall") exposure = { ...initial, profile: command.profile, progress: { kind: "fall" } };
    else if (command.profile.kind === "poison-damage") exposure = { ...initial, profile: command.profile, progress: { kind: "poison-damage" } };
    else if (command.profile.kind === "temperature") exposure = { ...initial, profile: command.profile, progress: { kind: "temperature", resolvedPeriods: 0 } };
    else {
      const current = getSessionAbilityRankProjection(session, command.participantId, "VIG");
      const stamina = current.status === "known" ? current.effectiveRank : target.attributes.find(({ id }) => id === "VIG")?.value;
      if (typeof stamina !== "number" && !immunityReason) throw new Error("O Vigor do alvo não foi encontrado.");
      exposure = { ...initial, profile: command.profile, progress: {
        kind: "suffocation", breathRounds: getSuffocationBreathRounds(Math.max(-5, stamina ?? -5)), priorSuccesses: 0, lastElapsedRound: -1,
      } };
    }
    if (immunityReason)
      return save({ ...exposure, status: "ended" }, { exposureId: exposure.id, outcome: "immune" });
    return save(exposure, { exposureId: exposure.id, outcome: "started" });
  }

  let exposure = own(stored.exposures, command.exposureId);
  if (!exposure || exposure.status !== "active") throw new Error("Exposição ativa não encontrada.");
  const id = exposure.id;
  if (command.action === "end") {
    session = removeCondition(session, exposure.participantId, airRestriction(id));
    const resolved = save({ ...exposure, status: "ended" }, { exposureId: id, outcome: "ended" });
    return exposure.grabHolderId === undefined ? resolved :
      { ...resolved, encounter: unbindGrabSuffocation(encounter, exposure.grabHolderId, exposure.participantId, id) };
  }
  if (!isActiveExposure(exposure))
    throw new Error("O agarrão que mantinha esta exposição terminou.");

  const { target } = checkCharacter(exposure.participantId);
  const participantId = exposure.participantId;
  const trance = getMeditativeTrance(session, participantId);
  if (trance && exposure.profile.kind === "poison-damage")
    throw new Error("A exposição ao veneno está suspensa enquanto durar o Transe; não foi consumida.");
  // Change the pre-save reserve only. Once the encounter reaches actual breath
  // checks, their progression stays monotonic even if the character leaves trance.
  if (trance && exposure.profile.kind === "suffocation" &&
      exposure.progress.kind === "suffocation" && exposure.progress.lastElapsedRound < 0) {
    const breathingRank = getTranceAbilityRank(target, session, participantId, "VIG") +
      getTranceAbilityRank(target, session, participantId, "PRO");
    exposure = { ...exposure, profile: exposure.profile, progress: {
      ...exposure.progress, breathRounds: getSuffocationBreathRounds(Math.max(-5, breathingRank)),
    } };
  }
  const step = getDueHazardStep(exposure, { round: encounter.round, elapsedSeconds: command.elapsedSeconds });
  // At most two completion receipts per previously admitted exposure:
  // overdue dying and then end, or end alone. No arbitrary new work at the cap.
  if (atOperationalLimit && step.kind !== "dying") throw new Error(limitMessage);
  const hazard: SecondChanceHazard | undefined = step.kind === "fall" ? "fall"
    : step.kind === "breath" ? "suffocation"
    : step.kind === "temperature" && exposure.profile.kind === "temperature"
      ? exposure.profile.direction === "heat" ? "heat" : "cold"
      : undefined;
  const useSecondChance = command.useSecondChance === true;
  if (useSecondChance && (hazard === undefined || !hasSecondChanceFocus(target.advantages, { kind: "hazard", hazard })))
    throw new Error("A Segunda Chance não se aplica a este teste de perigo.");
  if (step.kind === "fall") {
    const completed = recordHazardStep(exposure, step);
    if (!step.damageRank) return save(completed, { exposureId: id, outcome: "no-damage" });
    const rank = getDamageResistanceRank(step.damageRank, getTargetImpervious(target, session, participantId), 0);
    if (rank === null) return save(completed, { exposureId: id, outcome: "immune" });
    const resolved = resolvePowerDamageResistance({
      encounter, session, rank, criticalHit: false, activeParticipantId: encounter.activeParticipantId, rollD20: roll,
      allowSecondChance: useSecondChance,
      request: { use: {
        power: { id: sourceKey(id), name: "Queda", rank, effects: [], descriptors: ["impacto"], modifiers: [] },
        actorId: participantId, targetId: participantId,
        rule: { effectId: "fall", actionType: "standard" }, modifiers: [],
        targetDefense: { label: "Queda", value: 0, kind: "defesa" },
      }, resistanceModifiers: [], targetCharacter: target },
    });
    session = resolved.session;
    return save(completed, { exposureId: id,
      outcome: resolved.resistance.outcome,
      difficulty: resolved.resistance.request.difficulty.value,
      total: resolved.resistance.check.total,
      ...(resolved.secondChance === undefined ? {} : { secondChance: resolved.secondChance }),
    });
  }
  if (step.kind === "dying") {
    session = removeCondition(session, participantId, `${sourceKey(id)}:incapacitado`);
    session = applyCondition(session, exposure, "moribundo", "Moribundo");
    return save(recordHazardStep(exposure, step), { exposureId: id, outcome: "dying", condition: "Moribundo" });
  }

  const temporary = consumeTemporaryModifiersForCheck(session, participantId, "salvamento",
    step.kind === "breath" ? ["sufocamento"] :
      step.kind === "poison-damage" ? ["veneno"] : ["temperatura"]);
  // Deluxe p. 136: use the adjudicated hazard type and the linked sheet,
  // never a hazard label or a general-purpose Fortitude bonus.
  const endurance = (step.kind === "breath" || step.kind === "temperature") &&
    hasPositiveAdvantage(target.advantages, "grande_resistencia")
    ? [{ label: "Grande Resistência", value: 5 }]
    : [];
  const savingThrow = {
    attackerId: participantId, targetId: participantId, effectId: step.kind, character: target,
    save: "fortitude" as "fortitude" | "vontade",
    difficulty: { label: "CD de resistência", value: step.difficulty, kind: "cd" as const },
    session, participantId, modifiers: [...temporary.modifiers, ...endurance],
  };
  if (trance && step.kind === "breath") {
    const will = { ...savingThrow, save: "vontade" as const };
    const fortitudeUnavailable = getCharacterSavingThrowAutomaticFailureDetails(savingThrow) !== undefined;
    const willUnavailable = getCharacterSavingThrowAutomaticFailureDetails(will) !== undefined;
    if (!willUnavailable && (fortitudeUnavailable ||
      createCharacterSavingThrowModifier(will).value > createCharacterSavingThrowModifier(savingThrow).value))
      savingThrow.save = "vontade";
  }
  const { result: check, reroll } = resolveSecondChance(useSecondChance,
    () => resolveCharacterSavingThrowOutcome(savingThrow, roll, "assembled"),
    (attempt) => attempt.kind === "resolved" ? {
      total: attempt.result.savingThrow.check.total, failed: attempt.result.savingThrow.outcome === "failed",
    } : undefined);
  const result = check.kind === "resolved" ? check.result.savingThrow : undefined;
  session = temporary.state;
  if (step.kind === "poison-damage") {
    if (!result) throw new Error("O alvo não possui a Fortitude necessária para este perfil. Adjudique na mesa.");
    const applied = applyEnvironmentalPoisonDamageConsequences(
      session, result, encounter.activeParticipantId, id, isEncounterMinion(encounter, participantId),
    );
    session = applied.state;
    if (!hasDiehardAdvantage(target) && applied.events.some((event) =>
      event.type === "apply-condition" && event.condition.conditionId === "moribundo")) {
      const modifiers = getMoribundFortitudeModifiers(session, participantId, target);
      if (modifiers) session = executeMoribundFortitudeCheck(session, { participantId, modifiers }, roll).session;
    }
    return save(recordHazardStep(exposure, step), { exposureId: id,
      outcome: result.outcome, difficulty: step.difficulty, total: result.check.total });
  }
  const passed = result?.outcome === "resisted";
  let condition: string | undefined;
  if (!passed) {
    if (step.kind === "breath") {
      session = applyCondition(session, exposure, "sem-ar", "Sem ar");
      session = applyCondition(session, exposure, "incapacitado", "Incapacitado");
      condition = "Incapacitado";
    } else {
      const next = applyTemperatureFailure(session, exposure);
      session = next.session;
      condition = next.condition;
    }
  }
  const recorded = recordHazardStep(exposure, step, passed);
  const progressed = step.kind === "temperature" && condition === "Moribundo"
    ? { ...recorded, status: "ended" as const } : recorded;
  return save(progressed, { exposureId: id,
    outcome: passed ? "resisted" : "failed", difficulty: step.difficulty,
    ...(result ? { total: result.check.total } : {}), ...(condition ? { condition } : {}),
    ...(reroll === undefined ? {} : { secondChance: reroll }),
    ...(savingThrow.save === "vontade" ? { saveUsed: "vontade" as const } : {}),
  });
}

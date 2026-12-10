import { getAfflictionAdvantageContext } from "@/modules/advantages/domain/affliction-advantage-context";
import { countAttackConcentrationApplications } from "@/modules/power-uses/domain/attack-concentration-profile";
import { registerAfflictionConcentrationHits } from "./register-affliction-concentration-hits";
import { assessAreaSpatialTarget } from "./spatial-target-eligibility";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { D20Roller } from "@/modules/check-resolution";
import type { CharacterDocument } from "@/lib/types/character";
import { createCharacterSavingThrowModifier } from "@/modules/combat-resolution";
import {
  applyEncounterEvent,
  getBurstAreaDistanceFeet,
  isValidEncounterPosition,
  isWithinDistance,
  type EncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  createAfflictionRecoverySchedule,
  createAfflictionStages,
  executePowerSavingThrowWithAfflictionArea,
  type AfflictionResistance,
  type PowerAfflictionAreaTargetResult,
  type PowerSavingThrowWithAfflictionAreaResult,
} from "@/modules/power-uses";
import type { SessionState } from "@/modules/session-state";

const AREA_MODIFIER_ID = "area";
const INSTANT_RECOVERY_MODIFIER_ID = "recuperacao-instantanea";
const UNSUPPORTED_AFFLICTION_AREA_MODIFIER_IDS = [
  "teleguiado",
  "efeito-secundario",
  "multiataque",
  "dividido",
  "progressiva",
  "concentracao",
] as const;

export type EncounterAfflictionAreaBlockMode = "concealment" | "cover";

export interface EncounterAfflictionAreaOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "perception";
  areaShape: "burst";
  radiusFeet: number;
  perceptionSense: string;
  perceptionBlockMode: EncounterAfflictionAreaBlockMode;
  resistance: AfflictionResistance;
}

export interface EncounterAfflictionAreaTargetOption {
  participantId: string;
  label: string;
}

interface EncounterAfflictionAreaOptions {
  areaPerceptions: readonly EncounterAfflictionAreaOption[];
  areaTargets: readonly EncounterAfflictionAreaTargetOption[];
}

export interface EncounterAfflictionAreaTargetSummary {
  targetId: string;
  selected: boolean;
  spatialAssessment?: "verified" | "outside-range" | "unavailable";
  outcome: "not-selected" | "automatic-failure" | "resisted" | "failed" | "immune";
  resistance?: {
    save: AfflictionResistance;
    outcome: "resisted" | "failed";
    total: number;
    difficultyClass: number;
    degree: number;
  };
  appliedStage: number | null;
  automaticFailure?: {
    absentAbilities: readonly string[];
    explanation: string;
  };
  target: {
    label: string;
    conditions: readonly string[];
  };
}

export interface EncounterAfflictionAreaSummary {
  mode: "area-perception";
  actorId: string;
  powerId: string;
  effectId: string;
  origin: EncounterPosition;
  radiusFeet: number;
  perceptionSense: string;
  perceptionBlockMode: EncounterAfflictionAreaBlockMode;
  targets: readonly EncounterAfflictionAreaTargetSummary[];
}

export interface ExecuteCharacterAfflictionAreaRequest {
  actorId: string;
  powerId: string;
  effectId: string;
  origin: EncounterPosition;
  perception: {
    sense: string;
    originPerceived: true;
    targetEvidence: readonly {
      targetId: string;
      sense: string;
      targetPointPerceived: true;
    }[];
  };
  maintenanceOccurrenceId?: string;
  actorCharacter: CharacterDocument;
  targetCharacters: Readonly<Record<string, CharacterDocument>>;
}

export interface ExecuteCharacterAfflictionAreaResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterAfflictionAreaSummary;
  engine: PowerSavingThrowWithAfflictionAreaResult;
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
}

function modifierAppliesToEffect(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return countModifierApplications(power.modifiers, effectId, modifierId) > 0;
}

function getAreaOptions(
  power: Power,
  effectId: string,
): Record<string, unknown> {
  const areaModifier = power.modifiers.find((modifier) => {
    if (modifier.modifierId !== AREA_MODIFIER_ID) return false;
    const appliesTo = modifier.appliesTo ?? modifier.modifier.appliesTo;
    return appliesTo === undefined || appliesTo.includes(effectId);
  });
  return areaModifier?.options ?? {};
}

function getAreaProfile(
  power: Power,
  effectId: string,
): {
  profile: PowerEffectProfile;
  perceptionSense: string;
  perceptionBlockMode: EncounterAfflictionAreaBlockMode;
} {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "aflicao") {
    throw new Error("selected power effect is not Affliction");
  }
  const concentrationCount = countAttackConcentrationApplications(power, effectId);
  if (concentrationCount > 1 || (concentrationCount === 1 &&
    modifierAppliesToEffect(power, effectId, INSTANT_RECOVERY_MODIFIER_ID))) {
    throw new Error("Esta combinação de Concentração em Área exige adjudicação do mestre.");
  }
  if (
    profile.action !== "padrao" ||
    profile.range !== "percepcao" ||
    (profile.duration !== "instantaneo" && !(concentrationCount === 1 && profile.duration === "concentracao"))
  ) {
    throw new Error("Affliction Area profile is not supported by this flow");
  }
  if (
    countModifierApplications(power.modifiers, effectId, AREA_MODIFIER_ID) !== 1
  ) {
    throw new Error("Affliction Area requires exactly one Area application");
  }
  const unsupportedModifier = UNSUPPORTED_AFFLICTION_AREA_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Affliction Area modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  const options = getAreaOptions(power, effectId);
  if (options.areaShape !== undefined && options.areaShape !== "burst") {
    throw new Error("Affliction Area shape is not supported by this flow");
  }
  if (
    typeof options.perceptionSense !== "string" ||
    options.perceptionSense.trim() === ""
  ) {
    throw new Error("Affliction Area perception sense is required");
  }
  const perceptionBlockMode =
    options.perceptionBlockMode === undefined
      ? "concealment"
      : options.perceptionBlockMode;
  if (
    perceptionBlockMode !== "concealment" &&
    perceptionBlockMode !== "cover"
  ) {
    throw new Error("Affliction Area perception block mode is invalid");
  }
  return {
    profile,
    perceptionSense: options.perceptionSense.trim(),
    perceptionBlockMode,
  };
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Aflição";
}

export function listCharacterAfflictionAreaOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterAfflictionAreaOption[] {
  const options: EncounterAfflictionAreaOption[] = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "aflicao") continue;
      try {
        const area = getAreaProfile(power, effect.id);
        const { save } = createAfflictionStages(
          power,
          effect.id,
          "preview-target",
          "preview-affliction",
        );
        options.push({
          powerId: power.id,
          effectId: effect.id,
          label: getPowerLabel(power, area.profile),
          rank: area.profile.rank,
          range: "perception",
          areaShape: "burst",
          radiusFeet: getBurstAreaDistanceFeet(countModifierApplications(power.modifiers, effect.id, AREA_MODIFIER_ID) - 1),
          perceptionSense: area.perceptionSense,
          perceptionBlockMode: area.perceptionBlockMode,
          resistance: save,
        });
      } catch {
        // Unsupported combinations remain unavailable until their full flow exists.
      }
    }
  }
  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

function getAreaTargetEntries(
  encounter: EncounterState,
  session: SessionState,
): { targetId: string; label: string }[] {
  return encounter.initiativeOrder.flatMap((participantId) => {
    const participant = encounter.participants[participantId];
    const sessionParticipant = session.participants[participantId];
    if (
      !participant?.characterId ||
      sessionParticipant === undefined ||
      sessionParticipant.kind === "object"
    ) {
      return [];
    }
    return [{ targetId: participantId, label: participant.label }];
  });
}

function validatePerceptionEvidence(
  request: ExecuteCharacterAfflictionAreaRequest,
  targetIds: readonly string[],
  expectedSense: string,
): void {
  if (request.perception.sense !== expectedSense) {
    throw new Error("Affliction Area perception evidence sense is invalid");
  }
  if (request.perception.originPerceived !== true) {
    throw new Error("Affliction Area origin perception evidence is required");
  }
  if (!Array.isArray(request.perception.targetEvidence)) {
    throw new Error("Affliction Area perception evidence must be a list");
  }
  const evidence = new Map<string, boolean>();
  for (const item of request.perception.targetEvidence) {
    if (typeof item !== "object" || item === null) {
      throw new Error("Affliction Area perception evidence is invalid");
    }
    if (
      typeof item.targetId !== "string" ||
      typeof item.sense !== "string" ||
      item.targetPointPerceived !== true
    ) {
      throw new Error("Affliction Area perception evidence is invalid");
    }
    if (item.sense !== expectedSense || evidence.has(item.targetId)) {
      throw new Error("Affliction Area perception evidence is invalid");
    }
    evidence.set(item.targetId, item.targetPointPerceived);
  }
  if (
    evidence.size !== targetIds.length ||
    targetIds.some((targetId) => evidence.get(targetId) !== true)
  ) {
    throw new Error(
      "Affliction Area perception evidence must cover every target",
    );
  }
}

function getTargetCharacter(
  targetId: string,
  actorId: string,
  actorCharacter: CharacterDocument,
  targetCharacters: Readonly<Record<string, CharacterDocument>>,
): CharacterDocument {
  const character =
    targetId === actorId ? actorCharacter : targetCharacters[targetId];
  if (character === undefined) {
    throw new Error("Affliction Area target character is required");
  }
  return character;
}

function getAreaTargetSummary(
  target: PowerAfflictionAreaTargetResult,
  label: string,
  session: SessionState,
): EncounterAfflictionAreaTargetSummary {
  const targetState = session.participants[target.targetId];
  if (targetState === undefined) {
    throw new Error("Affliction Area target session state was lost");
  }
  const base = {
    targetId: target.targetId,
    selected: target.selected,
    target: {
      label,
      conditions: targetState.conditions.map((condition) => condition.label),
    },
  };
  if (target.kind === "not-selected") {
    return { ...base, outcome: "not-selected", appliedStage: null };
  }
  if (target.kind === "immune") return { ...base, outcome: "immune", appliedStage: null };
  if (target.kind === "automatic-failure") {
    return {
      ...base,
      outcome: "automatic-failure",
      appliedStage: null,
      automaticFailure: {
        absentAbilities: target.absentAbilities,
        explanation: target.explanation,
      },
    };
  }
  return {
    ...base,
    outcome: target.resistance.outcome,
    appliedStage: target.application.stage?.failureDegree ?? null,
    ...(target.resistance === undefined
      ? {}
      : {
          resistance: {
            save: target.resistance.request.save as AfflictionResistance,
            outcome: target.resistance.outcome,
            total: target.resistance.check.total,
            difficultyClass: target.resistance.request.difficulty.value,
            degree: target.resistance.check.degree,
          },
        }),
  };
}

function applyRecoverySchedules(
  encounter: EncounterState,
  power: Power,
  actorId: string,
  effectId: string,
  engine: PowerSavingThrowWithAfflictionAreaResult,
): EncounterState {
  let nextEncounter = encounter;
  for (const target of engine.targets) {
    if (target.kind !== "resolved") continue;
    const appliedStage = target.application.stage?.failureDegree ?? null;
    if (appliedStage === null) continue;
    const recoverySchedule = createAfflictionRecoverySchedule({
      power,
      actorId,
      targetId: target.targetId,
      effectId,
      modifiers: getAfflictionAdvantageContext(power, effectId,
        engine.request.targets.find((entry) => entry.targetId === target.targetId)?.targetCharacter?.advantages).modifiers,
      difficulty: target.resistance.request.difficulty,
    });
    const instantRecovery = modifierAppliesToEffect(
      power,
      effectId,
      INSTANT_RECOVERY_MODIFIER_ID,
    );
    if (appliedStage < 3 && !instantRecovery) {
      const alreadyScheduled =
        nextEncounter.afflictionRecoverySchedule?.pending.some(
          (schedule) => schedule.id === recoverySchedule.id,
        ) ?? false;
      if (target.application.changed || !alreadyScheduled) {
        nextEncounter = applyEncounterEvent(nextEncounter, {
          type: "enqueue-affliction-recovery-schedules",
          schedules: [recoverySchedule],
        }).state;
      }
    } else if (appliedStage >= 3 || instantRecovery) {
      nextEncounter = applyEncounterEvent(nextEncounter, {
        type: "remove-affliction-recovery-schedules",
        scheduleIds: [recoverySchedule.id],
      }).state;
    }
  }
  return nextEncounter;
}

export function executeCharacterAfflictionArea(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterAfflictionAreaRequest,
  rollD20?: D20Roller,
): ExecuteCharacterAfflictionAreaResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Affliction Area actor is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Affliction Area power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Affliction Area effect is required",
  );
  if (!isValidEncounterPosition(request.origin)) {
    throw new Error("Affliction Area origin position is invalid");
  }
  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Affliction Area actor must be the active participant");
  }
  if (!encounter.participants[actorId] || !session.participants[actorId]) {
    throw new Error(
      "Affliction Area actor must belong to encounter and session",
    );
  }

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (power === undefined) {
    throw new Error("Affliction Area power was not found on the actor sheet");
  }
  const area = getAreaProfile(power, effectId);
  const targetEntries = getAreaTargetEntries(encounter, session);
  const concentration = countAttackConcentrationApplications(power, effectId) === 1;
  if (concentration && !request.maintenanceOccurrenceId?.trim())
    throw new Error("A Aflição em Área por Concentração exige uma ocorrência do encontro.");
  const targetIds = targetEntries.map((entry) => entry.targetId);
  validatePerceptionEvidence(request, targetIds, area.perceptionSense);

  const targetCharacters = targetEntries.map((entry) => ({
    ...entry,
    character: getTargetCharacter(
      entry.targetId,
      actorId,
      request.actorCharacter,
      request.targetCharacters,
    ),
  }));
  const radiusFeet = getBurstAreaDistanceFeet(
    countModifierApplications(power.modifiers, effectId, AREA_MODIFIER_ID) - 1,
  );
  const targets = targetCharacters.map((entry) => {
    const spatial = assessAreaSpatialTarget(
      encounter, actorId, entry.targetId, request.origin,
      (position) => isWithinDistance(request.origin, position, radiusFeet),
      area.perceptionBlockMode === "cover"
        ? { kind: "perception-cover" }
        : { kind: "perception-sense", sense: area.perceptionSense },
    );
    if (spatial.status === "awaiting-map") throw new Error("Affliction Area target position is required");
    return {
      targetId: entry.targetId,
      spatialAssessment: spatial.status,
      selected: spatial.status === "verified",
      conditionInstanceIdPrefix: `encounter:${encounter.id}:affliction-area:${actorId}:${entry.targetId}`,
      targetCharacter: entry.character,
    };
  });

  const engine = executePowerSavingThrowWithAfflictionArea(
    encounter,
    session,
    {
      power,
      actorId,
      rule: { effectId, actionType: "standard" },
      modifiers: [],
      targets: targets.map(({ spatialAssessment: _displayOnly, ...target }) => target),
    },
    rollD20,
  );
  let encounterWithRecovery = applyRecoverySchedules(
    engine.encounter,
    power,
    actorId,
    effectId,
    engine,
  );
  if (concentration) {
    const prefixes = new Map(targets.map(({ targetId, conditionInstanceIdPrefix }) => [targetId, conditionInstanceIdPrefix]));
    encounterWithRecovery = registerAfflictionConcentrationHits(
      encounterWithRecovery, { actorId, power, effectId, maintenanceGroupId: request.maintenanceOccurrenceId },
      engine.targets.flatMap((target) => target.kind === "resolved" ? [{
        targetId: target.targetId, effectRank: area.profile.rank,
        conditionInstanceIdPrefix: prefixes.get(target.targetId)!,
        resistanceModifiers: getAfflictionAdvantageContext(power, effectId,
          targets.find((entry) => entry.targetId === target.targetId)?.targetCharacter?.advantages).modifiers,
      }] : []),
    );
  }
  const spatialByTarget = new Map(targets.map((target) => [target.targetId, target.spatialAssessment]));
  const labels = new Map(
    targetEntries.map((entry) => [entry.targetId, entry.label]),
  );

  return {
    encounter: encounterWithRecovery,
    session: engine.session,
    summary: {
      mode: "area-perception",
      actorId,
      powerId,
      effectId,
      origin: request.origin,
      radiusFeet,
      perceptionSense: area.perceptionSense,
      perceptionBlockMode: area.perceptionBlockMode,
      targets: engine.targets.map((target) => ({
        ...getAreaTargetSummary(
          target,
          labels.get(target.targetId) ?? target.targetId,
          engine.session,
        ),
        spatialAssessment: spatialByTarget.get(target.targetId),
      })),
    },
    engine,
  };
}

import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import type { EncounterState } from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerCureUse,
  type PowerCureUseResult,
} from "@/modules/power-uses";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";
import { getCharacterSkillAutomaticFailureDetails } from "@/modules/skill-resolution/domain/resolve-character-skill";
import type { SessionState } from "@/modules/session-state";
import { isLineOfEffectBlocked } from "@/modules/encounter-state/domain/area-geometry";
import { checkDirectDamageRange } from "./check-direct-damage-range";
import { canRecoverFromOrdinaryCure } from "@/modules/power-uses/domain/execute-power-cure";
import type {
  EncounterCureStabilizeOption,
  EncounterCureStabilizeSummary,
} from "./execute-character-cure-stabilize";
import type {
  EncounterCureAtDistanceOption,
  EncounterCureAtDistanceSummary,
} from "./execute-character-cure-at-distance";
import type {
  EncounterCureAtPerceptionOption,
  EncounterCureAtPerceptionSummary,
} from "./execute-character-cure-at-perception";
import type { EncounterCureRestorativeOption } from "./execute-character-cure-restorative";
import type { EncounterCureRestorativeSummary } from "./execute-character-cure-restorative";
import type {
  EncounterCureEmpatheticOption,
  EncounterCureEmpatheticSummary,
} from "./execute-character-cure-empathetic";
import type {
  EncounterCureEnergizingOption,
  EncounterCureEnergizingSummary,
} from "./execute-character-cure-energizing";
import type {
  EncounterCureDiseasePoisonOption,
  EncounterCureDiseasePoisonSummary,
} from "./execute-character-cure-disease-poison";
import type { EncounterCureDiseasePoisonAreaSummary } from "./execute-character-cure-disease-poison-area";
import type { EncounterCureDiseasePoisonAreaOption } from "./execute-character-cure-disease-poison-area";
import type { EncounterCureAreaSummary } from "./execute-character-cure-area";
import type { EncounterCureAreaOption } from "./execute-character-cure-area";
import type {
  EncounterCureStabilizeAreaOption,
  EncounterCureStabilizeAreaSummary,
} from "./execute-character-cure-stabilize-area";
import type {
  EncounterCureAfflictionRecoveryOption,
  EncounterCureAfflictionRecoverySummary,
} from "./execute-character-cure-affliction-recovery";
import type {
  EncounterCureResurrectionOption,
  EncounterCureResurrectionSummary,
} from "./execute-character-cure-resurrection";

const CURE_EFFECT_ID = "cura";
const TREATMENT_SKILL_ID = "TRATAMENTO";

export type EncounterCureRange = "close";

export interface EncounterCureOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: EncounterCureRange;
}

export interface EncounterCureTargetOption {
  participantId: string;
  label: string;
}

export interface EncounterCureOptions {
  actorId: string;
  cures: readonly EncounterCureOption[];
  empatheticCures: readonly EncounterCureEmpatheticOption[];
  energizingCures: readonly EncounterCureEnergizingOption[];
  diseasePoisonCures: readonly EncounterCureDiseasePoisonOption[];
  diseasePoisonAreaCures: readonly EncounterCureDiseasePoisonAreaOption[];
  areaCures: readonly EncounterCureAreaOption[];
  stabilizeAreaCures: readonly EncounterCureStabilizeAreaOption[];
  afflictionRecoveryCures: readonly EncounterCureAfflictionRecoveryOption[];
  resurrections: readonly EncounterCureResurrectionOption[];
  distanceCures: readonly EncounterCureAtDistanceOption[];
  perceptionCures: readonly EncounterCureAtPerceptionOption[];
  stabilizations: readonly EncounterCureStabilizeOption[];
  restorations: readonly EncounterCureRestorativeOption[];
  persistentRestorations: readonly EncounterCureRestorativeOption[];
  targets: readonly EncounterCureTargetOption[];
  empatheticTargets: readonly EncounterCureTargetOption[];
  energizingTargets: readonly EncounterCureTargetOption[];
  diseasePoisonTargets: readonly EncounterCureTargetOption[];
  diseasePoisonAreaTargets: readonly EncounterCureTargetOption[];
  areaTargets: readonly EncounterCureTargetOption[];
  stabilizeAreaTargets: readonly EncounterCureTargetOption[];
  distanceTargets: readonly EncounterCureTargetOption[];
  perceptionTargets: readonly EncounterCureTargetOption[];
  stabilizationTargets: readonly EncounterCureTargetOption[];
  resurrectionTargets: readonly EncounterCureTargetOption[];
}

export interface EncounterCureTargetCharacterInput {
  participantId: string;
  label: string;
}

export interface ExecuteCharacterCureRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  actorCharacter: CharacterDocument;
}

export interface EncounterCureRollSummary {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  outcome: "success" | "failure";
  checkTotal: number;
  difficultyClass: number;
  degree: number;
  healed: number;
  target: {
    conditions: readonly string[];
  };
}

export type EncounterCureSummary =
  | EncounterCureRollSummary
  | EncounterCureEmpatheticSummary
  | EncounterCureEnergizingSummary
  | EncounterCureAtDistanceSummary
  | EncounterCureAtPerceptionSummary
  | EncounterCureDiseasePoisonSummary
  | EncounterCureDiseasePoisonAreaSummary
  | EncounterCureAreaSummary
  | EncounterCureStabilizeAreaSummary
  | EncounterCureAfflictionRecoverySummary
  | EncounterCureResurrectionSummary
  | EncounterCureStabilizeSummary
  | EncounterCureRestorativeSummary;

export interface ExecuteCharacterCureResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterCureRollSummary;
  engine: PowerCureUseResult;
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

function getSupportedCureProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== CURE_EFFECT_ID) {
    throw new Error("selected power effect is not Cure");
  }
  if (profile.action !== "padrao") {
    throw new Error("Cure action is not supported by this flow");
  }
  if (profile.range !== "perto") {
    throw new Error("Cure requires close range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Cure duration is not supported by this flow");
  }

  const modifier = power.modifiers.find((candidate) =>
    modifierAppliesToEffect(power, effectId, candidate.modifierId),
  );
  if (modifier) {
    throw new Error(
      `Cure modifier ${modifier.modifierId} is not supported by this flow`,
    );
  }

  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Cura";
}

function listOrdinaryCurePowers(
  character: Pick<CharacterDocument, "powers">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== CURE_EFFECT_ID) continue;
      try {
        powers.push({
          power,
          profile: getSupportedCureProfile(power, effect.id),
        });
      } catch {
        // Variants with extras or different timing/range stay in their
        // dedicated flows until those semantics are exposed here.
      }
    }
  }
  return powers;
}

export function hasUsableTreatmentSkill(
  character: Pick<CharacterDocument, "skills">,
): boolean {
  const skill = character.skills.find(
    (candidate) => candidate.id === TREATMENT_SKILL_ID,
  );
  return skill !== undefined && (skill.value ?? 0) > 0;
}

export function listCharacterCureOptions(
  character: Pick<CharacterDocument, "powers" | "skills">,
  targets: readonly EncounterCureTargetCharacterInput[] = [],
  context?: { encounter: EncounterState; actorId: string; session?: SessionState },
): EncounterCureOptions {
  const cures = listOrdinaryCurePowers(character)
        .map(({ power, profile }) => ({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: "close" as const,
        }))
        .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));

  return {
    actorId: "",
    cures,
    empatheticCures: [],
    energizingCures: [],
    diseasePoisonCures: [],
    diseasePoisonAreaCures: [],
    areaCures: [],
    stabilizeAreaCures: [],
    afflictionRecoveryCures: [],
    resurrections: [],
    distanceCures: [],
    perceptionCures: [],
    stabilizations: [],
    restorations: [],
    persistentRestorations: [],
    targets: targets.filter(({ participantId }) =>
      !context || (canTouchForOrdinaryCure(context.encounter, context.actorId, participantId) &&
        (!context.session || canRecoverFromOrdinaryCure(context.session, participantId))),
    ).map(({ participantId, label }) => ({
      participantId,
      label,
    })),
    empatheticTargets: [],
    energizingTargets: [],
    diseasePoisonTargets: [],
    diseasePoisonAreaTargets: [],
    areaTargets: [],
    stabilizeAreaTargets: [],
    distanceTargets: [],
    perceptionTargets: [],
    stabilizationTargets: [],
    resurrectionTargets: [],
  };
}

// Deluxe Hero's Handbook p. 162: touch or self. Use the same ordinary
// physical reach as close Damage; unpositioned scenes retain manual reach.
function canTouchForOrdinaryCure(encounter: EncounterState, actorId: string, targetId: string): boolean {
  const actor = encounter.participants[actorId];
  const target = encounter.participants[targetId];
  if (!actor || !target || target.kind === "object" || target.vehicleAssetId) return false;
  if (actorId === targetId || !actor.position || !target.position) return true;
  return checkDirectDamageRange(actor.position, target.position, { range: "close", rank: 1 }).eligible
    && !isLineOfEffectBlocked(actor.position, target.position, encounter.lineOfEffectBlockers);
}

function findPower(character: CharacterDocument, powerId: string): Power {
  const power = character.powers.find((candidate) => candidate.id === powerId);
  if (!power) {
    throw new Error("Cure power was not found on the actor sheet");
  }
  return power;
}

export function getTreatmentModifiers(
  character: CharacterDocument,
  session: SessionState,
  actorId: string,
) {
  const treatment = character.skills.find(
    (candidate) => candidate.id === TREATMENT_SKILL_ID,
  );
  if (!treatment) {
    throw new Error("Cure requires Tratamento skill");
  }

  const automaticFailure = getCharacterSkillAutomaticFailureDetails(
    treatment,
    session,
    actorId,
  );
  if (automaticFailure) {
    throw new Error("Cure Tratamento requires an available INT ability");
  }

  return getCharacterSkillCheckModifiers({
    skill: treatment,
    attributes: character.attributes,
    session,
    participantId: actorId,
  });
}

export function executeCharacterCure(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterCureRequest,
  rollD20?: D20Roller,
): ExecuteCharacterCureResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Cure actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Cure target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Cure power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Cure effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Cure actor must be the active participant");
  }
  if (!encounter.participants[actorId] || !encounter.participants[targetId]) {
    throw new Error("Cure participants must belong to the encounter");
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error("Cure participants must belong to the session");
  }

  const power = findPower(request.actorCharacter, powerId);
  const profile = getSupportedCureProfile(power, effectId);
  if (!canTouchForOrdinaryCure(encounter, actorId, targetId)) {
    throw new Error("Cura por toque exige um alvo ao alcance e sem barreiras.");
  }
  if (session.participants[targetId].absentAbilities?.includes("VIG")) {
    throw new Error("Cura comum não funciona em um alvo sem Vigor.");
  }
  const engine = executePowerCureUse(
    encounter,
    session,
    {
      power,
      actorId,
      targetId,
      rule: { effectId: profile.effectId, actionType: "standard" },
      modifiers: [],
    },
    rollD20,
  );

  if (engine.kind !== "rolled") {
    throw new Error("Cure stabilization requires a dedicated flow");
  }

  const targetState = engine.session.participants[targetId];
  if (!targetState) {
    throw new Error("Cure target session state was lost");
  }

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: {
      actorId,
      targetId,
      powerId,
      effectId: profile.effectId,
      outcome: engine.resolution.outcome,
      checkTotal: engine.resolution.total,
      difficultyClass: engine.resolution.request.target.value,
      degree: engine.resolution.degree,
      healed: engine.healed,
      target: {
        conditions: targetState.conditions.map(
          (condition) => condition.conditionId,
        ),
      },
    },
    engine,
  };
}

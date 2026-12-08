import { getGeneralAttackAdvantage } from "@/modules/advantages/domain/combat-advantage-profile";
import { attackEffectFitsPowerLevel } from "@/modules/powers/domain/power-validation";
import { getProjectedAttackAbilityBonus } from "./check-projected-attack-power-level";
import { projectEncounterPowerOptions } from "./project-encounter-power-options";
import { interruptNullifiedArray } from "./interrupt-array-nullified";
import { getEncounterManeuverDefenseFlags } from "./maneuver-defense-flags";
import { consumeEncounterFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { resolveMaintainedAimBonus } from "./aim-attack-circumstance";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import { createCharacterDefenseTarget } from "@/modules/combat-resolution";
import type { D20Roller } from "@/modules/check-resolution";
import type { EncounterState } from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  matchesPowerDescriptors,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerNullifySimultaneous,
  type PowerNullifyResistance,
  type PowerNullifySimultaneousTargetOutcome,
  type PowerNullifySimultaneousUseResult,
  type PowerNullifyTarget,
} from "@/modules/power-uses";
import type { SessionState } from "@/modules/session-state";

const ACCURATE_MODIFIER_ID = "acurado";
const INNATE_MODIFIER_ID = "inato";
const SIMULTANEOUS_MODIFIER_ID = "simultaneo";
const PRECISE_MODIFIER_ID = "preciso-nulificar";
const ALTERNATE_RESISTANCE_MODIFIER_ID = "resistencia-alternativa";
const UNSUPPORTED_NULLIFY_SIMULTANEOUS_MODIFIER_IDS = [
  "area",
  "seletivo",
  "amplo",
  "concentracao-nulificar",
  "sustentado-nulificar",
  "randomizar-nulificar",
  "efeito-colateral",
  "incontrolavel",
  "teleguiado",
  "efeito-secundario",
  "multiataque",
] as const;

export type EncounterNullifySimultaneousAttackRange = "ranged";

export interface EncounterNullifySimultaneousAttackOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: EncounterNullifySimultaneousAttackRange;
  resistance: PowerNullifyResistance;
  descriptors: readonly string[];
  precise: boolean;
}

export interface EncounterNullifySimultaneousTargetEffectOption {
  targetEffectId: string;
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  descriptors: readonly string[];
  compatiblePowerIds: readonly string[];
  innate: false;
}

export interface EncounterNullifySimultaneousTargetOption {
  participantId: string;
  label: string;
  effects: readonly EncounterNullifySimultaneousTargetEffectOption[];
}

export interface EncounterNullifySimultaneousOptions {
  actorId: string;
  attacks: readonly EncounterNullifySimultaneousAttackOption[];
  targets: readonly EncounterNullifySimultaneousTargetOption[];
}

export interface EncounterNullifySimultaneousTargetCharacterInput {
  participantId: string;
  label: string;
  character: CharacterDocument;
}

export interface ExecuteCharacterNullifySimultaneousRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
  targetEffectIds?: readonly string[];
}

export interface EncounterNullifySimultaneousTargetSummary {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  descriptors: readonly string[];
  outcome: PowerNullifySimultaneousTargetOutcome;
  targetResistance: number;
  targetResistanceKind: PowerNullifySimultaneousUseResult["targets"][number]["targetResistanceKind"];
  counter: {
    winner: "first" | "second";
    firstTotal: number;
    secondTotal: number;
  };
}

export interface EncounterNullifySimultaneousSummary {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  outcome: PowerNullifySimultaneousUseResult["outcome"];
  attackTotal: number;
  defenseClass: number;
  criticalHit: boolean;
  targets: readonly EncounterNullifySimultaneousTargetSummary[];
}

export interface ExecuteCharacterNullifySimultaneousResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterNullifySimultaneousSummary;
  engine: PowerNullifySimultaneousUseResult;
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
}

function getAttributeRank(
  character: CharacterDocument,
  attributeId: "DES",
): number {
  const attribute = character.attributes.find(
    (candidate) => candidate.id === attributeId,
  );
  if (!attribute || !Number.isInteger(attribute.value)) {
    throw new Error(`character ${attributeId} rank must be an integer`);
  }
  return attribute.value;
}

function modifierAppliesToEffect(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return countModifierApplications(power.modifiers, effectId, modifierId) > 0;
}

function getNullifyResistance(
  power: Power,
  effectId: string,
): PowerNullifyResistance {
  const configured = power.effectOptions?.[effectId]?.nulificarResistencia;
  if (configured === undefined) return "vontade";
  if (configured !== "fortitude" && configured !== "vontade") {
    throw new Error("power nullify resistance must be fortitude or vontade");
  }
  if (
    configured === "fortitude" &&
    !modifierAppliesToEffect(power, effectId, ALTERNATE_RESISTANCE_MODIFIER_ID)
  ) {
    throw new Error(
      "power nullify alternate resistance requires resistencia-alternativa",
    );
  }
  return configured;
}

function getSupportedNullifySimultaneousProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "nulificar") {
    throw new Error("selected power effect is not Nullify");
  }
  if (profile.action !== "padrao") {
    throw new Error("Simultaneous Nullify attack requires standard action");
  }
  if (profile.range !== "distancia") {
    throw new Error("Simultaneous Nullify attack requires distance range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error(
      "Simultaneous Nullify attack duration is not supported by this flow",
    );
  }
  if (power.descriptors.length === 0) {
    throw new Error("Simultaneous Nullify attack requires a descriptor");
  }
  if (!modifierAppliesToEffect(power, effectId, SIMULTANEOUS_MODIFIER_ID)) {
    throw new Error("selected Nullify power does not have Simultaneous");
  }
  getNullifyResistance(power, effectId);
  const unsupportedModifier =
    UNSUPPORTED_NULLIFY_SIMULTANEOUS_MODIFIER_IDS.find((modifierId) =>
      modifierAppliesToEffect(power, effectId, modifierId),
    );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Simultaneous Nullify modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Nulificar";
}

function listSimultaneousNullifyPowers(
  character: Pick<CharacterDocument, "powers">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "nulificar") continue;
      try {
        powers.push({
          power,
          profile: getSupportedNullifySimultaneousProfile(power, effect.id),
        });
      } catch {
        // Unsupported or malformed advanced variants stay unavailable.
      }
    }
  }
  return powers;
}

function getTargetEffectOption(
  targetPower: Power,
  targetEffectId: string,
  compatiblePowerIds: readonly string[],
): EncounterNullifySimultaneousTargetEffectOption | null {
  if (compatiblePowerIds.length === 0) return null;
  const targetEffect = targetPower.effects.find(
    (candidate) => candidate.id === targetEffectId,
  );
  if (!targetEffect) return null;
  const profile = getPowerEffectProfile(targetPower, targetEffect.id);
  return {
    targetEffectId: createInternalTargetEffectId(
      targetPower.id,
      targetEffect.id,
    ),
    powerId: targetPower.id,
    effectId: targetEffect.id,
    label:
      targetPower.name.trim() || profile.effect.name.trim() || targetEffect.id,
    rank: profile.rank,
    descriptors: [...targetPower.descriptors],
    compatiblePowerIds: [...compatiblePowerIds],
    innate: false,
  };
}

function listCompatibleTargetEffects(
  nullifyPowers: ReadonlyArray<{ power: Power; profile: PowerEffectProfile }>,
  targetCharacter: CharacterDocument,
): EncounterNullifySimultaneousTargetEffectOption[] {
  const effects: EncounterNullifySimultaneousTargetEffectOption[] = [];
  for (const targetPower of targetCharacter.powers) {
    const compatiblePowerIds = nullifyPowers
      .filter(({ power }) =>
        matchesPowerDescriptors(power.descriptors, targetPower.descriptors),
      )
      .map(({ power }) => power.id);
    if (compatiblePowerIds.length === 0) continue;
    for (const targetEffect of targetPower.effects) {
      if (
        modifierAppliesToEffect(
          targetPower,
          targetEffect.id,
          INNATE_MODIFIER_ID,
        )
      ) {
        continue;
      }
      const option = getTargetEffectOption(
        targetPower,
        targetEffect.id,
        compatiblePowerIds,
      );
      if (option) effects.push(option);
    }
  }
  return effects.sort(
    (left, right) =>
      left.powerId.localeCompare(right.powerId) ||
      left.effectId.localeCompare(right.effectId) ||
      left.label.localeCompare(right.label, "pt-BR"),
  );
}

export function listCharacterNullifySimultaneousOptions(
  character: Pick<CharacterDocument, "powers">,
  targets: readonly EncounterNullifySimultaneousTargetCharacterInput[] = [],
): EncounterNullifySimultaneousOptions {
  const simultaneousPowers = listSimultaneousNullifyPowers(character);
  const attacks = simultaneousPowers
    .map(({ power, profile }) => ({
      powerId: power.id,
      effectId: profile.effectId,
      label: getPowerLabel(power, profile),
      rank: profile.rank,
      range: "ranged" as const,
      resistance: getNullifyResistance(power, profile.effectId),
      descriptors: [...power.descriptors],
      precise: modifierAppliesToEffect(
        power,
        profile.effectId,
        PRECISE_MODIFIER_ID,
      ),
    }))
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));

  return {
    actorId: "",
    attacks,
    targets: targets
      .map((target) => ({
        participantId: target.participantId,
        label: target.label,
        effects: listCompatibleTargetEffects(
          simultaneousPowers,
          target.character,
        ),
      }))
      .filter((target) => target.effects.length > 0),
  };
}

function findPower(
  character: CharacterDocument,
  powerId: string,
  message: string,
): Power {
  const power = character.powers.find((candidate) => candidate.id === powerId);
  if (!power) throw new Error(message);
  return power;
}

function createInternalTargetEffectId(
  targetPowerId: string,
  targetEffectId: string,
): string {
  return `${targetPowerId}::${targetEffectId}`;
}

interface ResolvedTargetEffect {
  option: EncounterNullifySimultaneousTargetEffectOption;
  target: PowerNullifyTarget;
}

function resolveTargetEffects(
  nullifyPower: Power,
  targetCharacter: CharacterDocument,
  targetId: string,
  session: SessionState,
): ResolvedTargetEffect[] {
  const effects: ResolvedTargetEffect[] = [];
  for (const targetPower of targetCharacter.powers) {
    if (
      !matchesPowerDescriptors(
        nullifyPower.descriptors,
        targetPower.descriptors,
      )
    ) {
      continue;
    }
    for (const targetEffect of targetPower.effects) {
      if (
        modifierAppliesToEffect(
          targetPower,
          targetEffect.id,
          INNATE_MODIFIER_ID,
        )
      ) {
        continue;
      }
      const targetProfile = getPowerEffectProfile(targetPower, targetEffect.id);
      const option: EncounterNullifySimultaneousTargetEffectOption = {
        targetEffectId: createInternalTargetEffectId(
          targetPower.id,
          targetEffect.id,
        ),
        powerId: targetPower.id,
        effectId: targetEffect.id,
        label:
          targetPower.name.trim() ||
          targetProfile.effect.name.trim() ||
          targetEffect.id,
        rank: targetProfile.rank,
        descriptors: [...targetPower.descriptors],
        compatiblePowerIds: [nullifyPower.id],
        innate: false,
      };
      effects.push({
        option,
        target: {
          effectId: createInternalTargetEffectId(
            targetPower.id,
            targetEffect.id,
          ),
          effectRank: targetProfile.rank,
          descriptors: [...targetPower.descriptors],
          innate: false,
          targetRole: "user",
          targetCharacter: {
            character: targetCharacter,
            session,
            participantId: targetId,
          },
        },
      });
    }
  }
  return effects.sort(
    (left, right) =>
      left.option.powerId.localeCompare(right.option.powerId) ||
      left.option.effectId.localeCompare(right.option.effectId) ||
      left.option.label.localeCompare(right.option.label, "pt-BR"),
  );
}

function toCounterSummary(
  counter: PowerNullifySimultaneousUseResult["targets"][number]["counter"],
) {
  return {
    winner: counter.winner,
    firstTotal: counter.first.total,
    secondTotal: counter.second.total,
  };
}

export function executeCharacterNullifySimultaneous(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterNullifySimultaneousRequest,
  rollD20?: D20Roller,
): ExecuteCharacterNullifySimultaneousResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Simultaneous Nullify attack actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Simultaneous Nullify attack target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Simultaneous Nullify attack power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Simultaneous Nullify attack effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error(
      "Simultaneous Nullify attack actor must be the active participant",
    );
  }
  if (actorId === targetId) {
    throw new Error(
      "Simultaneous Nullify attack target must be another participant",
    );
  }
  if (!encounter.participants[actorId] || !encounter.participants[targetId]) {
    throw new Error(
      "Simultaneous Nullify attack participants must belong to the encounter",
    );
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error(
      "Simultaneous Nullify attack participants must belong to the session",
    );
  }

  const power = findPower(
    request.actorCharacter,
    powerId,
    "Simultaneous Nullify attack power was not found on the actor sheet",
  );
  const profile = getSupportedNullifySimultaneousProfile(power, effectId);
  const precise = modifierAppliesToEffect(power, effectId, PRECISE_MODIFIER_ID);
  if (!precise && request.targetEffectIds !== undefined) {
    throw new Error(
      "Simultaneous Nullify target effect selection requires Precise",
    );
  }
  if (
    precise &&
    (!Array.isArray(request.targetEffectIds) ||
      request.targetEffectIds.length === 0)
  ) {
    throw new Error(
      "Precise Simultaneous Nullify requires at least one target effect",
    );
  }
  const resolvedTargetEffects = resolveTargetEffects(
    power,
    projectEncounterPowerOptions(encounter, session, targetId, request.targetCharacter),
    targetId,
    session,
  );
  if (resolvedTargetEffects.length === 0) {
    throw new Error(
      "Simultaneous Nullify target has no compatible non-Innate effects",
    );
  }

  const availableEffectIds = resolvedTargetEffects.map(
    ({ target }) => target.effectId,
  );
  let selectedTargetEffects = resolvedTargetEffects;
  if (precise) {
    const selectedEffectIds = new Set<string>();
    for (const targetEffectId of request.targetEffectIds!) {
      if (typeof targetEffectId !== "string" || targetEffectId.trim() === "") {
        throw new Error("Precise target effect ids must be non-empty strings");
      }
      const normalizedTargetEffectId = targetEffectId.trim();
      if (selectedEffectIds.has(normalizedTargetEffectId)) {
        throw new Error("Precise target effect ids must be unique");
      }
      selectedEffectIds.add(normalizedTargetEffectId);
    }
    const availableEffectIdSet = new Set(availableEffectIds);
    for (const targetEffectId of selectedEffectIds) {
      if (!availableEffectIdSet.has(targetEffectId)) {
        throw new Error("Precise target effect id is not available");
      }
    }
    selectedTargetEffects = resolvedTargetEffects.filter(({ target }) =>
      selectedEffectIds.has(target.effectId),
    );
  }

  const attackModifiers = [
    {
      label: "Destreza",
      value: getAttributeRank(request.actorCharacter, "DES"),
    },
  ];
  const accurateRanks = countModifierApplications(
    power.modifiers,
    effectId,
    ACCURATE_MODIFIER_ID,
  );
  if (accurateRanks > 0) {
    attackModifiers.push({ label: "Acurado", value: accurateRanks * 2 });
  }

  const rangedAttack = getGeneralAttackAdvantage(request.actorCharacter.advantages, "ranged");
  if (rangedAttack) attackModifiers.push(rangedAttack);

  const purchasedAttack = attackModifiers.reduce((total, modifier) => total + modifier.value, 0) +
    getProjectedAttackAbilityBonus(session, actorId, "ranged");
  if (!attackEffectFitsPowerLevel(profile.rank, purchasedAttack, request.actorCharacter.status.powerLevel))
    throw new Error("O ataque mais Nulificar excede 2 × o Nível de Poder.");

  const aim = resolveMaintainedAimBonus(encounter, actorId, targetId, "ranged", request.actorCharacter.advantages);
  if (aim) attackModifiers.push(aim);

  const targetDefense = createCharacterDefenseTarget({
    character: request.targetCharacter,
    defense: "esquiva",
    session,
    participantId: targetId,
    ...getEncounterManeuverDefenseFlags(encounter, actorId, targetId),
  });
  const engine = executePowerNullifySimultaneous(
    consumeEncounterFeint(encounter, actorId, targetId),
    {
      use: {
        power,
        actorId,
        targetId,
        rule: { effectId, actionType: "standard" },
        modifiers: attackModifiers,
        targetDefense,
      },
      targets: selectedTargetEffects.map(({ target }) => target),
      ...(precise ? { availableEffectIds } : {}),
    },
    rollD20,
    session,
  );

  const targetByInternalId = new Map(
    resolvedTargetEffects.map((resolved) => [
      resolved.target.effectId,
      resolved.option,
    ]),
  );
  const targets = engine.targets.map((target) => {
    const option = targetByInternalId.get(target.target.effectId);
    if (!option) {
      throw new Error("Simultaneous Nullify returned an unknown target effect");
    }
    return {
      powerId: option.powerId,
      effectId: option.effectId,
      label: option.label,
      rank: option.rank,
      descriptors: option.descriptors,
      outcome: target.outcome,
      targetResistance: target.targetResistance,
      targetResistanceKind: target.targetResistanceKind,
      counter: toCounterSummary(target.counter),
    } satisfies EncounterNullifySimultaneousTargetSummary;
  });

  const updatedSession = targets.reduce((current, entry) =>
    entry.outcome === "nullified"
      ? interruptNullifiedArray(current, targetId, request.targetCharacter.powers, entry.powerId) : current,
  session);
  return {
    encounter: engine.attack.execution.encounter,
    session: updatedSession,
    summary: {
      actorId,
      targetId,
      powerId,
      effectId: profile.effectId,
      outcome: engine.outcome,
      attackTotal: engine.attack.execution.resolution.check.total,
      defenseClass: targetDefense.value,
      criticalHit: engine.attack.execution.criticalHit,
      targets,
    },
    engine,
  };
}

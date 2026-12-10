import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { reconcileSceneEnvironmentFields } from "./execute-scene-environment";
import { retireSceneSummon } from "./scene-summon-lifecycle";
import { setEnhancedTraitSources } from "@/modules/power-uses/domain/enhanced-trait-session";
import { readSceneControlProfile } from "@/modules/power-uses/domain/scene-control-profile";
import { isIncapacitatingCondition } from "@/modules/session-state/domain/condition-implications";
import { interruptNullifiedArray } from "./interrupt-array-nullified";
import { findAlternateArrayMembership } from "@/modules/powers/domain/alternate-array-membership";
import { projectEncounterPowerOptions } from "./project-encounter-power-options";
import { interruptSessionMovement } from "@/modules/power-uses/domain/movement-effect-session";
import { createNullifySuppression } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { interruptProtectionPower } from "@/modules/power-uses/domain/maintained-protection";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { getEncounterManeuverDefenseFlags } from "./maneuver-defense-flags";
import { consumeEncounterFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { resolveMaintainedAimBonus } from "./aim-attack-circumstance";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import { createCharacterDefenseTarget } from "@/modules/combat-resolution";
import type { EncounterState } from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  matchesPowerDescriptors,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerNullify,
  type PowerNullifyBroadAuthorization,
  type PowerNullifyOutcome,
  type PowerNullifyResistance,
  type PowerNullifyUseResult,
} from "@/modules/power-uses";
import type { D20Roller } from "@/modules/check-resolution";
import type { SessionState } from "@/modules/session-state";

const ACCURATE_MODIFIER_ID = "acurado";
const INNATE_MODIFIER_ID = "inato";
const ALTERNATE_RESISTANCE_MODIFIER_ID = "resistencia-alternativa";
const BROAD_NULLIFY_MODIFIER_ID = "amplo";
const UNSUPPORTED_NULLIFY_MODIFIER_IDS = [
  "area",
  "seletivo",
  "simultaneo",
  "preciso-nulificar",
  "randomizar-nulificar",
  "efeito-colateral",
  "incontrolavel",
  "teleguiado",
  "efeito-secundario",
  "multiataque",
] as const;

export type EncounterNullifyAttackRange = "ranged";

export interface EncounterNullifyAttackOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: EncounterNullifyAttackRange;
  resistance: PowerNullifyResistance;
  descriptors: readonly string[];
}

export interface EncounterNullifyTargetEffectOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  descriptors: readonly string[];
  innate: false;
  compatiblePowerIds: readonly string[];
  broadCompatiblePowerIds: readonly string[];
}

export interface EncounterNullifyTargetOption {
  participantId: string;
  label: string;
  effects: readonly EncounterNullifyTargetEffectOption[];
}

export interface EncounterNullifyOptions {
  actorId: string;
  attacks: readonly EncounterNullifyAttackOption[];
  targets: readonly EncounterNullifyTargetOption[];
}

export interface EncounterNullifyOptionsContext {
  allowBroad?: boolean;
  session?: SessionState;
}

export interface EncounterNullifyTargetCharacterInput {
  participantId: string;
  label: string;
  character: CharacterDocument;
}

export interface ExecuteCharacterNullifyRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  targetPowerId: string;
  targetEffectId: string;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
  broadAuthorization?: PowerNullifyBroadAuthorization;
}

export interface EncounterNullifySummary {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  targetPowerId: string;
  targetEffectId: string;
  outcome: PowerNullifyOutcome;
  attackTotal: number;
  defenseClass: number;
  criticalHit: boolean;
  targetResistance: number;
  targetResistanceKind: PowerNullifyUseResult["targetResistanceKind"];
  targetEffect: {
    powerId: string;
    effectId: string;
    label: string;
    rank: number;
    descriptors: readonly string[];
  };
  counter: {
    winner: "first" | "second";
    firstTotal: number;
    secondTotal: number;
  } | null;
}

export interface ExecuteCharacterNullifyResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterNullifySummary;
  engine: PowerNullifyUseResult;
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

export function createCharacterNullifyBroadAuthorization(
  encounterAdminId: string,
  power: Power,
  effectId: string,
  targetCharacter: Pick<CharacterDocument, "powers">,
  targetPowerId: string,
  targetEffectId: string,
): PowerNullifyBroadAuthorization | undefined {
  if (!encounterAdminId.trim()) return undefined;
  if (
    !modifierAppliesToEffect(power, effectId, BROAD_NULLIFY_MODIFIER_ID) ||
    getEffectDescriptors(power, effectId).length !== 1
  ) {
    return undefined;
  }

  const targetPower = targetCharacter.powers.find(
    (candidate) => candidate.id === targetPowerId,
  );
  const targetEffect = targetPower?.effects.find(
    (candidate) => candidate.id === targetEffectId,
  );
  if (
    !targetPower ||
    !targetEffect ||
    getEffectDescriptors(targetPower, targetEffectId).length === 0 ||
    modifierAppliesToEffect(targetPower, targetEffectId, INNATE_MODIFIER_ID) ||
    matchesPowerDescriptors(getEffectDescriptors(power, effectId), getEffectDescriptors(targetPower, targetEffectId))
  ) {
    return undefined;
  }

  return {
    descriptor: getEffectDescriptors(power, effectId)[0],
    effectIds: [targetEffect.id],
  };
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

function getSupportedNullifyProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "nulificar") {
    throw new Error("selected power effect is not Nullify");
  }
  if (profile.action !== "padrao") {
    throw new Error("Nullify attack action is not supported by this flow");
  }
  if (profile.range !== "distancia") {
    throw new Error("Nullify attack requires distance range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Nullify attack duration is not supported by this flow");
  }
  if (getEffectDescriptors(power, effectId).length === 0) {
    throw new Error("Nullify attack requires a descriptor");
  }
  getNullifyResistance(power, effectId);
  const concentration = countModifierApplications(power.modifiers, effectId, "concentracao-nulificar");
  const sustained = countModifierApplications(power.modifiers, effectId, "sustentado-nulificar");
  if (concentration > 1 || sustained > 1 || (sustained > 0 && concentration !== 1))
    throw new Error("Nulificar Sustentado exige uma única Concentração.");
  const unsupportedModifier = UNSUPPORTED_NULLIFY_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Nullify attack modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Nulificar";
}

function listOrdinaryNullifyPowers(
  character: Pick<CharacterDocument, "powers">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "nulificar") continue;
      try {
        powers.push({
          power,
          profile: getSupportedNullifyProfile(power, effect.id),
        });
      } catch {
        // Advanced Nullify variants stay unavailable until their complete
        // targeting and duration semantics are exposed by a dedicated flow.
      }
    }
  }
  return powers;
}

function getTargetEffectOption(
  targetPower: Power,
  targetEffectId: string,
  compatiblePowerIds: readonly string[],
  broadCompatiblePowerIds: readonly string[],
): EncounterNullifyTargetEffectOption | null {
  const targetEffect = targetPower.effects.find(
    (candidate) => candidate.id === targetEffectId,
  );
  if (
    !targetEffect ||
    (compatiblePowerIds.length === 0 && broadCompatiblePowerIds.length === 0)
  ) {
    return null;
  }
  const profile = getPowerEffectProfile(targetPower, targetEffect.id);
  return {
    powerId: targetPower.id,
    effectId: targetEffect.id,
    label:
      targetPower.name.trim() || profile.effect.name.trim() || targetEffect.id,
    rank: profile.rank,
    descriptors: getEffectDescriptors(targetPower, targetEffect.id),
    innate: false,
    compatiblePowerIds: [...compatiblePowerIds],
    broadCompatiblePowerIds: [...broadCompatiblePowerIds],
  };
}

function listCompatibleTargetEffects(
  nullifyPowers: ReadonlyArray<{
    power: Power;
    profile: PowerEffectProfile;
  }>,
  targetCharacter: CharacterDocument,
  allowBroad: boolean,
  trackedActiveEffectIds: ReadonlySet<string>,
): EncounterNullifyTargetEffectOption[] {
  const effects: EncounterNullifyTargetEffectOption[] = [];
  for (const targetPower of targetCharacter.powers) {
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
      const eligible = nullifyPowers.filter(({ power, profile }) =>
        !modifierAppliesToEffect(power, profile.effectId, "concentracao-nulificar") ||
        trackedActiveEffectIds.has(JSON.stringify([targetPower.id, targetEffect.id])),
      );
      const compatiblePowerIds = eligible
        .filter(({ power, profile }) =>
          matchesPowerDescriptors(getEffectDescriptors(power, profile.effectId), getEffectDescriptors(targetPower, targetEffect.id)),
        )
        .map(({ power }) => power.id);
      const broadCompatiblePowerIds = allowBroad
        ? eligible
            .filter(
              ({ power, profile }) =>
                getEffectDescriptors(power, profile.effectId).length === 1 &&
                getEffectDescriptors(targetPower, targetEffect.id).length > 0 &&
                modifierAppliesToEffect(
                  power,
                  profile.effectId,
                  BROAD_NULLIFY_MODIFIER_ID,
                ) &&
                !matchesPowerDescriptors(
                  getEffectDescriptors(power, profile.effectId),
                  getEffectDescriptors(targetPower, targetEffect.id),
                ),
            )
            .map(({ power }) => power.id)
        : [];
      const option = getTargetEffectOption(
        targetPower,
        targetEffect.id,
        compatiblePowerIds,
        broadCompatiblePowerIds,
      );
      if (option) effects.push(option);
    }
  }
  return effects.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

export function listCharacterNullifyOptions(
  character: Pick<CharacterDocument, "powers">,
  targets: readonly EncounterNullifyTargetCharacterInput[] = [],
  context: EncounterNullifyOptionsContext = {},
): EncounterNullifyOptions {
  const ordinaryPowers = listOrdinaryNullifyPowers(character);
  const compatibleTargets = targets.map((target) => ({
    participantId: target.participantId,
    label: target.label,
    effects: listCompatibleTargetEffects(
      ordinaryPowers,
      target.character,
      context.allowBroad === true,
      new Set([
        ...(context.session?.participants[target.participantId]?.protectionEffects ?? [])
          .filter((effect) => effect.status === "active")
          .map((effect) => JSON.stringify([effect.powerId, "protecao"])),
        ...(context.session?.participants[target.participantId]?.movementEffects ?? [])
          .filter((effect) => effect.status === "active")
          .map((effect) => JSON.stringify([effect.powerId, effect.effectId])),
      ]),
    ),
  })).filter((target) => target.effects.length > 0);
  const attacks = ordinaryPowers
    .filter(({power, profile}) =>
      !modifierAppliesToEffect(power, profile.effectId, "concentracao-nulificar") ||
      compatibleTargets.some(({ effects }) => effects.some((effect) =>
        effect.compatiblePowerIds.includes(power.id) || effect.broadCompatiblePowerIds.includes(power.id),
      )),
    )
    .map(({ power, profile }) => ({
      powerId: power.id,
      effectId: profile.effectId,
      label: getPowerLabel(power, profile),
      rank: profile.rank,
      range: "ranged" as const,
      resistance: getNullifyResistance(power, profile.effectId),
      descriptors: getEffectDescriptors(power, profile.effectId),
    }))
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));
  return { actorId: "", attacks, targets: compatibleTargets };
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

function assertTargetEffectCompatibility(
  nullifyPower: Power,
  targetPower: Power,
  targetEffectId: string,
  broadAuthorization?: PowerNullifyBroadAuthorization,
): PowerEffectProfile {
  const targetEffect = targetPower.effects.find(
    (candidate) => candidate.id === targetEffectId,
  );
  if (!targetEffect) {
    throw new Error("selected target effect was not found on the target sheet");
  }
  if (
    modifierAppliesToEffect(targetPower, targetEffectId, INNATE_MODIFIER_ID)
  ) {
    throw new Error("Nullify cannot target an innate effect");
  }
  if (
    !matchesPowerDescriptors(
      getEffectDescriptors(nullifyPower, "nulificar"),
      getEffectDescriptors(targetPower, targetEffectId),
    ) &&
    broadAuthorization === undefined
  ) {
    throw new Error("Nullify descriptors do not match the target effect");
  }
  return getPowerEffectProfile(targetPower, targetEffectId);
}

export function executeCharacterNullify(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterNullifyRequest,
  rollD20?: D20Roller,
): ExecuteCharacterNullifyResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Nullify attack actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Nullify attack target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Nullify attack power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Nullify attack effect is required",
  );
  const targetPowerId = normalizeRequiredString(
    request.targetPowerId,
    "Nullify target power is required",
  );
  const targetEffectId = normalizeRequiredString(
    request.targetEffectId,
    "Nullify target effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Nullify attack actor must be the active participant");
  }
  if (actorId === targetId) {
    throw new Error("Nullify attack target must be another participant");
  }
  if (!encounter.participants[actorId] || !encounter.participants[targetId]) {
    throw new Error("Nullify attack participants must belong to the encounter");
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error("Nullify attack participants must belong to the session");
  }

  const power = findPower(
    request.actorCharacter,
    powerId,
    "Nullify attack power was not found on the actor sheet",
  );
  const profile = getSupportedNullifyProfile(power, effectId);
  const targetPowers = projectEncounterPowerOptions(encounter, session, targetId, request.targetCharacter);
  const targetPower = findPower(
    targetPowers,
    targetPowerId,
    "selected target power was not found on the target sheet",
  );
  const activeProtection = targetEffectId === "protecao" &&
    session.participants[targetId].protectionEffects?.some((effect) =>
      effect.powerId === targetPowerId && effect.status === "active",
    ) === true;
  const activeMovement = session.participants[targetId].movementEffects?.some((effect) =>
    effect.powerId === targetPowerId && effect.effectId === targetEffectId && effect.status === "active") === true;
  const activeTracked = activeProtection || activeMovement;
  const concentration = modifierAppliesToEffect(power, effectId, "concentracao-nulificar");
  if (concentration && !activeTracked)
    throw new Error("Nulificar por Concentração exige uma Proteção ou um poder de movimento ativo e rastreado.");
  const targetProfile = assertTargetEffectCompatibility(
    power,
    targetPower,
    targetEffectId,
    request.broadAuthorization,
  );
  if (
    request.broadAuthorization !== undefined &&
    (!modifierAppliesToEffect(power, effectId, BROAD_NULLIFY_MODIFIER_ID) ||
      getEffectDescriptors(power, effectId).length !== 1)
  ) {
    throw new Error(
      "Nullify Broad authorization requires one declared descriptor and amplo",
    );
  }
  const targetEffect = targetPower.effects.find(
    (candidate) => candidate.id === targetEffectId,
  );
  if (!targetEffect) {
    throw new Error("selected target effect was not found on the target sheet");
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

  attackModifiers.push(...linkedSheetAttackModifiers({
    character: request.actorCharacter, power, effectId, range: "distancia", rank: profile.rank,
    permanentBase: attackModifiers, session, participantId: actorId,
  }));

  const aim = resolveMaintainedAimBonus(encounter, actorId, targetId, "ranged", request.actorCharacter.advantages);
  if (aim) attackModifiers.push(aim);

  const targetDefense = createCharacterDefenseTarget({
    character: request.targetCharacter,
    defense: "esquiva",
    session,
    participantId: targetId,
    ...getEncounterManeuverDefenseFlags(encounter, actorId, targetId),
  });
  const engine = executePowerNullify(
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
      targetEffect: {
        effectId: targetEffectId,
        effectRank: targetProfile.rank,
        descriptors: getEffectDescriptors(targetPower, targetEffectId),
        innate: false,
        targetRole: "user",
        targetCharacter: {
          character: request.targetCharacter,
          session,
          participantId: targetId,
        },
      },
      ...(request.broadAuthorization === undefined
        ? {}
        : { broadAuthorization: request.broadAuthorization }),
    },
    rollD20,
    session,
  );

  let effectEncounter = engine.attack.execution.encounter;
  let effectSession = session;
  const array = findAlternateArrayMembership(request.targetCharacter.powers, targetPowerId);
  if (engine.outcome === "nullified") {
    if (array) {
      // Shared interruption on a successful counter. Without Concentration
      // this is an instantaneous shutdown, not a persistent group lock.
      effectSession = interruptNullifiedArray(effectSession, targetId, request.targetCharacter.powers, targetPowerId);
    } else {
      if (activeProtection) effectSession = interruptProtectionPower(effectSession, targetId, targetPowerId);
      if (activeMovement) effectSession = interruptSessionMovement(effectSession, targetId, targetPowerId);
      // Instantaneous Nullify only ends the exact manifested scene source.
      // It does not lock future purchases or erase resolved consequences.
      const scene = readSceneControlProfile(targetPower);
      if (scene?.kind === "environment" && targetEffectId === "ambiente") {
        const fields = reconcileSceneEnvironmentFields(effectEncounter, effectSession).activeSceneEnvironment;
        const remaining = fields?.filter((field) => field.participantId !== targetId || field.powerId !== targetPowerId);
        if (fields && remaining && remaining.length !== fields.length) {
          effectEncounter = { ...effectEncounter };
          if (remaining.length) effectEncounter.activeSceneEnvironment = remaining;
          else delete effectEncounter.activeSceneEnvironment;
        }
      } else if (scene?.kind === "summon" && targetEffectId === "invocar") {
        const link = effectEncounter.sceneSummons?.find((entry) =>
          entry.casterId === targetId && entry.powerId === targetPowerId && !entry.retiring);
        if (link) {
          const incapacitated = effectSession.participants[link.token]?.conditions.some(({ conditionId }) =>
            isIncapacitatingCondition(conditionId)) ?? false;
          const retired = retireSceneSummon(effectEncounter, effectSession, link, incapacitated);
          effectEncounter = retired.encounter;
          effectSession = retired.session;
        }
      } else if (scene?.kind === "variable" && targetEffectId === "variavel") {
        const sources = effectSession.participants[targetId]?.activeEnhancedTraits;
        const remaining = sources?.filter((entry) => entry.powerId !== targetPowerId);
        if (sources && remaining && remaining.length !== sources.length)
          effectSession = setEnhancedTraitSources(effectSession, targetId, remaining);
      }

    }
  }
  if (activeTracked && engine.concentration) {
    effectEncounter = applyEncounterEvent(effectEncounter, {
      type: "upsert-nullify-suppression",
      suppression: createNullifySuppression(targetPowerId, targetPower.name.trim() || targetProfile.effect.name.trim() || targetEffectId, engine.concentration, array),
    }).state;
  }

  return {
    encounter: effectEncounter,
    session: effectSession,
    summary: {
      actorId,
      targetId,
      powerId,
      effectId,
      targetPowerId,
      targetEffectId,
      outcome: engine.outcome,
      attackTotal: engine.attack.execution.resolution.check.total,
      defenseClass: targetDefense.value,
      criticalHit: engine.attack.execution.criticalHit,
      targetResistance: engine.targetResistance,
      targetResistanceKind: engine.targetResistanceKind,
      targetEffect: {
        powerId: targetPower.id,
        effectId: targetEffect.id,
        label:
          targetPower.name.trim() ||
          targetProfile.effect.name.trim() ||
          targetEffect.id,
        rank: targetProfile.rank,
        descriptors: getEffectDescriptors(targetPower, targetEffect.id),
      },
      counter:
        engine.counter === null
          ? null
          : {
              winner: engine.counter.winner,
              firstTotal: engine.counter.first.total,
              secondTotal: engine.counter.second.total,
            },
    },
    engine,
  };
}

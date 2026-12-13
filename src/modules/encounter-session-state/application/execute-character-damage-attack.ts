import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { unarmedSkill } from "./execute-unarmed-disarm";
import { getPurchasedUnarmedDamageRank, getUnarmedSceneDamageRank } from "./unarmed-damage-rank";
import { canUseEncounterMinionRoutine } from "@/modules/encounter-state/domain/takedown";
import { getProjectedAttackAbilityBonus, getProjectedPowerLevelCheckedAttackAdvantage } from "./check-projected-attack-power-level";
import { applyPreparedDeflect } from "./execute-deflect";
import { assertIndividualOffensiveUseAvailable } from "@/modules/powers/domain/linked-offensive-profile";
import { stageTakedownAfterDamage } from "@/modules/encounter-state/domain/takedown";
import { consumeRedirectTrick, wasTrickedForRedirect } from "@/modules/encounter-state/domain/redirect-trick";
import { arePositionsAdjacent } from "@/modules/encounter-state/domain/area-geometry";
import {
  assertDamageAttackPreflight,
  type PowerAttackWithDamageResistanceRequest,
} from "@/modules/power-uses/domain/execute-power-attack-damage-resistance";
import type { CounteringInterruptDecision, ConfirmedIncomingCounteringEffect } from "@/modules/encounter-countering/resolve-countering-interrupt";
import { consumeExtraordinaryDamageBonus } from "@/modules/extra-effort-uses/domain/execute-extraordinary-pair";
import { consumeUltimateAim } from "@/modules/hero-point-uses/domain/execute-ultimate-effort";
import type { RicochetWaypoint } from "./assess-ricochet-path";
import { assessDirectSpatialTarget, assessRicochetSpatialTarget, getDirectPowerRangeProfile } from "./spatial-target-eligibility";
import {
  getGeneralAttackAdvantage,
  getImprovedCriticalThreatMinimum,
} from "../../advantages/domain/combat-advantage-profile";
import type { AttackTradeoffChoice } from "../../advantages/domain/attack-tradeoff";
import { resolveEncounterAttackTradeoff } from "./resolve-encounter-attack-tradeoff";
import { withGrabCheckConditions } from "./grab-check-conditions";
import { getEncounterGrabDefense } from "@/modules/encounter-state/domain/grab-maneuver";
import {
  consumeEncounterFeint,
  isVulnerableToFeint,
} from "@/modules/encounter-state/domain/feint-maneuver";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { listInterposeCandidates, openInterposeWindow } from "./interpose-damage";
import { isSessionDevicePowerAvailable, requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { getEquipmentAttackPenalty, listUsableSessionWeapons } from "../../character-assets/domain/session-equipment";
import { resolveEquipmentCapability, type EquipmentCriticalThreshold } from "../../character-assets/domain/operational-equipment-capability";
import { prepareGroundCharge, type ChargeMovementMode } from "./prepare-ground-charge";
import { resolveMaintainedAimBonus } from "./aim-attack-circumstance";
import type {
  EncounterChargeResolution,
  EncounterPosition,
} from "@/modules/encounter-state/domain/types";
import type { CharacterDocument } from "@/lib/types/character";
import {
  hasPowerAttackAdvantage,
  resolvePowerAttackTradeoff,
} from "@/modules/advantages";
import { createCharacterDefenseTarget } from "@/modules/combat-resolution";
import { DAMAGE_RESISTANCE_SOURCE } from "@/modules/combat-consequences";
import {
  declarePowerAttackManeuver,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerAttackWithDamageResistance,
  type PowerAttackWithDamageResistanceResult,
} from "@/modules/power-uses";
import {
  collectTemporaryModifiers,
  collectSessionAttackModifiers,
  collectSessionAttackConditionModifiers,
  getSessionCheckRestriction,
  type ParticipantSessionState,
  type SessionState,
} from "@/modules/session-state";
import type { D20Roller } from "@/modules/check-resolution";

import { resolveEncounterDamageExtraEffort } from "./resolve-encounter-damage-extra-effort";

const ACCURATE_MODIFIER_ID = "acurado";
const PENETRATING_MODIFIER_ID = "penetrante";
const UNSUPPORTED_DAMAGE_MODIFIER_IDS = [
  "area",
  "multiataque",
  "dividido",
  "teleguiado",
  "efeito-secundario",
] as const;

export type EncounterDamageAttackRange = "close" | "ranged";

export interface EncounterDamageAttackOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: EncounterDamageAttackRange;
  rangeExtraRanks?: number;
  diminishedRangeRanks?: number;
  ricochetBounces?: number;
}

export interface ExecuteCharacterDamageAttackRequest {
  minionRoutine?: true;
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  powerAttackPenalty?: number;
  attackTradeoff?: AttackTradeoffChoice;
  extraEffortBonus?: true;
  chargeDestination?: EncounterPosition;
  chargeMode?: ChargeMovementMode;
  /** Internal, versioned Finishing Attack only; not accepted by the generic Damage parser. */
  sceneFinishingMode?: "routine" | "normal";
  ricochetWaypoints?: readonly RicochetWaypoint[];
  /** Version of the authoritative source attack, assigned by the repository. */
  redirectSourceVersion?: number;
  /** Server-assembled only, never parsed from a power attack payload. */
  sceneAttack?: {
    rangeRank?: number;
    projectileId?: string;
    permanentDamageRank: number;
    skill?: { label: string; base: number; effective: number };
  };
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
}

export interface EncounterDamageAttackSummary {
  minionRoutine?: true;
  immuneBy?: "immunity" | "intangibility";
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  outcome: "hit" | "miss";
  interposeWindowId?: string;
  attackTotal: number;
  defenseClass: number;
  criticalHit: boolean;
  resistance?: {
    outcome: "resisted" | "failed";
    total: number;
    difficultyClass: number;
    degree: number;
  };
  target: {
    damage: number;
    damageResistancePenalty: number;
    conditions: readonly string[];
  };
  powerAttackPenalty?: number;
  effectiveDamageRank?: number;
  extraEffortBonus?: number;
  charge?: EncounterChargeResolution;
}

export interface EncounterCounteredDamageSummary {
  mode: "countered";
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  receipt: CounteringInterruptDecision;
}

export interface ExecuteCounteredDamageAttackResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterCounteredDamageSummary;
}

export interface DirectDamageCounteringHook {
  occurrenceId: string;
  beforeAttack: (input: {
    encounter: EncounterState;
    session: SessionState;
    incoming: ConfirmedIncomingCounteringEffect;
  }) => {
    encounter: EncounterState;
    session: SessionState;
    receipt: CounteringInterruptDecision;
    cancelIncoming: boolean;
  } | undefined;
}

export interface ExecuteCharacterDamageAttackResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterDamageAttackSummary;
  engine: PowerAttackWithDamageResistanceResult;
}

export function getDamageResistancePenalty(
  participant: Pick<ParticipantSessionState, "temporaryModifiers">,
): number {
  return participant.temporaryModifiers
    .filter((modifier) => modifier.source === DAMAGE_RESISTANCE_SOURCE)
    .reduce((total, modifier) => total + modifier.value, 0);
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
}

function getActivePowerAttackPenalty(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    Object.keys(value).length !== 1 ||
    !Object.prototype.hasOwnProperty.call(value, "penalty")
  ) {
    throw new Error("Power Attack maneuver state is invalid");
  }
  const penalty = (value as { penalty: unknown }).penalty;
  if (
    typeof penalty !== "number" ||
    !Number.isInteger(penalty) ||
    penalty < 1 ||
    penalty > 5
  ) {
    throw new Error("Power Attack maneuver penalty is invalid");
  }
  return penalty;
}

function getAttributeRank(
  character: CharacterDocument,
  attributeId: "LUT" | "DES",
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

function getSupportedDamageProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia" } {
  assertIndividualOffensiveUseAvailable(power);
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "dano") {
    throw new Error("selected power effect is not Damage");
  }
  if (profile.action !== "padrao") {
    throw new Error("Damage attack action is not supported by this flow");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Damage attack duration is not supported by this flow");
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error("Damage attack range is not supported by this flow");
  }
  const unsupportedModifier = UNSUPPORTED_DAMAGE_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Damage attack modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  return profile as PowerEffectProfile & { range: "perto" | "distancia" };
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Dano";
}

const EQUIPMENT_WEAPON_POWER_PREFIX = "equipment-weapon:";
const ORDINARY_UNARMED_POWER_ID = "scene-ordinary-unarmed";

type OrdinaryUnarmedSheet = Pick<CharacterDocument, "attributes" | "powers" | "skills" | "status"> &
  Partial<Pick<CharacterDocument, "advantages">>;
function getOrdinaryUnarmed(
  character: OrdinaryUnarmedSheet, session: SessionState, actorId: string,
) {
  const attributes = character.attributes;
  const strength = attributes.find(({ id }) => id === "FOR")?.value;
  const fighting = attributes.find(({ id }) => id === "LUT")?.value;
  const powerLevel = character.status.powerLevel;
  if (strength === undefined || fighting === undefined ||
      ![strength, fighting, powerLevel].every(Number.isSafeInteger) || powerLevel < 1 ||
      getSessionCheckRestriction(session, actorId, "FOR") === "automatic-failure" ||
      getSessionCheckRestriction(session, actorId, "LUT") === "automatic-failure" ||
      character.powers.some((power) => power.id === ORDINARY_UNARMED_POWER_ID)) return undefined;
  const rank = getUnarmedSceneDamageRank(character, session, actorId);
  // The core Damage profiles only support non-negative ranks.
  if (!Number.isSafeInteger(rank) || rank < 0) return undefined;
  const permanentDamageRank = getPurchasedUnarmedDamageRank(character, session, actorId);
  const base = unarmedSkill(character, session, actorId, "purchased");
  const general = getGeneralAttackAdvantage(character.advantages ?? [], "close")?.value ?? 0;
  const enhancedFighting = getProjectedAttackAbilityBonus(session, actorId, "close");
  if (!Number.isSafeInteger(permanentDamageRank) ||
      fighting + enhancedFighting + base + general + permanentDamageRank > 2 * powerLevel) return undefined;
  const power: Power = {
    id: ORDINARY_UNARMED_POWER_ID, name: "Ataque desarmado", rank, descriptors: ["impacto"], modifiers: [],
    effects: [{ id: "dano", range: "perto", action: "padrao", name: "Dano", duration: "instantaneo",
      category: "ataque", baseCost: 1, description: "" }],
  };
  return { power, scene: { permanentDamageRank, skill: {
    label: "Combate corpo a corpo desarmado", base, effective: unarmedSkill(character, session, actorId),
  } } };
}

function getEquipmentWeaponPowers(
  session: SessionState,
  actorId: string,
  character?: Pick<CharacterDocument, "attributes">,
): Array<{ power: Power; permanentDamageRank: number; criticalThreshold: EquipmentCriticalThreshold; attackPenalty: number }> {
  return listUsableSessionWeapons(session, actorId).flatMap((asset) => {
    const capability = resolveEquipmentCapability(asset);
    if (capability.status !== "certified" || capability.kind !== "damage" ||
        (capability.strengthBased && !character)) return [];
    // The virtual action reuses the existing projected game Strength. It is
    // included once here; the ordinary Damage resolver does not re-add it.
    const strength = capability.strengthBased && character
      ? getUnarmedSceneDamageRank(character, session, actorId) : 0;
    const purchasedStrength = capability.strengthBased && character
      ? getPurchasedUnarmedDamageRank(character, session, actorId) : 0;
    // A stronger character may not silently overstrain the item. Choosing
    // how much Strength to exert and recording a break stays with the GM.
    if (capability.strengthBased && (capability.strengthLimitRank === undefined || strength > capability.strengthLimitRank))
      return [];
    const rank = capability.baseEffectRank + strength;
    const permanentDamageRank = capability.baseEffectRank + purchasedStrength;
    if (!Number.isSafeInteger(rank) || rank < 1 || !Number.isSafeInteger(permanentDamageRank)) return [];
    const power: Power = {
      id: EQUIPMENT_WEAPON_POWER_PREFIX + asset.id,
      name: "Equipamento: " + asset.name,
      rank,
      descriptors: [...capability.descriptors],
      modifiers: [],
      effects: [{
        id: "dano", name: "Dano", baseCost: 1, description: "",
        category: "ataque", action: "padrao", range: capability.range, duration: "instantaneo",
      }],
    };
    return [{ power, permanentDamageRank: Math.max(1, permanentDamageRank),
      criticalThreshold: capability.criticalThreshold,
      attackPenalty: getEquipmentAttackPenalty(session, actorId, asset.id) ?? 0,
    }];
  });
}

export function listCharacterDamageAttackOptions(
  character: Pick<CharacterDocument, "powers"> & Partial<OrdinaryUnarmedSheet>,
  equipment?: { session: SessionState; actorId: string; includeOrdinaryUnarmed?: boolean },
): EncounterDamageAttackOption[] {
  const options: EncounterDamageAttackOption[] = [];

  const weaponPowers = equipment
    ? getEquipmentWeaponPowers(equipment.session, equipment.actorId,
        character.attributes ? { attributes: character.attributes } : undefined).map(({ power }) => power)
    : [];
  const unarmed = equipment?.includeOrdinaryUnarmed && character.attributes && character.skills && character.status
    ? getOrdinaryUnarmed({ ...character, attributes: character.attributes, skills: character.skills, status: character.status },
        equipment.session, equipment.actorId)
    : undefined;
  for (const power of [...character.powers.filter((power) =>
    power.id !== ORDINARY_UNARMED_POWER_ID && !power.id.startsWith(EQUIPMENT_WEAPON_POWER_PREFIX)),
    ...weaponPowers, ...(unarmed ? [unarmed.power] : [])]) {
    if (
      equipment &&
      !isSessionDevicePowerAvailable(
        equipment.session,
        equipment.actorId,
        power.id,
      )
    )
      continue;
    for (const effect of power.effects) {
      if (effect.id !== "dano") continue;
      try {
        const profile = getSupportedDamageProfile(power, effect.id);
        options.push({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          ...getDirectPowerRangeProfile(power, profile),
          ...(profile.range === "distancia" && countModifierApplications(power.modifiers, effect.id, "ricochetear") > 0
            ? { ricochetBounces: Math.min(8, countModifierApplications(power.modifiers, effect.id, "ricochetear")) }
            : {}),
        });
      } catch {
        // Unsupported Damage variants stay unavailable until their complete
        // targeting/action semantics are exposed by a dedicated UI flow.
      }
    }
  }

  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

export function executeCharacterDamageAttack(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterDamageAttackRequest,
  rollD20?: D20Roller,
  interpose?: { id: string; eligibleIds: readonly string[] },
): ExecuteCharacterDamageAttackResult;
export function executeCharacterDamageAttack(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterDamageAttackRequest,
  rollD20: D20Roller | undefined,
  interpose: { id: string; eligibleIds: readonly string[] } | undefined,
  countering: DirectDamageCounteringHook | undefined,
): ExecuteCharacterDamageAttackResult | ExecuteCounteredDamageAttackResult;
export function executeCharacterDamageAttack(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterDamageAttackRequest,
  rollD20?: D20Roller,
  interpose?: { id: string; eligibleIds: readonly string[] },
  countering?: DirectDamageCounteringHook,
): ExecuteCharacterDamageAttackResult | ExecuteCounteredDamageAttackResult {
  assertEncounterMutationAllowed(encounter);
  const actorId = normalizeRequiredString(
    request.actorId,
    "Damage attack actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Damage attack target is required",
  );
  if (request.minionRoutine && (!canUseEncounterMinionRoutine(encounter, actorId, targetId) ||
    request.chargeDestination || request.extraEffortBonus || request.ricochetWaypoints || request.sceneFinishingMode || countering))
    throw new Error("Ataque de rotina exige um alvo capanga e um ataque direto sem manobra especial.");
  const powerId = normalizeRequiredString(
    request.powerId,
    "Damage attack power is required",
  );
  const effectId = normalizeRequiredString(
    request.effectId,
    "Damage attack effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Damage attack actor must be the active participant");
  }
  if (actorId === targetId) {
    throw new Error("Damage attack target must be another participant");
  }
  if (!encounter.participants[actorId] || !encounter.participants[targetId]) {
    throw new Error("Damage attack participants must belong to the encounter");
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error("Damage attack participants must belong to the session");
  }

  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);

  const equipmentAttack = powerId.startsWith(EQUIPMENT_WEAPON_POWER_PREFIX);
  const ordinaryUnarmed = powerId === ORDINARY_UNARMED_POWER_ID;
  const unarmed = ordinaryUnarmed ? getOrdinaryUnarmed(request.actorCharacter, session, actorId) : undefined;
  const selectedWeapon = equipmentAttack
    ? getEquipmentWeaponPowers(session, actorId, request.actorCharacter).find(({ power }) => power.id === powerId)
    : undefined;
  const availablePowers = ordinaryUnarmed ? (unarmed ? [unarmed.power] : []) : equipmentAttack
    ? (selectedWeapon ? [selectedWeapon.power] : [])
    : request.actorCharacter.powers;
  const power = availablePowers.find((candidate) => candidate.id === powerId);
  if (!power) {
    if (equipmentAttack) {
      const item = listUsableSessionWeapons(session, actorId).find(
        (asset) => EQUIPMENT_WEAPON_POWER_PREFIX + asset.id === powerId,
      );
      const capability = item && resolveEquipmentCapability(item);
      if (capability?.status === "certified" && capability.kind === "damage" &&
          capability.strengthLimitRank !== undefined &&
          getUnarmedSceneDamageRank(request.actorCharacter, session, actorId) > capability.strengthLimitRank)
        throw new Error("A Força ultrapassa o limite de Força do item. Consulte o mestre.");
      throw new Error("A arma está indisponível, guardada ou sem munição.");
    }
    throw new Error("Damage attack power was not found on the actor sheet");
  }
  const profile = getSupportedDamageProfile(power, effectId);
  if (
    countModifierApplications(
      power.modifiers,
      effectId,
      PENETRATING_MODIFIER_ID,
    ) > profile.rank
  ) {
    throw new Error("damage penetrating rank cannot exceed effect rank");
  }
  const isClose = profile.range === "perto";
  if (request.extraEffortBonus && request.chargeDestination !== undefined) {
    throw new Error("O Bônus de Esforço Extra não está disponível na Investida.");
  }
  if (request.chargeMode !== undefined && (
      request.chargeDestination === undefined ||
      (request.chargeMode !== "ground" && request.chargeMode !== "flight")
    )) throw new Error("Modo de Investida inválido ou sem destino.");
  if (request.chargeDestination !== undefined && !isClose) {
    throw new Error(
      "A Investida exige um ataque direto de Dano corpo a corpo.",
    );
  }
  const charge =
    request.chargeDestination === undefined
      ? undefined
      : prepareGroundCharge(
          encounter,
          session,
          actorId,
          targetId,
          request.chargeDestination,
          request.actorCharacter,
          request.chargeMode,
        );
  const positionedEncounter = charge?.encounter ?? encounter;
  const eligibleIds = interpose
    ? listInterposeCandidates(positionedEncounter, session, actorId, targetId)
        .filter((id) => interpose.eligibleIds.includes(id))
    : [];
  const hold = eligibleIds.length > 0;
  const sceneAttack: ExecuteCharacterDamageAttackRequest["sceneAttack"] = unarmed?.scene ?? request.sceneAttack;
  if (selectedWeapon && request.sceneAttack)
    throw new Error("O perfil do equipamento não se combina com um ataque de objeto.");
  const normalRange = getDirectPowerRangeProfile(power, profile);
  if (request.ricochetWaypoints && (request.chargeDestination || sceneAttack || countering || request.extraEffortBonus))
    throw new Error("O ricochete deste perfil não se combina com Investida, anúncio ou ataque de objeto.");
  const range = request.ricochetWaypoints
    ? assessRicochetSpatialTarget(
        positionedEncounter, actorId, targetId, normalRange,
        countModifierApplications(power.modifiers, effectId, "ricochetear"),
        request.ricochetWaypoints, request.actorCharacter.advantages,
      )
    : assessDirectSpatialTarget(
        positionedEncounter, actorId, targetId,
        sceneAttack?.rangeRank === undefined ? normalRange : { ...normalRange, rank: sceneAttack.rangeRank },
        request.actorCharacter.advantages,
        request.chargeDestination || (sceneAttack && !ordinaryUnarmed) ? undefined : session,
      );
  if (range.status !== "verified") throw new Error(range.message);
  const attackAbility = isClose ? "LUT" : "DES";
  const attackAbilityLabel = isClose ? "Luta" : "Destreza";
  const attackModifiers = [
    {
      label: attackAbilityLabel,
      value: getAttributeRank(request.actorCharacter, attackAbility),
    },
  ];
  const accurateRanks = countModifierApplications(
    power.modifiers,
    effectId,
    ACCURATE_MODIFIER_ID,
  );
  if (accurateRanks > 0) {
    attackModifiers.push({
      label: "Acurado",
      value: accurateRanks * 2,
    });
  }
  if (!sceneAttack && !equipmentAttack) {
    attackModifiers.push(...linkedSheetAttackModifiers({
      character: request.actorCharacter, power, effectId, range: isClose ? "perto" : "distancia",
      rank: profile.rank, permanentBase: attackModifiers, session, participantId: actorId,
    }));
  } else {
    const permanentAttack = attackModifiers.reduce((total, modifier) => total + modifier.value, 0) +
      (sceneAttack?.skill?.base ?? 0);
    const capDamage = selectedWeapon?.permanentDamageRank ?? sceneAttack?.permanentDamageRank ?? profile.rank;
    const powerLevel = request.actorCharacter.status.powerLevel;
    if ((sceneAttack || selectedWeapon) && (!Number.isSafeInteger(powerLevel) || powerLevel < 1 ||
      permanentAttack + capDamage > 2 * powerLevel)) {
      throw new Error("O ataque mais o Dano excede 2 × o Nível de Poder.");
    }
    const generalAdvantage = getProjectedPowerLevelCheckedAttackAdvantage(session, actorId, {
      advantages: request.actorCharacter.advantages,
      range: isClose ? "close" : "ranged",
      permanentAttackBonus: permanentAttack,
      effectRank: capDamage,
      powerLevel,
    });
    if (generalAdvantage) attackModifiers.push(generalAdvantage);
    if (sceneAttack?.skill)
      attackModifiers.push({ label: sceneAttack.skill.label, value: sceneAttack.skill.effective });
  }
  const featThreat = getImprovedCriticalThreatMinimum(
    request.actorCharacter.advantages, { powerId, effectId },
  );
  const gearThreat = selectedWeapon?.criticalThreshold ?? 20;
  const damagePenalty = selectedWeapon?.attackPenalty
    ? { label: "Equipamento danificado", value: selectedWeapon.attackPenalty } : undefined;
  if (damagePenalty) attackModifiers.push(damagePenalty);
  const threatMinimum = featThreat <= gearThreat ? featThreat : gearThreat;
  attackModifiers.push(...range.modifiers);

  const attackContext = {
    adjacent: arePositionsAdjacent(
      positionedEncounter.participants[actorId]?.position,
      positionedEncounter.participants[targetId]?.position,
    ),
    attackerId: actorId,
    targetId,
    range: isClose ? "close" : "ranged",
    ...(isClose ? { checkTrait: "fighting" as const } : {}),
  } as const;
  const sessionAttackModifiers = collectSessionAttackModifiers(
    withGrabCheckConditions(encounter, session, actorId, "ataque", isClose ? "fighting" : undefined),
    attackContext,
  );
  const aidAttackModifiers = collectTemporaryModifiers(
    session,
    actorId,
    "ataque",
    "aid",
    [targetId],
  );
  const activePowerAttackPenalty = getActivePowerAttackPenalty(
    encounter.participants[actorId]?.powerAttackManeuver,
  );
  if (
    activePowerAttackPenalty !== undefined &&
    request.powerAttackPenalty !== undefined &&
    request.powerAttackPenalty !== activePowerAttackPenalty
  ) {
    throw new Error("Power Attack cannot be changed before the next turn");
  }
  const attackBonus = [
    ...attackModifiers,
    ...sessionAttackModifiers,
    ...aidAttackModifiers,
  ].reduce((total, modifier) => total + modifier.value, 0);
  const stance = resolveEncounterAttackTradeoff(
    encounter, session, actorId, request.actorCharacter, {
      choice: request.attackTradeoff,
      attackBonus: attackBonus + range.attackPenalty - (charge ? 2 : 0),
      effectRank: profile.rank,
      powerAttackPenalty: request.powerAttackPenalty,
    },
  );
  const tradeoff = resolvePowerAttackTradeoff({
    attackBonus,
    effectRank: profile.rank,
    hasPowerAttack: hasPowerAttackAdvantage(request.actorCharacter.advantages),
    selectedPenalty:
      activePowerAttackPenalty ?? request.powerAttackPenalty ?? 0,
  });
  const attackEncounter =
    activePowerAttackPenalty === undefined && tradeoff.attackPenalty > 0
      ? declarePowerAttackManeuver(
          positionedEncounter,
          actorId,
          tradeoff.attackPenalty,
          session,
        )
      : positionedEncounter;
  const effectRank = stance.effectRank - profile.rank + tradeoff.effectRank;
  const effectivePower: Power =
    effectRank === profile.rank
      ? power
      : {
          ...power,
          effectOptions: {
            ...(power.effectOptions ?? {}),
            [effectId]: {
              ...(power.effectOptions?.[effectId] ?? {}),
              rank: effectRank,
            },
          },
        };
  if (tradeoff.attackPenalty > 0) {
    attackModifiers.push({
      label: "Ataque Poderoso",
      value: -tradeoff.attackPenalty,
    });
  }

  if (stance.attackModifier) attackModifiers.push(stance.attackModifier);
  if (charge) attackModifiers.push({ label: "Investida", value: -2 });

  const targetOnMap = positionedEncounter.participants[targetId];
  const aim =
    !charge && request.extraEffortBonus !== true
      ? resolveMaintainedAimBonus(
          positionedEncounter,
          actorId,
          targetId,
          isClose ? "close" : "ranged",
          request.actorCharacter.advantages,
        )
      : undefined;
  if (aim) attackModifiers.push(aim);

  if (range.attackPenalty !== 0) {
    attackModifiers.push({
      label: range.attackPenalty === -2 ? "Alcance médio" : "Alcance longo",
      value: range.attackPenalty,
    });
  }

  const grabDefense = getEncounterGrabDefense(encounter, targetId);
  const targetDefense = applyPreparedDeflect(positionedEncounter, session, targetId, request.targetCharacter, createCharacterDefenseTarget({
    character: request.targetCharacter,
    defense: isClose ? "aparar" : "esquiva",
    session,
    participantId: targetId,
    opponentId: actorId,
    encounterDefending: encounter.participants[targetId]?.defending === true,
    encounterDefenseless: grabDefense === "defenseless",
    encounterVulnerable:
      grabDefense === "vulnerable" ||
      targetOnMap.aimManeuver !== undefined ||
      isVulnerableToFeint(encounter, actorId, targetId),
  }));

  if (request.sceneFinishingMode && (!isClose || targetDefense.defenseless !== true || charge || hold ||
      countering || request.ricochetWaypoints || request.extraEffortBonus))
    throw new Error("Ataque de finalização exige um alvo indefeso ao alcance, sem Investida ou Interposição.");

  const damageRequest: PowerAttackWithDamageResistanceRequest = {
    use: {
      power: effectivePower,
      actorId,
      targetId,
      rule: { effectId, actionType: "standard",
        ...(request.sceneFinishingMode ? { defenselessMode: request.sceneFinishingMode } : {}),
      },
      modifiers: attackModifiers,
      ...(threatMinimum === 20 ? {} : { criticalThreatMinimum: threatMinimum }),
      ...(request.minionRoutine ? { attackRollSource: "minion-routine" as const } : {}),
      targetDefense,
      ...(equipmentAttack || sceneAttack || charge ? { actionNature: "physical" as const } : {}),
      ...(isClose ? { checkTrait: "fighting" as const } : {}),
    },
    resistanceModifiers: [],
    ...(effectRank === profile.rank ? {} : { damageRank: effectRank }),
    criticalEffect: "increased-effect",
    targetCharacter: request.targetCharacter,
  };
  if (countering) assertDamageAttackPreflight(damageRequest, stance.session);
  if (countering && (equipmentAttack || sceneAttack || charge || !getEffectDescriptors(power, request.effectId).length)) {
    throw new Error("Contraposição reativa exige um ataque direto de Dano com descritores, sem Investida ou arma de equipamento.");
  }
  const interrupt = countering?.beforeAttack({
    encounter: attackEncounter,
    session: stance.session,
    incoming: {
      occurrenceId: countering.occurrenceId,
      reference: { participantId: actorId, powerId, effectId },
      subjectId: targetId,
      label: `${power.name} · ${profile.effect.name}`,
      effectiveRank: effectRank,
      descriptors: getEffectDescriptors(power, request.effectId),
    },
  });
  if (interrupt?.cancelIncoming) {
    return {
      encounter: interrupt.encounter,
      session: interrupt.session,
      summary: { mode: "countered", actorId, targetId, powerId, effectId, receipt: interrupt.receipt },
    };
  }
  const preAttackState = interrupt?.encounter ?? attackEncounter;
  const preAttackSession = interrupt?.session ?? stance.session;

  const circumstances = [
    ...(damagePenalty ? [damagePenalty] : []),
    ...collectSessionAttackConditionModifiers(withGrabCheckConditions(encounter, session, actorId, "ataque", isClose ? "fighting" : undefined), attackContext),
    ...aidAttackModifiers,
    { label: "Alcance", value: range.attackPenalty },
  ];
  const extraordinary = consumeExtraordinaryDamageBonus(preAttackSession, preAttackState, actorId, circumstances);
  const bonus = request.extraEffortBonus === true
    ? resolveEncounterDamageExtraEffort(preAttackState, preAttackSession, actorId, circumstances)
    : extraordinary;
  if (bonus) attackModifiers.push(bonus.modifier);

  const ultimateAimSession = aim && !request.minionRoutine
    ? consumeUltimateAim(bonus?.session ?? preAttackSession, preAttackState, actorId, request.actorCharacter)
    : undefined;
  const engine = executePowerAttackWithDamageResistance(
    consumeEncounterFeint(preAttackState, actorId, targetId),
    ultimateAimSession ?? bonus?.session ?? preAttackSession,
    ultimateAimSession
      ? { ...damageRequest, use: { ...damageRequest.use, attackRollSource: "ultimate-effort" } }
      : damageRequest,
    rollD20,
    undefined,
    hold,
  );

  const targetState = engine.session.participants[targetId];
  if (!targetState) {
    throw new Error("Damage attack target session state was lost");
  }

  const chargeResult: EncounterChargeResolution | undefined = charge
    ? {
        actorId,
        targetId,
        from: charge.from,
        ...(charge.mode === "flight" ? { movementMode: charge.mode } : {}),
        to: charge.to,
        round: engine.encounter.round,
        outcome: engine.attack.execution.resolution.outcome,
      }
    : undefined;
  const summary: EncounterDamageAttackSummary = {
    ...(request.minionRoutine ? { minionRoutine: true as const } : {}),
    ...(chargeResult ? { charge: chargeResult } : {}),
    ...(bonus ? { extraEffortBonus: bonus.modifier.value } : {}),
    actorId,
    targetId,
    powerId,
    effectId,
    outcome: engine.attack.execution.resolution.outcome,
    attackTotal: engine.attack.execution.resolution.check.total,
    defenseClass: engine.attack.execution.resolution.check.request.target.value,
    criticalHit: engine.attack.execution.criticalHit,
    ...(engine.immuneBy === undefined ? {} : { immuneBy: engine.immuneBy }),
    ...(engine.resistance === null
      ? {}
      : {
          resistance: {
            outcome: engine.resistance.outcome,
            total: engine.resistance.check.total,
            difficultyClass: engine.resistance.request.difficulty.value,
            degree: engine.resistance.check.degree,
          },
        }),
    target: {
      damage: targetState.damage,
      damageResistancePenalty: getDamageResistancePenalty(targetState),
      conditions: targetState.conditions.map((condition) => condition.label),
    },
    powerAttackPenalty: tradeoff.attackPenalty,
    effectiveDamageRank: effectRank,
  };
  const withCharge = chargeResult
    ? { ...engine.encounter, lastCharge: chargeResult }
    : engine.encounter;
  const sourceVersion = request.redirectSourceVersion;
  const sourceCanContinue = !charge && sourceVersion !== undefined && Number.isSafeInteger(sourceVersion) &&
    sourceVersion > 0 && sourceVersion < Number.MAX_SAFE_INTEGER;
  const descriptors = getEffectDescriptors(engine.request.use.power, engine.request.use.rule.effectId);
  const validDescriptors = descriptors.length <= 32 &&
    descriptors.every((item) => typeof item === "string" && item.length <= 96);
  const frozen = {
    damageRank: effectRank,
    incurable: modifierAppliesToEffect(power, effectId, "incuravel"),
    powerId,
    attackModifier: engine.attack.execution.resolution.request.modifiers.reduce((sum, item) => sum + item.value, 0),
    criticalThreatMinimum: threatMinimum,
    penetratingRank: countModifierApplications(power.modifiers, effectId, PENETRATING_MODIFIER_ID),
    descriptors: [...descriptors],
    range: sceneAttack?.rangeRank === undefined ? normalRange : { ...normalRange, rank: sceneAttack.rangeRank },
  };
  const ranks = request.actorCharacter.advantages.reduce((rank, item) =>
    item.advantageId === "derrubada" && (item.ranks === 1 || item.ranks === 2) ? Math.max(item.ranks, rank) : rank, 0);
  const nextTakedown = !sceneAttack && sourceCanContinue && validDescriptors && (ranks === 1 || ranks === 2)
    ? { attack: frozen, ranks: ranks as 1 | 2 } : undefined;
  const projectileId = sceneAttack?.projectileId;
  const pending =
    interpose && hold && summary.outcome === "hit"
      ? openInterposeWindow(
          withCharge, interpose.id, summary, engine.request.use, eligibleIds,
          nextTakedown || projectileId ? {
            ...(nextTakedown ? { takedown: nextTakedown } : {}),
            ...(projectileId ? { projectileId } : {}),
          } : undefined,
        )
      : withCharge;
  let finished = pending;
  if (sourceCanContinue) {
    if (wasTrickedForRedirect(finished, actorId, targetId)) {
      finished = consumeRedirectTrick(finished, actorId, targetId);
      if (summary.outcome === "miss" && validDescriptors) {
        finished = { ...finished, redirectAttackWindow: {
          ...frozen, attackerId: actorId, tricksterId: targetId,
          round: encounter.round, allowedVersion: sourceVersion + 1,
        } };
      }
    }
    if (nextTakedown && !hold && summary.outcome === "hit") {
      finished = stageTakedownAfterDamage(finished, session, engine.session, nextTakedown, targetId, sourceVersion + 1);
    }
  }
  return {
    encounter: finished,
    session: engine.session,
    summary: {
      ...summary,
      ...(pending.interposeWindow
        ? { interposeWindowId: pending.interposeWindow.id }
        : {}),
    },
    engine,
  };
}

import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { canUseEncounterMinionRoutine } from "@/modules/encounter-state/domain/takedown";
import { getProjectedPowerLevelCheckedAttackAdvantage } from "./check-projected-attack-power-level";
import { applyPreparedDeflect } from "./execute-deflect";
import { captureReversibleAffliction } from "./reverse-affliction";
import { assertIndividualOffensiveUseAvailable } from "@/modules/powers/domain/linked-offensive-profile";
import { getAfflictionAdvantageContext } from "../../advantages/domain/affliction-advantage-context";
import { arePositionsAdjacent } from "@/modules/encounter-state/domain/area-geometry";
import { countAttackConcentrationApplications } from "@/modules/power-uses/domain/attack-concentration-profile";
import { getDirectAttackVisibilityModifiers } from "./direct-attack-visibility";
import { assessDirectSpatialTarget, getDirectPowerRangeProfile } from "./spatial-target-eligibility";
import {
  getImprovedCriticalThreatMinimum,
} from "../../advantages/domain/combat-advantage-profile";
import { assertNoAttackTradeoffForProfile, ATTACK_TRADEOFF_UNSUPPORTED_PROFILE } from "../../session-state/domain/attack-tradeoff-stance";
import type { AttackTradeoffChoice } from "../../advantages/domain/attack-tradeoff";
import { resolveEncounterAttackTradeoff } from "./resolve-encounter-attack-tradeoff";
import { withGrabCheckConditions } from "./grab-check-conditions";
import { getEncounterGrabDefense } from "@/modules/encounter-state/domain/grab-maneuver";
import {
  consumeEncounterFeint,
  isVulnerableToFeint,
} from "@/modules/encounter-state/domain/feint-maneuver";
import { resolveMaintainedAimBonus } from "./aim-attack-circumstance";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import {
  calculateEquipmentPointBreakdown,
  getMountedAfflictionVehicleCost,
} from "@/modules/character-assets/domain/asset-budget";
import {
  getEquipmentEffectiveCondition,
  getEquipmentEffectiveDamage,
} from "@/modules/equipment-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import {
  hasPowerAttackAdvantage,
  resolvePowerAttackTradeoff,
} from "@/modules/advantages";
import {
  createCharacterDefenseTarget,
  getCharacterSavingThrowAutomaticFailureDetails,
} from "@/modules/combat-resolution";
import {
  applyEncounterEvent,
  declarePowerAttackManeuver,
  isLineOfEffectBlocked,
  isValidEncounterPosition,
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
  createPowerConcentrationAffliction,
  getPowerConcentrationAfflictionIdentity,
  createAfflictionStages,
  executePowerAttackWithAffliction,
  getPowerSavingThrowDifficulty,
  type AfflictionResistance,
  type PowerAttackWithAfflictionResult,
} from "@/modules/power-uses";
import {
  applySessionEvent,
  collectSessionAttackModifiers,
  collectTemporaryModifiers,
  getEquipmentLifecycleState,
  type SessionState,
} from "@/modules/session-state";
import type { D20Roller } from "@/modules/check-resolution";

const ACCURATE_MODIFIER_ID = "acurado";
const INSTANT_RECOVERY_MODIFIER_ID = "recuperacao-instantanea";
const UNSUPPORTED_AFFLICTION_MODIFIER_IDS = [
  "area",
  "teleguiado",
  "efeito-secundario",
  "multiataque",
  "progressiva",
] as const;

export type EncounterAfflictionAttackRange = "close" | "ranged";

export interface EncounterAfflictionAttackOption {
  eligibleTargetIds?: readonly string[];
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: EncounterAfflictionAttackRange;
  resistance: AfflictionResistance;
  mountedVehicleAssetId?: string;
}

export interface ExecuteCharacterAfflictionAttackRequest {
  minionRoutine?: true;
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  powerAttackPenalty?: number;
  attackTradeoff?: AttackTradeoffChoice;
  mountedVehicleAssetId?: string;
  conditionInstanceIdPrefix: string;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
}

export interface EncounterAfflictionAttackSummary {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  outcome: "hit" | "miss";
  attackTotal: number;
  defenseClass: number;
  spatialAssessment?: "verified" | "awaiting-map";
  criticalHit: boolean;
  immuneBy?: "fearless" | "immunity";
  resistance?: {
    save: AfflictionResistance;
    outcome: "resisted" | "failed";
    total: number;
    difficultyClass: number;
    degree: number;
  };
  appliedStage: number | null;
  mountedVehicleAssetId?: string;
  target: {
    conditions: readonly string[];
  };
  powerAttackPenalty?: number;
  effectiveAfflictionRank?: number;
}

export interface ExecuteCharacterAfflictionAttackResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterAfflictionAttackSummary;
  engine: PowerAttackWithAfflictionResult;
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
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

function getSupportedAfflictionProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia" } {
  assertIndividualOffensiveUseAvailable(power);
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "aflicao") {
    throw new Error("selected power effect is not Affliction");
  }
  if (profile.action !== "padrao") {
    throw new Error("Affliction attack action is not supported by this flow");
  }
  const concentrationCount = countAttackConcentrationApplications(power, effectId);
  if (concentrationCount > 1) throw new Error("Configure somente um extra de Concentração.");
  const concentration = concentrationCount === 1;
  if (
    concentration &&
    ["cumulativo", "recuperacao-instantanea", "contagio"].some((id) =>
      modifierAppliesToEffect(power, effectId, id),
    )
  )
    throw new Error(
      "Concentration Affliction combination is outside the direct flow.",
    );
  if (
    profile.duration !== "instantaneo" &&
    !(concentration && profile.duration === "concentracao")
  ) {
    throw new Error("Affliction attack duration is not supported by this flow");
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error("Affliction attack range is not supported by this flow");
  }
  const unsupportedModifier = UNSUPPORTED_AFFLICTION_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Affliction attack modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  return profile as PowerEffectProfile & { range: "perto" | "distancia" };
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Aflição";
}

export function listCharacterAfflictionAttackOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterAfflictionAttackOption[] {
  const options: EncounterAfflictionAttackOption[] = [];

  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "aflicao") continue;
      try {
        const profile = getSupportedAfflictionProfile(power, effect.id);
        const { save } = createAfflictionStages(
          power,
          effect.id,
          "preview-target",
          "preview-affliction",
        );
        options.push({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: profile.range === "perto" ? "close" : "ranged",
          resistance: save,
        });
      } catch {
        // Variants requiring additional targeting, scheduling, or maintenance
        // stay unavailable until their complete user flow is integrated.
      }
    }
  }

  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

function getMountedVehiclePower(
  encounter: EncounterState,
  session: SessionState,
  actorId: string,
  vehicleAssetId: string,
  actorCharacter: CharacterDocument,
): Power {
  const actor = encounter.participants[actorId];
  const actorSession = session.participants[actorId];
  const vehicle = actor?.vehicleProfile;
  const asset =
    actorSession?.kind === "character"
      ? actorSession.equipmentAssets?.find(
          (entry) => entry.id === vehicleAssetId,
        )
      : undefined;
  const cost = getMountedAfflictionVehicleCost(vehicle);
  const ownedVehicle = actorCharacter.assets?.find(
    (entry) => entry.id === vehicleAssetId,
  );
  const equipment = calculateEquipmentPointBreakdown(
    actorCharacter.advantages,
    actorCharacter.assets,
  );
  if (
    actor?.vehicleAssetId !== vehicleAssetId ||
    actor.vehicleControlMode === "remote" ||
    actor.kind === "object" ||
    !vehicle ||
    cost === undefined ||
    actor.characterId !== actorCharacter.id ||
    !ownedVehicle ||
    ownedVehicle.kind !== "equipment" ||
    ownedVehicle.pointCost !== asset?.pointCost ||
    ownedVehicle.campaignVehicleCostShare ||
    ownedVehicle.campaignVehicleContribution ||
    ownedVehicle.alternateVehicle ||
    !Number.isSafeInteger(equipment.remaining) ||
    equipment.remaining < 0 ||
    !asset ||
    asset.kind !== "equipment" ||
    asset.profile?.kind !== "vehicle" ||
    asset.profile.mountedAfflictionRank !== vehicle.mountedAfflictionRank ||
    !Number.isSafeInteger(asset.pointCost) ||
    asset.pointCost < cost
  ) {
    throw new Error(
      "O veículo ativo não tem uma Aflição montada válida e custeada.",
    );
  }
  const lifecycle = getEquipmentLifecycleState(session, actorId);
  const condition = getEquipmentEffectiveCondition(
    lifecycle,
    actorId,
    vehicleAssetId,
  );
  const damage = getEquipmentEffectiveDamage(
    lifecycle,
    actorId,
    vehicleAssetId,
  );
  if (
    condition !== "intact" ||
    damage.lostFeatureCount > 0 ||
    damage.circumstancePenalty > 0
  ) {
    throw new Error("A Aflição montada requer um veículo intacto.");
  }
  return {
    id: "mounted-affliction:" + vehicleAssetId,
    name: "Aflição montada: " + (actor.vehicleLabel ?? asset.name),
    rank: vehicle.mountedAfflictionRank!,
    descriptors: ["contato"],
    modifiers: [],
    effects: [
      {
        id: "aflicao",
        name: "Aflição",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "perto",
        duration: "instantaneo",
      },
    ],
    effectOptions: {
      aflicao: {
        aflicaoResistencia: "fortitude",
        aflicaoGrau1: "tonto",
        aflicaoGrau2: "atordoado",
        aflicaoGrau3: "incapacitado",
      },
    },
  };
}

export function listMountedAfflictionAttackOptions(
  encounter: EncounterState,
  session: SessionState,
  actorId: string,
  actorCharacter: CharacterDocument,
): EncounterAfflictionAttackOption[] {
  const id = encounter.participants[actorId]?.vehicleAssetId;
  if (!id) return [];
  try {
    const power = getMountedVehiclePower(
      encounter,
      session,
      actorId,
      id,
      actorCharacter,
    );
    return listCharacterAfflictionAttackOptions({ powers: [power] }).map(
      (attack) => ({ ...attack, mountedVehicleAssetId: id }),
    );
  } catch {
    return [];
  }
}

export function executeCharacterAfflictionAttack(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterAfflictionAttackRequest,
  rollD20?: D20Roller,
): ExecuteCharacterAfflictionAttackResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Affliction attack actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Affliction attack target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Affliction attack power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Affliction attack effect is required",
  );
  const conditionInstanceIdPrefix = normalizeRequiredString(
    request.conditionInstanceIdPrefix,
    "Affliction condition prefix is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Affliction attack actor must be the active participant");
  }
  if (request.minionRoutine && (!canUseEncounterMinionRoutine(encounter, actorId, targetId) ||
      request.attackTradeoff !== undefined || (request.powerAttackPenalty ?? 0) > 0 || request.mountedVehicleAssetId !== undefined))
    throw new Error("Ataque de rotina só está disponível para um personagem comum contra um capanga, sem outra manobra.");
  if (actorId === targetId) {
    throw new Error("Affliction attack target must be another participant");
  }
  if (!encounter.participants[actorId] || !encounter.participants[targetId]) {
    throw new Error(
      "Affliction attack participants must belong to the encounter",
    );
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error(
      "Affliction attack participants must belong to the session",
    );
  }

  const mountedVehicle = request.mountedVehicleAssetId;
  if (mountedVehicle !== undefined) {
    assertNoAttackTradeoffForProfile(session, actorId);
    if (request.attackTradeoff) throw new Error(ATTACK_TRADEOFF_UNSUPPORTED_PROFILE);
  }
  const actor = encounter.participants[actorId];
  const target = encounter.participants[targetId];
  if (
    mountedVehicle !== undefined &&
    (actor.characterId !== request.actorCharacter.id ||
      target.kind === "object" ||
      target.characterId !== request.targetCharacter.id ||
      !isValidEncounterPosition(actor.position) ||
      !isValidEncounterPosition(target.position) ||
      Math.hypot(
        actor.position.x - target.position.x,
        actor.position.y - target.position.y,
      ) > 5 ||
      isLineOfEffectBlocked(
        actor.position,
        target.position,
        encounter.lineOfEffectBlockers,
      ))
  ) {
    throw new Error(
      "Aflição montada requer um alvo de personagem ao alcance de contato e sem bloqueio.",
    );
  }
  const power =
    mountedVehicle !== undefined
      ? getMountedVehiclePower(
          encounter,
          session,
          actorId,
          mountedVehicle,
          request.actorCharacter,
        )
      : request.actorCharacter.powers.find(
          (candidate) => candidate.id === powerId,
        );
  if (mountedVehicle !== undefined && power?.id !== powerId)
    throw new Error("A arma solicitada não corresponde ao veículo.");
  if (!power) {
    throw new Error("Affliction attack power was not found on the actor sheet");
  }
  const profile = getSupportedAfflictionProfile(power, effectId);
  const isClose = profile.range === "perto";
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
  if (mountedVehicle === undefined) {
    attackModifiers.push(...linkedSheetAttackModifiers({
      character: request.actorCharacter, power, effectId, range: isClose ? "perto" : "distancia",
      rank: profile.rank, permanentBase: attackModifiers, session, participantId: actorId,
    }));
  } else {
    const generalAdvantage = getProjectedPowerLevelCheckedAttackAdvantage(session, actorId, {
      advantages: mountedVehicle === undefined ? request.actorCharacter.advantages : undefined,
      range: isClose ? "close" : "ranged",
      permanentAttackBonus: attackModifiers.reduce((total, modifier) => total + modifier.value, 0),
      effectRank: profile.rank,
      powerLevel: request.actorCharacter.status.powerLevel,
    });
    if (generalAdvantage) attackModifiers.push(generalAdvantage);
  }
  const threatMinimum = getImprovedCriticalThreatMinimum(
    mountedVehicle === undefined ? request.actorCharacter.advantages : undefined,
    { powerId, effectId },
  );
  const spatial = mountedVehicle === undefined ? assessDirectSpatialTarget(
    encounter, actorId, targetId, getDirectPowerRangeProfile(power, profile),
    request.actorCharacter.advantages, session,
  ) : undefined;
  if (mountedVehicle !== undefined) {
    // Mounted equipment keeps the existing GM visibility judgment, not the rider's advantages.
    attackModifiers.push(...getDirectAttackVisibilityModifiers(
      encounter, actorId, targetId, isClose ? "close" : "ranged", undefined,
    ));
  }
  if (spatial?.status === "outside-range" || spatial?.status === "unavailable" ||
    (spatial?.status === "awaiting-map" && !spatial.legacyFallback)) throw new Error(spatial.message);
  if (spatial?.status === "verified") {
    attackModifiers.push(...spatial.modifiers);
    if (spatial.attackPenalty !== 0) attackModifiers.push({
      label: spatial.attackPenalty === -2 ? "Alcance médio" : "Alcance longo",
      value: spatial.attackPenalty,
    });
  }

  const activePowerAttackPenalty =
    encounter.participants[actorId]?.powerAttackManeuver?.penalty;
  if (
    activePowerAttackPenalty !== undefined &&
    (!Number.isInteger(activePowerAttackPenalty) ||
      activePowerAttackPenalty < 1 ||
      activePowerAttackPenalty > 5)
  ) {
    throw new Error("Power Attack maneuver penalty is invalid");
  }
  if (
    activePowerAttackPenalty !== undefined &&
    request.powerAttackPenalty !== undefined &&
    request.powerAttackPenalty !== activePowerAttackPenalty
  ) {
    throw new Error("Power Attack cannot be changed before the next turn");
  }
  const sessionAttackModifiers = collectSessionAttackModifiers(withGrabCheckConditions(encounter, session, actorId, "ataque", isClose ? "fighting" : undefined), {
    attackerId: actorId,
    targetId,
    adjacent: arePositionsAdjacent(
      encounter.participants[actorId]?.position,
      encounter.participants[targetId]?.position,
    ),
    range: isClose ? "close" : "ranged",
    ...(isClose ? { checkTrait: "fighting" as const } : {}),
  });
  const aidAttackModifiers = collectTemporaryModifiers(
    session,
    actorId,
    "ataque",
    "aid",
    [targetId],
  );
  const attackBonus = [
    ...attackModifiers,
    ...sessionAttackModifiers,
    ...aidAttackModifiers,
  ].reduce((total, modifier) => total + modifier.value, 0);
  const stance = resolveEncounterAttackTradeoff(
    encounter, session, actorId, request.actorCharacter, {
      choice: request.attackTradeoff,
      attackBonus,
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
  if (
    tradeoff.attackPenalty > 0 &&
    countAttackConcentrationApplications(power, effectId) === 1
  )
    throw new Error(
      "Power Attack with Concentration Affliction is not supported in this flow.",
    );
  const attackEncounter =
    activePowerAttackPenalty === undefined && tradeoff.attackPenalty > 0
      ? declarePowerAttackManeuver(encounter, actorId, tradeoff.attackPenalty, session)
      : encounter;
  const effectRank = stance.effectRank - profile.rank + tradeoff.effectRank;
  const effectivePower: Power =
    effectRank === profile.rank
      ? power
      : {
          ...power,
          rank: Math.max(power.rank, effectRank),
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

  const contextualAdvantage = getAfflictionAdvantageContext(effectivePower, effectId, request.targetCharacter.advantages);
  const { save } = createAfflictionStages(
    effectivePower,
    effectId,
    targetId,
    conditionInstanceIdPrefix,
  );
  const automaticFailure = getCharacterSavingThrowAutomaticFailureDetails({
    attackerId: actorId,
    targetId,
    effectId,
    save,
    modifiers: [],
    difficulty: getPowerSavingThrowDifficulty(effectRank),
    character: request.targetCharacter,
    session,
    participantId: targetId,
  });
  if (automaticFailure !== undefined && !contextualAdvantage.fearless) {
    throw new Error(
      "Affliction resistance with an absent ability is not supported by this encounter flow",
    );
  }

  if (stance.attackModifier) attackModifiers.push(stance.attackModifier);

  const aim = resolveMaintainedAimBonus(
    encounter,
    actorId,
    targetId,
    isClose ? "close" : "ranged",
    request.actorCharacter.advantages,
  );
  if (aim) attackModifiers.push(aim);

  const grabDefense = getEncounterGrabDefense(encounter, targetId);
  const targetDefense = applyPreparedDeflect(encounter, session, targetId, request.targetCharacter, createCharacterDefenseTarget({
    character: request.targetCharacter,
    defense: isClose ? "aparar" : "esquiva",
    session,
    participantId: targetId,
    opponentId: actorId,
    encounterDefending: encounter.participants[targetId]?.defending === true,
    encounterDefenseless: grabDefense === "defenseless",
    encounterVulnerable:
      grabDefense === "vulnerable" ||
      encounter.participants[targetId].aimManeuver !== undefined ||
      isVulnerableToFeint(encounter, actorId, targetId),
  }));

  const engine = executePowerAttackWithAffliction(
    consumeEncounterFeint(attackEncounter, actorId, targetId),
    stance.session,
    {
      use: {
        power: effectivePower,
        actorId,
        targetId,
        rule: { effectId, actionType: "standard" },
        ...(request.minionRoutine ? { attackRollSource: "minion-routine" as const } : {}),
        modifiers: attackModifiers,
        ...(threatMinimum === 20 ? {} : { criticalThreatMinimum: threatMinimum }),
        targetDefense,
        ...(isClose ? { checkTrait: "fighting" as const } : {}),
      },
      resistanceModifiers: [],
      ...(effectRank === profile.rank ? {} : { effectRank }),
      conditionInstanceIdPrefix,
      criticalEffect: "increased-effect",
      targetCharacter: request.targetCharacter,
    },
    rollD20,
  );

  // This direct bridge must retain Aid consumption already resolved by the
  // attack while keeping the Affliction conditions in the effect's session.
  const resolvedSession = engine.attack.execution.sessionEvents.reduce(
    (state, event) => applySessionEvent(state, event).state,
    engine.session,
  );
  const targetState = resolvedSession.participants[targetId];
  if (!targetState) {
    throw new Error("Affliction attack target session state was lost");
  }

  let encounterWithRecovery = engine.encounter;
  // Deluxe p.149 starts concentration on a hit even if that first save resists.
  if (
    engine.resistance &&
    countAttackConcentrationApplications(power, effectId) === 1
  ) {
    for (const prior of encounterWithRecovery.concentrationAfflictions ?? []) {
      if (
        prior.actorId === actorId &&
        prior.targetId === targetId &&
        prior.power.id === power.id &&
        prior.effectId === effectId
      ) {
        encounterWithRecovery = applyEncounterEvent(encounterWithRecovery, {
          type: "remove-concentration-affliction",
          concentrationId: getPowerConcentrationAfflictionIdentity(prior),
        }).state;
      }
    }
    const token = createPowerConcentrationAffliction(
      encounterWithRecovery,
      {
        actorId,
        targetId,
        power: effectivePower,
        effectId,
        effectRank,
        conditionInstanceIdPrefix,
        resistanceModifiers: contextualAdvantage.modifiers,
      },
      `${encounterWithRecovery.round}:${actorId}`,
    );
    encounterWithRecovery = applyEncounterEvent(encounterWithRecovery, {
      type: "enqueue-concentration-afflictions",
      concentrations: [token],
    }).state;
  }

  const appliedStage = engine.application?.stage?.failureDegree ?? null;
  if (appliedStage !== null) {
    const recoveryDifficulty = engine.resistance?.request.difficulty;
    if (recoveryDifficulty === undefined) {
      throw new Error("Affliction recovery difficulty was not resolved");
    }
    const recoverySchedule = createAfflictionRecoverySchedule({
      power: effectivePower,
      actorId,
      targetId,
      effectId,
      modifiers: contextualAdvantage.modifiers,
      difficulty: recoveryDifficulty,
    });
    const instantRecovery = modifierAppliesToEffect(
      effectivePower,
      effectId,
      INSTANT_RECOVERY_MODIFIER_ID,
    );
    if (appliedStage < 3 && !instantRecovery) {
      const alreadyScheduled =
        encounterWithRecovery.afflictionRecoverySchedule?.pending.some(
          (schedule) => schedule.id === recoverySchedule.id,
        ) ?? false;
      if (engine.application?.changed === true || !alreadyScheduled) {
        encounterWithRecovery = applyEncounterEvent(encounterWithRecovery, {
          type: "enqueue-affliction-recovery-schedules",
          schedules: [recoverySchedule],
        }).state;
      }
    } else if (appliedStage >= 3 || instantRecovery) {
      encounterWithRecovery = applyEncounterEvent(encounterWithRecovery, {
        type: "remove-affliction-recovery-schedules",
        scheduleIds: [recoverySchedule.id],
      }).state;
    }
  }

  return {
    encounter: captureReversibleAffliction(encounterWithRecovery, power, actorId, targetId, engine.application),
    session: resolvedSession,
    summary: {
      actorId,
      targetId,
      powerId,
      effectId,
      outcome: engine.attack.execution.resolution.outcome,
      attackTotal: engine.attack.execution.resolution.check.total,
      defenseClass: engine.attack.execution.resolution.check.request.target.value,
      ...(spatial ? { spatialAssessment: spatial.status } : {}),
      criticalHit: engine.attack.execution.criticalHit,
      ...(engine.immuneBy === undefined ? {} : { immuneBy: engine.immuneBy }),
      ...(engine.resistance === null
        ? {}
        : {
            resistance: {
              save: engine.resistance.request.save as AfflictionResistance,
              outcome: engine.resistance.outcome,
              total: engine.resistance.check.total,
              difficultyClass: engine.resistance.request.difficulty.value,
              degree: engine.resistance.check.degree,
            },
          }),
      appliedStage,
      ...(mountedVehicle === undefined
        ? {}
        : { mountedVehicleAssetId: mountedVehicle }),
      target: {
        conditions: targetState.conditions.map((condition) => condition.label),
      },
      powerAttackPenalty: tradeoff.attackPenalty,
      effectiveAfflictionRank: effectRank,
    },
    engine,
  };
}

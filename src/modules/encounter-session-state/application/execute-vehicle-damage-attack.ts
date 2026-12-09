import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import type { EquipmentVehicleProfile } from "@/modules/character-assets";
import {
  resolveSavingThrow,
  type AttackTarget,
  type SavingThrowResolution,
} from "@/modules/combat-resolution";
import type { CheckModifier, D20Roller } from "@/modules/check-resolution";
import type { EncounterState } from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  applySessionEvent,
  getEquipmentLifecycleState,
  type SessionEvent,
  type SessionState,
} from "@/modules/session-state";
import {
  getEquipmentCondition,
  getEquipmentDamage,
  getEquipmentEffectiveCondition,
  getEquipmentEffectiveDamage,
  type EquipmentDamageMode,
  type EquipmentLifecycleCondition,
  type EquipmentDamageState,
} from "@/modules/equipment-lifecycle";
import {
  executePowerAttack,
  type PowerAttackUseResult,
} from "@/modules/power-uses";

const ACCURATE_MODIFIER_ID = "acurado";
const UNSUPPORTED_DAMAGE_MODIFIER_IDS = [
  "area",
  "multiataque",
  "dividido",
  "teleguiado",
  "efeito-secundario",
] as const;

export type EncounterVehicleDamageMode = EquipmentDamageMode;

export interface EncounterVehicleDamageTargetOption {
  participantId: string;
  vehicleAssetId: string;
  label: string;
  defenseClass: number;
  toughness: number;
  condition: EquipmentLifecycleCondition;
  damage: EquipmentDamageState;
}

export interface ExecuteVehicleDamageAttackRequest {
  actorId: string;
  targetId: string;
  vehicleAssetId: string;
  powerId: string;
  effectId: string;
  damageMode: EncounterVehicleDamageMode;
  actorCharacter: CharacterDocument;
}

export interface EncounterVehicleDamageAttackSummary {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  outcome: "hit" | "miss";
  attackTotal: number;
  defenseClass: number;
  criticalHit: boolean;
  resistance?: {
    outcome: "resisted" | "failed";
    total: number;
    difficultyClass: number;
    degree: number;
  };
  vehicle: {
    assetId: string;
    label: string;
    toughness: number;
    damageMode: EncounterVehicleDamageMode;
    condition: EquipmentLifecycleCondition;
    damage: EquipmentDamageState;
  };
}

export interface VehicleDamageAttackEngineResult {
  attack: PowerAttackUseResult;
  resistance: SavingThrowResolution | null;
  events: readonly SessionEvent[];
}

export interface ExecuteVehicleDamageAttackResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterVehicleDamageAttackSummary;
  engine: VehicleDamageAttackEngineResult;
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
}

function assertDamageMode(
  value: unknown,
): asserts value is EncounterVehicleDamageMode {
  if (value !== "feature-loss" && value !== "circumstance-penalty") {
    throw new Error("vehicle damage mode is invalid");
  }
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

function getVehicleProfile(
  encounter: EncounterState,
  session: SessionState,
  targetId: string,
  vehicleAssetId: string,
): { profile: EquipmentVehicleProfile; label: string } {
  const participant = encounter.participants[targetId];
  if (
    participant === undefined ||
    participant.kind === "object" ||
    participant.characterId === undefined
  ) {
    throw new Error("vehicle target must be a character participant");
  }
  if (participant.vehicleAssetId !== vehicleAssetId) {
    throw new Error("vehicle target asset does not match the deployed vehicle");
  }
  const profile = participant.vehicleProfile;
  if (profile === undefined || profile.kind !== "vehicle") {
    throw new Error("vehicle target requires a frozen vehicle profile");
  }
  if (
    !Number.isInteger(profile.defense) ||
    !Number.isInteger(profile.toughness)
  ) {
    throw new Error("vehicle Defense and Toughness must be integer ranks");
  }
  const sessionParticipant = session.participants[targetId];
  if (sessionParticipant?.kind !== "character") {
    throw new Error("vehicle target requires character session state");
  }
  const asset = (sessionParticipant.equipmentAssets ?? []).find(
    (candidate) => candidate.id === vehicleAssetId,
  );
  if (asset === undefined || asset.kind !== "equipment") {
    throw new Error(
      "vehicle target asset is not in the session equipment catalog",
    );
  }
  if (asset.profile?.kind !== "vehicle") {
    throw new Error("vehicle target asset is not an Equipment vehicle");
  }
  return {
    profile,
    label: participant.vehicleLabel?.trim() || asset.name,
  };
}

function getVehicleDefenseClass(profile: EquipmentVehicleProfile): number {
  return profile.defense + 10;
}

function getFailureDegrees(resistance: SavingThrowResolution): number {
  if (resistance.outcome !== "failed") return 0;
  return Math.min(4, Math.max(1, Math.abs(resistance.check.degree)));
}

function getVehicleLifecycleProjection(
  session: SessionState,
  participantId: string,
  vehicleAssetId: string,
): Pick<EncounterVehicleDamageTargetOption, "condition" | "damage"> {
  const lifecycle = getEquipmentLifecycleState(session, participantId);
  return {
    condition: getEquipmentEffectiveCondition(
      lifecycle,
      participantId,
      vehicleAssetId,
    ),
    damage: getEquipmentDamage(lifecycle, participantId, vehicleAssetId),
  };
}

export function listVehicleDamageTargets(
  encounter: EncounterState,
  session: SessionState,
  actorId: string,
): EncounterVehicleDamageTargetOption[] {
  return encounter.initiativeOrder.flatMap((participantId) => {
    if (participantId === actorId) return [];
    const participant = encounter.participants[participantId];
    const vehicleAssetId = participant?.vehicleAssetId;
    if (
      vehicleAssetId === undefined ||
      participant.vehicleProfile === undefined
    ) {
      return [];
    }
    try {
      const { profile, label } = getVehicleProfile(
        encounter,
        session,
        participantId,
        vehicleAssetId,
      );
      const lifecycle = getVehicleLifecycleProjection(
        session,
        participantId,
        vehicleAssetId,
      );
      return [
        {
          participantId,
          vehicleAssetId,
          label: `${label} · ${participant.label}`,
          defenseClass: getVehicleDefenseClass(profile),
          toughness: profile.toughness,
          ...lifecycle,
        },
      ];
    } catch {
      return [];
    }
  });
}

export function executeVehicleDamageAttack(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteVehicleDamageAttackRequest,
  rollD20?: D20Roller,
): ExecuteVehicleDamageAttackResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Vehicle Damage attack actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Vehicle Damage attack target is required",
  );
  const vehicleAssetId = normalizeRequiredString(
    request.vehicleAssetId,
    "Vehicle Damage attack asset is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Vehicle Damage attack power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Vehicle Damage attack effect is required",
  );
  assertDamageMode(request.damageMode);

  if (encounter.activeParticipantId !== actorId) {
    throw new Error(
      "Vehicle Damage attack actor must be the active participant",
    );
  }
  if (actorId === targetId) {
    throw new Error("Vehicle Damage attack target must be another participant");
  }
  const actorParticipant = encounter.participants[actorId];
  if (
    actorParticipant === undefined ||
    actorParticipant.kind === "object" ||
    actorParticipant.characterId === undefined
  ) {
    throw new Error(
      "Vehicle Damage attack actor must be a character participant",
    );
  }
  if (actorParticipant.characterId !== request.actorCharacter.id) {
    throw new Error(
      "Vehicle Damage attack actor sheet does not match encounter identity",
    );
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error(
      "Vehicle Damage attack participants must belong to the session",
    );
  }

  const { profile, label } = getVehicleProfile(
    encounter,
    session,
    targetId,
    vehicleAssetId,
  );
  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (!power) {
    throw new Error("Damage attack power was not found on the actor sheet");
  }
  const damageProfile = getSupportedDamageProfile(power, effectId);
  const isClose = damageProfile.range === "perto";
  const attackModifiers: CheckModifier[] = [
    {
      label: isClose ? "Luta" : "Destreza",
      value: getAttributeRank(request.actorCharacter, isClose ? "LUT" : "DES"),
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
    character: request.actorCharacter, power, effectId, range: isClose ? "perto" : "distancia",
    rank: damageProfile.rank, permanentBase: attackModifiers, session, participantId: actorId,
  }));

  const targetDefense: AttackTarget = {
    label: "Defesa do veículo",
    value: getVehicleDefenseClass(profile),
    kind: "defesa",
  };
  const attack = executePowerAttack(
    encounter,
    {
      power,
      actorId,
      targetId,
      rule: { effectId, actionType: "standard" },
      modifiers: attackModifiers,
      targetDefense,
      ...(isClose ? { checkTrait: "fighting" as const } : {}),
    },
    rollD20,
    session,
  );

  const sessionAfterAttack = attack.execution.session ?? session;
  let finalSession = sessionAfterAttack;
  let resistance: SavingThrowResolution | null = null;
  const events: SessionEvent[] = [...attack.execution.sessionEvents];
  if (attack.execution.resolution.outcome === "hit") {
    const lifecycle = getEquipmentLifecycleState(sessionAfterAttack, targetId);
    const effectiveDamage = getEquipmentEffectiveDamage(
      lifecycle,
      targetId,
      vehicleAssetId,
    );
    const resistanceModifiers: CheckModifier[] = [
      { label: "Toughness do veículo", value: profile.toughness },
    ];
    if (effectiveDamage.circumstancePenalty > 0) {
      resistanceModifiers.push({
        label: "Dano do veículo",
        value: -effectiveDamage.circumstancePenalty,
      });
    }
    resistance = resolveSavingThrow(
      {
        attackerId: actorId,
        targetId,
        effectId,
        save: "resistencia",
        modifiers: resistanceModifiers,
        difficulty: {
          label: "CD de Toughness do veículo",
          value:
            damageProfile.rank + 15 + (attack.execution.criticalHit ? 5 : 0),
          kind: "cd",
        },
      },
      rollD20,
    );
    if (resistance.outcome === "failed") {
      const event: SessionEvent = {
        type: "damage-equipment",
        participantId: targetId,
        assetId: vehicleAssetId,
        mode: request.damageMode,
        source: "damage-resolution",
      };
      finalSession = applySessionEvent(finalSession, event).state;
      events.push(event);
    }
  }

  const lifecycle = getVehicleLifecycleProjection(
    finalSession,
    targetId,
    vehicleAssetId,
  );
  return {
    encounter: attack.execution.encounter,
    session: finalSession,
    summary: {
      actorId,
      targetId,
      powerId,
      effectId,
      outcome: attack.execution.resolution.outcome,
      attackTotal: attack.execution.resolution.check.total,
      defenseClass: targetDefense.value,
      criticalHit: attack.execution.criticalHit,
      ...(resistance === null
        ? {}
        : {
            resistance: {
              outcome: resistance.outcome,
              total: resistance.check.total,
              difficultyClass: resistance.request.difficulty.value,
              degree: resistance.check.degree,
            },
          }),
      vehicle: {
        assetId: vehicleAssetId,
        label,
        toughness: profile.toughness,
        damageMode: request.damageMode,
        ...lifecycle,
      },
    },
    engine: {
      attack,
      resistance,
      events,
    },
  };
}

export { getFailureDegrees };

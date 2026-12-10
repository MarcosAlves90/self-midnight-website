import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { evaluatePowerEffectLimit } from "@/modules/powers/domain/power-validation";
import { projectEncounterPowerOptions } from "./project-encounter-power-options";
import { interruptNullifiedArray } from "./interrupt-array-nullified";
import { normalizeConfirmedShapeableVolume, parseConfirmedShapeableElevation,
  selectConfirmedShapeableTarget,
  type ConfirmedShapeableElevation,
} from "./confirmed-shapeable-nullify";
import { assessPerceptionShapeTarget } from "./spatial-target-eligibility";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import {
  isElevatableAreaShape,
  isElevatedDirectedShape,
  isWithinElevatedArea,
  isWithinElevatedDirectedArea,
  isWithinElevatedNullifyRange,
  parseNullifyAreaElevation,
  type NullifyAreaElevation,
} from "./elevated-nullify-cylinder";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  getBurstAreaDistanceFeet,
  getConeAreaDistanceFeet,
  getCylinderAreaDistanceFeet,
  getCloudAreaDistanceFeet,
  getCloudAreaDistanceRank,
  getLineAreaWidthFeet,
  getLineAreaLengthFeet,
  getRangedShortRangeFeet,
  isEncounterPerceptionBlocked,
  isLineOfEffectBlocked,
  isValidEncounterDirection,
  isValidEncounterPosition,
  isWithinShapeableArea,
  isWithinConeArea,
  isWithinCylinderArea,
  isWithinCloudArea,
  isWithinLineArea,
  isWithinDistance,
  SHAPEABLE_AREA_VOLUME_CUBIC_FEET,
  validateShapeableArea,
  type EncounterParticipant,
  type EncounterPosition,
  type EncounterShapeableCell,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  matchesPowerDescriptors,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  createCloudAreaSchedules,
  executePowerNullifyArea,
  type PowerNullifyAreaTargetOutcome,
  type PowerNullifyAreaTargetResult,
  type PowerNullifyAreaUseResult,
  type PowerNullifyResistance,
  type PowerNullifyTargetResistanceKind,
} from "@/modules/power-uses";
import type { D20Roller } from "@/modules/check-resolution";
import {
  getSessionParticipantKind,
  type SessionState,
} from "@/modules/session-state";

const NULLIFY_EFFECT_ID = "nulificar";
const AREA_MODIFIER_ID = "area";
const ALTERNATE_RESISTANCE_MODIFIER_ID = "resistencia-alternativa";
const RANGE_PERCEPTION_COVER_MODE = "cover" as const;
const RANGE_PERCEPTION_BLOCK_MODE_ERROR =
  "Nullify area Range Perception blocking mode must be concealment or cover";

export type EncounterNullifyAreaPerceptionBlockMode =
  | "concealment"
  | typeof RANGE_PERCEPTION_COVER_MODE;

export type EncounterNullifyAreaShape =
  | "burst"
  | "line"
  | "cone"
  | "cylinder"
  | "cloud"
  | "perception"
  | "shapeable";

export interface EncounterNullifyAreaAttackOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "ranged" | "perception";
  resistance: PowerNullifyResistance;
  descriptors: readonly string[];
  areaShape: EncounterNullifyAreaShape;
  volumeCubicFeet?: number;
  perceptionSense?: string;
  perceptionBlockMode?: EncounterNullifyAreaPerceptionBlockMode;
  areaRadiusFeet?: number;
  areaWidthRank?: number;
  areaLengthRank?: number;
  areaWidthFeet?: number;
  areaLengthFeet?: number;
  lingerRounds?: 1;
  areaDistanceRank?: number;
  areaDistanceFeet?: number;
  rangeFeet?: number;
}

export interface EncounterNullifyAreaTargetEffectOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  descriptors: readonly string[];
  innate: false;
  compatiblePowerIds: readonly string[];
}

export interface EncounterNullifyAreaTargetOption {
  participantId: string;
  label: string;
  effects: readonly EncounterNullifyAreaTargetEffectOption[];
}

export interface EncounterNullifyAreaOptions {
  actorId: string;
  attacks: readonly EncounterNullifyAreaAttackOption[];
  targets: readonly EncounterNullifyAreaTargetOption[];
}

export interface EncounterNullifyAreaTargetInput {
  targetId: string;
  targetPowerId: string;
  targetEffectId: string;
}

export type EncounterNullifyAreaGeometryInput =
  | {
      shape: "burst";
      origin: EncounterPosition;
      elevation?: NullifyAreaElevation;
    }
  | {
      shape: "line";
      origin: EncounterPosition;
      direction: EncounterPosition;
      elevation?: NullifyAreaElevation;
    }
  | {
      shape: "cone";
      origin: EncounterPosition;
      direction: EncounterPosition;
      elevation?: NullifyAreaElevation;
    }
  | {
      shape: "cylinder";
      origin: EncounterPosition;
      elevation?: NullifyAreaElevation;
    }
  | {
      shape: "cloud";
      origin: EncounterPosition;
      elevation?: NullifyAreaElevation;
    }
  | {
      shape: "shapeable";
      origin: EncounterPosition;
      cells: readonly EncounterShapeableCell[];
      elevation?: ConfirmedShapeableElevation;
    }
  | {
      shape: "perception";
      origin: EncounterPosition;
      /** Required by the authenticated HTTP boundary and asserted against its transaction snapshot. */
      expectedVersion?: number;
      evidence: readonly EncounterNullifyAreaPerceptionEvidence[];
    };

export interface EncounterNullifyAreaPerceptionEvidence {
  targetId: string;
  sense: string;
  targetPointPerceived: boolean;
}

export interface EncounterNullifyAreaRangePerceptionInput {
  sense: string;
  originPerceived: true;
  targetEvidence: readonly EncounterNullifyAreaPerceptionEvidence[];
}

export interface ExecuteCharacterNullifyAreaRequest {
  actorId: string;
  powerId: string;
  effectId: string;
  targets: readonly EncounterNullifyAreaTargetInput[];
  geometry?: EncounterNullifyAreaGeometryInput;
  perception?: EncounterNullifyAreaRangePerceptionInput;
  actorCharacter: CharacterDocument;
  targetCharacters: Readonly<Record<string, CharacterDocument>>;
}

export interface EncounterNullifyAreaTargetSummary {
  targetId: string;
  targetPowerId: string;
  targetEffectId: string;
  label: string;
  outcome: PowerNullifyAreaTargetOutcome;
  targetResistance: number | null;
  targetResistanceKind: PowerNullifyTargetResistanceKind | null;
  counter: {
    winner: "first" | "second";
    firstTotal: number;
    secondTotal: number;
  } | null;
  dodge?: Omit<NonNullable<PowerNullifyAreaTargetResult["dodge"]>, "modifiers">;
}

export type EncounterNullifyAreaGeometrySummary =
  | {
      shape: "burst";
      projection?: "elevated-v1";
      elevation?: NullifyAreaElevation;
      origin: EncounterPosition;
      radiusFeet: number;
      areaDistanceRank: number;
      areaDistanceFeet: number;
      rangeFeet: number;
    }
  | {
      shape: "burst";
      origin: EncounterPosition;
      radiusFeet: number;
      areaDistanceRank: number;
      areaDistanceFeet: number;
      range: "perception";
      perceptionSense: string;
      perceptionBlockMode: EncounterNullifyAreaPerceptionBlockMode;
    }
  | {
      shape: "line";
      origin: EncounterPosition;
      direction: EncounterPosition;
      projection?: "elevated-v1";
      elevation?: NullifyAreaElevation;
      widthRank: number;
      lengthRank: number;
      widthFeet: number;
      lengthFeet: number;
      areaDistanceRank: number;
      areaDistanceFeet: number;
      rangeFeet: number;
    }
  | {
      shape: "cone";
      projection: "planar" | "elevated-v1";
      elevation?: NullifyAreaElevation;
      origin: EncounterPosition;
      direction: EncounterPosition;
      widthFeet: number;
      lengthFeet: number;
      areaDistanceRank: number;
      areaDistanceFeet: number;
      rangeFeet: number;
    }
  | {
      shape: "cylinder";
      projection: "planar" | "elevated-v1";
      elevation?: NullifyAreaElevation;
      heightFeet?: number;
      origin: EncounterPosition;
      radiusFeet: number;
      areaDistanceRank: number;
      areaDistanceFeet: number;
      rangeFeet: number;
    }
  | {
      shape: "cloud";
      projection: "planar" | "elevated-v1";
      elevation?: NullifyAreaElevation;
      persistence: "one-round-linger";
      origin: EncounterPosition;
      radiusFeet: number;
      areaDistanceRank: number;
      areaDistanceFeet: number;
      rangeFeet: number;
      lingerRounds: 1;
    }
  | {
      shape: "shapeable";
      projection: "ground-level" | "elevated-v1";
      elevation?: ConfirmedShapeableElevation;
      origin: EncounterPosition;
      cells: readonly EncounterShapeableCell[];
      volumeCubicFeet: number;
      cellCount: number;
      rangeFeet: number;
    }
  | {
      shape: "perception";
      sense: string;
      origin: EncounterPosition;
      rangeFeet: number;
    };

export interface EncounterNullifyAreaSummary {
  mode: "area";
  actorId: string;
  powerId: string;
  effectId: string;
  targetIds: readonly string[];
  geometry?: EncounterNullifyAreaGeometrySummary;
  powerCheck: {
    d20: number;
    modifierTotal: number;
    total: number;
  };
  targets: readonly EncounterNullifyAreaTargetSummary[];
}

export interface ExecuteCharacterNullifyAreaResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterNullifyAreaSummary;
  engine: PowerNullifyAreaUseResult;
}

function normalizeRequiredString(value: unknown, message: string): string {
  if (typeof value !== "string") throw new Error(message);
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
}

function normalizeTargets(
  targets: readonly EncounterNullifyAreaTargetInput[],
): EncounterNullifyAreaTargetInput[] {
  if (!Array.isArray(targets) || targets.length === 0) {
    throw new Error("Nullify area targets must not be empty");
  }

  const normalized = targets.map((target) => ({
    targetId: normalizeRequiredString(
      target.targetId,
      "Nullify area target is required",
    ),
    targetPowerId: normalizeRequiredString(
      target.targetPowerId,
      "Nullify area target power is required",
    ),
    targetEffectId: normalizeRequiredString(
      target.targetEffectId,
      "Nullify area target effect is required",
    ),
  }));
  if (
    new Set(normalized.map((target) => target.targetId)).size !==
    normalized.length
  ) {
    throw new Error("Nullify area target ids must be unique");
  }
  return normalized;
}

function normalizePerceptionEvidence(
  value: unknown,
): EncounterNullifyAreaPerceptionEvidence[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("Nullify area Perception evidence must not be empty");
  }
  const normalized = value.map((entry) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      throw new Error("Nullify area Perception evidence must be an object");
    }
    const evidence = entry as Record<string, unknown>;
    const allowedFields = new Set([
      "targetId",
      "sense",
      "targetPointPerceived",
    ]);
    if (
      Object.keys(evidence).length !== allowedFields.size ||
      Object.keys(evidence).some((field) => !allowedFields.has(field))
    ) {
      throw new Error(
        "Nullify area Perception evidence contains unsupported fields",
      );
    }
    if (typeof evidence.targetPointPerceived !== "boolean") {
      throw new Error(
        "Nullify area Perception evidence must confirm the target point",
      );
    }
    return {
      targetId: normalizeRequiredString(
        evidence.targetId,
        "Nullify area Perception evidence target is required",
      ),
      sense: normalizeRequiredString(
        evidence.sense,
        "Nullify area Perception evidence sense is required",
      ),
      targetPointPerceived: evidence.targetPointPerceived,
    };
  });
  if (
    new Set(normalized.map((evidence) => evidence.targetId)).size !==
    normalized.length
  ) {
    throw new Error("Nullify area Perception evidence targets must be unique");
  }
  return normalized;
}

function normalizeRangePerception(
  value: unknown,
): EncounterNullifyAreaRangePerceptionInput | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Nullify area Range Perception must be an object");
  }
  const perception = value as Record<string, unknown>;
  const allowedFields = new Set(["sense", "originPerceived", "targetEvidence"]);
  if (
    Object.keys(perception).length !== allowedFields.size ||
    Object.keys(perception).some((field) => !allowedFields.has(field))
  ) {
    throw new Error(
      "Nullify area Range Perception contains unsupported fields",
    );
  }
  if (perception.originPerceived !== true) {
    throw new Error(
      "Nullify area Range Perception must confirm the perceived origin",
    );
  }
  return {
    sense: normalizeRequiredString(
      perception.sense,
      "Nullify area Range Perception sense is required",
    ),
    originPerceived: true,
    targetEvidence: normalizePerceptionEvidence(perception.targetEvidence),
  };
}

function normalizeGeometry(
  value: unknown,
): EncounterNullifyAreaGeometryInput | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Nullify area geometry must be an object");
  }
  const geometry = value as Record<string, unknown>;
  const allowedFields =
    isElevatedDirectedShape(geometry.shape)
      ? new Set(Object.prototype.hasOwnProperty.call(geometry, "elevation")
          ? ["shape", "origin", "direction", "elevation"]
          : ["shape", "origin", "direction"])
      : geometry.shape === "shapeable"
        ? new Set(Object.prototype.hasOwnProperty.call(geometry, "elevation")
            ? ["shape", "origin", "cells", "elevation"]
            : ["shape", "origin", "cells"])
        : geometry.shape === "perception"
          ? new Set(Object.hasOwn(geometry, "expectedVersion")
              ? ["shape", "origin", "evidence", "expectedVersion"]
              : ["shape", "origin", "evidence"])
          : isElevatableAreaShape(geometry.shape) &&
              Object.prototype.hasOwnProperty.call(geometry, "elevation")
            ? new Set(["shape", "origin", "elevation"])
            : new Set(["shape", "origin"]);
  if (
    Object.keys(geometry).length !== allowedFields.size ||
    Object.keys(geometry).some((field) => !allowedFields.has(field))
  ) {
    throw new Error("Nullify area geometry contains unsupported fields");
  }
  if (!isValidEncounterPosition(geometry.origin)) {
    throw new Error(
      "Nullify area Burst origin must contain safe integer x and y",
    );
  }
  if (geometry.shape === "shapeable") {
    if (Object.prototype.hasOwnProperty.call(geometry, "elevation")) {
      const elevation = parseConfirmedShapeableElevation(geometry.elevation);
      const origin = { x: geometry.origin.x, y: geometry.origin.y };
      const cells = normalizeConfirmedShapeableVolume({ ...origin, z: elevation.originZ }, geometry.cells);
      return { shape: "shapeable", origin, cells, elevation };
    }
    const cells = geometry.cells;
    validateShapeableArea(
      { x: geometry.origin.x, y: geometry.origin.y },
      cells,
    );
    return {
      shape: "shapeable",
      origin: { x: geometry.origin.x, y: geometry.origin.y },
      cells,
    };
  }
  if (isElevatableAreaShape(geometry.shape) && geometry.elevation !== undefined) {
    return {
      shape: geometry.shape,
      origin: { x: geometry.origin.x, y: geometry.origin.y },
      elevation: parseNullifyAreaElevation(geometry.shape, geometry.elevation),
    };
  }
  if (
    geometry.shape === "burst" ||
    geometry.shape === "cylinder" ||
    geometry.shape === "cloud"
  ) {
    return {
      shape: geometry.shape,
      origin: { x: geometry.origin.x, y: geometry.origin.y },
    };
  }
  if (geometry.shape === "perception") {
    const expectedVersion = geometry.expectedVersion;
    if (Object.hasOwn(geometry, "expectedVersion") &&
        (typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1)) {
      throw new Error("A versão da confirmação de Percepção é inválida.");
    }
    return {
      shape: "perception",
      origin: { x: geometry.origin.x, y: geometry.origin.y },
      evidence: normalizePerceptionEvidence(geometry.evidence),
      ...(typeof expectedVersion === "number" ? { expectedVersion } : {}),
    };
  }
  if (geometry.shape !== "line" && geometry.shape !== "cone") {
    throw new Error(
      "Nullify area geometry shape must be burst, line, cone, cylinder, cloud, perception, or shapeable",
    );
  }
  if (!isValidEncounterDirection(geometry.direction)) {
    throw new Error(
      "Nullify area direction must contain non-zero safe integer x and y",
    );
  }
  return {
    shape: geometry.shape,
    origin: { x: geometry.origin.x, y: geometry.origin.y },
    direction: { x: geometry.direction.x, y: geometry.direction.y },
    ...(Object.prototype.hasOwnProperty.call(geometry, "elevation") ? {
      elevation: parseNullifyAreaElevation(geometry.shape, geometry.elevation),
    } : {}),
  };
}

function modifierAppliesToEffect(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return countModifierApplications(power.modifiers, effectId, modifierId) > 0;
}

function getBurstAreaDistance(
  power: Power,
  effectId: string,
): { areaDistanceRank: number; areaDistanceFeet: number } {
  const areaApplications = countModifierApplications(
    power.modifiers,
    effectId,
    AREA_MODIFIER_ID,
  );
  if (!Number.isSafeInteger(areaApplications) || areaApplications < 1) {
    throw new Error("Nullify area requires a representable Area rank");
  }
  const areaDistanceRank = areaApplications - 1;
  return {
    areaDistanceRank,
    areaDistanceFeet: getBurstAreaDistanceFeet(areaDistanceRank),
  };
}

function getConeAreaDistance(
  power: Power,
  effectId: string,
): {
  areaDistanceRank: number;
  areaDistanceFeet: number;
  widthFeet: number;
  lengthFeet: number;
} {
  const areaApplications = countModifierApplications(
    power.modifiers,
    effectId,
    AREA_MODIFIER_ID,
  );
  if (!Number.isSafeInteger(areaApplications) || areaApplications < 1) {
    throw new Error("Nullify area requires a representable Area rank");
  }
  const areaDistanceRank = areaApplications - 1;
  const areaDistanceFeet = getConeAreaDistanceFeet(areaDistanceRank);
  return {
    areaDistanceRank,
    areaDistanceFeet,
    widthFeet: areaDistanceFeet,
    lengthFeet: areaDistanceFeet,
  };
}

function getCylinderAreaDistance(
  power: Power,
  effectId: string,
): { areaDistanceRank: number; areaDistanceFeet: number; radiusFeet: number } {
  const areaApplications = countModifierApplications(
    power.modifiers,
    effectId,
    AREA_MODIFIER_ID,
  );
  if (!Number.isSafeInteger(areaApplications) || areaApplications < 1) {
    throw new Error("Nullify area requires a representable Area rank");
  }
  const areaDistanceRank = areaApplications - 1;
  const areaDistanceFeet = getCylinderAreaDistanceFeet(areaDistanceRank);
  return {
    areaDistanceRank,
    areaDistanceFeet,
    radiusFeet: areaDistanceFeet,
  };
}

function getCloudAreaDistance(
  power: Power,
  effectId: string,
): { areaDistanceRank: number; areaDistanceFeet: number; radiusFeet: number } {
  const areaApplications = countModifierApplications(
    power.modifiers,
    effectId,
    AREA_MODIFIER_ID,
  );
  if (!Number.isSafeInteger(areaApplications) || areaApplications < 1) {
    throw new Error("Nullify area requires a representable Area rank");
  }
  const areaDistanceRank = getCloudAreaDistanceRank(areaApplications);
  const areaDistanceFeet = getCloudAreaDistanceFeet(areaApplications);
  return {
    areaDistanceRank,
    areaDistanceFeet,
    radiusFeet: areaDistanceFeet,
  };
}

function getLineAreaDistance(
  power: Power,
  effectId: string,
): {
  areaDistanceRank: number;
  areaDistanceFeet: number;
  widthRank: number;
  lengthRank: number;
  widthFeet: number;
  lengthFeet: number;
} {
  const areaApplications = countModifierApplications(
    power.modifiers,
    effectId,
    AREA_MODIFIER_ID,
  );
  if (!Number.isSafeInteger(areaApplications) || areaApplications < 1) {
    throw new Error("Nullify area requires a representable Area rank");
  }
  const areaModifier = power.modifiers.find(
    (candidate) =>
      candidate.modifierId === AREA_MODIFIER_ID &&
      modifierInstanceAppliesToEffect(candidate, effectId),
  );
  const configuredWidthRank = areaModifier?.options?.widthRank;
  const widthRank =
    configuredWidthRank === undefined
      ? 0
      : typeof configuredWidthRank === "number" &&
          Number.isSafeInteger(configuredWidthRank) &&
          configuredWidthRank >= 0 &&
          configuredWidthRank < areaApplications
        ? configuredWidthRank
        : (() => {
            throw new Error(
              "Nullify area Line width rank must be a safe integer within the purchased Area budget",
            );
          })();
  const lengthRank = areaApplications - 1 - widthRank;
  return {
    areaDistanceRank: lengthRank,
    areaDistanceFeet: getLineAreaLengthFeet(lengthRank),
    widthRank,
    lengthRank,
    widthFeet: getLineAreaWidthFeet(widthRank),
    lengthFeet: getLineAreaLengthFeet(lengthRank),
  };
}

function modifierInstanceAppliesToEffect(
  modifier: Power["modifiers"][number],
  effectId: string,
): boolean {
  const targets = modifier.appliesTo ?? modifier.modifier.appliesTo;
  return targets === undefined || targets.includes(effectId);
}

function getConfiguredAreaShape(
  power: Power,
  effectId: string,
): EncounterNullifyAreaShape {
  const areaModifier = power.modifiers.find(
    (candidate) =>
      candidate.modifierId === AREA_MODIFIER_ID &&
      modifierInstanceAppliesToEffect(candidate, effectId),
  );
  const configured = areaModifier?.options?.areaShape;
  if (configured === undefined) return "burst";
  if (
    configured !== "burst" &&
    configured !== "line" &&
    configured !== "cone" &&
    configured !== "cylinder" &&
    configured !== "cloud" &&
    configured !== "perception" &&
    configured !== "shapeable"
  ) {
    throw new Error(
      "Nullify area shape must be burst, line, cone, cylinder, cloud, perception, or shapeable",
    );
  }
  return configured;
}

function getConfiguredAreaPerceptionSense(
  power: Power,
  effectId: string,
): string {
  const areaModifier = power.modifiers.find(
    (candidate) =>
      candidate.modifierId === AREA_MODIFIER_ID &&
      modifierInstanceAppliesToEffect(candidate, effectId),
  );
  return normalizeRequiredString(
    areaModifier?.options?.perceptionSense,
    "Nullify area Perception requires a configured sense",
  );
}

function getConfiguredAreaPerceptionBlockMode(
  power: Power,
  effectId: string,
): EncounterNullifyAreaPerceptionBlockMode {
  const areaModifier = power.modifiers.find(
    (candidate) =>
      candidate.modifierId === AREA_MODIFIER_ID &&
      modifierInstanceAppliesToEffect(candidate, effectId),
  );
  const configured = areaModifier?.options?.perceptionBlockMode;
  if (configured === undefined || configured === "concealment") {
    return "concealment";
  }
  if (configured === RANGE_PERCEPTION_COVER_MODE) {
    return RANGE_PERCEPTION_COVER_MODE;
  }
  throw new Error(RANGE_PERCEPTION_BLOCK_MODE_ERROR);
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

function getSupportedNullifyAreaProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== NULLIFY_EFFECT_ID) {
    throw new Error("selected power effect is not Nullify");
  }
  if (profile.action !== "padrao") {
    throw new Error("Nullify area action is not supported by this flow");
  }
  if (profile.range !== "distancia" && profile.range !== "percepcao") {
    throw new Error("Nullify area requires distance or perception range");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Nullify area duration is not supported by this flow");
  }
  if (getEffectDescriptors(power, effectId).length === 0) {
    throw new Error("Nullify area requires a descriptor");
  }
  getNullifyResistance(power, effectId);

  const appliedModifiers = power.modifiers.filter((candidate) =>
    modifierAppliesToEffect(power, effectId, candidate.modifierId),
  );
  if (
    appliedModifiers.length !== 1 ||
    appliedModifiers[0]?.modifierId !== AREA_MODIFIER_ID
  ) {
    throw new Error("Nullify area requires only the Area modifier");
  }
  const areaShape = getConfiguredAreaShape(power, effectId);
  if (areaShape === "perception") {
    if (profile.range !== "distancia") {
      throw new Error("Nullify area Shape Perception requires distance range");
    }
    getConfiguredAreaPerceptionSense(power, effectId);
  }
  if (profile.range === "percepcao") {
    if (areaShape !== "burst") {
      throw new Error(
        "Nullify area Range Perception supports only Burst in this slice",
      );
    }
    if (
      countModifierApplications(power.modifiers, effectId, AREA_MODIFIER_ID) !==
      1
    ) {
      throw new Error(
        "Nullify area Range Perception supports exactly one Area application",
      );
    }
    getConfiguredAreaPerceptionSense(power, effectId);
    getConfiguredAreaPerceptionBlockMode(power, effectId);
  }
  if (
    areaShape === "shapeable" &&
    countModifierApplications(power.modifiers, effectId, AREA_MODIFIER_ID) !== 1
  ) {
    throw new Error(
      "Nullify area Shapeable supports only one Area application (30 cubic feet)",
    );
  }
  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Nulificar em Área";
}

function listAreaNullifyPowers(
  character: Pick<CharacterDocument, "powers">,
): Array<{ power: Power; profile: PowerEffectProfile }> {
  const powers: Array<{ power: Power; profile: PowerEffectProfile }> = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== NULLIFY_EFFECT_ID) continue;
      try {
        powers.push({
          power,
          profile: getSupportedNullifyAreaProfile(power, effect.id),
        });
      } catch (cause) {
        if (
          cause instanceof Error &&
          cause.message === RANGE_PERCEPTION_BLOCK_MODE_ERROR
        ) {
          throw cause;
        }
        // Other Nullify variants stay in their dedicated flows.
      }
    }
  }
  return powers;
}

function targetEffectOption(
  targetPower: Power,
  targetEffectId: string,
  compatiblePowerIds: readonly string[],
): EncounterNullifyAreaTargetEffectOption | null {
  const targetEffect = targetPower.effects.find(
    (candidate) => candidate.id === targetEffectId,
  );
  if (!targetEffect || compatiblePowerIds.length === 0) return null;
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
  };
}

function listCompatibleTargetEffects(
  areaPowers: ReadonlyArray<{ power: Power; profile: PowerEffectProfile }>,
  targetCharacter: CharacterDocument,
): EncounterNullifyAreaTargetEffectOption[] {
  const effects: EncounterNullifyAreaTargetEffectOption[] = [];
  for (const targetPower of targetCharacter.powers) {
    for (const targetEffect of targetPower.effects) {
      if (modifierAppliesToEffect(targetPower, targetEffect.id, "inato")) {
        continue;
      }
      const compatiblePowerIds = areaPowers
        .filter(({ power, profile }) =>
          matchesPowerDescriptors(getEffectDescriptors(power, profile.effectId), getEffectDescriptors(targetPower, targetEffect.id)),
        )
        .map(({ power }) => power.id);
      const option = targetEffectOption(
        targetPower,
        targetEffect.id,
        compatiblePowerIds,
      );
      if (option) effects.push(option);
    }
  }
  return effects.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

export interface EncounterNullifyAreaTargetCharacterInput {
  participantId: string;
  label: string;
  character: CharacterDocument;
}

export function listCharacterNullifyAreaOptions(
  character: Pick<CharacterDocument, "powers">,
  targets: readonly EncounterNullifyAreaTargetCharacterInput[] = [],
): EncounterNullifyAreaOptions {
  const areaPowers = listAreaNullifyPowers(character);
  const attacks = areaPowers
    .map(({ power, profile }) => {
      const areaShape = getConfiguredAreaShape(power, profile.effectId);
      const lineAreaDistance =
        areaShape === "line"
          ? getLineAreaDistance(power, profile.effectId)
          : undefined;
      const coneAreaDistance =
        areaShape === "cone"
          ? getConeAreaDistance(power, profile.effectId)
          : undefined;
      const cylinderAreaDistance =
        areaShape === "cylinder"
          ? getCylinderAreaDistance(power, profile.effectId)
          : undefined;
      const cloudAreaDistance =
        areaShape === "cloud"
          ? getCloudAreaDistance(power, profile.effectId)
          : undefined;
      const burstAreaDistance =
        areaShape === "burst"
          ? getBurstAreaDistance(power, profile.effectId)
          : undefined;
      const perceptionSense =
        areaShape === "perception" || profile.range === "percepcao"
          ? getConfiguredAreaPerceptionSense(power, profile.effectId)
          : undefined;
      const perceptionBlockMode =
        profile.range === "percepcao"
          ? getConfiguredAreaPerceptionBlockMode(power, profile.effectId)
          : undefined;
      const volumeCubicFeet =
        areaShape === "shapeable"
          ? SHAPEABLE_AREA_VOLUME_CUBIC_FEET
          : undefined;
      const areaDistance =
        lineAreaDistance ??
        coneAreaDistance ??
        cylinderAreaDistance ??
        cloudAreaDistance ??
        burstAreaDistance;
      return {
        powerId: power.id,
        effectId: profile.effectId,
        label: getPowerLabel(power, profile),
        rank: profile.rank,
        range:
          profile.range === "percepcao"
            ? ("perception" as const)
            : ("ranged" as const),
        resistance: getNullifyResistance(power, profile.effectId),
        descriptors: getEffectDescriptors(power, profile.effectId),
        areaShape,
        ...(perceptionSense === undefined ? {} : { perceptionSense }),
        ...(perceptionBlockMode === undefined ? {} : { perceptionBlockMode }),
        ...(lineAreaDistance
          ? {
              areaWidthRank: lineAreaDistance.widthRank,
              areaLengthRank: lineAreaDistance.lengthRank,
              areaWidthFeet: lineAreaDistance.widthFeet,
              areaLengthFeet: lineAreaDistance.lengthFeet,
            }
          : coneAreaDistance
            ? {
                areaWidthFeet: coneAreaDistance.widthFeet,
                areaLengthFeet: coneAreaDistance.lengthFeet,
              }
            : cylinderAreaDistance
              ? { areaRadiusFeet: cylinderAreaDistance.radiusFeet }
              : cloudAreaDistance
                ? {
                    areaRadiusFeet: cloudAreaDistance.radiusFeet,
                    lingerRounds: 1 as const,
                  }
                : areaShape === "perception"
                  ? {}
                  : areaShape === "shapeable"
                    ? { volumeCubicFeet: volumeCubicFeet! }
                    : { areaRadiusFeet: burstAreaDistance!.areaDistanceFeet }),
        ...(areaDistance === undefined
          ? {}
          : {
              areaDistanceRank: areaDistance.areaDistanceRank,
              areaDistanceFeet: areaDistance.areaDistanceFeet,
            }),
        ...(profile.range === "distancia"
          ? { rangeFeet: getRangedShortRangeFeet(profile.rank) }
          : {}),
      };
    })
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));

  return {
    actorId: "",
    attacks,
    targets: targets
      .map((target) => ({
        participantId: target.participantId,
        label: target.label,
        effects: listCompatibleTargetEffects(areaPowers, target.character),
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

function assertLinkedCharacter(
  character: CharacterDocument,
  participant: EncounterParticipant,
  role: "actor" | "target",
): void {
  if (
    !participant.characterId ||
    character.id !== participant.characterId ||
    character.userId !== getEncounterParticipantUserId(participant)
  ) {
    throw new Error(`Nullify area ${role} character is not authorized`);
  }
}

function assertTargetEffect(
  nullifyPower: Power,
  targetPower: Power,
  targetEffectId: string,
): PowerEffectProfile {
  const targetEffect = targetPower.effects.find(
    (candidate) => candidate.id === targetEffectId,
  );
  if (!targetEffect) {
    throw new Error("selected target effect was not found on the target sheet");
  }
  if (modifierAppliesToEffect(targetPower, targetEffectId, "inato")) {
    throw new Error("Nullify cannot target an innate effect");
  }
  if (
    !matchesPowerDescriptors(getEffectDescriptors(nullifyPower, "nulificar"), getEffectDescriptors(targetPower, targetEffectId))
  ) {
    throw new Error("Nullify area descriptors do not match the target effect");
  }
  return getPowerEffectProfile(targetPower, targetEffectId);
}

function createTargetEffect(
  targetId: string,
  targetCharacter: CharacterDocument,
  targetPowerId: string,
  targetEffectId: string,
  session: SessionState,
  nullifyPower: Power,
): {
  targetPower: Power;
  targetProfile: PowerEffectProfile;
  target: {
    targetId: string;
    targetEffect: {
      effectId: string;
      effectRank: number;
      descriptors: readonly string[];
      innate: false;
      targetRole: "user";
      targetCharacter: {
        character: CharacterDocument;
        session: SessionState;
        participantId: string;
      };
    };
  };
} {
  const targetPower = findPower(
    targetCharacter,
    targetPowerId,
    "selected target power was not found on the target sheet",
  );
  const targetProfile = assertTargetEffect(
    nullifyPower,
    targetPower,
    targetEffectId,
  );
  return {
    targetPower,
    targetProfile,
    target: {
      targetId,
      targetEffect: {
        effectId: targetEffectId,
        effectRank: targetProfile.rank,
        descriptors: getEffectDescriptors(targetPower, targetEffectId),
        innate: false,
        targetRole: "user",
        targetCharacter: {
          character: targetCharacter,
          session,
          participantId: targetId,
        },
      },
    },
  };
}

function createSummary(
  result: PowerNullifyAreaUseResult,
  targets: readonly EncounterNullifyAreaTargetInput[],
  labels: ReadonlyMap<string, string>,
  geometry?: EncounterNullifyAreaGeometrySummary,
): EncounterNullifyAreaSummary {
  const targetById = new Map(
    targets.map((target) => [target.targetId, target]),
  );
  return {
    mode: "area",
    actorId: result.request.actorId,
    powerId: result.request.power.id,
    effectId: result.request.rule.effectId,
    targetIds: targets.map((target) => target.targetId),
    ...(geometry === undefined ? {} : { geometry }),
    powerCheck: {
      d20: result.powerCheck.d20,
      modifierTotal: result.powerCheck.modifierTotal,
      total: result.powerCheck.total,
    },
    targets: result.targets.map((target) => {
      const input = targetById.get(target.target.targetId);
      const label =
        labels.get(target.target.targetId) ??
        target.target.targetEffect?.effectId ??
        input?.targetEffectId ??
        "efeito";
      return {
        targetId: target.target.targetId,
        targetPowerId: input?.targetPowerId ?? "",
        targetEffectId: input?.targetEffectId ?? label,
        label,
        outcome: target.outcome,
        targetResistance: target.targetResistance,
        targetResistanceKind: target.targetResistanceKind,
        counter:
          target.counter === null
            ? null
            : {
                winner: target.counter.winner,
                firstTotal: target.counter.first.total,
                secondTotal: target.counter.second.total,
              },
        ...(target.dodge === undefined
          ? {}
          : {
              dodge: {
                d20: target.dodge.d20,
                modifierTotal: target.dodge.modifierTotal,
                total: target.dodge.total,
                dc: target.dodge.dc,
                outcome: target.dodge.outcome,
                effectRank: target.dodge.effectRank,
                effectiveEffectRank: target.dodge.effectiveEffectRank,
              },
            }),
      };
    }),
  };
}

export function executeCharacterNullifyArea(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterNullifyAreaRequest,
  rollD20?: D20Roller,
): ExecuteCharacterNullifyAreaResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Nullify area actor is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Nullify area power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Nullify area effect is required",
  );
  const targets = normalizeTargets(request.targets);
  const geometry = normalizeGeometry(request.geometry);

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Nullify area actor must be the active participant");
  }
  const actorParticipant = encounter.participants[actorId];
  if (!actorParticipant) {
    throw new Error("Nullify area actor must belong to the encounter");
  }
  if (!session.participants[actorId]) {
    throw new Error("Nullify area actor must belong to the session");
  }
  if (getSessionParticipantKind(session, actorId) !== "character") {
    throw new Error("Nullify area actor must be a character");
  }
  assertLinkedCharacter(request.actorCharacter, actorParticipant, "actor");

  const power = findPower(
    request.actorCharacter,
    powerId,
    "Nullify area power was not found on the actor sheet",
  );
  const profile = getSupportedNullifyAreaProfile(power, effectId);
  const powerLevel = request.actorCharacter.status.powerLevel;
  if (!Number.isSafeInteger(powerLevel) || powerLevel < 1 ||
      evaluatePowerEffectLimit(power, effectId, profile.range, profile.rank, powerLevel).status !== "within")
    throw new Error("A graduação de Nulificar em Área excede o Nível de Poder.");
  const areaShape = getConfiguredAreaShape(power, profile.effectId);
  const rangePerception = normalizeRangePerception(request.perception);
  const isRangePerception = profile.range === "percepcao";
  const perceptionSense =
    areaShape === "perception" || isRangePerception
      ? getConfiguredAreaPerceptionSense(power, profile.effectId)
      : undefined;
  const perceptionBlockMode = isRangePerception
    ? getConfiguredAreaPerceptionBlockMode(power, profile.effectId)
    : undefined;
  if (!isRangePerception && rangePerception !== undefined) {
    throw new Error(
      "Nullify area Range Perception evidence requires perception range",
    );
  }
  if (geometry !== undefined && geometry.shape !== areaShape) {
    throw new Error(
      "Nullify area geometry shape does not match the configured Area shape",
    );
  }
  const lineAreaDistance =
    geometry !== undefined && areaShape === "line"
      ? getLineAreaDistance(power, profile.effectId)
      : undefined;
  const coneAreaDistance =
    geometry !== undefined && areaShape === "cone"
      ? getConeAreaDistance(power, profile.effectId)
      : undefined;
  const cylinderAreaDistance =
    geometry !== undefined && areaShape === "cylinder"
      ? getCylinderAreaDistance(power, profile.effectId)
      : undefined;
  const cloudAreaDistance =
    geometry !== undefined && areaShape === "cloud"
      ? getCloudAreaDistance(power, profile.effectId)
      : undefined;
  const burstAreaDistance =
    geometry !== undefined && areaShape === "burst"
      ? getBurstAreaDistance(power, profile.effectId)
      : undefined;
  const areaDistance =
    lineAreaDistance ??
    coneAreaDistance ??
    cylinderAreaDistance ??
    cloudAreaDistance ??
    burstAreaDistance;
  const rangeFeet =
    geometry === undefined || isRangePerception
      ? undefined
      : getRangedShortRangeFeet(profile.rank);
  const areaRadiusFeet =
    burstAreaDistance?.areaDistanceFeet ??
    cylinderAreaDistance?.radiusFeet ??
    cloudAreaDistance?.radiusFeet;
  const areaWidthFeet =
    lineAreaDistance?.widthFeet ?? coneAreaDistance?.widthFeet;
  const areaLengthFeet =
    lineAreaDistance?.lengthFeet ?? coneAreaDistance?.lengthFeet;
  const elevation =
    geometry && "elevation" in geometry ? geometry.elevation : undefined;
  if (elevation && isRangePerception)
    throw new Error(
      "Elevação de Área não foi validada para alcance de Percepção.",
    );
  let selectedTargetIds: readonly string[] | undefined;

  if (
    (areaShape === "cloud" ||
      areaShape === "perception" ||
      isRangePerception) &&
    geometry === undefined
  ) {
    throw new Error(
      `Nullify area ${isRangePerception ? "Range Perception" : areaShape === "cloud" ? "Cloud" : "Perception"} requires geometry`,
    );
  }

  if (geometry !== undefined) {
    if (
      areaShape !== "perception" &&
      areaShape !== "shapeable" &&
      areaDistance === undefined
    ) {
      throw new Error("Nullify area geometry requires derived dimensions");
    }
    if (!isRangePerception) {
      const actorPosition = actorParticipant.position;
      if (!isValidEncounterPosition(actorPosition)) {
        throw new Error(
          "Nullify area geometry requires a valid actor position",
        );
      }
      if (
        !(elevation
          ? isWithinElevatedNullifyRange(
              actorPosition,
              elevation.actorZ,
              geometry.origin,
              elevation.originZ,
              rangeFeet!,
            )
          : isWithinDistance(actorPosition, geometry.origin, rangeFeet!))
      ) {
        throw new Error("Nullify area origin is outside ranged short distance");
      }
    }

    const geometryTargets = encounter.initiativeOrder.flatMap(
      (participantId) => {
        if (participantId === actorId) return [];
        const participant = encounter.participants[participantId];
        if (!participant?.characterId) return [];
        if (!session.participants[participantId]) return [];
        if (getSessionParticipantKind(session, participantId) !== "character") {
          throw new Error("Nullify area geometry targets must be characters");
        }
        const targetCharacter = request.targetCharacters[participantId];
        if (!targetCharacter) {
          throw new Error(
            "Nullify area geometry target character is not authorized",
          );
        }
        assertLinkedCharacter(targetCharacter, participant, "target");
        return [
          {
            participantId,
            label: participant.label,
            character: projectEncounterPowerOptions(encounter, session, participantId, targetCharacter),
          },
        ];
      },
    );
    const availableTargets = listCharacterNullifyAreaOptions(
      request.actorCharacter,
      geometryTargets,
    ).targets.filter((target) =>
      target.effects.some((effect) =>
        effect.compatiblePowerIds.includes(power.id),
      ),
    );
    const availableTargetIds = new Set(
      availableTargets.map((target) => target.participantId),
    );
    const targetElevations = new Map(
      elevation?.targets.map((row) => [row.participantId, row]),
    );
    if (
      elevation &&
      (targetElevations.size !== availableTargetIds.size ||
        elevation.targets.some(
          (row) => !availableTargetIds.has(row.participantId),
        ))
    ) {
      throw new Error(
        "Informe as alturas de todos os alvos elegíveis, sem alvos adicionais.",
      );
    }
    if (areaShape === "perception") {
      if (geometry.shape !== "perception") {
        throw new Error("Nullify area Perception geometry is required");
      }
      const evidenceByTarget = new Map(
        geometry.evidence.map((evidence) => [evidence.targetId, evidence]),
      );
      if (
        evidenceByTarget.size !== targets.length ||
        evidenceByTarget.size !== geometry.evidence.length ||
        targets.some((target) => !evidenceByTarget.has(target.targetId)) ||
        geometry.evidence.some(
          (evidence) =>
            !targets.some((target) => target.targetId === evidence.targetId) ||
            evidence.sense !== perceptionSense,
        )
      ) {
        throw new Error(
          "Nullify area Perception evidence must match the configured sense and targets",
        );
      }
      if (targets.length > 100 || targets.length !== availableTargetIds.size ||
          targets.some((target) => !availableTargetIds.has(target.targetId))) {
        throw new Error(
          "A Área de Percepção precisa avaliar todos os alvos compatíveis.",
        );
      }
      selectedTargetIds = targets
        .filter(
          (target) => assessPerceptionShapeTarget(encounter, target.targetId, perceptionSense!,
            evidenceByTarget.get(target.targetId)!.targetPointPerceived).status === "verified",
        )
        .map((target) => target.targetId);
    } else if (isRangePerception) {
      if (geometry.shape !== "burst") {
        throw new Error("Nullify area Range Perception geometry must be Burst");
      }
      if (rangePerception === undefined) {
        throw new Error("Nullify area Range Perception evidence is required");
      }
      const evidenceByTarget = new Map(
        rangePerception.targetEvidence.map((evidence) => [
          evidence.targetId,
          evidence,
        ]),
      );
      if (
        rangePerception.sense !== perceptionSense ||
        rangePerception.originPerceived !== true ||
        evidenceByTarget.size !== availableTargetIds.size ||
        evidenceByTarget.size !== rangePerception.targetEvidence.length ||
        [...availableTargetIds].some(
          (targetId) => !evidenceByTarget.has(targetId),
        ) ||
        rangePerception.targetEvidence.some(
          (evidence) =>
            !availableTargetIds.has(evidence.targetId) ||
            evidence.sense !== perceptionSense ||
            evidence.targetPointPerceived !== true,
        )
      ) {
        throw new Error(
          "Nullify area Range Perception evidence must match the configured sense and eligible targets",
        );
      }
      if (
        availableTargetIds.size !== targets.length ||
        targets.some((target) => !availableTargetIds.has(target.targetId))
      ) {
        throw new Error(
          "Nullify area Range Perception target set must include every eligible target",
        );
      }
      selectedTargetIds = availableTargets.flatMap((target) => {
        const position = encounter.participants[target.participantId]?.position;
        if (!isValidEncounterPosition(position)) {
          throw new Error(
            "Nullify area Range Perception requires valid positions for every eligible target",
          );
        }
        const withinArea = isWithinDistance(
          geometry.origin,
          position,
          areaRadiusFeet!,
        );
        const blocked =
          perceptionBlockMode === RANGE_PERCEPTION_COVER_MODE
            ? isLineOfEffectBlocked(
                geometry.origin,
                position,
                encounter.lineOfEffectBlockers,
              )
            : isEncounterPerceptionBlocked(
                encounter,
                target.participantId,
                perceptionSense!,
              );
        return withinArea && !blocked ? [target.participantId] : [];
      });
    } else {
      if (
        availableTargetIds.size !== targets.length ||
        targets.some((target) => !availableTargetIds.has(target.targetId))
      ) {
        throw new Error(
          "Nullify area geometry target set must include every eligible target",
        );
      }

      selectedTargetIds = availableTargets.flatMap((target) => {
        const position = encounter.participants[target.participantId]?.position;
        if (!isValidEncounterPosition(position)) {
          throw new Error(
            "Nullify area geometry requires valid positions for every eligible target",
          );
        }
        const withinArea =
          elevation && isElevatableAreaShape(geometry.shape)
            ? isWithinElevatedArea(
                geometry.shape, geometry.origin, elevation.originZ, position,
                targetElevations.get(target.participantId)!.z, areaRadiusFeet!, "groundSurface" in elevation && elevation.groundSurface,
              )
            : elevation && "direction" in geometry
              ? isWithinElevatedDirectedArea(geometry.shape, geometry.origin,
                  geometry.direction, elevation, position,
                  targetElevations.get(target.participantId)!.z,
                  areaLengthFeet!, areaWidthFeet!)
              : geometry.shape === "line"
            ? isWithinLineArea(
                geometry.origin,
                geometry.direction,
                position,
                areaLengthFeet!,
                lineAreaDistance!.widthFeet,
              )
            : geometry.shape === "cone"
              ? isWithinConeArea(
                  geometry.origin,
                  geometry.direction,
                  position,
                  areaLengthFeet!,
                  areaWidthFeet!,
                )
              : geometry.shape === "cylinder"
                ? isWithinCylinderArea(
                      geometry.origin,
                      position,
                      cylinderAreaDistance!.radiusFeet,
                    )
                : geometry.shape === "cloud"
                  ? isWithinCloudArea(
                      geometry.origin,
                      position,
                      cloudAreaDistance!.radiusFeet,
                    )
                  : geometry.shape === "shapeable"
                    ? geometry.elevation
                      ? selectConfirmedShapeableTarget(geometry.origin, geometry.cells,
                          geometry.elevation, position, target.participantId)
                      : isWithinShapeableArea(geometry.origin, position, geometry.cells)
                    : isWithinDistance(
                        geometry.origin,
                        position,
                        areaRadiusFeet!,
                      );
        const lineOfEffectBlocked = elevation
          ? targetElevations.get(target.participantId)!.solidBarrier
          : isLineOfEffectBlocked(
              geometry.origin,
              position,
              encounter.lineOfEffectBlockers,
            );
        return withinArea && !lineOfEffectBlocked ? [target.participantId] : [];
      });
    }
  }

  const targetLabels = new Map<string, string>();
  const engineTargets = targets.map((targetInput) => {
    if (targetInput.targetId === actorId) {
      throw new Error("Nullify area target must be another participant");
    }
    const targetParticipant = encounter.participants[targetInput.targetId];
    if (!targetParticipant) {
      throw new Error("Nullify area targets must belong to the encounter");
    }
    if (!session.participants[targetInput.targetId]) {
      throw new Error("Nullify area targets must belong to the session");
    }
    if (
      getSessionParticipantKind(session, targetInput.targetId) !== "character"
    ) {
      throw new Error("Nullify area targets must be characters");
    }
    const targetCharacter = request.targetCharacters[targetInput.targetId];
    if (!targetCharacter) {
      throw new Error("Nullify area target character is not authorized");
    }
    assertLinkedCharacter(targetCharacter, targetParticipant, "target");
    const selectedTarget = createTargetEffect(
      targetInput.targetId,
      projectEncounterPowerOptions(encounter, session, targetInput.targetId, targetCharacter),
      targetInput.targetPowerId,
      targetInput.targetEffectId,
      session,
      power,
    );
    targetLabels.set(
      targetInput.targetId,
      selectedTarget.targetPower.name.trim() ||
        selectedTarget.targetProfile.effect.name.trim() ||
        targetInput.targetEffectId,
    );
    return selectedTarget.target;
  });

  const engine = executePowerNullifyArea(
    encounter,
    {
      power,
      actorId,
      targets: engineTargets,
      rule: { effectId: profile.effectId, actionType: "standard" },
      ...(selectedTargetIds === undefined
        ? {}
        : {
            selectedTargetIds,
            selectionMode:
              areaShape === "perception"
                ? ("perception" as const)
                : isRangePerception
                  ? ("range-perception" as const)
                  : ("geometry" as const),
          }),
    },
    rollD20,
    session,
  );
  let nextEncounter = engine.encounter;
  if (geometry?.shape === "perception") {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "record-perception-area",
      receipt: {
        actorId, round: encounter.round, origin: geometry.origin, sense: perceptionSense!,
        targets: engine.targets.map(({ target, selected, outcome, dodge }) => ({
          targetId: target.targetId, couldPerceive: selected, outcome,
          ...(dodge ? { dodge: { outcome: dodge.outcome, total: dodge.total, dc: dodge.dc } } : {}),
        })),
      },
    }).state;
  }
  if (geometry?.shape === "shapeable" && geometry.elevation) {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "record-elevated-area",
      receipt: {
        actorId, round: encounter.round, origin: geometry.origin,
        shape: "shapeable", cells: geometry.cells, elevation: geometry.elevation,
        selectedTargetIds: selectedTargetIds ?? [],
      },
    }).state;
  } else if (geometry && elevation && (geometry.shape === "burst" || geometry.shape === "cylinder" || geometry.shape === "cloud" || "direction" in geometry)) {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "record-elevated-area",
      receipt: {
        actorId, round: encounter.round, origin: geometry.origin, elevation,
        selectedTargetIds: selectedTargetIds ?? [],
        ...("direction" in geometry ? {
          shape: geometry.shape, direction: geometry.direction,
          lengthFeet: areaLengthFeet!, widthFeet: areaWidthFeet!,
        } : { shape: geometry.shape, radiusFeet: areaRadiusFeet! }),
      },
    }).state;
  }
  if (areaShape === "cloud" && geometry?.shape === "cloud") {
    nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "enqueue-cloud-area-schedules",
      schedules: createCloudAreaSchedules({
        activationRound: encounter.round,
        actorId,
        power,
        effectId: profile.effectId,
        targets: engine.request.targets,
        origin: geometry.origin,
        radiusFeet: cloudAreaDistance!.radiusFeet,
        ...(elevation === undefined ? {} : {
          elevation: { originZ: elevation.originZ, groundSurface: "groundSurface" in elevation && elevation.groundSurface === true },
        }),
        powerCheck: engine.powerCheck,
      }),
    }).state;
  }

  const selectedPowerByTarget = new Map(targets.map((entry) => [entry.targetId, entry.targetPowerId]));
  const updatedSession = engine.targets.reduce((current, entry) => {
    if (entry.outcome !== "nullified") return current;
    const id = entry.target.targetId;
    const selectedPower = selectedPowerByTarget.get(id);
    const character = request.targetCharacters[id];
    return selectedPower && character
      ? interruptNullifiedArray(current, id, character.powers, selectedPower) : current;
  }, session);
  return {
    encounter: nextEncounter,
    session: updatedSession,
    summary: createSummary(
      engine,
      targets,
      targetLabels,
      geometry === undefined
        ? undefined
        : {
            ...(geometry.shape === "line"
              ? {
                  shape: "line" as const,
                  origin: geometry.origin,
                  direction: geometry.direction,
                  ...(elevation ? { projection: "elevated-v1" as const, elevation } : {}),
                  widthRank: lineAreaDistance!.widthRank,
                  lengthRank: lineAreaDistance!.lengthRank,
                  widthFeet: lineAreaDistance!.widthFeet,
                  lengthFeet: areaLengthFeet!,
                  areaDistanceRank: areaDistance!.areaDistanceRank,
                  areaDistanceFeet: areaDistance!.areaDistanceFeet,
                  rangeFeet: rangeFeet!,
                }
              : geometry.shape === "cone"
                ? {
                    shape: "cone" as const,
                    projection: elevation ? "elevated-v1" as const : "planar" as const,
                    ...(elevation ? { elevation } : {}),
                    origin: geometry.origin,
                    direction: geometry.direction,
                    widthFeet: coneAreaDistance!.widthFeet,
                    lengthFeet: coneAreaDistance!.lengthFeet,
                    areaDistanceRank: areaDistance!.areaDistanceRank,
                    areaDistanceFeet: areaDistance!.areaDistanceFeet,
                    rangeFeet: rangeFeet!,
                  }
                : geometry.shape === "cylinder"
                  ? {
                      shape: "cylinder" as const,
                      projection: elevation
                        ? ("elevated-v1" as const)
                        : ("planar" as const),
                      ...(elevation
                        ? {
                            elevation,
                            heightFeet: cylinderAreaDistance!.radiusFeet,
                          }
                        : {}),
                      origin: geometry.origin,
                      radiusFeet: cylinderAreaDistance!.radiusFeet,
                      areaDistanceRank: areaDistance!.areaDistanceRank,
                      areaDistanceFeet: areaDistance!.areaDistanceFeet,
                      rangeFeet: rangeFeet!,
                    }
                  : geometry.shape === "cloud"
                    ? {
                        shape: "cloud" as const,
                        projection: elevation ? "elevated-v1" as const : "planar" as const,
                        ...(elevation ? { elevation } : {}),
                        persistence: "one-round-linger" as const,
                        origin: geometry.origin,
                        radiusFeet: cloudAreaDistance!.radiusFeet,
                        areaDistanceRank: areaDistance!.areaDistanceRank,
                        areaDistanceFeet: areaDistance!.areaDistanceFeet,
                        rangeFeet: rangeFeet!,
                        lingerRounds: 1 as const,
                      }
                    : geometry.shape === "perception"
                      ? {
                          shape: "perception" as const,
                          sense: perceptionSense!,
                          origin: geometry.origin,
                          rangeFeet: rangeFeet!,
                        }
                      : geometry.shape === "shapeable"
                        ? {
                            shape: "shapeable" as const,
                            projection: geometry.elevation ? "elevated-v1" as const : "ground-level" as const,
                            ...(geometry.elevation ? { elevation: geometry.elevation } : {}),
                            origin: geometry.origin,
                            cells: geometry.cells.map((cell) => ({ ...cell })),
                            volumeCubicFeet: SHAPEABLE_AREA_VOLUME_CUBIC_FEET,
                            cellCount: geometry.cells.length,
                            rangeFeet: rangeFeet!,
                          }
                        : isRangePerception
                          ? {
                              shape: "burst" as const,
                              origin: geometry.origin,
                              radiusFeet: areaRadiusFeet!,
                              areaDistanceRank: areaDistance!.areaDistanceRank,
                              areaDistanceFeet: areaDistance!.areaDistanceFeet,
                              range: "perception" as const,
                              perceptionSense: perceptionSense!,
                              perceptionBlockMode: perceptionBlockMode!,
                            }
                          : {
                              shape: "burst" as const,
                              ...(elevation ? { projection: "elevated-v1" as const, elevation } : {}),
                              origin: geometry.origin,
                              radiusFeet: areaRadiusFeet!,
                              areaDistanceRank: areaDistance!.areaDistanceRank,
                              areaDistanceFeet: areaDistance!.areaDistanceFeet,
                              rangeFeet: rangeFeet!,
                            }),
          },
    ),
    engine,
  };
}

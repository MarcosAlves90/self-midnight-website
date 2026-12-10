import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { getAreaEvasionModifier } from "../../advantages/domain/combat-advantage-profile";
import type {
  CheckModifier,
  D20Roller,
  OpposedCheckResolution,
} from "../../check-resolution";
import { resolveCheck, resolveOpposedCheck } from "../../check-resolution";
import { projectCharacterDefenses } from "../../character-defense";
import type { CharacterSavingThrowCharacter } from "../../combat-resolution";
import {
  applyEncounterEvent,
  type EncounterEvent,
  type EncounterState,
} from "../../encounter-state";
import { consumeEncounterAction } from "../../combat-actions";
import {
  applySessionEvent,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import {
  getPowerEffectProfile,
  matchesPowerDescriptors,
  type DurationType,
  type Power,
} from "../../powers";
import {
  getCurrentTurnKey,
  getNextTurnKey,
  executePowerAttack,
  type PowerAttackUseResult,
  type PowerAttackUseRequest,
} from "./execute-power-attack";
import { hasPowerModifier } from "./power-object-target";

export type PowerNullifyTargetRole = "user" | "subject";
export type PowerNullifyResistance = "vontade" | "fortitude";
export type PowerNullifyTargetResistanceKind =
  | PowerNullifyResistance
  | "effect-rank";

export interface PowerNullifyTargetCharacter {
  character: CharacterSavingThrowCharacter;
  session?: SessionState;
  participantId?: string;
}

export interface PowerNullifyTarget {
  effectId: string;
  effectRank: number;
  descriptors: readonly string[];
  innate: boolean;
  targetRole: PowerNullifyTargetRole;
  targetWill?: number;
  targetFortitude?: number;
  targetCharacter?: PowerNullifyTargetCharacter;
  effectUserId?: string;
}

export interface PowerNullifyUseRequest {
  use: PowerAttackUseRequest;
  targetEffect: PowerNullifyTarget;
  counterModifiers?: readonly CheckModifier[];
  targetModifiers?: readonly CheckModifier[];
  broadAuthorization?: PowerNullifyBroadAuthorization;
}

export interface PowerNullifyBroadAuthorization {
  descriptor: string;
  effectIds: readonly string[];
}

export type PowerNullifyOutcome =
  | "miss"
  | "not-nullified"
  | "nullified"
  | "randomized";

export interface PowerNullifyRandomizedEffect {
  effectId: string;
  effectUserId?: string;
  targetId: string;
  targetRole: PowerNullifyTargetRole;
  powerId: string;
  modifierId: "incontrolavel";
}

export interface PowerNullifySideEffectHandoff {
  actorId: string;
  powerId: string;
  failure: "attack-miss" | "opposition";
  targets: readonly { targetId: string; effectId: string }[];
  modifierId: "efeito-colateral";
  adjudication: "pending";
}

export interface PowerNullifyUseResult {
  request: PowerNullifyUseRequest;
  attack: PowerAttackUseResult;
  targetResistance: number;
  targetResistanceKind: PowerNullifyTargetResistanceKind;
  counter: OpposedCheckResolution | null;
  outcome: PowerNullifyOutcome;
  concentration?: PowerNullifyConcentration;
  randomizedEffect?: PowerNullifyRandomizedEffect;
  sideEffect?: PowerNullifySideEffectHandoff;
}

export interface PowerNullifyConcentration {
  encounterId: string;
  nullifierId: string;
  targetId: string;
  targetRole: PowerNullifyTargetRole;
  effectUserId: string;
  powerId: string;
  effectId: string;
  effectRank: number;
  targetResistance: number;
  targetResistanceKind: PowerNullifyTargetResistanceKind;
  counterModifiers: readonly CheckModifier[];
  targetModifiers: readonly CheckModifier[];
  lastMaintainedTurnKey: string;
  nextMaintenanceTurnKey: string;
  maintenanceActionType?: "free";
}

export interface PowerNullifyConcentrationMaintenanceResult {
  concentration: PowerNullifyConcentration;
  encounter: EncounterState;
  action: Extract<EncounterEvent, { type: "spend-action" }>;
}

export interface PowerNullifyConcentrationReactivationRequest {
  participantId: string;
  turnKey: string;
  concentration: PowerNullifyConcentration;
}

export type PowerNullifyConcentrationReactivationOutcome =
  | "reactivated"
  | "suppressed";

export interface PowerNullifyConcentrationReactivationResult {
  request: PowerNullifyConcentrationReactivationRequest;
  authorization: Extract<SessionEvent, { type: "use-extra-effort" }>;
  reactivation: OpposedCheckResolution;
  outcome: PowerNullifyConcentrationReactivationOutcome;
  concentration: PowerNullifyConcentration | null;
  encounter: EncounterState;
  session: SessionState;
}

export interface PowerNullifySimultaneousUseRequest {
  use: PowerAttackUseRequest;
  targets: readonly PowerNullifyTarget[];
  availableEffectIds?: readonly string[];
  counterModifiers?: readonly CheckModifier[];
  targetModifiers?: readonly CheckModifier[];
  broadAuthorization?: PowerNullifyBroadAuthorization;
}

export type PowerNullifySimultaneousTargetOutcome =
  | "not-nullified"
  | "nullified"
  | "randomized";

export interface PowerNullifySimultaneousTargetResult {
  target: PowerNullifyTarget;
  targetResistance: number;
  targetResistanceKind: PowerNullifyTargetResistanceKind;
  counter: OpposedCheckResolution;
  outcome: PowerNullifySimultaneousTargetOutcome;
  concentration?: PowerNullifyConcentration;
  randomizedEffect?: PowerNullifyRandomizedEffect;
}

export interface PowerNullifySimultaneousUseResult {
  request: PowerNullifySimultaneousUseRequest;
  attack: PowerAttackUseResult;
  targets: readonly PowerNullifySimultaneousTargetResult[];
  outcome: "miss" | "resolved";
  sideEffect?: PowerNullifySideEffectHandoff;
}

export interface PowerNullifyAreaTarget {
  targetId: string;
  targetEffect?: PowerNullifyTarget;
}

export type PowerNullifyAreaDurationMode = "chosen-area" | "initial-targets";
export type PowerNullifyAreaSelectionMode =
  | "geometry"
  | "perception"
  | "range-perception";

export interface PowerNullifyAreaRule {
  effectId: string;
  actionType: "standard";
  durationMode?: PowerNullifyAreaDurationMode;
}

export interface PowerNullifyAreaUseRequest {
  power: Power;
  actorId: string;
  targets: readonly PowerNullifyAreaTarget[];
  rule: PowerNullifyAreaRule;
  selectionMode?: PowerNullifyAreaSelectionMode;
  selectedTargetIds?: readonly string[];
  powerCheckModifiers?: readonly CheckModifier[];
  counterModifiers?: readonly CheckModifier[];
  targetModifiers?: readonly CheckModifier[];
  broadAuthorization?: PowerNullifyBroadAuthorization;
}

export interface PowerNullifyAreaPowerCheck {
  d20: number;
  modifiers: readonly CheckModifier[];
  modifierTotal: number;
  total: number;
}

export type PowerNullifyAreaDodgeOutcome = "dodged" | "failed";

export interface PowerNullifyAreaDodgeResult {
  d20: number;
  modifiers: readonly CheckModifier[];
  modifierTotal: number;
  total: number;
  dc: number;
  outcome: PowerNullifyAreaDodgeOutcome;
  effectRank: number;
  effectiveEffectRank: number;
}

export type PowerNullifyAreaTargetOutcome =
  | "unaffected"
  | "not-selected"
  | "not-nullified"
  | "nullified"
  | "randomized";

export interface PowerNullifyAreaTargetResult {
  target: PowerNullifyAreaTarget;
  selected: boolean;
  targetResistance: number | null;
  targetResistanceKind: PowerNullifyTargetResistanceKind | null;
  counter: OpposedCheckResolution | null;
  outcome: PowerNullifyAreaTargetOutcome;
  dodge?: PowerNullifyAreaDodgeResult;
  randomizedEffect?: PowerNullifyRandomizedEffect;
}

export interface PowerNullifyAreaUseResult {
  request: PowerNullifyAreaUseRequest;
  powerCheck: PowerNullifyAreaPowerCheck;
  targets: readonly PowerNullifyAreaTargetResult[];
  encounter: EncounterState;
  action?: EncounterEvent;
  durationMode?: PowerNullifyAreaDurationMode;
  sideEffect?: PowerNullifySideEffectHandoff;
}

export interface PowerNullifyRetryRequest {
  participantId: string;
  turnKey: string;
  failedUse: PowerNullifyUseResult;
  use: PowerNullifyUseRequest;
}

export interface PowerNullifyRetryResult {
  request: PowerNullifyRetryRequest;
  authorization: Extract<SessionEvent, { type: "use-extra-effort" }> | null;
  use: PowerNullifyUseResult;
  encounter: EncounterState;
  session: SessionState;
}

const EFFORTLESS_MODIFIER_ID = "sem-esforco";
export const CONCENTRATION_NULLIFY_MODIFIER_ID = "concentracao-nulificar";
export const PRECISE_NULLIFY_MODIFIER_ID = "preciso-nulificar";
export const SUSTAINED_NULLIFY_MODIFIER_ID = "sustentado-nulificar";
export const RANDOMIZE_NULLIFY_MODIFIER_ID = "randomizar-nulificar";
export const AREA_NULLIFY_MODIFIER_ID = "area";
export const SELECTIVE_NULLIFY_MODIFIER_ID = "seletivo";
export const SIDE_EFFECT_NULLIFY_MODIFIER_ID = "efeito-colateral";
const NULLIFY_REACTIVATION_BENEFIT = "nullify-reactivation" as const;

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
    !hasPowerModifier(power, effectId, "resistencia-alternativa")
  ) {
    throw new Error(
      "power nullify alternate resistance requires resistencia-alternativa",
    );
  }
  return configured;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
    throw new Error(message);
  }
}

function assertNonNegativeInteger(value: unknown, message: string): void {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error(message);
  }
}

function validateDescriptors(value: unknown, label: string): void {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be a list`);
  }
  for (const descriptor of value) {
    assertNonEmpty(descriptor, `${label} must contain non-empty strings`);
  }
}

function validateModifiers(
  modifiers: readonly CheckModifier[] | undefined,
  label: string,
): void {
  if (modifiers === undefined) return;
  if (!Array.isArray(modifiers)) {
    throw new Error(`${label} must be a list`);
  }
  for (const modifier of modifiers) {
    if (typeof modifier !== "object" || modifier === null) {
      throw new Error(`${label} must contain objects`);
    }
    assertOwnProperties(
      modifier,
      ["label", "value"],
      `${label} fields must be own properties`,
    );
    assertNonEmpty(modifier.label, `${label} label must not be empty`);
    if (!Number.isFinite(modifier.value)) {
      throw new Error(`${label} value must be finite`);
    }
  }
}

function validateTargetCharacterSource(
  targetCharacter: PowerNullifyTargetCharacter,
): void {
  if (
    typeof targetCharacter !== "object" ||
    targetCharacter === null ||
    Array.isArray(targetCharacter)
  ) {
    throw new Error("power nullify target character must be an object");
  }
  assertOwnProperties(
    targetCharacter,
    ["character"],
    "power nullify target character fields must be own properties",
  );
  if (
    typeof targetCharacter.character !== "object" ||
    targetCharacter.character === null ||
    Array.isArray(targetCharacter.character)
  ) {
    throw new Error(
      "power nullify target character snapshot must be an object",
    );
  }
  if (
    targetCharacter.session !== undefined &&
    (typeof targetCharacter.session !== "object" ||
      targetCharacter.session === null ||
      Array.isArray(targetCharacter.session))
  ) {
    throw new Error("power nullify target character session must be an object");
  }
  if (
    (targetCharacter.session === undefined) !==
    (targetCharacter.participantId === undefined)
  ) {
    throw new Error(
      "power nullify target character session requires participant id",
    );
  }
  if (targetCharacter.participantId !== undefined) {
    assertNonEmpty(
      targetCharacter.participantId,
      "power nullify target character participant id must not be empty",
    );
  }
}

function validateBroadAuthorization(
  authorization: PowerNullifyBroadAuthorization | undefined,
  powerDescriptors: readonly string[],
): void {
  if (authorization === undefined) return;
  if (
    typeof authorization !== "object" ||
    authorization === null ||
    Array.isArray(authorization)
  ) {
    throw new Error("power nullify broad authorization must be an object");
  }
  assertOwnProperties(
    authorization,
    ["descriptor", "effectIds"],
    "power nullify broad authorization fields must be own properties",
  );
  assertNonEmpty(
    authorization.descriptor,
    "power nullify broad descriptor must not be empty",
  );
  if (!matchesPowerDescriptors(powerDescriptors, [authorization.descriptor])) {
    throw new Error("power nullify broad descriptor must be declared by power");
  }
  if (
    !Array.isArray(authorization.effectIds) ||
    authorization.effectIds.length === 0
  ) {
    throw new Error("power nullify broad effect ids must not be empty");
  }

  const effectIds = new Set<string>();
  for (const effectId of authorization.effectIds) {
    assertNonEmpty(
      effectId,
      "power nullify broad effect ids must contain non-empty strings",
    );
    if (effectIds.has(effectId)) {
      throw new Error("power nullify broad effect ids must be unique");
    }
    effectIds.add(effectId);
  }
}

function validateRequest(request: PowerNullifyUseRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power nullify use request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "targetEffect"],
    "power nullify use request fields must be own properties",
  );
  if (typeof request.use !== "object" || request.use === null) {
    throw new Error("power nullify use must be an object");
  }
  if (typeof request.use.power !== "object" || request.use.power === null) {
    throw new Error("power nullify power must be an object");
  }
  validateDescriptors(
    getEffectDescriptors(request.use.power, request.use.rule.effectId),
    "power nullify descriptors",
  );
  if (
    typeof request.use.rule !== "object" ||
    request.use.rule === null ||
    request.use.rule.effectId !== "nulificar"
  ) {
    throw new Error("power nullify use must target the nulificar effect");
  }
  if (
    typeof request.targetEffect !== "object" ||
    request.targetEffect === null
  ) {
    throw new Error("power nullify target effect must be an object");
  }
  assertOwnProperties(
    request.targetEffect,
    ["effectId", "effectRank", "descriptors", "innate", "targetRole"],
    "power nullify target effect fields must be own properties",
  );
  assertNonEmpty(
    request.targetEffect.effectId,
    "power nullify target effect id must not be empty",
  );
  assertNonNegativeInteger(
    request.targetEffect.effectRank,
    "power nullify target effect rank must be a non-negative integer",
  );
  validateDescriptors(
    request.targetEffect.descriptors,
    "power nullify target descriptors",
  );
  if (typeof request.targetEffect.innate !== "boolean") {
    throw new Error("power nullify target innate flag must be boolean");
  }
  if (
    request.targetEffect.targetRole !== "user" &&
    request.targetEffect.targetRole !== "subject"
  ) {
    throw new Error("power nullify target role is invalid");
  }
  if (
    request.targetEffect.effectUserId !== undefined &&
    (typeof request.targetEffect.effectUserId !== "string" ||
      request.targetEffect.effectUserId.trim() === "")
  ) {
    throw new Error("power nullify effect user id must not be empty");
  }
  if (request.targetEffect.targetCharacter !== undefined) {
    validateTargetCharacterSource(request.targetEffect.targetCharacter);
    if (
      request.targetEffect.targetRole === "user" &&
      (request.targetEffect.targetWill !== undefined ||
        request.targetEffect.targetFortitude !== undefined)
    ) {
      throw new Error(
        "power nullify user target cannot combine raw and projected defense",
      );
    }
  }
  if (
    hasPowerModifier(
      request.use.power,
      request.use.rule.effectId,
      CONCENTRATION_NULLIFY_MODIFIER_ID,
    )
  ) {
    if (
      request.targetEffect.targetRole === "subject" &&
      request.targetEffect.effectUserId === undefined
    ) {
      throw new Error(
        "power nullify concentration subject requires effect user",
      );
    }
    if (
      request.targetEffect.targetRole === "user" &&
      request.targetEffect.effectUserId !== undefined &&
      request.targetEffect.effectUserId !== request.use.targetId
    ) {
      throw new Error(
        "power nullify concentration user effect user must match target",
      );
    }
  }
  if (
    request.targetEffect.targetWill !== undefined &&
    !Number.isFinite(request.targetEffect.targetWill)
  ) {
    throw new Error(
      request.targetEffect.targetRole === "user"
        ? "power nullify user target Will must be finite"
        : "power nullify subject target Will must be finite",
    );
  }
  if (
    request.targetEffect.targetFortitude !== undefined &&
    !Number.isFinite(request.targetEffect.targetFortitude)
  ) {
    throw new Error(
      request.targetEffect.targetRole === "user"
        ? "power nullify user target Fortitude must be finite"
        : "power nullify subject target Fortitude must be finite",
    );
  }
  validateModifiers(
    request.counterModifiers,
    "power nullify counter modifiers",
  );
  validateModifiers(request.targetModifiers, "power nullify target modifiers");
  validateBroadAuthorization(
    request.broadAuthorization,
    getEffectDescriptors(request.use.power, request.use.rule.effectId),
  );
}

function validateSimultaneousRequest(
  request: PowerNullifySimultaneousUseRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power nullify simultaneous request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "targets"],
    "power nullify simultaneous request fields must be own properties",
  );
  if (!Array.isArray(request.targets) || request.targets.length === 0) {
    throw new Error("power nullify simultaneous targets must not be empty");
  }

  const effectIds = new Set<string>();
  for (const target of request.targets) {
    validateRequest({
      use: request.use,
      targetEffect: target,
      counterModifiers: request.counterModifiers,
      targetModifiers: request.targetModifiers,
      broadAuthorization: request.broadAuthorization,
    });
    if (effectIds.has(target.effectId)) {
      throw new Error(
        "power nullify simultaneous target effect ids must be unique",
      );
    }
    effectIds.add(target.effectId);
  }

  const precise = hasPowerModifier(
    request.use.power,
    request.use.rule.effectId,
    PRECISE_NULLIFY_MODIFIER_ID,
  );
  if (precise && request.availableEffectIds === undefined) {
    throw new Error("power nullify precise requires available effect ids");
  }
  if (request.availableEffectIds === undefined) return;
  if (
    !Array.isArray(request.availableEffectIds) ||
    request.availableEffectIds.length === 0
  ) {
    throw new Error(
      "power nullify precise available effect ids must not be empty",
    );
  }

  const availableEffectIds = new Set<string>();
  for (const effectId of request.availableEffectIds) {
    assertNonEmpty(
      effectId,
      "power nullify precise available effect ids must contain non-empty strings",
    );
    if (availableEffectIds.has(effectId)) {
      throw new Error(
        "power nullify precise available effect ids must be unique",
      );
    }
    availableEffectIds.add(effectId);
  }

  for (const effectId of effectIds) {
    if (!availableEffectIds.has(effectId)) {
      throw new Error(
        "power nullify precise target effect ids must be available",
      );
    }
  }

  if (
    !precise &&
    (effectIds.size !== availableEffectIds.size ||
      [...availableEffectIds].some((effectId) => !effectIds.has(effectId)))
  ) {
    throw new Error("power nullify simultaneous requires complete effect set");
  }
}

function createAreaTargetRequest(
  request: PowerNullifyAreaUseRequest,
  target: PowerNullifyAreaTarget & { targetEffect: PowerNullifyTarget },
): PowerNullifyUseRequest {
  return {
    use: {
      power: request.power,
      actorId: request.actorId,
      targetId: target.targetId,
      rule: {
        effectId: request.rule.effectId,
        actionType: request.rule.actionType,
      },
      modifiers: [
        ...(request.powerCheckModifiers ?? []),
        ...(request.counterModifiers ?? []),
      ],
      targetDefense: { label: "Área de Nulificar", value: 0, kind: "defesa" },
    },
    targetEffect: target.targetEffect,
    counterModifiers: request.counterModifiers,
    targetModifiers: request.targetModifiers,
    broadAuthorization: request.broadAuthorization,
  };
}

function validateAreaRequest(
  request: PowerNullifyAreaUseRequest,
): ReadonlySet<string> {
  if (typeof request !== "object" || request === null) {
    throw new Error("power nullify area request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targets", "rule"],
    "power nullify area request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "power nullify area actor id must not be empty",
  );
  if (typeof request.power !== "object" || request.power === null) {
    throw new Error("power nullify area power must be an object");
  }
  validateDescriptors(
    getEffectDescriptors(request.power, request.rule.effectId),
    "power nullify area descriptors",
  );
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("power nullify area rule must be an object");
  }
  assertOwnProperties(
    request.rule,
    ["effectId", "actionType"],
    "power nullify area rule fields must be own properties",
  );
  assertNonEmpty(
    request.rule.effectId,
    "power nullify area effect id must not be empty",
  );
  if (request.rule.actionType !== "standard") {
    throw new Error("power nullify requires standard action");
  }
  if (
    request.selectionMode !== undefined &&
    request.selectionMode !== "geometry" &&
    request.selectionMode !== "perception" &&
    request.selectionMode !== "range-perception"
  ) {
    throw new Error("power nullify area selection mode is not supported");
  }
  validateModifiers(
    request.powerCheckModifiers,
    "power nullify area power check modifiers",
  );
  const selectedIds = new Set<string>();
  if (request.selectedTargetIds !== undefined) {
    if (!Array.isArray(request.selectedTargetIds)) {
      throw new Error("power nullify area selected target ids must be a list");
    }
    for (const targetId of request.selectedTargetIds) {
      assertNonEmpty(
        targetId,
        "power nullify area selected target ids must contain non-empty strings",
      );
      if (selectedIds.has(targetId)) {
        throw new Error(
          "power nullify area selected target ids must be unique",
        );
      }
      selectedIds.add(targetId);
    }
  }
  validateModifiers(
    request.counterModifiers,
    "power nullify area counter modifiers",
  );
  validateModifiers(
    request.targetModifiers,
    "power nullify area target modifiers",
  );
  validateBroadAuthorization(
    request.broadAuthorization,
    getEffectDescriptors(request.power, request.rule.effectId),
  );
  if (
    !hasPowerModifier(
      request.power,
      request.rule.effectId,
      AREA_NULLIFY_MODIFIER_ID,
    )
  ) {
    throw new Error("power nullify area requires area modifier");
  }
  if (hasPowerModifier(request.power, request.rule.effectId, "simultaneo")) {
    throw new Error("power nullify area cannot combine with simultaneous");
  }
  if (
    hasPowerModifier(
      request.power,
      request.rule.effectId,
      CONCENTRATION_NULLIFY_MODIFIER_ID,
    )
  ) {
    throw new Error("power nullify area cannot combine with concentration");
  }
  if (!Array.isArray(request.targets) || request.targets.length === 0) {
    throw new Error("power nullify area targets must not be empty");
  }

  const targetIds = new Set<string>();
  for (const target of request.targets) {
    if (typeof target !== "object" || target === null) {
      throw new Error("power nullify area target must be an object");
    }
    assertOwnProperties(
      target,
      ["targetId"],
      "power nullify area target fields must be own properties",
    );
    assertNonEmpty(
      target.targetId,
      "power nullify area target id must not be empty",
    );
    if (targetIds.has(target.targetId)) {
      throw new Error("power nullify area target ids must be unique");
    }
    targetIds.add(target.targetId);
    if (target.targetEffect !== undefined) {
      validateRequest(
        createAreaTargetRequest(request, {
          targetId: target.targetId,
          targetEffect: target.targetEffect,
        }),
      );
    }
  }

  const selective = hasPowerModifier(
    request.power,
    request.rule.effectId,
    SELECTIVE_NULLIFY_MODIFIER_ID,
  );
  if (
    (request.selectionMode === "geometry" ||
      request.selectionMode === "perception" ||
      request.selectionMode === "range-perception") &&
    selective
  ) {
    throw new Error("power nullify area selection mode cannot be selective");
  }
  if (
    (request.selectionMode === "geometry" ||
      request.selectionMode === "perception" ||
      request.selectionMode === "range-perception") &&
    request.selectedTargetIds === undefined
  ) {
    throw new Error(
      "power nullify area selection mode requires selected target ids",
    );
  }
  if (selective && request.selectedTargetIds === undefined) {
    throw new Error(
      "power nullify area selective requires selected target ids",
    );
  }
  for (const targetId of selectedIds) {
    if (!targetIds.has(targetId)) {
      throw new Error(
        "power nullify area selected target id must be in targets",
      );
    }
  }
  if (
    !selective &&
    request.selectedTargetIds !== undefined &&
    selectedIds.size !== targetIds.size &&
    request.selectionMode !== "geometry" &&
    request.selectionMode !== "perception" &&
    request.selectionMode !== "range-perception"
  ) {
    throw new Error("power nullify area selection requires selective modifier");
  }

  return request.selectedTargetIds === undefined ? targetIds : selectedIds;
}

function validateRetryRequest(request: PowerNullifyRetryRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power nullify retry request must be an object");
  }
  assertOwnProperties(
    request,
    ["participantId", "turnKey", "failedUse", "use"],
    "power nullify retry request fields must be own properties",
  );
  assertNonEmpty(
    request.participantId,
    "power nullify retry participant id must not be empty",
  );
  assertNonEmpty(
    request.turnKey,
    "power nullify retry turn key must not be empty",
  );
  if (typeof request.failedUse !== "object" || request.failedUse === null) {
    throw new Error("power nullify retry failed use must be an object");
  }
  if (
    request.failedUse.outcome !== "not-nullified" ||
    request.failedUse.counter === null ||
    request.failedUse.counter.winner !== "second" ||
    request.failedUse.counter.first.degree > -2
  ) {
    throw new Error(
      "power nullify retry requires two or more degrees of failure",
    );
  }
  if (
    typeof request.failedUse.request !== "object" ||
    request.failedUse.request === null ||
    typeof request.failedUse.request.use !== "object" ||
    request.failedUse.request.use === null
  ) {
    throw new Error("power nullify retry requires a failed Nullify");
  }
  validateRequest(request.use);
  if (
    request.failedUse.request.use.actorId !== request.participantId ||
    request.use.use.actorId !== request.participantId ||
    request.failedUse.request.use.targetId !== request.use.use.targetId ||
    request.failedUse.request.use.power.id !== request.use.use.power.id
  ) {
    throw new Error("power nullify retry requires the same subject and scene");
  }
}

function getTargetResistance(
  target: PowerNullifyTarget,
  resistance: PowerNullifyResistance,
): {
  value: number;
  kind: PowerNullifyTargetResistanceKind;
} {
  if (target.targetRole === "subject") {
    return { value: target.effectRank, kind: "effect-rank" };
  }

  if (target.targetCharacter !== undefined) {
    const defenseId = resistance === "fortitude" ? "fortitude" : "vontade";
    const projection = projectCharacterDefenses({
      attributes: target.targetCharacter.character.attributes,
      defenses: target.targetCharacter.character.defenses,
      session: target.targetCharacter.session,
      participantId: target.targetCharacter.participantId,
    });
    const projectedDefense = projection[defenseId];
    if ((projectedDefense.absentAbilities?.length ?? 0) > 0) {
      return { value: target.effectRank, kind: "effect-rank" };
    }
    return {
      value: Math.max(target.effectRank, projectedDefense.total),
      kind: resistance,
    };
  }

  const field = resistance === "fortitude" ? "targetFortitude" : "targetWill";
  const value = target[field];
  if (
    !Object.prototype.hasOwnProperty.call(target, field) ||
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    throw new Error(
      `power nullify user target ${resistance === "fortitude" ? "Fortitude" : "Will"} must be finite`,
    );
  }
  return {
    value: Math.max(target.effectRank, value),
    kind: resistance,
  };
}

function getConcentrationEffectUserId(request: PowerNullifyUseRequest): string {
  if (request.targetEffect.targetRole === "user") {
    return request.use.targetId;
  }
  const effectUserId = request.targetEffect.effectUserId;
  if (effectUserId === undefined) {
    throw new Error("power nullify concentration subject requires effect user");
  }
  return effectUserId;
}

function createConcentrationLedger(
  request: PowerNullifyUseRequest,
  attack: PowerAttackUseResult,
  targetResistance: {
    value: number;
    kind: PowerNullifyTargetResistanceKind;
  },
): PowerNullifyConcentration | undefined {
  if (
    !hasPowerModifier(
      request.use.power,
      request.use.rule.effectId,
      CONCENTRATION_NULLIFY_MODIFIER_ID,
    )
  ) {
    return undefined;
  }
  const sustained = hasPowerModifier(
    request.use.power,
    request.use.rule.effectId,
    SUSTAINED_NULLIFY_MODIFIER_ID,
  );
  return {
    encounterId: attack.execution.encounter.id,
    nullifierId: request.use.actorId,
    targetId: request.use.targetId,
    targetRole: request.targetEffect.targetRole,
    effectUserId: getConcentrationEffectUserId(request),
    powerId: request.use.power.id,
    effectId: request.targetEffect.effectId,
    effectRank: request.targetEffect.effectRank,
    targetResistance: targetResistance.value,
    targetResistanceKind: targetResistance.kind,
    counterModifiers: [...(request.counterModifiers ?? [])],
    targetModifiers: [...(request.targetModifiers ?? [])],
    lastMaintainedTurnKey: getCurrentTurnKey(attack.execution.encounter),
    nextMaintenanceTurnKey: getNextTurnKey(
      attack.execution.encounter,
      request.use.actorId,
    ),
    ...(sustained ? { maintenanceActionType: "free" as const } : {}),
  };
}

function assertTargetCanBeNullified(request: PowerNullifyUseRequest): void {
  if (request.targetEffect.innate) {
    throw new Error("power nullify cannot target innate effect");
  }
  const exactDescriptorMatch =
    getEffectDescriptors(request.use.power, request.use.rule.effectId).length > 0 &&
    request.targetEffect.descriptors.length > 0 &&
    matchesPowerDescriptors(
      getEffectDescriptors(request.use.power, request.use.rule.effectId),
      request.targetEffect.descriptors,
    );
  if (exactDescriptorMatch) return;
  if (
    getEffectDescriptors(request.use.power, request.use.rule.effectId).length === 0 ||
    request.targetEffect.descriptors.length === 0 ||
    !hasPowerModifier(request.use.power, "nulificar", "amplo")
  ) {
    throw new Error("power nullify descriptors do not match target effect");
  }

  const authorization = request.broadAuthorization;
  if (authorization === undefined) {
    throw new Error("power nullify requires explicit Broad authorization");
  }
  if (!authorization.effectIds.includes(request.targetEffect.effectId)) {
    throw new Error(
      "power nullify target effect is outside Broad authorization",
    );
  }
}

function createCounterRequest(
  request: Pick<PowerNullifyUseRequest, "counterModifiers" | "targetModifiers">,
  powerRank: number,
  targetResistance: number,
  powerModifiers?: readonly CheckModifier[],
) {
  return {
    first: {
      label: "Nulificar",
      kind: "pericia" as const,
      modifiers:
        powerModifiers ??
        ([
          { label: "Graduação de Nulificar", value: powerRank },
          ...(request.counterModifiers ?? []),
        ] satisfies readonly CheckModifier[]),
    },
    second: {
      label: "Efeito alvo",
      kind: "pericia" as const,
      modifiers: [
        { label: "Resistência do efeito", value: targetResistance },
        ...(request.targetModifiers ?? []),
      ],
    },
  };
}

function hasRandomizeModifier(power: Power, effectId: string): boolean {
  return hasPowerModifier(power, effectId, RANDOMIZE_NULLIFY_MODIFIER_ID);
}

function createSideEffectHandoff(
  power: Power,
  actorId: string,
  failure: PowerNullifySideEffectHandoff["failure"],
  targets: readonly { targetId: string; effectId: string }[],
): PowerNullifySideEffectHandoff | undefined {
  if (
    targets.length === 0 ||
    !hasPowerModifier(power, "nulificar", SIDE_EFFECT_NULLIFY_MODIFIER_ID)
  ) {
    return undefined;
  }
  return {
    actorId,
    powerId: power.id,
    failure,
    targets,
    modifierId: SIDE_EFFECT_NULLIFY_MODIFIER_ID,
    adjudication: "pending",
  };
}

function createRandomizedEffect(
  use: PowerAttackUseRequest,
  targetEffect: PowerNullifyTarget,
): PowerNullifyRandomizedEffect {
  const effectUserId =
    targetEffect.targetRole === "user"
      ? use.targetId
      : targetEffect.effectUserId;
  return {
    effectId: targetEffect.effectId,
    ...(effectUserId === undefined ? {} : { effectUserId }),
    targetId: use.targetId,
    targetRole: targetEffect.targetRole,
    powerId: use.power.id,
    modifierId: "incontrolavel",
  };
}

function getValidatedNullifyEffectForRule(
  power: Power,
  effectId: string,
  actionType: string,
  options: { allowPerception?: boolean } = {},
) {
  const effect = getPowerEffectProfile(power, effectId);
  if (effect.action !== "padrao" || actionType !== "standard") {
    throw new Error("power nullify requires standard action");
  }
  if (
    effect.range !== "distancia" &&
    !(options.allowPerception && effect.range === "percepcao")
  ) {
    throw new Error("power nullify requires distance range");
  }
  return effect;
}

function resolveAreaDurationMode(
  duration: DurationType,
  requestedMode: unknown,
): PowerNullifyAreaDurationMode | undefined {
  if (
    requestedMode !== undefined &&
    requestedMode !== "chosen-area" &&
    requestedMode !== "initial-targets"
  ) {
    throw new Error(
      "power nullify area duration mode must be chosen-area or initial-targets",
    );
  }
  if (duration === "instantaneo") {
    if (requestedMode !== undefined) {
      throw new Error(
        "power nullify area duration mode requires non-instant duration",
      );
    }
    return undefined;
  }
  if (requestedMode === undefined) {
    throw new Error(
      "power nullify area non-instant duration requires duration mode",
    );
  }
  return requestedMode;
}

function getValidatedNullifyEffect(request: PowerNullifyUseRequest) {
  return getValidatedNullifyEffectForRule(
    request.use.power,
    request.use.rule.effectId,
    request.use.rule.actionType,
  );
}

function assertStandardActionAvailable(
  encounter: EncounterState,
  participantId: string,
): void {
  applyEncounterEvent(encounter, {
    type: "spend-action",
    participantId,
    actionType: "standard",
  });
}

function assertExtraEffortAvailable(
  session: SessionState,
  authorization: Extract<SessionEvent, { type: "use-extra-effort" }>,
): void {
  applySessionEvent(session, authorization);
}

export function executePowerNullify(
  encounter: EncounterState,
  request: PowerNullifyUseRequest,
  rollD20?: D20Roller,
  session?: SessionState,
): PowerNullifyUseResult {
  validateRequest(request);
  const effect = getValidatedNullifyEffect(request);
  assertTargetCanBeNullified(request);
  const targetResistance = getTargetResistance(
    request.targetEffect,
    getNullifyResistance(request.use.power, effect.effectId),
  );
  const attack = executePowerAttack(encounter, request.use, rollD20, session);

  if (attack.execution.resolution.outcome === "miss") {
    const sideEffect = createSideEffectHandoff(
      request.use.power,
      request.use.actorId,
      "attack-miss",
      [
        {
          targetId: request.use.targetId,
          effectId: request.targetEffect.effectId,
        },
      ],
    );
    return {
      request,
      attack,
      targetResistance: targetResistance.value,
      targetResistanceKind: targetResistance.kind,
      counter: null,
      outcome: "miss",
      ...(sideEffect === undefined ? {} : { sideEffect }),
    };
  }

  const counter = resolveOpposedCheck(
    createCounterRequest(request, attack.effect.rank, targetResistance.value),
    rollD20,
  );
  const randomize = hasRandomizeModifier(
    request.use.power,
    request.use.rule.effectId,
  );
  const outcome =
    counter.winner === "first"
      ? randomize
        ? "randomized"
        : "nullified"
      : "not-nullified";
  const concentration =
    outcome === "nullified"
      ? createConcentrationLedger(request, attack, targetResistance)
      : undefined;
  const randomizedEffect =
    outcome === "randomized"
      ? createRandomizedEffect(request.use, request.targetEffect)
      : undefined;
  const sideEffect =
    outcome === "not-nullified"
      ? createSideEffectHandoff(
          request.use.power,
          request.use.actorId,
          "opposition",
          [
            {
              targetId: request.use.targetId,
              effectId: request.targetEffect.effectId,
            },
          ],
        )
      : undefined;
  return {
    request,
    attack,
    targetResistance: targetResistance.value,
    targetResistanceKind: targetResistance.kind,
    counter,
    outcome,
    ...(concentration === undefined ? {} : { concentration }),
    ...(randomizedEffect === undefined ? {} : { randomizedEffect }),
    ...(sideEffect === undefined ? {} : { sideEffect }),
  };
}

export function executePowerNullifySimultaneous(
  encounter: EncounterState,
  request: PowerNullifySimultaneousUseRequest,
  rollD20?: D20Roller,
  session?: SessionState,
): PowerNullifySimultaneousUseResult {
  validateSimultaneousRequest(request);
  const effect = getValidatedNullifyEffect({
    use: request.use,
    targetEffect: request.targets[0],
    counterModifiers: request.counterModifiers,
    targetModifiers: request.targetModifiers,
    broadAuthorization: request.broadAuthorization,
  });
  const resistance = getNullifyResistance(request.use.power, effect.effectId);
  if (
    !hasPowerModifier(
      request.use.power,
      request.use.rule.effectId,
      "simultaneo",
    )
  ) {
    throw new Error(
      "power nullify simultaneous requires simultaneous modifier",
    );
  }

  for (const target of request.targets) {
    assertTargetCanBeNullified({
      use: request.use,
      targetEffect: target,
      counterModifiers: request.counterModifiers,
      targetModifiers: request.targetModifiers,
      broadAuthorization: request.broadAuthorization,
    });
  }

  const randomize = hasRandomizeModifier(
    request.use.power,
    request.use.rule.effectId,
  );
  const attack = executePowerAttack(encounter, request.use, rollD20, session);
  if (attack.execution.resolution.outcome === "miss") {
    const sideEffect = createSideEffectHandoff(
      request.use.power,
      request.use.actorId,
      "attack-miss",
      request.targets.map((target) => ({
        targetId: request.use.targetId,
        effectId: target.effectId,
      })),
    );
    return {
      request,
      attack,
      targets: [],
      outcome: "miss",
      ...(sideEffect === undefined ? {} : { sideEffect }),
    };
  }

  const targets = request.targets.map((target) => {
    const targetResistance = getTargetResistance(target, resistance);
    const counter = resolveOpposedCheck(
      createCounterRequest(
        {
          counterModifiers: request.counterModifiers,
          targetModifiers: request.targetModifiers,
        },
        attack.effect.rank,
        targetResistance.value,
      ),
      rollD20,
    );
    const outcome =
      counter.winner === "first"
        ? randomize
          ? "randomized"
          : "nullified"
        : "not-nullified";
    const concentration =
      outcome === "nullified"
        ? createConcentrationLedger(
            {
              use: request.use,
              targetEffect: target,
              counterModifiers: request.counterModifiers,
              targetModifiers: request.targetModifiers,
            },
            attack,
            targetResistance,
          )
        : undefined;
    const randomizedEffect =
      outcome === "randomized"
        ? createRandomizedEffect(request.use, target)
        : undefined;

    return {
      target,
      targetResistance: targetResistance.value,
      targetResistanceKind: targetResistance.kind,
      counter,
      outcome,
      ...(concentration === undefined ? {} : { concentration }),
      ...(randomizedEffect === undefined ? {} : { randomizedEffect }),
    } satisfies PowerNullifySimultaneousTargetResult;
  });

  const sideEffect = createSideEffectHandoff(
    request.use.power,
    request.use.actorId,
    "opposition",
    targets
      .filter((target) => target.outcome === "not-nullified")
      .map((target) => ({
        targetId: request.use.targetId,
        effectId: target.target.effectId,
      })),
  );

  return {
    request,
    attack,
    targets,
    outcome: "resolved",
    ...(sideEffect === undefined ? {} : { sideEffect }),
  };
}

function resolveAreaPowerCheck(
  effectRank: number,
  request: PowerNullifyAreaUseRequest,
  rollD20: D20Roller,
): PowerNullifyAreaPowerCheck {
  const modifiers: readonly CheckModifier[] = [
    { label: "Graduação de Nulificar", value: effectRank },
    ...(request.powerCheckModifiers ?? []),
    ...(request.counterModifiers ?? []),
  ];
  const resolution = resolveCheck({
    kind: "pericia",
    d20: rollD20(),
    modifiers,
    target: { label: "Área de Nulificar", value: 0, kind: "cd" },
  });
  return {
    d20: resolution.request.d20,
    modifiers: resolution.request.modifiers,
    modifierTotal: resolution.modifierTotal,
    total: resolution.total,
  };
}

function getAreaDodgeModifiers(
  target: PowerNullifyAreaTarget,
): readonly CheckModifier[] {
  const targetCharacter = target.targetEffect?.targetCharacter;
  if (targetCharacter === undefined) {
    throw new Error(
      "power nullify area geometry Dodge requires an authorized target character",
    );
  }
  const projection = projectCharacterDefenses({
    attributes: targetCharacter.character.attributes,
    defenses: targetCharacter.character.defenses,
    session: targetCharacter.session,
    participantId: targetCharacter.participantId,
  });
  if (!Number.isFinite(projection.esquiva.total)) {
    throw new Error(
      "power nullify area geometry Dodge requires a valid target defense",
    );
  }
  const evasion = getAreaEvasionModifier(targetCharacter.character.advantages);
  return [
    { label: "Esquiva", value: projection.esquiva.total },
    ...(evasion ? [evasion] : []),
  ];
}

function resolveAreaDodge(
  modifiers: readonly CheckModifier[],
  effectRank: number,
  rollD20: D20Roller,
  selectionMode: PowerNullifyAreaSelectionMode,
): PowerNullifyAreaDodgeResult {
  const dc = 10 + effectRank;
  const check = resolveCheck({
    kind: "defesa",
    d20: rollD20(),
    modifiers,
    target: { label: "CD de Esquiva da Área", value: dc, kind: "cd" },
  });
  const dodged = check.outcome === "success";
  return {
    d20: check.request.d20,
    modifiers: check.request.modifiers,
    modifierTotal: check.modifierTotal,
    total: check.total,
    dc,
    outcome: dodged ? "dodged" : "failed",
    effectRank,
    effectiveEffectRank:
      dodged && selectionMode === "perception"
        ? 0
        : dodged
          ? Math.max(1, Math.floor(effectRank / 2))
          : effectRank,
  };
}

function getAreaCounterPowerModifiers(
  powerCheck: PowerNullifyAreaPowerCheck,
  effectRank: number,
): readonly CheckModifier[] {
  return powerCheck.modifiers.map((modifier, index) =>
    index === 0 ? { ...modifier, value: effectRank } : modifier,
  );
}

function createAreaCounterRoller(
  powerCheck: PowerNullifyAreaPowerCheck,
  rollD20: D20Roller,
): D20Roller {
  let firstCall = true;
  return () => {
    if (firstCall) {
      firstCall = false;
      return powerCheck.d20;
    }
    return rollD20();
  };
}

interface ExecutePowerNullifyAreaOptions {
  consumeAction: boolean;
  powerCheck?: PowerNullifyAreaPowerCheck;
}

export function executePowerNullifyArea(
  encounter: EncounterState,
  request: PowerNullifyAreaUseRequest,
  rollD20?: D20Roller,
  session?: SessionState,
): PowerNullifyAreaUseResult {
  return executePowerNullifyAreaInternal(encounter, request, rollD20, session, {
    consumeAction: true,
  });
}

export function executePowerNullifyAreaLinger(
  encounter: EncounterState,
  request: PowerNullifyAreaUseRequest,
  powerCheck: PowerNullifyAreaPowerCheck,
  rollD20?: D20Roller,
  session?: SessionState,
): PowerNullifyAreaUseResult {
  return executePowerNullifyAreaInternal(encounter, request, rollD20, session, {
    consumeAction: false,
    powerCheck,
  });
}

function executePowerNullifyAreaInternal(
  encounter: EncounterState,
  request: PowerNullifyAreaUseRequest,
  rollD20: D20Roller | undefined,
  session: SessionState | undefined,
  options: ExecutePowerNullifyAreaOptions,
): PowerNullifyAreaUseResult {
  const selectedTargetIds = validateAreaRequest(request);
  const effect = getValidatedNullifyEffectForRule(
    request.power,
    request.rule.effectId,
    request.rule.actionType,
    { allowPerception: true },
  );
  if (
    effect.range === "percepcao" &&
    request.selectionMode !== "range-perception"
  ) {
    throw new Error(
      "power nullify perception range requires range-perception selection mode",
    );
  }
  if (
    request.selectionMode === "range-perception" &&
    effect.range !== "percepcao"
  ) {
    throw new Error(
      "power nullify range-perception selection requires perception range",
    );
  }
  const durationMode = resolveAreaDurationMode(
    effect.duration,
    request.rule.durationMode,
  );
  const resistance = getNullifyResistance(request.power, effect.effectId);

  const areaDodgeModifiersByTarget = new Map<
    string,
    readonly CheckModifier[]
  >();
  if (
    request.selectionMode === "geometry" ||
    request.selectionMode === "perception"
  ) {
    for (const target of request.targets) {
      if (
        !selectedTargetIds.has(target.targetId) ||
        target.targetEffect === undefined
      ) {
        continue;
      }
      areaDodgeModifiersByTarget.set(
        target.targetId,
        getAreaDodgeModifiers(target),
      );
    }
  }

  for (const target of request.targets) {
    if (target.targetEffect === undefined) continue;
    const targetRequest = createAreaTargetRequest(request, {
      ...target,
      targetEffect: target.targetEffect,
    });
    assertTargetCanBeNullified(targetRequest);
  }

  const consumed = options.consumeAction
    ? consumeEncounterAction(encounter, request.actorId, "standard", session)
    : { encounter, action: undefined };
  const roller: D20Roller =
    rollD20 ?? (() => Math.floor(Math.random() * 20) + 1);
  const powerCheck =
    options.powerCheck ?? resolveAreaPowerCheck(effect.rank, request, roller);
  const randomize = hasRandomizeModifier(request.power, request.rule.effectId);
  const targets = request.targets.map((target) => {
    const selected = selectedTargetIds.has(target.targetId);
    if (!selected) {
      return {
        target,
        selected,
        targetResistance: null,
        targetResistanceKind: null,
        counter: null,
        outcome: "not-selected",
      } satisfies PowerNullifyAreaTargetResult;
    }
    if (target.targetEffect === undefined) {
      return {
        target,
        selected,
        targetResistance: null,
        targetResistanceKind: null,
        counter: null,
        outcome: "unaffected",
      } satisfies PowerNullifyAreaTargetResult;
    }

    const dodgeModifiers = areaDodgeModifiersByTarget.get(target.targetId);
    const dodge =
      dodgeModifiers === undefined
        ? undefined
        : resolveAreaDodge(
            dodgeModifiers,
            effect.rank,
            roller,
            request.selectionMode ?? "geometry",
          );
    if (request.selectionMode === "perception" && dodge?.outcome === "dodged") {
      return {
        target,
        selected,
        targetResistance: null,
        targetResistanceKind: null,
        counter: null,
        outcome: "unaffected",
        dodge,
      } satisfies PowerNullifyAreaTargetResult;
    }
    const targetResistance = getTargetResistance(
      target.targetEffect,
      resistance,
    );
    const effectiveEffectRank = dodge?.effectiveEffectRank ?? effect.rank;
    const counter = resolveOpposedCheck(
      createCounterRequest(
        request,
        effectiveEffectRank,
        targetResistance.value,
        dodge === undefined
          ? powerCheck.modifiers
          : getAreaCounterPowerModifiers(powerCheck, effectiveEffectRank),
      ),
      createAreaCounterRoller(powerCheck, roller),
    );
    const outcome =
      counter.winner === "first"
        ? randomize
          ? "randomized"
          : "nullified"
        : "not-nullified";
    const randomizedEffect =
      outcome === "randomized"
        ? createRandomizedEffect(
            createAreaTargetRequest(request, {
              ...target,
              targetEffect: target.targetEffect,
            }).use,
            target.targetEffect,
          )
        : undefined;

    return {
      target,
      selected,
      targetResistance: targetResistance.value,
      targetResistanceKind: targetResistance.kind,
      counter,
      outcome,
      ...(dodge === undefined ? {} : { dodge }),
      ...(randomizedEffect === undefined ? {} : { randomizedEffect }),
    } satisfies PowerNullifyAreaTargetResult;
  });

  const sideEffect = createSideEffectHandoff(
    request.power,
    request.actorId,
    "opposition",
    targets.flatMap((target) =>
      target.outcome === "not-nullified" &&
      target.target.targetEffect !== undefined
        ? [
            {
              targetId: target.target.targetId,
              effectId: target.target.targetEffect.effectId,
            },
          ]
        : [],
    ),
  );

  return {
    request,
    powerCheck,
    targets,
    encounter: consumed.encounter,
    action: consumed.action,
    ...(durationMode === undefined ? {} : { durationMode }),
    ...(sideEffect === undefined ? {} : { sideEffect }),
  };
}

export function executePowerNullifyRetry(
  encounter: EncounterState,
  session: SessionState,
  request: PowerNullifyRetryRequest,
  rollD20?: D20Roller,
): PowerNullifyRetryResult {
  validateRetryRequest(request);
  if (request.failedUse.attack.execution.encounter.id !== encounter.id) {
    throw new Error("power nullify retry requires the same subject and scene");
  }
  const currentTurnKey = `${encounter.round}:${encounter.activeParticipantId}`;
  if (
    request.turnKey !== currentTurnKey ||
    encounter.activeParticipantId !== request.participantId
  ) {
    throw new Error(
      "power nullify retry turn key does not match encounter turn",
    );
  }
  const effortless = hasPowerModifier(
    request.use.use.power,
    request.use.use.rule.effectId,
    EFFORTLESS_MODIFIER_ID,
  );
  const authorization: Extract<
    SessionEvent,
    { type: "use-extra-effort" }
  > | null = effortless
    ? null
    : {
        type: "use-extra-effort",
        participantId: request.participantId,
        turnKey: request.turnKey,
        benefit: "nullify-retry",
      };
  if (authorization !== null) {
    assertExtraEffortAvailable(session, authorization);
  }
  assertStandardActionAvailable(encounter, request.participantId);
  const authorized =
    authorization === null
      ? { state: session, changed: false }
      : applySessionEvent(session, authorization);
  const use = executePowerNullify(
    encounter,
    request.use,
    rollD20,
    authorized.state,
  );

  return {
    request,
    authorization,
    use,
    encounter: use.attack.execution.encounter,
    session: authorized.state,
  };
}

function validateConcentrationToken(
  concentration: PowerNullifyConcentration,
): void {
  if (typeof concentration !== "object" || concentration === null) {
    throw new Error("power nullify concentration must be an object");
  }
  assertOwnProperties(
    concentration,
    [
      "encounterId",
      "nullifierId",
      "targetId",
      "targetRole",
      "effectUserId",
      "powerId",
      "effectId",
      "effectRank",
      "targetResistance",
      "targetResistanceKind",
      "counterModifiers",
      "targetModifiers",
      "lastMaintainedTurnKey",
      "nextMaintenanceTurnKey",
    ],
    "power nullify concentration fields must be own properties",
  );
  for (const [value, label] of [
    [concentration.encounterId, "encounter id"],
    [concentration.nullifierId, "nullifier id"],
    [concentration.targetId, "target id"],
    [concentration.effectUserId, "effect user id"],
    [concentration.powerId, "power id"],
    [concentration.effectId, "effect id"],
    [concentration.lastMaintainedTurnKey, "last maintained turn key"],
    [concentration.nextMaintenanceTurnKey, "next maintenance turn key"],
  ] as const) {
    assertNonEmpty(
      value,
      `power nullify concentration ${label} must not be empty`,
    );
  }
  if (
    concentration.targetRole !== "user" &&
    concentration.targetRole !== "subject"
  ) {
    throw new Error("power nullify concentration target role is invalid");
  }
  assertNonNegativeInteger(
    concentration.effectRank,
    "power nullify concentration effect rank must be a non-negative integer",
  );
  if (!Number.isFinite(concentration.targetResistance)) {
    throw new Error("power nullify concentration resistance must be finite");
  }
  if (
    concentration.targetResistanceKind !== "vontade" &&
    concentration.targetResistanceKind !== "fortitude" &&
    concentration.targetResistanceKind !== "effect-rank"
  ) {
    throw new Error("power nullify concentration resistance kind is invalid");
  }
  validateModifiers(
    concentration.counterModifiers,
    "power nullify concentration counter modifiers",
  );
  validateModifiers(
    concentration.targetModifiers,
    "power nullify concentration target modifiers",
  );
  if (
    concentration.maintenanceActionType !== undefined &&
    concentration.maintenanceActionType !== "free"
  ) {
    throw new Error(
      "power nullify concentration maintenance action type is invalid",
    );
  }
}

export function executePowerNullifyConcentrationMaintenance(
  encounter: EncounterState,
  concentration: PowerNullifyConcentration,
  session?: SessionState,
): PowerNullifyConcentrationMaintenanceResult {
  validateConcentrationToken(concentration);
  if (encounter.id !== concentration.encounterId) {
    throw new Error("power nullify concentration requires the same scene");
  }
  if (encounter.activeParticipantId !== concentration.nullifierId) {
    throw new Error(
      "power nullify concentration maintenance requires the nullifier turn",
    );
  }
  const turnKey = getCurrentTurnKey(encounter);
  if (turnKey !== concentration.nextMaintenanceTurnKey) {
    throw new Error(
      "power nullify concentration maintenance turn key does not match next turn",
    );
  }
  const actionType = concentration.maintenanceActionType ?? "standard";
  const action: Extract<EncounterEvent, { type: "spend-action" }> = {
    type: "spend-action",
    participantId: concentration.nullifierId,
    actionType,
  };
  const applied = applyEncounterEvent(encounter, action, session);
  return {
    concentration: {
      ...concentration,
      lastMaintainedTurnKey: turnKey,
      nextMaintenanceTurnKey: getNextTurnKey(
        encounter,
        concentration.nullifierId,
      ),
    },
    encounter: applied.state,
    action,
  };
}

function validateConcentrationReactivationRequest(
  request: PowerNullifyConcentrationReactivationRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error(
      "power nullify concentration reactivation request must be an object",
    );
  }
  assertOwnProperties(
    request,
    ["participantId", "turnKey", "concentration"],
    "power nullify concentration reactivation fields must be own properties",
  );
  assertNonEmpty(
    request.participantId,
    "power nullify concentration reactivation participant id must not be empty",
  );
  assertNonEmpty(
    request.turnKey,
    "power nullify concentration reactivation turn key must not be empty",
  );
  validateConcentrationToken(request.concentration);
  if (request.participantId !== request.concentration.effectUserId) {
    throw new Error(
      "power nullify concentration reactivation requires the effect user",
    );
  }
}

function createConcentrationReactivationRequest(
  concentration: PowerNullifyConcentration,
): {
  first: {
    label: string;
    kind: "pericia";
    modifiers: readonly CheckModifier[];
  };
  second: {
    label: string;
    kind: "pericia";
    modifiers: readonly CheckModifier[];
  };
} {
  return {
    first: {
      label: "Nulificar",
      kind: "pericia",
      modifiers: [
        { label: "Graduação de Nulificar", value: concentration.effectRank },
        ...concentration.counterModifiers,
      ],
    },
    second: {
      label: "Efeito alvo",
      kind: "pericia",
      modifiers: [
        {
          label: "Resistência do efeito",
          value: concentration.targetResistance,
        },
        ...concentration.targetModifiers,
      ],
    },
  };
}

function getTurnSequence(encounter: EncounterState, turnKey: string): number {
  const separator = turnKey.indexOf(":");
  const round = Number(
    separator < 0 ? Number.NaN : turnKey.slice(0, separator),
  );
  const participantId =
    separator < 0 ? undefined : turnKey.slice(separator + 1);
  const participantIndex =
    participantId === undefined
      ? -1
      : encounter.initiativeOrder.indexOf(participantId);
  if (!Number.isInteger(round) || round < 1 || participantIndex < 0) {
    throw new Error("power nullify concentration turn key is invalid");
  }
  return round * encounter.initiativeOrder.length + participantIndex;
}

function assertConcentrationIsActive(
  encounter: EncounterState,
  concentration: PowerNullifyConcentration,
): void {
  const currentTurnKey = getCurrentTurnKey(encounter);
  const currentSequence = getTurnSequence(encounter, currentTurnKey);
  const dueSequence = getTurnSequence(
    encounter,
    concentration.nextMaintenanceTurnKey,
  );
  const delayedTurn =
    encounter.delayedTurnsByParticipant?.[concentration.nullifierId];
  // The initiative slot was passed, but a same-round Delay didn't finish that turn.
  const dueTurnWasDelayed =
    concentration.nextMaintenanceTurnKey ===
      `${encounter.round}:${concentration.nullifierId}` &&
    delayedTurn?.round === encounter.round &&
    delayedTurn.initiativeIndex ===
      encounter.initiativeOrder.indexOf(concentration.nullifierId);
  if (currentSequence >= dueSequence && !dueTurnWasDelayed) {
    throw new Error("power nullify concentration maintenance is overdue");
  }
}

export function executePowerNullifyConcentrationReactivation(
  encounter: EncounterState,
  session: SessionState,
  request: PowerNullifyConcentrationReactivationRequest,
  rollD20?: D20Roller,
): PowerNullifyConcentrationReactivationResult {
  validateConcentrationReactivationRequest(request);
  if (encounter.id !== request.concentration.encounterId) {
    throw new Error("power nullify concentration requires the same scene");
  }
  assertConcentrationIsActive(encounter, request.concentration);
  const currentTurnKey = getCurrentTurnKey(encounter);
  if (
    request.turnKey !== currentTurnKey ||
    encounter.activeParticipantId !== request.participantId
  ) {
    throw new Error(
      "power nullify concentration turn key does not match encounter turn",
    );
  }
  const authorization: Extract<SessionEvent, { type: "use-extra-effort" }> = {
    type: "use-extra-effort",
    participantId: request.participantId,
    turnKey: request.turnKey,
    benefit: NULLIFY_REACTIVATION_BENEFIT,
  };
  assertExtraEffortAvailable(session, authorization);
  const authorized = applySessionEvent(session, authorization);
  const reactivation = resolveOpposedCheck(
    createConcentrationReactivationRequest(request.concentration),
    rollD20,
  );
  const reactivated = reactivation.winner === "second";
  return {
    request,
    authorization,
    reactivation,
    outcome: reactivated ? "reactivated" : "suppressed",
    concentration: reactivated ? null : request.concentration,
    encounter,
    session: authorized.state,
  };
}

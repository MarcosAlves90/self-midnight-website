import type {
  CheckModifier,
  D20Roller,
  OpposedCheckResolution,
} from "../../check-resolution";
import { resolveOpposedCheck } from "../../check-resolution";
import {
  applyEncounterEvent,
  type EncounterState,
} from "../../encounter-state";
import {
  applySessionEvent,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import {
  getPowerEffectProfile,
  matchesPowerDescriptors,
  type Power,
} from "../../powers";
import {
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

export interface PowerNullifyTarget {
  effectId: string;
  effectRank: number;
  descriptors: readonly string[];
  innate: boolean;
  targetRole: PowerNullifyTargetRole;
  targetWill?: number;
  targetFortitude?: number;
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

export type PowerNullifyOutcome = "miss" | "not-nullified" | "nullified";

export interface PowerNullifyUseResult {
  request: PowerNullifyUseRequest;
  attack: PowerAttackUseResult;
  targetResistance: number;
  targetResistanceKind: PowerNullifyTargetResistanceKind;
  counter: OpposedCheckResolution | null;
  outcome: PowerNullifyOutcome;
}

export interface PowerNullifySimultaneousUseRequest {
  use: PowerAttackUseRequest;
  targets: readonly PowerNullifyTarget[];
  counterModifiers?: readonly CheckModifier[];
  targetModifiers?: readonly CheckModifier[];
  broadAuthorization?: PowerNullifyBroadAuthorization;
}

export type PowerNullifySimultaneousTargetOutcome =
  | "not-nullified"
  | "nullified";

export interface PowerNullifySimultaneousTargetResult {
  target: PowerNullifyTarget;
  targetResistance: number;
  targetResistanceKind: PowerNullifyTargetResistanceKind;
  counter: OpposedCheckResolution;
  outcome: PowerNullifySimultaneousTargetOutcome;
}

export interface PowerNullifySimultaneousUseResult {
  request: PowerNullifySimultaneousUseRequest;
  attack: PowerAttackUseResult;
  targets: readonly PowerNullifySimultaneousTargetResult[];
  outcome: "miss" | "resolved";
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
    request.use.power.descriptors,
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
    request.use.power.descriptors,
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

function assertTargetCanBeNullified(request: PowerNullifyUseRequest): void {
  if (request.targetEffect.innate) {
    throw new Error("power nullify cannot target innate effect");
  }
  const exactDescriptorMatch =
    request.use.power.descriptors.length > 0 &&
    request.targetEffect.descriptors.length > 0 &&
    matchesPowerDescriptors(
      request.use.power.descriptors,
      request.targetEffect.descriptors,
    );
  if (exactDescriptorMatch) return;
  if (
    request.use.power.descriptors.length === 0 ||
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
  request: PowerNullifyUseRequest,
  attack: PowerAttackUseResult,
  targetResistance: number,
) {
  return {
    first: {
      label: "Nulificar",
      kind: "pericia" as const,
      modifiers: [
        { label: "Graduação de Nulificar", value: attack.effect.rank },
        ...(request.counterModifiers ?? []),
      ],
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

function getValidatedNullifyEffect(request: PowerNullifyUseRequest) {
  const effect = getPowerEffectProfile(
    request.use.power,
    request.use.rule.effectId,
  );
  if (
    effect.action !== "padrao" ||
    request.use.rule.actionType !== "standard"
  ) {
    throw new Error("power nullify requires standard action");
  }
  if (effect.range !== "distancia") {
    throw new Error("power nullify requires distance range");
  }
  return effect;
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
    return {
      request,
      attack,
      targetResistance: targetResistance.value,
      targetResistanceKind: targetResistance.kind,
      counter: null,
      outcome: "miss",
    };
  }

  const counter = resolveOpposedCheck(
    createCounterRequest(request, attack, targetResistance.value),
    rollD20,
  );
  return {
    request,
    attack,
    targetResistance: targetResistance.value,
    targetResistanceKind: targetResistance.kind,
    counter,
    outcome: counter.winner === "first" ? "nullified" : "not-nullified",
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

  const attack = executePowerAttack(encounter, request.use, rollD20, session);
  if (attack.execution.resolution.outcome === "miss") {
    return {
      request,
      attack,
      targets: [],
      outcome: "miss",
    };
  }

  const targets = request.targets.map((target) => {
    const targetResistance = getTargetResistance(target, resistance);
    const counter = resolveOpposedCheck(
      createCounterRequest(
        {
          use: request.use,
          targetEffect: target,
          counterModifiers: request.counterModifiers,
          targetModifiers: request.targetModifiers,
        },
        attack,
        targetResistance.value,
      ),
      rollD20,
    );

    return {
      target,
      targetResistance: targetResistance.value,
      targetResistanceKind: targetResistance.kind,
      counter,
      outcome: counter.winner === "first" ? "nullified" : "not-nullified",
    } satisfies PowerNullifySimultaneousTargetResult;
  });

  return {
    request,
    attack,
    targets,
    outcome: "resolved",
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

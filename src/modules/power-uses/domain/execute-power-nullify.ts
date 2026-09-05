import type {
  CheckModifier,
  D20Roller,
  OpposedCheckResolution,
} from "../../check-resolution";
import { resolveOpposedCheck } from "../../check-resolution";
import type { EncounterState } from "../../encounter-state";
import type { SessionState } from "../../session-state";
import { getPowerEffectProfile, matchesPowerDescriptors } from "../../powers";
import {
  executePowerAttack,
  type PowerAttackUseResult,
  type PowerAttackUseRequest,
} from "./execute-power-attack";

export type PowerNullifyTargetRole = "user" | "subject";

export interface PowerNullifyTarget {
  effectId: string;
  effectRank: number;
  descriptors: readonly string[];
  innate: boolean;
  targetRole: PowerNullifyTargetRole;
  targetWill?: number;
}

export interface PowerNullifyUseRequest {
  use: PowerAttackUseRequest;
  targetEffect: PowerNullifyTarget;
  counterModifiers?: readonly CheckModifier[];
  targetModifiers?: readonly CheckModifier[];
}

export type PowerNullifyOutcome = "miss" | "not-nullified" | "nullified";

export interface PowerNullifyUseResult {
  request: PowerNullifyUseRequest;
  attack: PowerAttackUseResult;
  targetResistance: number;
  counter: OpposedCheckResolution | null;
  outcome: PowerNullifyOutcome;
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
  if (request.targetEffect.targetRole === "user") {
    if (
      !Object.prototype.hasOwnProperty.call(request.targetEffect, "targetWill")
    ) {
      throw new Error("power nullify user target Will must be finite");
    }
    if (!Number.isFinite(request.targetEffect.targetWill)) {
      throw new Error("power nullify user target Will must be finite");
    }
  } else if (
    request.targetEffect.targetWill !== undefined &&
    !Number.isFinite(request.targetEffect.targetWill)
  ) {
    throw new Error("power nullify subject target Will must be finite");
  }
  validateModifiers(
    request.counterModifiers,
    "power nullify counter modifiers",
  );
  validateModifiers(request.targetModifiers, "power nullify target modifiers");
}

function getTargetResistance(target: PowerNullifyTarget): number {
  if (target.targetRole === "subject") return target.effectRank;
  return Math.max(target.effectRank, target.targetWill as number);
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

export function executePowerNullify(
  encounter: EncounterState,
  request: PowerNullifyUseRequest,
  rollD20?: D20Roller,
  session?: SessionState,
): PowerNullifyUseResult {
  validateRequest(request);
  const effect = getPowerEffectProfile(
    request.use.power,
    request.use.rule.effectId,
  );
  if (effect.action !== "padrao") {
    throw new Error("power nullify requires standard action");
  }
  if (effect.range !== "distancia") {
    throw new Error("power nullify requires distance range");
  }
  if (request.targetEffect.innate) {
    throw new Error("power nullify cannot target innate effect");
  }
  if (
    request.use.power.descriptors.length === 0 ||
    request.targetEffect.descriptors.length === 0 ||
    !matchesPowerDescriptors(
      request.use.power.descriptors,
      request.targetEffect.descriptors,
    )
  ) {
    throw new Error("power nullify descriptors do not match target effect");
  }
  const targetResistance = getTargetResistance(request.targetEffect);
  const attack = executePowerAttack(encounter, request.use, rollD20, session);

  if (attack.execution.resolution.outcome === "miss") {
    return {
      request,
      attack,
      targetResistance,
      counter: null,
      outcome: "miss",
    };
  }

  const counter = resolveOpposedCheck(
    createCounterRequest(request, attack, targetResistance),
    rollD20,
  );
  return {
    request,
    attack,
    targetResistance,
    counter,
    outcome: counter.winner === "first" ? "nullified" : "not-nullified",
  };
}

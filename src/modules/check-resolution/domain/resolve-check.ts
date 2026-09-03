import type {
  CheckKind,
  CheckRequest,
  ComparativeCheckRequest,
  ComparativeCheckResolution,
  NaturalResult,
  OpposedCheckRequest,
  OpposedCheckResolution,
  RoutineOpposedCheckRequest,
  RoutineOpposedCheckResolution,
  ResolutionResult,
} from "./types";
import type { D20Roller } from "../application/roll-check";

const CHECK_KINDS: readonly CheckKind[] = [
  "pericia",
  "ataque",
  "salvamento",
  "defesa",
];

function validateRequest(request: CheckRequest): void {
  if (!Number.isInteger(request.d20) || request.d20 < 1 || request.d20 > 20) {
    throw new Error("d20 must be an integer from 1 to 20");
  }

  if (!Number.isFinite(request.target.value)) {
    throw new Error("target value must be finite");
  }

  for (const modifier of request.modifiers) {
    if (!Number.isFinite(modifier.value)) {
      throw new Error(`modifier value must be finite: ${modifier.label}`);
    }
  }
}

function formatSigned(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

function increaseDegree(degree: number): number {
  return degree === -1 ? 1 : degree + 1;
}

function getNaturalResult(request: CheckRequest): NaturalResult {
  if (request.d20 === 20) {
    return request.kind === "ataque" ? "attack-threat" : "critical-success";
  }

  if (request.kind === "ataque" && request.d20 === 1) {
    return "attack-failure";
  }

  return "none";
}

function validateOpposedSide(
  side: OpposedCheckRequest["first"],
): void {
  if (typeof side !== "object" || side === null) {
    throw new Error("opposed check side must be an object");
  }
  if (
    ["label", "kind", "modifiers"].some(
      (field) => !Object.prototype.hasOwnProperty.call(side, field),
    )
  ) {
    throw new Error("opposed check side fields must be own properties");
  }
  if (typeof side.label !== "string" || side.label.trim() === "") {
    throw new Error("opposed check side label must not be empty");
  }
  if (!CHECK_KINDS.includes(side.kind)) {
    throw new Error("opposed check side kind is invalid");
  }
  if (!Array.isArray(side.modifiers)) {
    throw new Error("opposed check modifiers must be a list");
  }
  for (const modifier of side.modifiers) {
    if (typeof modifier !== "object" || modifier === null) {
      throw new Error("opposed check modifier must be an object");
    }
    if (
      ["label", "value"].some(
        (field) => !Object.prototype.hasOwnProperty.call(modifier, field),
      )
    ) {
      throw new Error("opposed check modifier fields must be own properties");
    }
    if (typeof modifier.label !== "string" || modifier.label.trim() === "") {
      throw new Error("opposed check modifier label must not be empty");
    }
    if (!Number.isFinite(modifier.value)) {
      throw new Error("opposed check modifier value must be finite");
    }
  }
}

function validateOpposedRequest(request: OpposedCheckRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("opposed check request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "first") ||
    !Object.prototype.hasOwnProperty.call(request, "second")
  ) {
    throw new Error("opposed check request fields must be own properties");
  }
  validateOpposedSide(request.first);
  validateOpposedSide(request.second);
}

function validateD20(d20: number): void {
  if (!Number.isInteger(d20) || d20 < 1 || d20 > 20) {
    throw new Error("d20 must be an integer from 1 to 20");
  }
}

function getModifierTotal(
  modifiers: readonly { value: number }[],
): number {
  return modifiers.reduce((total, modifier) => total + modifier.value, 0);
}

export function resolveCheck(request: CheckRequest): ResolutionResult {
  validateRequest(request);

  const modifierTotal = getModifierTotal(request.modifiers);
  const total = request.d20 + modifierTotal;
  const margin = total - request.target.value;
  const degree =
    margin >= 0
      ? Math.floor(margin / 5) + 1
      : -(Math.floor(Math.abs(margin) / 5) + 1);
  const naturalResult = getNaturalResult(request);
  const resolvedDegree =
    naturalResult === "attack-failure"
      ? -1
      : naturalResult === "attack-threat"
        ? Math.max(1, increaseDegree(degree))
        : naturalResult === "critical-success"
          ? margin < 0 && margin >= -5
            ? 1
            : increaseDegree(degree)
          : degree;
  const outcome =
    naturalResult === "attack-failure" ||
    (naturalResult !== "attack-threat" &&
      naturalResult !== "critical-success" &&
      margin < 0)
      ? "failure"
      : naturalResult === "critical-success"
        ? resolvedDegree > 0
          ? "success"
          : "failure"
        : "success";
  const modifierExplanation = request.modifiers
    .map((modifier) => `${modifier.label} ${modifier.value}`)
    .join(" + ");
  const rollExplanation = modifierExplanation
    ? `d20 ${request.d20} + ${modifierExplanation}`
    : `d20 ${request.d20}`;
  const naturalExplanation =
    naturalResult === "critical-success"
      ? "; natural 20: sucesso crítico"
      : naturalResult === "attack-threat"
        ? "; natural 20: ameaça de crítico"
        : naturalResult === "attack-failure"
          ? "; natural 1: falha automática"
          : "";
  const explanation = `${rollExplanation} = total ${total}; ${request.target.label} ${request.target.value}; margem ${formatSigned(margin)}; grau ${formatSigned(resolvedDegree)}; ${outcome === "success" ? "sucesso" : "falha"}${naturalExplanation}`;

  return {
    request,
    modifierTotal,
    total,
    margin,
    degree: resolvedDegree,
    outcome,
    naturalResult,
    explanation,
  };
}

export function resolveOpposedCheck(
  request: OpposedCheckRequest,
  rollD20: D20Roller = () => Math.floor(Math.random() * 20) + 1,
): OpposedCheckResolution {
  validateOpposedRequest(request);
  if (typeof rollD20 !== "function") {
    throw new Error("roller must be a function");
  }

  const firstD20 = rollD20();
  validateD20(firstD20);
  const secondD20 = rollD20();
  validateD20(secondD20);
  const firstTotal = firstD20 + getModifierTotal(request.first.modifiers);
  const secondTotal = secondD20 + getModifierTotal(request.second.modifiers);
  const first = resolveCheck({
    kind: request.first.kind,
    d20: firstD20,
    modifiers: request.first.modifiers,
    target: { label: request.second.label, value: secondTotal, kind: "cd" },
  });
  const second = resolveCheck({
    kind: request.second.kind,
    d20: secondD20,
    modifiers: request.second.modifiers,
    target: { label: request.first.label, value: firstTotal, kind: "cd" },
  });

  if (firstTotal !== secondTotal) {
    return {
      request,
      first,
      second,
      winner: firstTotal > secondTotal ? "first" : "second",
    };
  }

  const firstBonus = getModifierTotal(request.first.modifiers);
  const secondBonus = getModifierTotal(request.second.modifiers);
  if (firstBonus !== secondBonus) {
    return {
      request,
      first,
      second,
      winner: firstBonus > secondBonus ? "first" : "second",
    };
  }

  const tieBreakD20 = rollD20();
  validateD20(tieBreakD20);

  return {
    request,
    first,
    second,
    winner: tieBreakD20 <= 10 ? "first" : "second",
    tieBreak: {
      d20: tieBreakD20,
      winner: tieBreakD20 <= 10 ? "first" : "second",
    },
  };
}

function validateRoutineOpposedRequest(
  request: RoutineOpposedCheckRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("routine opposed check request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "active") ||
    !Object.prototype.hasOwnProperty.call(request, "routine")
  ) {
    throw new Error("routine opposed check request fields must be own properties");
  }
  validateOpposedSide(request.active);
  validateOpposedSide(request.routine);
}

export function resolveRoutineOpposedCheck(
  request: RoutineOpposedCheckRequest,
  rollD20: D20Roller = () => Math.floor(Math.random() * 20) + 1,
): RoutineOpposedCheckResolution {
  validateRoutineOpposedRequest(request);
  if (typeof rollD20 !== "function") {
    throw new Error("roller must be a function");
  }

  const routineModifierTotal = getModifierTotal(request.routine.modifiers);
  const routineTotal = 10 + routineModifierTotal;
  const activeD20 = rollD20();
  validateD20(activeD20);
  const active = resolveCheck({
    kind: request.active.kind,
    d20: activeD20,
    modifiers: request.active.modifiers,
    target: {
      label: request.routine.label,
      value: routineTotal,
      kind: "cd",
    },
  });

  return {
    request,
    active,
    routine: {
      label: request.routine.label,
      modifierTotal: routineModifierTotal,
      total: routineTotal,
      mode: "routine",
    },
    winner: active.outcome === "success" ? "active" : "routine",
  };
}

function validateComparativeSide(
  side: ComparativeCheckRequest["first"],
): void {
  if (typeof side !== "object" || side === null) {
    throw new Error("comparative check side must be an object");
  }
  if (
    ["label", "rank"].some(
      (field) => !Object.prototype.hasOwnProperty.call(side, field),
    )
  ) {
    throw new Error("comparative check side fields must be own properties");
  }
  if (typeof side.label !== "string" || side.label.trim() === "") {
    throw new Error("comparative check side label must not be empty");
  }
  if (!Number.isInteger(side.rank) || side.rank < 0) {
    throw new Error("comparative check rank must be a non-negative integer");
  }
}

function validateComparativeRequest(request: ComparativeCheckRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("comparative check request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "first") ||
    !Object.prototype.hasOwnProperty.call(request, "second")
  ) {
    throw new Error("comparative check request fields must be own properties");
  }
  validateComparativeSide(request.first);
  validateComparativeSide(request.second);
}

export function resolveComparativeCheck(
  request: ComparativeCheckRequest,
  rollD20: D20Roller = () => Math.floor(Math.random() * 20) + 1,
): ComparativeCheckResolution {
  validateComparativeRequest(request);
  if (typeof rollD20 !== "function") {
    throw new Error("roller must be a function");
  }

  if (request.first.rank !== request.second.rank) {
    return {
      request,
      winner: request.first.rank > request.second.rank ? "first" : "second",
    };
  }

  const firstD20 = rollD20();
  validateD20(firstD20);
  const secondD20 = rollD20();
  validateD20(secondD20);
  const winner =
    firstD20 === secondD20
      ? "tie"
      : firstD20 > secondD20
        ? "first"
        : "second";

  return {
    request,
    winner,
    tieBreak: { firstD20, secondD20, winner },
  };
}

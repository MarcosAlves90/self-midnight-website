import type {
  CheckContext,
  CheckKind,
  CheckRequest,
  CheckTarget,
  ComparativeCheckRequest,
  ComparativeCheckResolution,
  NaturalResult,
  OpposedCheckRequest,
  OpposedCheckResolution,
  RoutineOpposedCheckRequest,
  RoutineOpposedCheckResolution,
  ResolutionResult,
  TeamworkCheckRequest,
  TeamworkCheckResolution,
  TeamworkHelperRequest,
} from "./types";
import { isCheckTrait } from "./types";
import type { D20Roller } from "../application/roll-check";
import { checkedAdd, checkedSubtract } from "@/lib/checked-arithmetic";

const CHECK_KINDS: readonly CheckKind[] = [
  "pericia",
  "ataque",
  "salvamento",
  "defesa",
];

function validateRequest(request: CheckRequest): void {
  if (request.checkTrait !== undefined && !isCheckTrait(request.checkTrait)) {
    throw new Error("check trait is invalid");
  }
  if (!Number.isInteger(request.d20) || request.d20 < 1 || request.d20 > 20) {
    throw new Error("d20 must be an integer from 1 to 20");
  }

  if (request.rollSource !== undefined && (
    request.rollSource !== "ultimate-effort" || request.d20 !== 20
  )) throw new Error("ultimate effort requires an effective 20");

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
  return degree === -1 ? 1 : checkedAdd(degree, 1);
}

function getNaturalResult(request: CheckRequest): NaturalResult {
  if (request.rollSource === "ultimate-effort") return "none";
  if (request.d20 === 20) {
    return request.kind === "ataque" ? "attack-threat" : "critical-success";
  }

  if (request.kind === "ataque" && request.d20 === 1) {
    return "attack-failure";
  }

  return "none";
}

function validateOpposedSide(side: OpposedCheckRequest["first"]): void {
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
  if (side.checkTrait !== undefined && !isCheckTrait(side.checkTrait)) {
    throw new Error("opposed check trait is invalid");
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

function validateTarget(target: CheckTarget): void {
  if (typeof target !== "object" || target === null) {
    throw new Error("target must be an object");
  }
  if (
    ["label", "value", "kind"].some(
      (field) => !Object.prototype.hasOwnProperty.call(target, field),
    )
  ) {
    throw new Error("target fields must be own properties");
  }
  if (typeof target.label !== "string" || target.label.trim() === "") {
    throw new Error("target label must not be empty");
  }
  if (!Number.isFinite(target.value)) {
    throw new Error("target value must be finite");
  }
  if (target.kind !== "cd" && target.kind !== "defesa") {
    throw new Error("target kind is invalid");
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

function getModifierTotal(modifiers: readonly { value: number }[]): number {
  return modifiers.reduce(
    (total, modifier) => checkedAdd(total, modifier.value),
    0,
  );
}

export function resolveCheck(request: CheckRequest): ResolutionResult {
  validateRequest(request);

  const modifierTotal = getModifierTotal(request.modifiers);
  const total = checkedAdd(request.d20, modifierTotal);
  const margin = checkedSubtract(total, request.target.value);
  const degree =
    margin >= 0
      ? Math.floor(margin / 5) + 1
      // Handbook p. 14: DC - 5 is still one degree, DC - 10 is two.
      : -Math.max(1, Math.ceil(Math.abs(margin) / 5));
  const naturalResult = getNaturalResult(request);
  const resolvedDegree =
    naturalResult === "attack-failure"
      ? -1
      : naturalResult === "attack-threat"
        ? Math.max(1, increaseDegree(degree))
        : naturalResult === "critical-success"
          ? increaseDegree(degree)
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
  const face = request.rollSource === "ultimate-effort" ? "20 efetivo (Esforço Supremo)" : `d20 ${request.d20}`;
  const rollExplanation = modifierExplanation ? `${face} + ${modifierExplanation}` : face;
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

/** Only apply after the authorized use and focus have been validated. */
export function resolveUltimateEffortCheck(
  request: CheckContext,
): ResolutionResult {
  return resolveCheck({ ...request, d20: 20, rollSource: "ultimate-effort" });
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
  const firstTotal = checkedAdd(
    firstD20,
    getModifierTotal(request.first.modifiers),
  );
  const secondTotal = checkedAdd(
    secondD20,
    getModifierTotal(request.second.modifiers),
  );
  const first = resolveCheck({
    kind: request.first.kind,
    ...(request.first.checkTrait === undefined
      ? {}
      : { checkTrait: request.first.checkTrait }),
    d20: firstD20,
    modifiers: request.first.modifiers,
    target: { label: request.second.label, value: secondTotal, kind: "cd" },
  });
  const second = resolveCheck({
    kind: request.second.kind,
    ...(request.second.checkTrait === undefined
      ? {}
      : { checkTrait: request.second.checkTrait }),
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
    throw new Error(
      "routine opposed check request fields must be own properties",
    );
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

  const routine = resolveRoutineOpposedSide(request.routine);
  const activeD20 = rollD20();
  validateD20(activeD20);
  const active = resolveCheck({
    kind: request.active.kind,
    ...(request.active.checkTrait === undefined
      ? {}
      : { checkTrait: request.active.checkTrait }),
    d20: activeD20,
    modifiers: request.active.modifiers,
    target: {
      label: routine.label,
      value: routine.total,
      kind: "cd",
    },
  });

  return {
    request,
    active,
    routine,
    winner: active.outcome === "success" ? "active" : "routine",
  };
}

export function resolveRoutineOpposedSide(
  side: RoutineOpposedCheckRequest["routine"],
): RoutineOpposedCheckResolution["routine"] {
  validateOpposedSide(side);
  const modifierTotal = getModifierTotal(side.modifiers);

  return {
    label: side.label,
    modifierTotal,
    total: checkedAdd(10, modifierTotal),
    mode: "routine",
  };
}

function validateComparativeSide(side: ComparativeCheckRequest["first"]): void {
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
  if (!Number.isSafeInteger(side.rank)) {
    throw new Error("comparative check rank must be a safe integer");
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

  // Deluxe Hero's Handbook, p. 14 (PDF p. 15): one die, with half its faces per side.
  const d20 = rollD20();
  validateD20(d20);
  const winner = d20 <= 10 ? "first" : "second";

  return { request, winner, tieBreak: { d20, winner } };
}

function validateTeamworkHelper(helper: TeamworkHelperRequest): void {
  if (typeof helper !== "object" || helper === null) {
    throw new Error("teamwork helper must be an object");
  }
  if (
    ["label", "kind", "modifiers"].some(
      (field) => !Object.prototype.hasOwnProperty.call(helper, field),
    )
  ) {
    throw new Error("teamwork helper fields must be own properties");
  }
  if (typeof helper.label !== "string" || helper.label.trim() === "") {
    throw new Error("teamwork helper label must not be empty");
  }
  validateOpposedSide({
    label: helper.label,
    kind: helper.kind,
    ...(helper.checkTrait === undefined
      ? {}
      : { checkTrait: helper.checkTrait }),
    modifiers: helper.modifiers,
  });
}

function validateTeamworkLeader(leader: TeamworkCheckRequest["leader"]): void {
  if (typeof leader !== "object" || leader === null) {
    throw new Error("teamwork leader must be an object");
  }
  if (
    ["kind", "modifiers", "target"].some(
      (field) => !Object.prototype.hasOwnProperty.call(leader, field),
    )
  ) {
    throw new Error("teamwork leader fields must be own properties");
  }
  validateOpposedSide({
    label: "teamwork leader",
    kind: leader.kind,
    ...(leader.checkTrait === undefined
      ? {}
      : { checkTrait: leader.checkTrait }),
    modifiers: leader.modifiers,
  });
  validateTarget(leader.target);
}

function validateTeamworkRequest(request: TeamworkCheckRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("teamwork check request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "leader") ||
    !Object.prototype.hasOwnProperty.call(request, "helpers")
  ) {
    throw new Error("teamwork check request fields must be own properties");
  }
  validateTeamworkLeader(request.leader);
  if (!Array.isArray(request.helpers)) {
    throw new Error("teamwork helpers must be a list");
  }
  for (const helper of request.helpers) {
    validateTeamworkHelper(helper);
  }
}

function getTeamworkBonusForDegrees(totalDegrees: number): number {
  if (totalDegrees >= 3) return 5;
  if (totalDegrees >= 1) return 2;
  if (totalDegrees <= -2) return -2;
  return 0;
}

export function resolveTeamworkCheck(
  request: TeamworkCheckRequest,
  rollD20: D20Roller = () => Math.floor(Math.random() * 20) + 1,
): TeamworkCheckResolution {
  validateTeamworkRequest(request);
  if (typeof rollD20 !== "function") {
    throw new Error("roller must be a function");
  }

  const leaderD20 = rollD20();
  validateD20(leaderD20);
  const leader = resolveCheck({ ...request.leader, d20: leaderD20 });
  const helpers = request.helpers.map((helper) => {
    const helperD20 = rollD20();
    validateD20(helperD20);
    const check = resolveCheck({
      kind: helper.kind,
      ...(helper.checkTrait === undefined
        ? {}
        : { checkTrait: helper.checkTrait }),
      d20: helperD20,
      modifiers: helper.modifiers,
      target: { label: "CD de auxílio", value: 10, kind: "cd" },
    });

    return {
      request: helper,
      check,
      bonus: getTeamworkBonusForDegrees(check.degree),
    };
  });
  const totalHelperDegrees = helpers.reduce(
    (total, helper) => checkedAdd(total, helper.check.degree),
    0,
  );
  const totalHelperBonus = getTeamworkBonusForDegrees(totalHelperDegrees);
  const effectiveLeader =
    totalHelperBonus === 0
      ? leader
      : resolveCheck({
          ...leader.request,
          modifiers: [
            ...leader.request.modifiers,
            { label: "Auxílio de equipe", value: totalHelperBonus },
          ],
        });

  return {
    request,
    leader,
    effectiveLeader,
    helpers,
    totalHelperBonus,
  };
}

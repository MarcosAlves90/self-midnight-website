import type {
  CheckRequest,
  NaturalResult,
  ResolutionResult,
} from "./types";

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

export function resolveCheck(request: CheckRequest): ResolutionResult {
  validateRequest(request);

  const modifierTotal = request.modifiers.reduce(
    (total, modifier) => total + modifier.value,
    0,
  );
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

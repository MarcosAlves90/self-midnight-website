import type { CheckRequest, ResolutionResult } from "./types";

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

export function resolveCheck(request: CheckRequest): ResolutionResult {
  validateRequest(request);

  const modifierTotal = request.modifiers.reduce(
    (total, modifier) => total + modifier.value,
    0,
  );
  const total = request.d20 + modifierTotal;
  const margin = total - request.target.value;
  const outcome = margin >= 0 ? "success" : "failure";
  const degree =
    margin >= 0
      ? Math.floor(margin / 5) + 1
      : -(Math.floor(Math.abs(margin) / 5) + 1);
  const modifierExplanation = request.modifiers
    .map((modifier) => `${modifier.label} ${modifier.value}`)
    .join(" + ");
  const rollExplanation = modifierExplanation
    ? `d20 ${request.d20} + ${modifierExplanation}`
    : `d20 ${request.d20}`;
  const explanation = `${rollExplanation} = total ${total}; ${request.target.label} ${request.target.value}; margem ${formatSigned(margin)}; grau ${formatSigned(degree)}; ${outcome === "success" ? "sucesso" : "falha"}`;

  return {
    request,
    modifierTotal,
    total,
    margin,
    degree,
    outcome,
    explanation,
  };
}

import type { Effect, Power } from "../../powers";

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
  if (fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))) {
    throw new Error(message);
  }
}

export function getPowerEffect(power: Power, effectId: string): Effect {
  if (typeof power !== "object" || power === null) {
    throw new Error("power must be an object");
  }
  assertOwnProperties(power, ["id", "effects"], "power fields must be own properties");
  assertNonEmpty(power.id, "power id must not be empty");
  if (!Array.isArray(power.effects)) {
    throw new Error("power effects must be a list");
  }
  assertNonEmpty(effectId, "power effect id must not be empty");

  const effectIds = new Set<string>();
  for (const effect of power.effects) {
    if (typeof effect !== "object" || effect === null) {
      throw new Error("power effect must be an object");
    }
    assertOwnProperties(effect, ["id"], "power effect fields must be own properties");
    assertNonEmpty(effect.id, "power effect id must not be empty");
    if (effectIds.has(effect.id)) {
      throw new Error("power effect id must be unique");
    }
    effectIds.add(effect.id);
  }

  const effect = power.effects.find((candidate) => candidate.id === effectId);
  if (effect === undefined) {
    throw new Error("power effect was not found");
  }
  return effect;
}

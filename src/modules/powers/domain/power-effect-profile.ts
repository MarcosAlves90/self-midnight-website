import type {
  ActionType,
  DurationType,
  Effect,
  EffectOptions,
  ModifierInstance,
  Power,
  ReactionTriggerDefinition,
  RangeType,
} from "./types";

export interface PowerEffectProfile {
  effectId: string;
  effect: Effect;
  rank: number;
  action: ActionType;
  range: RangeType;
  duration: DurationType;
  reactionTrigger?: ReactionTriggerDefinition;
}

export function getEffectivePowerEffectAction(
  effectId: string,
  action: ActionType,
  modifiers: readonly ModifierInstance[],
): ActionType {
  if (action !== "padrao" && action !== "livre") return action;

  const hasReaction = modifiers.some((instance) => {
    if (instance.modifierId !== "reacao") return false;
    const targets = instance.appliesTo ?? instance.modifier.appliesTo;
    return targets === undefined || targets.includes(effectId);
  });

  return hasReaction ? "reacao" : action;
}

const ACTION_TYPES: readonly ActionType[] = [
  "padrao",
  "movimento",
  "livre",
  "reacao",
  "nenhuma",
];

const RANGE_TYPES: readonly RangeType[] = [
  "pessoal",
  "perto",
  "distancia",
  "percepcao",
  "graduacao",
];

const DURATION_TYPES: readonly DurationType[] = [
  "instantaneo",
  "concentracao",
  "sustentado",
  "continuo",
  "permanente",
];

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

function assertNonNegativeInteger(
  value: unknown,
  message: string,
): asserts value is number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error(message);
  }
}

function getEffectOptions(
  power: Power,
  effectId: string,
): Record<string, unknown> {
  if (power.effectOptions === undefined) {
    return {};
  }
  if (
    typeof power.effectOptions !== "object" ||
    power.effectOptions === null ||
    Array.isArray(power.effectOptions)
  ) {
    throw new Error("power effect options must be an object");
  }

  const options = power.effectOptions[effectId] as EffectOptions | undefined;
  if (options === undefined) {
    return {};
  }
  if (
    typeof options !== "object" ||
    options === null ||
    Array.isArray(options)
  ) {
    throw new Error("power effect options for effect must be an object");
  }
  return options;
}

function readOption<T>(
  options: Record<string, unknown>,
  key: string,
  fallback: T,
  isValid: (value: unknown) => value is T,
  message: string,
): T {
  if (
    !Object.prototype.hasOwnProperty.call(options, key) ||
    options[key] === undefined
  ) {
    return fallback;
  }
  if (!isValid(options[key])) {
    throw new Error(message);
  }
  return options[key];
}

function isActionType(value: unknown): value is ActionType {
  return ACTION_TYPES.includes(value as ActionType);
}

function isRangeType(value: unknown): value is RangeType {
  return RANGE_TYPES.includes(value as RangeType);
}

function isDurationType(value: unknown): value is DurationType {
  return DURATION_TYPES.includes(value as DurationType);
}

function readReactionTrigger(
  options: Record<string, unknown>,
): ReactionTriggerDefinition | undefined {
  if (
    !Object.prototype.hasOwnProperty.call(options, "reactionTrigger") ||
    options.reactionTrigger === undefined
  ) {
    return undefined;
  }

  const value = options.reactionTrigger;
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("power effect reaction trigger must be an object");
  }

  const candidate = value as Record<string, unknown>;
  if (typeof candidate.kind !== "string" || candidate.kind.trim() === "") {
    throw new Error(
      "power effect reaction trigger kind must be a non-empty string",
    );
  }
  if (
    typeof candidate.description !== "string" ||
    candidate.description.trim() === ""
  ) {
    throw new Error(
      "power effect reaction trigger description must be a non-empty string",
    );
  }

  return {
    kind: candidate.kind,
    description: candidate.description,
  };
}

export function getPowerEffect(power: Power, effectId: string): Effect {
  if (typeof power !== "object" || power === null) {
    throw new Error("power must be an object");
  }
  assertOwnProperties(
    power,
    ["id", "effects"],
    "power fields must be own properties",
  );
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
    assertOwnProperties(
      effect,
      ["id"],
      "power effect fields must be own properties",
    );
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

export function getPowerEffectProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const effect = getPowerEffect(power, effectId);
  assertNonNegativeInteger(
    power.rank,
    "power rank must be a non-negative integer",
  );
  const options = getEffectOptions(power, effect.id);
  const reactionTrigger = readReactionTrigger(options);

  return {
    effectId: effect.id,
    effect,
    rank: readOption(
      options,
      "rank",
      power.rank,
      (value): value is number =>
        typeof value === "number" && Number.isInteger(value) && value >= 0,
      "power effect rank must be a non-negative integer",
    ),
    action: getEffectivePowerEffectAction(
      effect.id,
      readOption(
        options,
        "action",
        effect.action,
        isActionType,
        "power effect action is invalid",
      ),
      power.modifiers,
    ),
    range: readOption(
      options,
      "range",
      effect.range,
      isRangeType,
      "power effect range is invalid",
    ),
    duration: readOption(
      options,
      "duration",
      effect.duration,
      isDurationType,
      "power effect duration is invalid",
    ),
    ...(reactionTrigger === undefined ? {} : { reactionTrigger }),
  };
}

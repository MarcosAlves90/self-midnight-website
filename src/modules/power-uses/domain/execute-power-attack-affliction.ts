import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  applyAfflictionStage,
  type AfflictionStage,
  type AfflictionStageResult,
} from "../../combat-consequences";
import {
  createCharacterSavingThrowModifier,
  resolveSavingThrow,
  type CharacterSavingThrowModifierRequest,
  type SavingThrowResolution,
} from "../../combat-resolution";
import type { EncounterState } from "../../encounter-state";
import {
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import {
  executePowerAttack,
  type PowerAttackUseRequest,
  type PowerAttackUseResult,
} from "./execute-power-attack";
import {
  createAfflictionStages,
  type AfflictionResistance,
} from "./execute-power-saving-affliction";
import { getPowerSavingThrowDifficulty } from "./power-saving-difficulty";
import { hasPowerModifier } from "./power-object-target";

export interface PowerAttackWithAfflictionRequest {
  use: PowerAttackUseRequest;
  resistanceModifiers: readonly CheckModifier[];
  conditionInstanceIdPrefix: string;
  targetCharacter?: CharacterSavingThrowModifierRequest["character"];
}

export interface PowerAttackWithAfflictionResult {
  request: PowerAttackWithAfflictionRequest;
  attack: PowerAttackUseResult;
  resistance: SavingThrowResolution | null;
  stages: readonly AfflictionStage[];
  application: AfflictionStageResult | null;
  encounter: EncounterState;
  session: SessionState;
  events: readonly SessionEvent[];
}

export interface PowerAfflictionAttackContext {
  powerId: string;
  effectId: string;
  effect: PowerAttackUseResult["effect"];
  request: PowerAttackUseRequest;
}

export interface PowerAfflictionAfterHitRequest {
  attack: PowerAfflictionAttackContext;
  request: PowerAttackWithAfflictionRequest;
  save: AfflictionResistance;
  stages: readonly AfflictionStage[];
  session: SessionState;
  rollD20?: D20Roller;
}

export interface PowerAfflictionResolution {
  resistance: SavingThrowResolution;
  application: AfflictionStageResult;
  session: SessionState;
  events: readonly SessionEvent[];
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

function validateRequest(request: PowerAttackWithAfflictionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power attack affliction request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "resistanceModifiers", "conditionInstanceIdPrefix"],
    "power attack affliction request fields must be own properties",
  );
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("affliction resistance modifiers must be a list");
  }
  assertNonEmpty(
    request.conditionInstanceIdPrefix,
    "condition instance id prefix must not be empty",
  );
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetCharacter") &&
    "targetCharacter" in request
  ) {
    throw new Error(
      "power attack affliction request fields must be own properties",
    );
  }
  if (
    request.targetCharacter !== undefined &&
    (typeof request.targetCharacter !== "object" ||
      request.targetCharacter === null)
  ) {
    throw new Error("affliction target character must be an object");
  }
}

function createResistanceModifiers(
  session: SessionState,
  request: PowerAttackWithAfflictionRequest,
  save: AfflictionResistance,
): {
  modifiers: readonly CheckModifier[];
  state: SessionState;
  events: readonly SessionEvent[];
} {
  const temporary = consumeTemporaryModifiersForCheck(
    session,
    request.use.targetId,
    "salvamento",
    request.use.power.descriptors,
  );
  const characterModifiers =
    request.targetCharacter === undefined
      ? []
      : [
          createCharacterSavingThrowModifier({
            character: request.targetCharacter,
            save,
            session,
            participantId: request.use.targetId,
          }),
        ];

  return {
    modifiers: [
      ...characterModifiers,
      ...request.resistanceModifiers,
      ...temporary.modifiers,
    ],
    state: temporary.state,
    events: temporary.events,
  };
}

export function resolvePowerAfflictionAfterHit(
  input: PowerAfflictionAfterHitRequest,
): PowerAfflictionResolution {
  const { attack, request } = input;
  const resistanceModifiers = createResistanceModifiers(
    input.session,
    request,
    input.save,
  );
  const resistance = resolveSavingThrow(
    {
      attackerId: request.use.actorId,
      targetId: request.use.targetId,
      effectId: request.use.rule.effectId,
      save: input.save,
      modifiers: resistanceModifiers.modifiers,
      difficulty: getPowerSavingThrowDifficulty(attack.effect.rank),
    },
    input.rollD20,
  );
  const application = applyAfflictionStage(
    resistanceModifiers.state,
    resistance,
    input.stages,
    {
      cumulative: hasPowerModifier(
        request.use.power,
        request.use.rule.effectId,
        "cumulativo",
      ),
    },
  );

  return {
    resistance,
    application,
    session: application.state,
    events: [...resistanceModifiers.events, ...application.events],
  };
}

export function executePowerAttackWithAffliction(
  encounter: EncounterState,
  session: SessionState,
  request: PowerAttackWithAfflictionRequest,
  rollD20?: D20Roller,
): PowerAttackWithAfflictionResult {
  validateRequest(request);
  const { save, stages } = createAfflictionStages(
    request.use.power,
    request.use.rule.effectId,
    request.use.targetId,
    request.conditionInstanceIdPrefix,
  );
  const attack = executePowerAttack(encounter, request.use, rollD20, session);

  if (attack.execution.resolution.outcome === "miss") {
    return {
      request,
      attack,
      resistance: null,
      stages,
      application: null,
      encounter: attack.execution.encounter,
      session,
      events: [],
    };
  }

  const resolution = resolvePowerAfflictionAfterHit({
    attack,
    request,
    save,
    stages,
    session,
    rollD20,
  });

  return {
    request,
    attack,
    resistance: resolution.resistance,
    stages,
    application: resolution.application,
    encounter: attack.execution.encounter,
    session: resolution.session,
    events: resolution.events,
  };
}

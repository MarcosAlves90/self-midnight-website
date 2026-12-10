import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { isEncounterMinion } from "../../encounter-state/domain/takedown";
import type { CharacterDocument } from "@/lib/types/character";
import { getConstructAbilitySemantics } from "@/modules/constructs/domain/construct-ability-semantics";
import { getCharacterSavingThrowAbsentAbilities } from "../../combat-resolution/domain/create-character-saving-throw-modifier";
import { countAttackConcentrationApplications } from "./attack-concentration-profile";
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
import type { EncounterEvent, EncounterState } from "../../encounter-state";
import { getCurrentTurnKey, getNextTurnKey } from "./execute-power-attack";
import {
  createAfflictionStages,
  getAfflictionConditions,
  type AfflictionResistance,
} from "./execute-power-saving-affliction";
import { consumeEncounterAction } from "../../combat-actions/domain/consume-encounter-action";
import {
  createPowerSavingThrowRequest,
  getPowerSavingThrowEffect,
} from "./execute-power-saving-throw";
import { hasPowerModifier } from "./power-object-target";
import type { Power } from "../../powers";
import {
  consumeTemporaryModifiersForCheck,
  wakeAfterEffectResistance,
  type SessionEvent,
  type SessionState,
} from "../../session-state";

export const CONCENTRATION_AFFLICTION_MODIFIER_ID =
  "concentracao-aflicao" as const;

export interface PowerConcentrationAfflictionSeed {
  actorId: string;
  targetId: string;
  power: Power;
  effectId: string;
  effectRank: number;
  conditionInstanceIdPrefix: string;
  resistanceModifiers: readonly CheckModifier[];
  /** One confirmed use may affect several targets but needs only one standard action to maintain. */
  maintenanceGroupId?: string;
}

export interface PowerConcentrationAffliction extends PowerConcentrationAfflictionSeed {
  encounterId: string;
  lastMaintainedTurnKey: string;
  nextMaintenanceTurnKey: string;
}

export type PowerConcentrationAfflictionStatus = "ended" | "maintained";

export interface PowerConcentrationAfflictionMaintenanceResult {
  request: PowerConcentrationAffliction;
  resistance: SavingThrowResolution;
  stage: AfflictionStage | null;
  application: AfflictionStageResult | null;
  concentration: PowerConcentrationAffliction | null;
  status: PowerConcentrationAfflictionStatus;
  encounter: EncounterState;
  session: SessionState;
  action: EncounterEvent;
  events: readonly SessionEvent[];
}

function assertNonEmpty(
  value: unknown,
  message: string,
): asserts value is string {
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

function validateModifiers(
  modifiers: readonly CheckModifier[],
  label: string,
): void {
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

function validateSeed(seed: PowerConcentrationAfflictionSeed): void {
  if (typeof seed !== "object" || seed === null) {
    throw new Error("affliction concentration seed must be an object");
  }
  assertOwnProperties(
    seed,
    [
      "actorId",
      "targetId",
      "power",
      "effectId",
      "effectRank",
      "conditionInstanceIdPrefix",
      "resistanceModifiers",
    ],
    "affliction concentration seed fields must be own properties",
  );
  assertNonEmpty(
    seed.actorId,
    "affliction concentration actor id must not be empty",
  );
  assertNonEmpty(
    seed.targetId,
    "affliction concentration target id must not be empty",
  );
  assertNonEmpty(
    seed.effectId,
    "affliction concentration effect id must not be empty",
  );
  assertNonEmpty(
    seed.conditionInstanceIdPrefix,
    "affliction concentration condition instance id prefix must not be empty",
  );
  if (typeof seed.power !== "object" || seed.power === null) {
    throw new Error("affliction concentration power must be an object");
  }
  if (!Number.isInteger(seed.effectRank) || seed.effectRank < 0) {
    throw new Error(
      "affliction concentration effect rank must be a non-negative integer",
    );
  }
  if ("maintenanceGroupId" in seed) {
    assertOwnProperties(seed, ["maintenanceGroupId"], "affliction group id must be an own property");
    assertNonEmpty(seed.maintenanceGroupId, "affliction group id must not be empty");
  }
  validateModifiers(
    seed.resistanceModifiers,
    "affliction concentration resistance modifiers",
  );
}

function validateConcentrationToken(
  concentration: PowerConcentrationAffliction,
): void {
  if (typeof concentration !== "object" || concentration === null) {
    throw new Error("affliction concentration token must be an object");
  }
  assertOwnProperties(
    concentration,
    [
      "encounterId",
      "actorId",
      "targetId",
      "power",
      "effectId",
      "effectRank",
      "conditionInstanceIdPrefix",
      "resistanceModifiers",
      "lastMaintainedTurnKey",
      "nextMaintenanceTurnKey",
    ],
    "affliction concentration token fields must be own properties",
  );
  assertNonEmpty(
    concentration.encounterId,
    "affliction concentration encounter id must not be empty",
  );
  assertNonEmpty(
    concentration.lastMaintainedTurnKey,
    "affliction concentration last turn key must not be empty",
  );
  assertNonEmpty(
    concentration.nextMaintenanceTurnKey,
    "affliction concentration next turn key must not be empty",
  );
  validateSeed(concentration);
  if (concentration.effectId !== "aflicao") {
    throw new Error("power effect is not an affliction");
  }
  if (
    countAttackConcentrationApplications(concentration.power, concentration.effectId) !== 1
  ) {
    throw new Error("affliction concentration requires concentration modifier");
  }
}

export function validatePowerConcentrationAffliction(
  concentration: PowerConcentrationAffliction,
): void {
  validateConcentrationToken(concentration);
}

function getHighestAfflictionStage(
  session: SessionState,
  targetId: string,
  source: string | undefined,
): number {
  return getAfflictionConditions(session, targetId, source).reduce(
    (highest, condition) => Math.max(highest, condition.stage ?? 1),
    0,
  );
}

function createMaintenanceRequest(
  concentration: PowerConcentrationAffliction,
  save: AfflictionResistance,
  targetCharacter: CharacterSavingThrowModifierRequest["character"] | undefined,
): import("./execute-power-saving-throw-with-session").PowerSavingThrowWithSessionRequest {
  return {
    power: concentration.power,
    actorId: concentration.actorId,
    targetId: concentration.targetId,
    rule: {
      effectId: concentration.effectId,
      actionType: "standard",
      save,
    },
    modifiers: concentration.resistanceModifiers,
    difficulty: {
      label: "CD",
      value: concentration.effectRank + 10,
      kind: "cd",
    },
    ...(targetCharacter === undefined
      ? {}
      : { targetCharacter: targetCharacter }),
  };
}

function createMaintainedToken(
  concentration: PowerConcentrationAffliction,
  encounter: EncounterState,
  turnKey: string,
): PowerConcentrationAffliction {
  return {
    ...concentration,
    lastMaintainedTurnKey: turnKey,
    nextMaintenanceTurnKey: getNextTurnKey(encounter, concentration.actorId),
  };
}

export function createPowerConcentrationAffliction(
  encounter: EncounterState,
  seed: PowerConcentrationAfflictionSeed,
  initialTurnKey: string,
): PowerConcentrationAffliction {
  validateSeed(seed);
  assertNonEmpty(
    initialTurnKey,
    "affliction concentration initial turn key must not be empty",
  );
  if (initialTurnKey !== getCurrentTurnKey(encounter)) {
    throw new Error(
      "affliction concentration initial turn key does not match encounter turn",
    );
  }
  const concentration: PowerConcentrationAffliction = {
    actorId: seed.actorId,
    targetId: seed.targetId,
    power: seed.power,
    effectId: seed.effectId,
    effectRank: seed.effectRank,
    conditionInstanceIdPrefix: seed.conditionInstanceIdPrefix,
    ...(seed.maintenanceGroupId === undefined ? {} : { maintenanceGroupId: seed.maintenanceGroupId }),
    encounterId: encounter.id,
    lastMaintainedTurnKey: initialTurnKey,
    nextMaintenanceTurnKey: getNextTurnKey(encounter, seed.actorId),
    resistanceModifiers: [...seed.resistanceModifiers],
  };
  validateConcentrationToken(concentration);
  return concentration;
}

export function createPowerConcentrationAfflictionFromApplication(
  encounter: EncounterState,
  session: SessionState,
  seed: PowerConcentrationAfflictionSeed,
  application: AfflictionStageResult,
): PowerConcentrationAffliction | undefined {
  if (
    countAttackConcentrationApplications(seed.power, seed.effectId) !== 1 ||
    application.stage === null
  ) {
    return undefined;
  }

  const highestStage = getHighestAfflictionStage(
    session,
    seed.targetId,
    application.stage.condition.source,
  );
  if (highestStage >= 3) return undefined;

  return createPowerConcentrationAffliction(
    encounter,
    seed,
    getCurrentTurnKey(encounter),
  );
}

type AfflictionResistanceCharacter = CharacterSavingThrowModifierRequest["character"] & Pick<CharacterDocument, "constructProfile">;
type AfflictionMaintenanceTarget = Readonly<{
  concentration: PowerConcentrationAffliction;
  character?: AfflictionResistanceCharacter;
}>;

function prepareAfflictionMaintenanceTarget(
  encounter: EncounterState,
  session: SessionState,
  { concentration, character }: AfflictionMaintenanceTarget,
) {
  validateConcentrationToken(concentration);
  if (encounter.id !== concentration.encounterId) {
    throw new Error("affliction concentration requires the same scene");
  }
  if (encounter.activeParticipantId !== concentration.actorId) {
    throw new Error("affliction concentration maintenance requires the actor turn");
  }
  if (getCurrentTurnKey(encounter) !== concentration.nextMaintenanceTurnKey) {
    throw new Error("affliction concentration turn key does not match encounter turn");
  }
  if (!Object.hasOwn(session.participants, concentration.targetId)) {
    throw new Error("affliction concentration target must be a session participant");
  }
  const { save, stages } = createAfflictionStages(
    concentration.power,
    concentration.effectId,
    concentration.targetId,
    concentration.conditionInstanceIdPrefix,
  );
  const request = createMaintenanceRequest(concentration, save, character);
  const effect = getPowerSavingThrowEffect(request);
  const savingThrow = createPowerSavingThrowRequest(request, effect);
  const saveContext = character === undefined ? undefined : {
    character, save, session, participantId: concentration.targetId,
  };
  const liveConstruct = character?.constructProfile === undefined
    ? undefined : getConstructAbilitySemantics(character.constructProfile);
  if (saveContext && (getCharacterSavingThrowAbsentAbilities(saveContext).length > 0 ||
    (save === "fortitude" && liveConstruct?.absentAbilityIds.includes("VIG"))))
    throw new Error("Esta resistência de Aflição exige adjudicação do mestre.");
  const sheetModifiers = saveContext ? [createCharacterSavingThrowModifier(saveContext)] : [];
  return { concentration, savingThrow, stages, sheetModifiers };
}

/** Deluxe p. 149: pay once for the source, then each previously hit target saves. */
export function executePowerAfflictionConcentrationGroup(
  encounter: EncounterState,
  session: SessionState,
  targets: readonly AfflictionMaintenanceTarget[],
  rollD20?: D20Roller,
): readonly PowerConcentrationAfflictionMaintenanceResult[] {
  const first = targets[0]?.concentration;
  if (!first || new Set(targets.map(({ concentration }) => concentration.targetId)).size !== targets.length ||
    targets.some(({ concentration }) => concentration.actorId !== first.actorId ||
      concentration.power.id !== first.power.id || concentration.effectId !== first.effectId ||
      concentration.lastMaintainedTurnKey !== first.lastMaintainedTurnKey ||
      (targets.length > 1 && (!first.maintenanceGroupId ||
        concentration.maintenanceGroupId !== first.maintenanceGroupId)))) {
    throw new Error("affliction concentration targets must belong to one active use");
  }
  const plans = targets.map((target) => prepareAfflictionMaintenanceTarget(encounter, session, target));
  const paid = consumeEncounterAction(encounter, first.actorId, "standard", session);
  let current = session;
  const turnKey = getCurrentTurnKey(encounter);
  return plans.map(({ concentration, savingThrow, stages, sheetModifiers }) => {
    const temporary = consumeTemporaryModifiersForCheck(
      current, concentration.targetId, "salvamento", getEffectDescriptors(concentration.power, concentration.effectId),
    );
    const resistance = resolveSavingThrow({
      ...savingThrow,
      modifiers: [...sheetModifiers, ...savingThrow.modifiers, ...temporary.modifiers],
    }, rollD20);
    const wake = wakeAfterEffectResistance(temporary.state, concentration.targetId);
    const application = resistance.outcome === "resisted" ? null : applyAfflictionStage(
      wake.session, resistance, stages, {
        resistanceDescriptors: getEffectDescriptors(concentration.power, concentration.effectId),
        ...(isEncounterMinion(encounter, concentration.targetId)
          ? { forcedFailureDegree: 3 }
          : { cumulative: hasPowerModifier(concentration.power, concentration.effectId, "cumulativo") }),
      },
    );
    current = application?.state ?? wake.session;
    return {
      request: concentration,
      resistance,
      stage: application?.stage ?? null,
      application,
      concentration: createMaintainedToken(concentration, paid.encounter, turnKey),
      status: "maintained",
      encounter: paid.encounter,
      session: current,
      action: paid.action,
      events: [...temporary.events, ...wake.events, ...(application?.events ?? [])],
    };
  });
}

export function executePowerAfflictionConcentrationMaintenance(
  encounter: EncounterState,
  session: SessionState,
  concentration: PowerConcentrationAffliction,
  rollD20?: D20Roller,
  targetCharacter?: AfflictionResistanceCharacter,
): PowerConcentrationAfflictionMaintenanceResult {
  return executePowerAfflictionConcentrationGroup(encounter, session,
    [{ concentration, character: targetCharacter }], rollD20)[0]!;
}

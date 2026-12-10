import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { isEncounterMinion } from "../../encounter-state/domain/takedown";
import { getAfflictionAdvantageContext } from "../../advantages/domain/affliction-advantage-context";
import type { AdvantageInstance } from "../../advantages/domain/types";
import { countAttackConcentrationApplications } from "./attack-concentration-profile";
import type { CheckModifier, D20Roller } from "../../check-resolution";
import {
  applyAfflictionStage,
  type AfflictionStageResult,
} from "../../combat-consequences";
import { consumeEncounterAction } from "../../combat-actions";
import {
  createCharacterSavingThrowModifier,
  getCharacterSavingThrowAutomaticFailureDetails,
  resolveSavingThrow,
  type CharacterSavingThrowModifierRequest,
  type SavingThrowRequest,
  type SavingThrowResolution,
} from "../../combat-resolution";
import type { EncounterEvent, EncounterState } from "../../encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type EffectOptions,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import {
  consumeTemporaryModifiersForCheck,
  type AbsentAbilityId,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import {
  createAfflictionStages,
  type AfflictionResistance,
} from "./execute-power-saving-affliction";
import { getPowerSavingThrowDifficulty } from "./power-saving-difficulty";

const AREA_MODIFIER_ID = "area";
const CUMULATIVE_MODIFIER_ID = "cumulativo";
const UNSUPPORTED_AFFLICTION_AREA_MODIFIER_IDS = [
  "teleguiado",
  "efeito-secundario",
  "multiataque",
  "dividido",
  "progressiva",
  "concentracao",
] as const;

export interface PowerAfflictionAreaTargetRequest {
  targetId: string;
  selected: boolean;
  conditionInstanceIdPrefix: string;
  targetCharacter?: CharacterSavingThrowModifierRequest["character"] & { advantages?: readonly AdvantageInstance[] };
}

export interface PowerSavingThrowWithAfflictionAreaRequest {
  power: Power;
  actorId: string;
  rule: {
    effectId: string;
    actionType: "standard";
  };
  modifiers: readonly CheckModifier[];
  targets: readonly PowerAfflictionAreaTargetRequest[];
}

export interface PowerAfflictionAreaNotSelectedResult {
  kind: "not-selected";
  targetId: string;
  selected: false;
  savingThrow: null;
  resistance: null;
  application: null;
  events: readonly SessionEvent[];
}

export interface PowerAfflictionAreaAutomaticFailureResult {
  kind: "automatic-failure";
  targetId: string;
  selected: true;
  savingThrow: SavingThrowRequest;
  resistance: null;
  application: null;
  absentAbilities: readonly AbsentAbilityId[];
  outcome: "failed";
  explanation: string;
  events: readonly SessionEvent[];
}

export interface PowerAfflictionAreaResolvedResult {
  kind: "resolved";
  targetId: string;
  selected: true;
  savingThrow: SavingThrowRequest;
  resistance: SavingThrowResolution;
  application: AfflictionStageResult;
  events: readonly SessionEvent[];
}

export interface PowerAfflictionAreaImmuneResult {
  kind: "immune";
  targetId: string;
  selected: true;
  savingThrow: null;
  resistance: null;
  application: null;
  immuneBy: "fearless";
  events: readonly SessionEvent[];
}

export type PowerAfflictionAreaTargetResult =
  | PowerAfflictionAreaNotSelectedResult
  | PowerAfflictionAreaAutomaticFailureResult
  | PowerAfflictionAreaImmuneResult
  | PowerAfflictionAreaResolvedResult;

export interface PowerSavingThrowWithAfflictionAreaResult {
  request: PowerSavingThrowWithAfflictionAreaRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
  events: readonly SessionEvent[];
  targets: readonly PowerAfflictionAreaTargetResult[];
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

function hasSessionParticipant(
  session: SessionState,
  participantId: string,
): boolean {
  return Object.prototype.hasOwnProperty.call(
    session.participants,
    participantId,
  );
}

function modifierAppliesToEffect(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return countModifierApplications(power.modifiers, effectId, modifierId) > 0;
}

function getAreaOptions(
  power: Power,
  effectId: string,
): Record<string, unknown> {
  const areaModifier = power.modifiers.find((modifier) => {
    if (modifier.modifierId !== AREA_MODIFIER_ID) return false;
    const appliesTo = modifier.appliesTo ?? modifier.modifier.appliesTo;
    return appliesTo === undefined || appliesTo.includes(effectId);
  });
  return areaModifier?.options ?? {};
}

function getSupportedProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "aflicao") {
    throw new Error("selected power effect is not Affliction");
  }
  if (profile.action !== "padrao") {
    throw new Error("Affliction Area action is not supported by this flow");
  }
  const concentrationCount = countAttackConcentrationApplications(power, effectId);
  if (concentrationCount > 1 ||
    (profile.duration !== "instantaneo" && !(concentrationCount === 1 && profile.duration === "concentracao"))) {
    throw new Error("Affliction Area duration is not supported by this flow");
  }
  if (profile.range !== "percepcao") {
    throw new Error("Affliction Area range is not supported by this flow");
  }
  const unsupportedModifier = UNSUPPORTED_AFFLICTION_AREA_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Affliction Area modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  if (
    countModifierApplications(power.modifiers, effectId, AREA_MODIFIER_ID) !== 1
  ) {
    throw new Error("Affliction Area requires exactly one Area application");
  }
  const options = getAreaOptions(power, effectId);
  if (options.areaShape !== undefined && options.areaShape !== "burst") {
    throw new Error("Affliction Area shape is not supported by this flow");
  }
  if (
    typeof options.perceptionSense !== "string" ||
    options.perceptionSense.trim() === ""
  ) {
    throw new Error("Affliction Area perception sense is required");
  }
  if (
    options.perceptionBlockMode !== undefined &&
    options.perceptionBlockMode !== "concealment" &&
    options.perceptionBlockMode !== "cover"
  ) {
    throw new Error("Affliction Area perception block mode is invalid");
  }
  return profile;
}

function validateRequest(
  request: PowerSavingThrowWithAfflictionAreaRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power saving affliction area request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "rule", "modifiers", "targets"],
    "power saving affliction area request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "power saving affliction area actor is required",
  );
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("power saving affliction area rule must be an object");
  }
  assertOwnProperties(
    request.rule,
    ["effectId", "actionType"],
    "power saving affliction area rule fields must be own properties",
  );
  assertNonEmpty(
    request.rule.effectId,
    "power saving affliction area effect is required",
  );
  if (request.rule.actionType !== "standard") {
    throw new Error("power saving affliction area action must be standard");
  }
  if (!Array.isArray(request.modifiers)) {
    throw new Error("power saving affliction area modifiers must be a list");
  }
  if (!Array.isArray(request.targets) || request.targets.length === 0) {
    throw new Error(
      "power saving affliction area targets must be a non-empty list",
    );
  }
  const ids = new Set<string>();
  for (const target of request.targets) {
    if (typeof target !== "object" || target === null) {
      throw new Error("power saving affliction area target must be an object");
    }
    assertOwnProperties(
      target,
      ["targetId", "selected", "conditionInstanceIdPrefix"],
      "power saving affliction area target fields must be own properties",
    );
    assertNonEmpty(
      target.targetId,
      "power saving affliction area target id is required",
    );
    assertNonEmpty(
      target.conditionInstanceIdPrefix,
      "power saving affliction area condition instance id prefix is required",
    );
    if (typeof target.selected !== "boolean") {
      throw new Error(
        "power saving affliction area target selection is invalid",
      );
    }
    if (ids.has(target.targetId)) {
      throw new Error("power saving affliction area targets must be unique");
    }
    ids.add(target.targetId);
    if (
      !Object.prototype.hasOwnProperty.call(target, "targetCharacter") &&
      "targetCharacter" in target
    ) {
      throw new Error(
        "power saving affliction area target fields must be own properties",
      );
    }
  }
}

export function executePowerSavingThrowWithAfflictionArea(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithAfflictionAreaRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithAfflictionAreaResult {
  validateRequest(request);
  const effect = getSupportedProfile(request.power, request.rule.effectId);
  if (encounter.activeParticipantId !== request.actorId) {
    throw new Error("power saving affliction area actor must be active");
  }
  if (!encounter.participants[request.actorId]) {
    throw new Error("power saving affliction area actor must be in encounter");
  }
  if (!hasSessionParticipant(session, request.actorId)) {
    throw new Error("power saving affliction area actor must be in session");
  }
  for (const target of request.targets) {
    if (!encounter.participants[target.targetId]) {
      throw new Error(
        "power saving affliction area target must be in encounter",
      );
    }
    if (!hasSessionParticipant(session, target.targetId)) {
      throw new Error("power saving affliction area target must be in session");
    }
  }

  const consumed = consumeEncounterAction(
    encounter,
    request.actorId,
    "standard",
    session,
  );
  let nextSession = session;
  const events: SessionEvent[] = [];
  const targets: PowerAfflictionAreaTargetResult[] = [];
  const difficulty = getPowerSavingThrowDifficulty(effect.rank);
  const cumulative = modifierAppliesToEffect(
    request.power,
    request.rule.effectId,
    CUMULATIVE_MODIFIER_ID,
  );

  for (const target of request.targets) {
    if (!target.selected) {
      targets.push({
        kind: "not-selected",
        targetId: target.targetId,
        selected: false,
        savingThrow: null,
        resistance: null,
        application: null,
        events: [],
      });
      continue;
    }

    const advantages = getAfflictionAdvantageContext(request.power, request.rule.effectId, target.targetCharacter?.advantages);
    if (advantages.fearless) {
      targets.push({ kind: "immune", targetId: target.targetId, selected: true,
        savingThrow: null, resistance: null, application: null, immuneBy: "fearless", events: [] });
      continue;
    }
    const temporary = consumeTemporaryModifiersForCheck(
      nextSession,
      target.targetId,
      "salvamento",
      getEffectDescriptors(request.power, request.rule.effectId),
    );
    nextSession = temporary.state;
    events.push(...temporary.events);
    const { save, stages } = createAfflictionStages(
      request.power,
      request.rule.effectId,
      target.targetId,
      target.conditionInstanceIdPrefix,
    );
    const modifiers = [
      ...(target.targetCharacter === undefined
        ? []
        : [
            createCharacterSavingThrowModifier({
              character: target.targetCharacter,
              save,
              session: nextSession,
              participantId: target.targetId,
            }),
          ]),
      ...request.modifiers,
      ...advantages.modifiers,
      ...temporary.modifiers,
    ];
    const savingThrow: SavingThrowRequest = {
      attackerId: request.actorId,
      targetId: target.targetId,
      effectId: request.rule.effectId,
      save,
      modifiers,
      difficulty,
    };
    const automaticFailure =
      target.targetCharacter === undefined
        ? undefined
        : getCharacterSavingThrowAutomaticFailureDetails({
            attackerId: request.actorId,
            targetId: target.targetId,
            effectId: request.rule.effectId,
            save,
            modifiers: [...request.modifiers, ...temporary.modifiers],
            difficulty,
            character: target.targetCharacter,
            session: nextSession,
            participantId: target.targetId,
          });
    if (automaticFailure !== undefined) {
      targets.push({
        kind: "automatic-failure",
        targetId: target.targetId,
        selected: true,
        savingThrow,
        resistance: null,
        application: null,
        ...automaticFailure,
        events: temporary.events,
      });
      continue;
    }

    const resistance = resolveSavingThrow(savingThrow, rollD20);
    const application = applyAfflictionStage(nextSession, resistance, stages, {
      resistanceDescriptors: getEffectDescriptors(request.power, request.rule.effectId),
      ...(isEncounterMinion(encounter, target.targetId) ? { forcedFailureDegree: 3 } : { cumulative }),
    });
    nextSession = application.state;
    events.push(...application.events);
    targets.push({
      kind: "resolved",
      targetId: target.targetId,
      selected: true,
      savingThrow,
      resistance,
      application,
      events: [...temporary.events, ...application.events],
    });
  }

  return {
    request,
    powerId: request.power.id,
    effectId: request.rule.effectId,
    effect,
    encounter: consumed.encounter,
    action: consumed.action,
    session: nextSession,
    events,
    targets,
  };
}

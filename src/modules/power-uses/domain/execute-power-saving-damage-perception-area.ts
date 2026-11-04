import type { CheckModifier, D20Roller } from "../../check-resolution";
import { consumeEncounterAction } from "../../combat-actions";
import type { DamageResistanceConsequenceResult } from "../../combat-consequences";
import type {
  CharacterSavingThrowCharacter,
  SavingThrowResolution,
} from "../../combat-resolution";
import type { EncounterEvent, EncounterState } from "../../encounter-state";
import {
  countModifierApplications,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import { type SessionEvent, type SessionState } from "../../session-state";
import {
  getDamageResistanceRank,
  getTargetImpervious,
  resolvePowerDamageResistance,
  validateDamageEffect,
  type PowerAttackWithDamageResistanceRequest,
} from "./execute-power-attack-damage-resistance";

const AREA_MODIFIER_ID = "area";
const UNSUPPORTED_DAMAGE_PERCEPTION_AREA_MODIFIER_IDS = [
  "acurado",
  "multiataque",
  "dividido",
  "teleguiado",
  "efeito-secundario",
] as const;

export type PowerDamagePerceptionAreaBlockMode = "concealment" | "cover";
export type PowerDamagePerceptionAreaShape = "burst" | "line";

export interface PowerDamagePerceptionAreaProfile {
  profile: PowerEffectProfile;
  areaShape: PowerDamagePerceptionAreaShape;
  perceptionSense: string;
  perceptionBlockMode: PowerDamagePerceptionAreaBlockMode;
}

export interface PowerDamagePerceptionAreaTargetRequest {
  targetId: string;
  selected: boolean;
  targetCharacter?: CharacterSavingThrowCharacter;
}

export interface PowerSavingThrowWithDamagePerceptionAreaRequest {
  power: Power;
  actorId: string;
  rule: {
    effectId: string;
    actionType: "standard";
  };
  modifiers: readonly CheckModifier[];
  targets: readonly PowerDamagePerceptionAreaTargetRequest[];
}

export interface PowerDamagePerceptionAreaNotSelectedResult {
  kind: "not-selected";
  targetId: string;
  selected: false;
  resistance: null;
  consequence: null;
  events: readonly SessionEvent[];
}

export interface PowerDamagePerceptionAreaResolvedResult {
  kind: "resolved";
  targetId: string;
  selected: true;
  resistance: SavingThrowResolution | null;
  consequence: DamageResistanceConsequenceResult | null;
  events: readonly SessionEvent[];
}

export type PowerDamagePerceptionAreaTargetResult =
  | PowerDamagePerceptionAreaNotSelectedResult
  | PowerDamagePerceptionAreaResolvedResult;

export interface PowerSavingThrowWithDamagePerceptionAreaResult {
  request: PowerSavingThrowWithDamagePerceptionAreaRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
  events: readonly SessionEvent[];
  targets: readonly PowerDamagePerceptionAreaTargetResult[];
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
    Object.keys(value).some((field) => !fields.includes(field)) ||
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
    throw new Error(message);
  }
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

export function getDamagePerceptionAreaProfile(
  power: Power,
  effectId: string,
): PowerDamagePerceptionAreaProfile {
  const profile = validateDamageEffect(power, effectId);
  if (
    profile.action !== "padrao" ||
    profile.range !== "percepcao" ||
    profile.duration !== "instantaneo"
  ) {
    throw new Error(
      "Damage Perception Area profile is not supported by this flow",
    );
  }
  const options = getAreaOptions(power, effectId);
  const areaShape =
    options.areaShape === undefined ? "burst" : options.areaShape;
  if (areaShape !== "burst" && areaShape !== "line") {
    throw new Error(
      "Damage Perception Area shape is not supported by this flow",
    );
  }
  const areaApplications = countModifierApplications(
    power.modifiers,
    effectId,
    AREA_MODIFIER_ID,
  );
  if (areaShape === "burst" && areaApplications !== 1) {
    throw new Error(
      "Damage Perception Area requires exactly one Area application",
    );
  }
  if (areaShape === "line" && areaApplications < 1) {
    throw new Error(
      "Damage Perception Line Area requires at least one Area application",
    );
  }
  const unsupportedModifier =
    UNSUPPORTED_DAMAGE_PERCEPTION_AREA_MODIFIER_IDS.find((modifierId) =>
      modifierAppliesToEffect(power, effectId, modifierId),
    );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Damage Perception Area modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  if (
    typeof options.perceptionSense !== "string" ||
    options.perceptionSense.trim() === ""
  ) {
    throw new Error("Damage Perception Area perception sense is required");
  }
  const perceptionBlockMode =
    options.perceptionBlockMode === undefined
      ? "concealment"
      : options.perceptionBlockMode;
  if (
    perceptionBlockMode !== "concealment" &&
    perceptionBlockMode !== "cover"
  ) {
    throw new Error("Damage Perception Area perception block mode is invalid");
  }
  return {
    profile,
    areaShape,
    perceptionSense: options.perceptionSense.trim(),
    perceptionBlockMode,
  };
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

function createPerceptionDamageResistanceRequest(
  power: Power,
  actorId: string,
  targetId: string,
  effectId: string,
  targetCharacter: CharacterSavingThrowCharacter,
  modifiers: readonly CheckModifier[],
): PowerAttackWithDamageResistanceRequest {
  return {
    use: {
      power,
      actorId,
      targetId,
      rule: { effectId, actionType: "standard" },
      modifiers: [],
      targetDefense: {
        label: "Dano por Perception sem ataque",
        value: 0,
        kind: "defesa",
      },
    },
    resistanceModifiers: modifiers,
    targetCharacter,
  };
}

function validateRequest(
  request: PowerSavingThrowWithDamagePerceptionAreaRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error(
      "power saving damage perception area request must be an object",
    );
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "rule", "modifiers", "targets"],
    "power saving damage perception area request fields must be own properties",
  );
  assertNonEmpty(
    request.actorId,
    "power saving damage perception area actor is required",
  );
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error(
      "power saving damage perception area rule must be an object",
    );
  }
  assertOwnProperties(
    request.rule,
    ["effectId", "actionType"],
    "power saving damage perception area rule fields must be own properties",
  );
  assertNonEmpty(
    request.rule.effectId,
    "power saving damage perception area effect is required",
  );
  if (request.rule.actionType !== "standard") {
    throw new Error(
      "power saving damage perception area action must be standard",
    );
  }
  if (!Array.isArray(request.modifiers)) {
    throw new Error(
      "power saving damage perception area modifiers must be a list",
    );
  }
  if (!Array.isArray(request.targets) || request.targets.length === 0) {
    throw new Error(
      "power saving damage perception area targets must be a non-empty list",
    );
  }
  const ids = new Set<string>();
  for (const target of request.targets) {
    if (typeof target !== "object" || target === null) {
      throw new Error(
        "power saving damage perception area target must be an object",
      );
    }
    const targetFields = ["targetId", "selected", "targetCharacter"];
    if (
      Object.keys(target).some((field) => !targetFields.includes(field)) ||
      !Object.prototype.hasOwnProperty.call(target, "targetId") ||
      !Object.prototype.hasOwnProperty.call(target, "selected")
    ) {
      throw new Error(
        "power saving damage perception area target fields must be own properties",
      );
    }
    assertNonEmpty(
      target.targetId,
      "power saving damage perception area target id is required",
    );
    if (typeof target.selected !== "boolean") {
      throw new Error(
        "power saving damage perception area target selection is invalid",
      );
    }
    if (ids.has(target.targetId)) {
      throw new Error(
        "power saving damage perception area targets must be unique",
      );
    }
    ids.add(target.targetId);
    if (target.selected && target.targetCharacter === undefined) {
      throw new Error(
        "power saving damage perception area selected target character is required",
      );
    }
    if (
      target.targetCharacter !== undefined &&
      (typeof target.targetCharacter !== "object" ||
        target.targetCharacter === null)
    ) {
      throw new Error(
        "power saving damage perception area target character is invalid",
      );
    }
  }
}

export function executePowerSavingThrowWithDamagePerceptionArea(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithDamagePerceptionAreaRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithDamagePerceptionAreaResult {
  validateRequest(request);
  const { profile } = getDamagePerceptionAreaProfile(
    request.power,
    request.rule.effectId,
  );
  if (encounter.activeParticipantId !== request.actorId) {
    throw new Error("power saving damage perception area actor must be active");
  }
  if (!encounter.participants[request.actorId]) {
    throw new Error(
      "power saving damage perception area actor must be in encounter",
    );
  }
  if (!hasSessionParticipant(session, request.actorId)) {
    throw new Error(
      "power saving damage perception area actor must be in session",
    );
  }
  for (const target of request.targets) {
    if (!encounter.participants[target.targetId]) {
      throw new Error(
        "power saving damage perception area target must be in encounter",
      );
    }
    if (!hasSessionParticipant(session, target.targetId)) {
      throw new Error(
        "power saving damage perception area target must be in session",
      );
    }
  }

  const consumed = consumeEncounterAction(
    encounter,
    request.actorId,
    "standard",
    session,
  );
  let nextEncounter = consumed.encounter;
  let nextSession = session;
  const events: SessionEvent[] = [];
  const targets: PowerDamagePerceptionAreaTargetResult[] = [];
  const penetratingRank = countModifierApplications(
    request.power.modifiers,
    request.rule.effectId,
    "penetrante",
  );

  for (const target of request.targets) {
    if (!target.selected) {
      targets.push({
        kind: "not-selected",
        targetId: target.targetId,
        selected: false,
        resistance: null,
        consequence: null,
        events: [],
      });
      continue;
    }

    const targetImpervious = getTargetImpervious(
      target.targetCharacter,
      nextSession,
      target.targetId,
    );
    const resistanceRank = getDamageResistanceRank(
      profile.rank,
      targetImpervious,
      penetratingRank,
    );
    if (resistanceRank === null) {
      targets.push({
        kind: "resolved",
        targetId: target.targetId,
        selected: true,
        resistance: null,
        consequence: null,
        events: [],
      });
      continue;
    }

    const resolution = resolvePowerDamageResistance({
      encounter: nextEncounter,
      session: nextSession,
      request: createPerceptionDamageResistanceRequest(
        request.power,
        request.actorId,
        target.targetId,
        request.rule.effectId,
        target.targetCharacter!,
        request.modifiers,
      ),
      rank: resistanceRank,
      criticalHit: false,
      activeParticipantId: nextEncounter.activeParticipantId,
      rollD20,
    });
    nextEncounter = resolution.encounter;
    nextSession = resolution.session;
    events.push(...resolution.events);
    targets.push({
      kind: "resolved",
      targetId: target.targetId,
      selected: true,
      resistance: resolution.resistance,
      consequence: resolution.consequence,
      events: resolution.events,
    });
  }

  return {
    request,
    powerId: request.power.id,
    effectId: request.rule.effectId,
    effect: profile,
    encounter: nextEncounter,
    action: consumed.action,
    session: nextSession,
    events,
    targets,
  };
}

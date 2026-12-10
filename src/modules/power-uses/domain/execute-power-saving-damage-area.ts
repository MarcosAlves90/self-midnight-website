import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { getAreaEvasionModifier } from "../../advantages/domain/combat-advantage-profile";
import type {
  CheckModifier,
  D20Roller,
  ResolutionResult,
} from "../../check-resolution";
import { rollCheck } from "../../check-resolution";
import { projectCharacterDefenses } from "../../character-defense";
import { consumeEncounterAction } from "../../combat-actions";
import type { DamageResistanceConsequenceResult } from "../../combat-consequences";
import type {
  CharacterSavingThrowCharacter,
  SavingThrowResolution,
} from "../../combat-resolution";
import type { EncounterEvent, EncounterState } from "../../encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "../../powers";
import {
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import {
  getDamageResistanceRank,
  getTargetImpervious,
  resolvePowerDamageResistance,
  validateDamageEffect,
  type PowerAttackWithDamageResistanceRequest,
} from "./execute-power-attack-damage-resistance";

const AREA_MODIFIER_ID = "area";
const INCLUDE_SELF_MODIFIER_ID = "afeta-usuario";
const UNSUPPORTED_DAMAGE_AREA_MODIFIER_IDS = [
  "acurado",
  "multiataque",
  "dividido",
  "teleguiado",
  "efeito-secundario",
  "seletivo",
] as const;

export interface PowerDamageAreaTargetRequest {
  targetId: string;
  selected: boolean;
  dodgeCoverBonus?: 2 | 5;
  targetCharacter?: CharacterSavingThrowCharacter;
}

export interface PowerSavingThrowWithDamageAreaRequest {
  power: Power;
  actorId: string;
  rule: {
    effectId: string;
    actionType: "standard";
  };
  areaRange: PowerDamageAreaRange;
  areaShape?: PowerDamageAreaShape;
  modifiers: readonly CheckModifier[];
  targets: readonly PowerDamageAreaTargetRequest[];
}

export type PowerDamageAreaRange = "close" | "ranged";
export type PowerDamageAreaShape = "burst" | "cone" | "line";

export type PowerDamageAreaDodgeOutcome = "dodged" | "failed";

export interface PowerDamageAreaDodgeResult {
  d20: number;
  modifiers: readonly CheckModifier[];
  modifierTotal: number;
  total: number;
  degree: number;
  dc: number;
  outcome: PowerDamageAreaDodgeOutcome;
  effectRank: number;
  effectiveDamageRank: number;
}

export interface PowerDamageAreaNotSelectedResult {
  kind: "not-selected";
  targetId: string;
  selected: false;
  dodge: null;
  effectiveDamageRank: null;
  resistance: null;
  consequence: null;
  events: readonly SessionEvent[];
}

export interface PowerDamageAreaResolvedResult {
  kind: "resolved";
  targetId: string;
  selected: true;
  dodge: PowerDamageAreaDodgeResult;
  effectiveDamageRank: number;
  resistance: SavingThrowResolution | null;
  consequence: DamageResistanceConsequenceResult | null;
  events: readonly SessionEvent[];
}

export type PowerDamageAreaTargetResult =
  | PowerDamageAreaNotSelectedResult
  | PowerDamageAreaResolvedResult;

export interface PowerSavingThrowWithDamageAreaResult {
  request: PowerSavingThrowWithDamageAreaRequest;
  powerId: string;
  effectId: string;
  effect: PowerEffectProfile;
  encounter: EncounterState;
  action: EncounterEvent;
  session: SessionState;
  events: readonly SessionEvent[];
  targets: readonly PowerDamageAreaTargetResult[];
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
  areaRange: PowerDamageAreaRange,
  areaShape: PowerDamageAreaShape = "burst",
): PowerEffectProfile {
  const profile = validateDamageEffect(power, effectId);
  if (profile.action !== "padrao") {
    throw new Error("Damage Area action is not supported by this flow");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Damage Area duration is not supported by this flow");
  }
  const expectedRange = areaRange === "close" ? "perto" : "distancia";
  if (profile.range !== expectedRange) {
    throw new Error("Damage Area range is not supported by this flow");
  }
  const areaApplications = countModifierApplications(
    power.modifiers,
    effectId,
    AREA_MODIFIER_ID,
  );
  if (!Number.isSafeInteger(areaApplications) || areaApplications < 1) {
    throw new Error("Damage Area requires at least one Area application");
  }
  if (areaShape !== "line" && areaApplications !== 1) {
    throw new Error("Damage Area requires exactly one Area application");
  }
  const configuredAreaShape = getAreaOptions(power, effectId).areaShape;
  if (areaShape === "cone") {
    if (configuredAreaShape !== "cone") {
      throw new Error("Damage Area shape is not supported by this flow");
    }
  } else if (areaShape === "line") {
    if (configuredAreaShape !== "line") {
      throw new Error("Damage Area shape is not supported by this flow");
    }
  } else if (
    configuredAreaShape !== undefined &&
    configuredAreaShape !== "burst"
  ) {
    throw new Error("Damage Area shape is not supported by this flow");
  }
  const unsupportedModifier = UNSUPPORTED_DAMAGE_AREA_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Damage Area modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  return profile;
}

function validateRequest(request: PowerSavingThrowWithDamageAreaRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("power saving damage area request must be an object");
  }
  const requiredFields = [
    "power",
    "actorId",
    "rule",
    "areaRange",
    "modifiers",
    "targets",
  ] as const;
  if (
    Object.keys(request).some(
      (field) => ![...requiredFields, "areaShape"].includes(field),
    ) ||
    requiredFields.some(
      (field) => !Object.prototype.hasOwnProperty.call(request, field),
    )
  ) {
    throw new Error(
      "power saving damage area request fields must be own properties",
    );
  }
  assertNonEmpty(request.actorId, "power saving damage area actor is required");
  if (request.areaRange !== "close" && request.areaRange !== "ranged") {
    throw new Error("power saving damage area range is invalid");
  }
  if (
    request.areaShape !== undefined &&
    request.areaShape !== "burst" &&
    request.areaShape !== "cone" &&
    request.areaShape !== "line"
  ) {
    throw new Error("power saving damage area shape is invalid");
  }
  if (typeof request.rule !== "object" || request.rule === null) {
    throw new Error("power saving damage area rule must be an object");
  }
  assertOwnProperties(
    request.rule,
    ["effectId", "actionType"],
    "power saving damage area rule fields must be own properties",
  );
  assertNonEmpty(
    request.rule.effectId,
    "power saving damage area effect is required",
  );
  if (request.rule.actionType !== "standard") {
    throw new Error("power saving damage area action must be standard");
  }
  if (!Array.isArray(request.modifiers)) {
    throw new Error("power saving damage area modifiers must be a list");
  }
  if (!Array.isArray(request.targets) || request.targets.length === 0) {
    throw new Error(
      "power saving damage area targets must be a non-empty list",
    );
  }
  const ids = new Set<string>();
  for (const target of request.targets) {
    if (typeof target !== "object" || target === null) {
      throw new Error("power saving damage area target must be an object");
    }
    if (
      Object.keys(target).some(
        (field) => !["targetId", "selected", "targetCharacter", "dodgeCoverBonus"].includes(field),
      )
    ) {
      throw new Error("power saving damage area target fields are invalid");
    }
    assertNonEmpty(
      target.targetId,
      "power saving damage area target id is required",
    );
    if (typeof target.selected !== "boolean") {
      throw new Error("power saving damage area target selection is invalid");
    }
    if (ids.has(target.targetId)) {
      throw new Error("power saving damage area targets must be unique");
    }

    if (target.dodgeCoverBonus !== undefined &&
      (!target.selected || (target.dodgeCoverBonus !== 2 && target.dodgeCoverBonus !== 5))) {
      throw new Error("power saving damage area dodge cover is invalid");
    }
    ids.add(target.targetId);
    if (target.selected && target.targetCharacter === undefined) {
      throw new Error(
        "power saving damage area selected target character is required",
      );
    }
    if (
      target.targetCharacter !== undefined &&
      (typeof target.targetCharacter !== "object" ||
        target.targetCharacter === null)
    ) {
      throw new Error("power saving damage area target character is invalid");
    }
  }
}

function getDodgeModifiers(
  targetCharacter: CharacterSavingThrowCharacter,
  session: SessionState,
  targetId: string,
): readonly CheckModifier[] {
  const projection = projectCharacterDefenses({
    attributes: targetCharacter.attributes,
    defenses: targetCharacter.defenses,
    powers: targetCharacter.powers,
    advantages: targetCharacter.advantages,
    session,
    participantId: targetId,
  });
  if (!Number.isFinite(projection.esquiva.total)) {
    throw new Error("power saving damage area Dodge requires a valid defense");
  }
  const modifiers: CheckModifier[] = [
    { label: "Esquiva", value: projection.esquiva.total },
  ];
  const evasion = getAreaEvasionModifier(targetCharacter.advantages);
  if (evasion) modifiers.push(evasion);
  return modifiers;
}

function resolveAreaDodge(
  modifiers: readonly CheckModifier[],
  effectRank: number,
  rollD20?: D20Roller,
): PowerDamageAreaDodgeResult {
  const dc = 10 + effectRank;
  const check: ResolutionResult = rollCheck(
    {
      kind: "defesa",
      modifiers,
      target: { label: "CD de Esquiva da Área", value: dc, kind: "cd" },
    },
    rollD20,
  );
  const dodged = check.outcome === "success";
  return {
    d20: check.request.d20,
    modifiers: check.request.modifiers,
    modifierTotal: check.modifierTotal,
    total: check.total,
    degree: check.degree,
    dc,
    outcome: dodged ? "dodged" : "failed",
    effectRank,
    effectiveDamageRank: dodged
      ? Math.max(1, Math.floor(effectRank / 2))
      : effectRank,
  };
}

function createAreaDamageResistanceRequest(
  power: Power,
  actorId: string,
  targetId: string,
  effectId: string,
  targetCharacter: CharacterSavingThrowCharacter,
): PowerAttackWithDamageResistanceRequest {
  return {
    use: {
      power,
      actorId,
      targetId,
      rule: { effectId, actionType: "standard" },
      modifiers: [],
      targetDefense: {
        label: "Área de Dano sem ataque",
        value: 0,
        kind: "defesa",
      },
    },
    resistanceModifiers: [],
    targetCharacter,
  };
}

export function executePowerSavingThrowWithDamageArea(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithDamageAreaRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithDamageAreaResult {
  validateRequest(request);
  const effect = getSupportedProfile(
    request.power,
    request.rule.effectId,
    request.areaRange,
    request.areaShape,
  );
  if (encounter.activeParticipantId !== request.actorId) {
    throw new Error("power saving damage area actor must be active");
  }
  if (!encounter.participants[request.actorId]) {
    throw new Error("power saving damage area actor must be in encounter");
  }
  if (!hasSessionParticipant(session, request.actorId)) {
    throw new Error("power saving damage area actor must be in session");
  }
  for (const target of request.targets) {
    if (
      request.areaRange === "close" &&
      target.targetId === request.actorId &&
      !modifierAppliesToEffect(
        request.power,
        request.rule.effectId,
        INCLUDE_SELF_MODIFIER_ID,
      )
    ) {
      throw new Error("power saving damage area cannot select the actor");
    }
    if (!encounter.participants[target.targetId]) {
      throw new Error("power saving damage area target must be in encounter");
    }
    if (!hasSessionParticipant(session, target.targetId)) {
      throw new Error("power saving damage area target must be in session");
    }
    if (target.selected) {
      getDodgeModifiers(target.targetCharacter!, session, target.targetId);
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
  const targets: PowerDamageAreaTargetResult[] = [];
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
        dodge: null,
        effectiveDamageRank: null,
        resistance: null,
        consequence: null,
        events: [],
      });
      continue;
    }

    const temporaryDodge = consumeTemporaryModifiersForCheck(
      nextSession,
      target.targetId,
      "defesa",
      getEffectDescriptors(request.power, request.rule.effectId),
    );
    nextSession = temporaryDodge.state;
    events.push(...temporaryDodge.events);
    const dodge = resolveAreaDodge(
      [
        ...getDodgeModifiers(
          target.targetCharacter!,
          nextSession,
          target.targetId,
        ),
        ...temporaryDodge.modifiers,
        ...(target.dodgeCoverBonus ? [{ label: "Cobertura da área", value: target.dodgeCoverBonus }] : []),
      ],
      effect.rank,
      rollD20,
    );
    const effectiveDamageRank = dodge.effectiveDamageRank;
    const targetImpervious = getTargetImpervious(
      target.targetCharacter,
      nextSession,
      target.targetId,
    );
    const resistanceRank = getDamageResistanceRank(
      effectiveDamageRank,
      targetImpervious,
      penetratingRank,
    );
    if (resistanceRank === null) {
      targets.push({
        kind: "resolved",
        targetId: target.targetId,
        selected: true,
        dodge,
        effectiveDamageRank,
        resistance: null,
        consequence: null,
        events: temporaryDodge.events,
      });
      continue;
    }

    const resolution = resolvePowerDamageResistance({
      encounter: nextEncounter,
      session: nextSession,
      request: createAreaDamageResistanceRequest(
        request.power,
        request.actorId,
        target.targetId,
        request.rule.effectId,
        target.targetCharacter!,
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
      dodge,
      effectiveDamageRank,
      resistance: resolution.resistance,
      consequence: resolution.consequence,
      events: [...temporaryDodge.events, ...resolution.events],
    });
  }

  return {
    request,
    powerId: request.power.id,
    effectId: request.rule.effectId,
    effect,
    encounter: nextEncounter,
    action: consumed.action,
    session: nextSession,
    events,
    targets,
  };
}

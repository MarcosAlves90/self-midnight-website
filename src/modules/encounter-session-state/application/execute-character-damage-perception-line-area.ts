import { assessAreaSpatialTarget } from "./spatial-target-eligibility";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import {
  getLineAreaLengthFeet,
  getLineAreaWidthFeet,
  isValidEncounterDirection,
  isValidEncounterPosition,
  isWithinLineArea,
  type EncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  countModifierApplications,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import type { SessionState } from "@/modules/session-state";
import {
  executePowerSavingThrowWithDamagePerceptionArea,
  getDamagePerceptionAreaProfile,
  type PowerDamagePerceptionAreaBlockMode,
  type PowerDamagePerceptionAreaTargetResult,
  type PowerSavingThrowWithDamagePerceptionAreaResult,
} from "@/modules/power-uses";
import {
  type EncounterDamagePerceptionAreaTargetSummary,
  type EncounterDamagePerceptionSelection,
  validateDamagePerceptionSelection,
} from "./execute-character-damage-perception-area";
import { getDamageResistancePenalty } from "./execute-character-damage-attack";

const AREA_MODIFIER_ID = "area";
const INCLUDE_SELF_MODIFIER_ID = "afeta-usuario";

export type EncounterDamagePerceptionLineAreaBlockMode =
  PowerDamagePerceptionAreaBlockMode;

export interface EncounterDamagePerceptionLineAreaOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "perception";
  areaShape: "line";
  areaApplications: number;
  widthRank: number;
  lengthRank: number;
  widthFeet: number;
  lengthFeet: number;
  perceptionSense: string;
  perceptionBlockMode: EncounterDamagePerceptionLineAreaBlockMode;
  selective: boolean;
}

export interface EncounterDamagePerceptionLineAreaSummary {
  mode: "area-perception-line";
  actorId: string;
  powerId: string;
  effectId: string;
  origin: EncounterPosition;
  direction: EncounterPosition;
  areaApplications: number;
  widthRank: number;
  lengthRank: number;
  widthFeet: number;
  lengthFeet: number;
  perceptionSense: string;
  perceptionBlockMode: EncounterDamagePerceptionLineAreaBlockMode;
  selective: boolean;
  targets: readonly EncounterDamagePerceptionAreaTargetSummary[];
}

export interface ExecuteCharacterDamagePerceptionLineAreaRequest {
  actorId: string;
  powerId: string;
  effectId: string;
  origin: EncounterPosition;
  direction: EncounterPosition;
  perception: {
    sense: string;
    originPerceived: true;
    targetEvidence: readonly {
      targetId: string;
      sense: string;
      targetPointPerceived: true;
    }[];
  };
  selection?: EncounterDamagePerceptionSelection;
  actorCharacter: CharacterDocument;
  targetCharacters: Readonly<Record<string, CharacterDocument>>;
}

export interface ExecuteCharacterDamagePerceptionLineAreaResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterDamagePerceptionLineAreaSummary;
  engine: PowerSavingThrowWithDamagePerceptionAreaResult;
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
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

function getAreaProfile(power: Power, effectId: string): PowerEffectProfile {
  if (modifierAppliesToEffect(power, effectId, INCLUDE_SELF_MODIFIER_ID)) {
    throw new Error(
      `Perception Line Damage Area modifier ${INCLUDE_SELF_MODIFIER_ID} is not supported by this flow`,
    );
  }
  const area = getDamagePerceptionAreaProfile(power, effectId);
  if (area.areaShape !== "line") {
    throw new Error("Perception Line Damage Area requires the Line shape");
  }
  return area.profile;
}

function getLineAreaDimensions(
  power: Power,
  effectId: string,
): {
  areaApplications: number;
  widthRank: number;
  lengthRank: number;
  widthFeet: number;
  lengthFeet: number;
} {
  const areaApplications = countModifierApplications(
    power.modifiers,
    effectId,
    AREA_MODIFIER_ID,
  );
  if (!Number.isSafeInteger(areaApplications) || areaApplications < 1) {
    throw new Error(
      "Perception Line Damage Area requires at least one Area application",
    );
  }
  const configuredWidthRank = getAreaOptions(power, effectId).widthRank;
  const widthRank =
    configuredWidthRank === undefined
      ? 0
      : typeof configuredWidthRank === "number" &&
          Number.isSafeInteger(configuredWidthRank) &&
          configuredWidthRank >= 0 &&
          configuredWidthRank < areaApplications
        ? configuredWidthRank
        : (() => {
            throw new Error(
              "Perception Line Damage Area width rank must be a safe integer within the purchased Area budget",
            );
          })();
  const lengthRank = areaApplications - 1 - widthRank;
  return {
    areaApplications,
    widthRank,
    lengthRank,
    widthFeet: getLineAreaWidthFeet(widthRank),
    lengthFeet: getLineAreaLengthFeet(lengthRank),
  };
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Dano em Área Line";
}

export function listCharacterDamagePerceptionLineAreaOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterDamagePerceptionLineAreaOption[] {
  const options: EncounterDamagePerceptionLineAreaOption[] = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "dano") continue;
      try {
        const profile = getAreaProfile(power, effect.id);
        const area = getDamagePerceptionAreaProfile(power, effect.id);
        const dimensions = getLineAreaDimensions(power, effect.id);
        options.push({
          powerId: power.id,
          effectId: effect.id,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: "perception",
          areaShape: "line",
          ...dimensions,
          perceptionSense: area.perceptionSense,
          perceptionBlockMode: area.perceptionBlockMode,
          selective: modifierAppliesToEffect(power, effect.id, "seletivo"),
        });
      } catch {
        // Unsupported Damage variants remain unavailable until their complete
        // targeting and resolution semantics are exposed.
      }
    }
  }
  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

function getAreaTargetEntries(
  encounter: EncounterState,
  session: SessionState,
): { targetId: string; label: string }[] {
  return encounter.initiativeOrder.flatMap((participantId) => {
    const participant = encounter.participants[participantId];
    const sessionParticipant = session.participants[participantId];
    if (
      !participant?.characterId ||
      sessionParticipant === undefined ||
      sessionParticipant.kind === "object"
    ) {
      return [];
    }
    return [{ targetId: participantId, label: participant.label }];
  });
}

function validatePerceptionEvidence(
  request: ExecuteCharacterDamagePerceptionLineAreaRequest,
  targetIds: readonly string[],
  expectedSense: string,
): void {
  if (typeof request.perception !== "object" || request.perception === null) {
    throw new Error(
      "Perception Line Damage Area perception evidence is required",
    );
  }
  if (request.perception.sense !== expectedSense) {
    throw new Error(
      "Perception Line Damage Area perception evidence sense is invalid",
    );
  }
  if (request.perception.originPerceived !== true) {
    throw new Error(
      "Perception Line Damage Area origin perception evidence is required",
    );
  }
  if (!Array.isArray(request.perception.targetEvidence)) {
    throw new Error(
      "Perception Line Damage Area perception evidence must be a list",
    );
  }
  const evidence = new Map<string, boolean>();
  for (const item of request.perception.targetEvidence) {
    if (typeof item !== "object" || item === null) {
      throw new Error(
        "Perception Line Damage Area perception evidence is invalid",
      );
    }
    if (
      Object.keys(item).some(
        (field) =>
          !["targetId", "sense", "targetPointPerceived"].includes(field),
      ) ||
      ["targetId", "sense", "targetPointPerceived"].some(
        (field) => !Object.prototype.hasOwnProperty.call(item, field),
      )
    ) {
      throw new Error(
        "Perception Line Damage Area perception evidence is invalid",
      );
    }
    if (
      typeof item.targetId !== "string" ||
      item.targetId.trim() === "" ||
      typeof item.sense !== "string" ||
      item.targetPointPerceived !== true
    ) {
      throw new Error(
        "Perception Line Damage Area perception evidence is invalid",
      );
    }
    if (item.sense !== expectedSense || evidence.has(item.targetId)) {
      throw new Error(
        "Perception Line Damage Area perception evidence is invalid",
      );
    }
    evidence.set(item.targetId, item.targetPointPerceived);
  }
  if (
    evidence.size !== targetIds.length ||
    targetIds.some((targetId) => evidence.get(targetId) !== true)
  ) {
    throw new Error(
      "Perception Line Damage Area perception evidence must cover every target",
    );
  }
}

function getTargetCharacter(
  targetId: string,
  actorId: string,
  actorCharacter: CharacterDocument,
  targetCharacters: Readonly<Record<string, CharacterDocument>>,
): CharacterDocument {
  const character =
    targetId === actorId ? actorCharacter : targetCharacters[targetId];
  if (character === undefined) {
    throw new Error("Perception Line Damage Area target character is required");
  }
  return character;
}

function getTargetSummary(
  target: PowerDamagePerceptionAreaTargetResult,
  label: string,
  session: SessionState,
): EncounterDamagePerceptionAreaTargetSummary {
  const targetState = session.participants[target.targetId];
  if (targetState === undefined) {
    throw new Error(
      "Perception Line Damage Area target session state was lost",
    );
  }
  const base = {
    targetId: target.targetId,
    selected: target.selected,
    target: {
      label,
      damage: targetState.damage,
      damageResistancePenalty: getDamageResistancePenalty(targetState),
      conditions: targetState.conditions.map((condition) => condition.label),
    },
  };
  if (target.kind === "not-selected") {
    return { ...base, outcome: "not-selected" };
  }
  if (target.resistance === null) {
    return { ...base, outcome: "impervious" };
  }
  return {
    ...base,
    outcome: target.resistance.outcome,
    resistance: {
      outcome: target.resistance.outcome,
      total: target.resistance.check.total,
      difficultyClass: target.resistance.request.difficulty.value,
      degree: target.resistance.check.degree,
    },
  };
}

export function executeCharacterDamagePerceptionLineArea(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterDamagePerceptionLineAreaRequest,
  rollD20?: D20Roller,
): ExecuteCharacterDamagePerceptionLineAreaResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Perception Line Damage Area actor is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Perception Line Damage Area power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Perception Line Damage Area effect is required",
  );
  if (encounter.activeParticipantId !== actorId) {
    throw new Error(
      "Perception Line Damage Area actor must be the active participant",
    );
  }
  if (!encounter.participants[actorId] || !session.participants[actorId]) {
    throw new Error(
      "Perception Line Damage Area actor must belong to encounter and session",
    );
  }

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (power === undefined) {
    throw new Error(
      "Perception Line Damage Area power was not found on the actor sheet",
    );
  }
  const profile = getAreaProfile(power, effectId);
  const perception = getDamagePerceptionAreaProfile(power, effectId);
  const dimensions = getLineAreaDimensions(power, effectId);
  if (!isValidEncounterPosition(request.origin)) {
    throw new Error("Perception Line Damage Area origin position is required");
  }
  if (!isValidEncounterDirection(request.direction)) {
    throw new Error("Perception Line Damage Area direction is required");
  }

  const targetEntries = getAreaTargetEntries(encounter, session);
  if (targetEntries.length === 0) {
    throw new Error(
      "Perception Line Damage Area requires at least one character target",
    );
  }
  const targetIds = targetEntries.map((entry) => entry.targetId);
  const selectedTargetIds = validateDamagePerceptionSelection(
    power,
    effectId,
    targetIds,
    request.selection,
  );
  validatePerceptionEvidence(request, targetIds, perception.perceptionSense);
  const targets = targetEntries.map((entry) => {
    const spatial = assessAreaSpatialTarget(
      encounter, actorId, entry.targetId, request.origin,
      (position) => isWithinLineArea(request.origin, request.direction, position, dimensions.lengthFeet, dimensions.widthFeet),
      perception.perceptionBlockMode === "cover"
        ? { kind: "perception-cover" }
        : { kind: "perception-sense", sense: perception.perceptionSense },
    );
    if (spatial.status === "awaiting-map") throw new Error("Perception Line Damage Area target position is required");
    return {
      targetId: entry.targetId,
      spatialAssessment: spatial.status,
      selected: spatial.status === "verified" && selectedTargetIds.has(entry.targetId),
      targetCharacter: getTargetCharacter(
        entry.targetId,
        actorId,
        request.actorCharacter,
        request.targetCharacters,
      ),
    };
  });
  const engine = executePowerSavingThrowWithDamagePerceptionArea(
    encounter,
    session,
    {
      power,
      actorId,
      rule: { effectId, actionType: "standard" },
      modifiers: [],
      targets: targets.map(({ spatialAssessment: _displayOnly, ...target }) => target),
    },
    rollD20,
  );
  const spatialByTarget = new Map(targets.map((target) => [target.targetId, target.spatialAssessment]));
  const labels = new Map(
    targetEntries.map((entry) => [entry.targetId, entry.label]),
  );

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: {
      mode: "area-perception-line",
      actorId,
      powerId,
      effectId,
      origin: request.origin,
      direction: request.direction,
      ...dimensions,
      perceptionSense: perception.perceptionSense,
      perceptionBlockMode: perception.perceptionBlockMode,
      selective: modifierAppliesToEffect(power, effectId, "seletivo"),
      targets: engine.targets.map((target) => ({
        ...getTargetSummary(
          target,
          labels.get(target.targetId) ?? target.targetId,
          engine.session,
        ),
        spatialAssessment: spatialByTarget.get(target.targetId),
      })),
    },
    engine,
  };
}

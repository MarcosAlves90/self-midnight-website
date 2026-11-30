import { assessAreaSpatialTarget } from "./spatial-target-eligibility";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import {
  getBurstAreaDistanceFeet,
  isValidEncounterPosition,
  isWithinDistance,
  type EncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";
import { countModifierApplications, type Power } from "@/modules/powers";
import type { SessionState } from "@/modules/session-state";
import {
  executePowerSavingThrowWithDamagePerceptionArea,
  getDamagePerceptionAreaProfile,
  type PowerDamagePerceptionAreaBlockMode,
  type PowerDamagePerceptionAreaTargetResult,
  type PowerSavingThrowWithDamagePerceptionAreaResult,
} from "@/modules/power-uses";
import { getDamageResistancePenalty } from "./execute-character-damage-attack";

const AREA_MODIFIER_ID = "area";
const INCLUDE_SELF_MODIFIER_ID = "afeta-usuario";
const SELECTIVE_MODIFIER_ID = "seletivo";

export type EncounterDamagePerceptionAreaBlockMode =
  PowerDamagePerceptionAreaBlockMode;

export interface EncounterDamagePerceptionSelection {
  mode: "selective";
  targetIds: readonly string[];
}

export interface EncounterDamagePerceptionAreaOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "perception";
  areaShape: "burst";
  radiusFeet: number;
  perceptionSense: string;
  perceptionBlockMode: EncounterDamagePerceptionAreaBlockMode;
  selective: boolean;
}

export interface EncounterDamagePerceptionAreaTargetOption {
  participantId: string;
  label: string;
}

export interface EncounterDamagePerceptionAreaTargetSummary {
  targetId: string;
  selected: boolean;
  spatialAssessment?: "verified" | "outside-range" | "unavailable";
  outcome: "not-selected" | "impervious" | "resisted" | "failed";
  resistance?: {
    outcome: "resisted" | "failed";
    total: number;
    difficultyClass: number;
    degree: number;
  };
  target: {
    label: string;
    damage: number;
    damageResistancePenalty: number;
    conditions: readonly string[];
  };
}

export interface EncounterDamagePerceptionAreaSummary {
  mode: "area-perception";
  actorId: string;
  powerId: string;
  effectId: string;
  origin: EncounterPosition;
  radiusFeet: number;
  perceptionSense: string;
  perceptionBlockMode: EncounterDamagePerceptionAreaBlockMode;
  selective: boolean;
  targets: readonly EncounterDamagePerceptionAreaTargetSummary[];
}

export interface ExecuteCharacterDamagePerceptionAreaRequest {
  actorId: string;
  powerId: string;
  effectId: string;
  origin: EncounterPosition;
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

export interface ExecuteCharacterDamagePerceptionAreaResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterDamagePerceptionAreaSummary;
  engine: PowerSavingThrowWithDamagePerceptionAreaResult;
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
}

function getPowerLabel(power: Power, effectName: string): string {
  return power.name.trim() || effectName.trim() || "Dano em Área";
}

function modifierAppliesToEffect(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return countModifierApplications(power.modifiers, effectId, modifierId) > 0;
}

function getAreaProfile(power: Power, effectId: string) {
  if (modifierAppliesToEffect(power, effectId, INCLUDE_SELF_MODIFIER_ID)) {
    throw new Error(
      `Damage Perception Area modifier ${INCLUDE_SELF_MODIFIER_ID} is not supported by this flow`,
    );
  }
  return getDamagePerceptionAreaProfile(power, effectId);
}

export function validateDamagePerceptionSelection(
  power: Power,
  effectId: string,
  targetIds: readonly string[],
  selection: EncounterDamagePerceptionSelection | undefined,
): ReadonlySet<string> {
  const selective = modifierAppliesToEffect(
    power,
    effectId,
    SELECTIVE_MODIFIER_ID,
  );
  if (selective && selection === undefined) {
    throw new Error("Damage Perception Area Selective selection is required");
  }
  if (!selective && selection !== undefined) {
    throw new Error(
      "Damage Perception Area selection is only valid for Selective powers",
    );
  }
  if (selection === undefined) return new Set(targetIds);
  if (selection.mode !== "selective" || !Array.isArray(selection.targetIds)) {
    throw new Error("Damage Perception Area Selective selection is invalid");
  }
  const roster = new Set(targetIds);
  const selected = new Set<string>();
  for (const targetId of selection.targetIds) {
    if (
      typeof targetId !== "string" ||
      targetId.trim() === "" ||
      targetId !== targetId.trim() ||
      selected.has(targetId) ||
      !roster.has(targetId)
    ) {
      throw new Error(
        "Damage Perception Area Selective selection target is invalid",
      );
    }
    selected.add(targetId);
  }
  return selected;
}

export function listCharacterDamagePerceptionAreaOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterDamagePerceptionAreaOption[] {
  const options: EncounterDamagePerceptionAreaOption[] = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "dano") continue;
      try {
        const area = getAreaProfile(power, effect.id);
        options.push({
          powerId: power.id,
          effectId: effect.id,
          label: getPowerLabel(power, area.profile.effect.name),
          rank: area.profile.rank,
          range: "perception",
          areaShape: "burst",
          radiusFeet: getBurstAreaDistanceFeet(0),
          perceptionSense: area.perceptionSense,
          perceptionBlockMode: area.perceptionBlockMode,
          selective: modifierAppliesToEffect(
            power,
            effect.id,
            SELECTIVE_MODIFIER_ID,
          ),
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
): EncounterDamagePerceptionAreaTargetOption[] {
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
    return [{ participantId, label: participant.label }];
  });
}

function validatePerceptionEvidence(
  request: ExecuteCharacterDamagePerceptionAreaRequest,
  targetIds: readonly string[],
  expectedSense: string,
): void {
  if (typeof request.perception !== "object" || request.perception === null) {
    throw new Error("Damage Perception Area perception evidence is required");
  }
  if (request.perception.sense !== expectedSense) {
    throw new Error(
      "Damage Perception Area perception evidence sense is invalid",
    );
  }
  if (request.perception.originPerceived !== true) {
    throw new Error(
      "Damage Perception Area origin perception evidence is required",
    );
  }
  if (!Array.isArray(request.perception.targetEvidence)) {
    throw new Error(
      "Damage Perception Area perception evidence must be a list",
    );
  }
  const evidence = new Map<string, boolean>();
  for (const item of request.perception.targetEvidence) {
    if (typeof item !== "object" || item === null) {
      throw new Error("Damage Perception Area perception evidence is invalid");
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
      throw new Error("Damage Perception Area perception evidence is invalid");
    }
    if (
      typeof item.targetId !== "string" ||
      item.targetId.trim() === "" ||
      typeof item.sense !== "string" ||
      item.targetPointPerceived !== true
    ) {
      throw new Error("Damage Perception Area perception evidence is invalid");
    }
    if (item.sense !== expectedSense || evidence.has(item.targetId)) {
      throw new Error("Damage Perception Area perception evidence is invalid");
    }
    evidence.set(item.targetId, item.targetPointPerceived);
  }
  if (
    evidence.size !== targetIds.length ||
    targetIds.some((targetId) => evidence.get(targetId) !== true)
  ) {
    throw new Error(
      "Damage Perception Area perception evidence must cover every target",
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
    throw new Error("Damage Perception Area target character is required");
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
    throw new Error("Damage Perception Area target session state was lost");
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

export function executeCharacterDamagePerceptionArea(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterDamagePerceptionAreaRequest,
  rollD20?: (minimum?: number, maximum?: number) => number,
): ExecuteCharacterDamagePerceptionAreaResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Damage Perception Area actor is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Damage Perception Area power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Damage Perception Area effect is required",
  );
  if (encounter.activeParticipantId !== actorId) {
    throw new Error(
      "Damage Perception Area actor must be the active participant",
    );
  }
  if (!encounter.participants[actorId] || !session.participants[actorId]) {
    throw new Error(
      "Damage Perception Area actor must belong to encounter and session",
    );
  }

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (power === undefined) {
    throw new Error(
      "Damage Perception Area power was not found on the actor sheet",
    );
  }
  const area = getAreaProfile(power, effectId);
  if (!isValidEncounterPosition(request.origin)) {
    throw new Error("Damage Perception Area origin position is required");
  }

  const targetEntries = getAreaTargetEntries(encounter, session);
  if (targetEntries.length === 0) {
    throw new Error(
      "Damage Perception Area requires at least one character target",
    );
  }
  const targetIds = targetEntries.map((entry) => entry.participantId);
  const selectedTargetIds = validateDamagePerceptionSelection(
    power,
    effectId,
    targetIds,
    request.selection,
  );
  validatePerceptionEvidence(request, targetIds, area.perceptionSense);
  const radiusFeet = getBurstAreaDistanceFeet(
    countModifierApplications(power.modifiers, effectId, AREA_MODIFIER_ID) - 1,
  );
  const targets = targetEntries.map((entry) => {
    const spatial = assessAreaSpatialTarget(
      encounter, actorId, entry.participantId, request.origin,
      (position) => isWithinDistance(request.origin, position, radiusFeet),
      area.perceptionBlockMode === "cover"
        ? { kind: "perception-cover" }
        : { kind: "perception-sense", sense: area.perceptionSense },
    );
    if (spatial.status === "awaiting-map") throw new Error("Damage Perception Area target position is required");
    return {
      targetId: entry.participantId,
      spatialAssessment: spatial.status,
      selected:
        spatial.status === "verified" && selectedTargetIds.has(entry.participantId),
      targetCharacter: getTargetCharacter(
        entry.participantId,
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
    targetEntries.map((entry) => [entry.participantId, entry.label]),
  );

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: {
      mode: "area-perception",
      actorId,
      powerId,
      effectId,
      origin: request.origin,
      radiusFeet,
      perceptionSense: area.perceptionSense,
      perceptionBlockMode: area.perceptionBlockMode,
      selective: modifierAppliesToEffect(
        power,
        effectId,
        SELECTIVE_MODIFIER_ID,
      ),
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

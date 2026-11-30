import { isLineOfEffectBlocked as blockedOrigin } from "@/modules/encounter-state";
import { assessAreaSpatialTarget } from "./spatial-target-eligibility";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import {
  getBurstAreaDistanceFeet,
  getRangedShortRangeFeet,
  isValidEncounterPosition,
  isWithinDistance,
  type EncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import type { SessionState } from "@/modules/session-state";
import {
  executePowerSavingThrowWithDamageArea,
  type PowerDamageAreaTargetResult,
  type PowerSavingThrowWithDamageAreaResult,
} from "@/modules/power-uses";
import type { EncounterDamageAreaTargetSummary } from "./execute-character-damage-area";
import { getDamageResistancePenalty } from "./execute-character-damage-attack";

const AREA_MODIFIER_ID = "area";
const UNSUPPORTED_DAMAGE_AREA_MODIFIER_IDS = [
  "acurado",
  "multiataque",
  "dividido",
  "teleguiado",
  "efeito-secundario",
  "seletivo",
  "afeta-usuario",
] as const;

export interface EncounterDamageRangedAreaOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "ranged";
  areaShape: "burst";
  rangeFeet: number;
  radiusFeet: number;
}

export interface EncounterDamageRangedAreaSummary {
  mode: "area-ranged-burst";
  actorId: string;
  powerId: string;
  effectId: string;
  origin: EncounterPosition;
  rangeFeet: number;
  radiusFeet: number;
  targets: readonly EncounterDamageAreaTargetSummary[];
}

export interface ExecuteCharacterDamageRangedAreaRequest {
  actorId: string;
  powerId: string;
  effectId: string;
  origin: EncounterPosition;
  actorCharacter: CharacterDocument;
  targetCharacters: Readonly<Record<string, CharacterDocument>>;
}

export interface ExecuteCharacterDamageRangedAreaResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterDamageRangedAreaSummary;
  engine: PowerSavingThrowWithDamageAreaResult;
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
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

function getRangedAreaProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "dano") {
    throw new Error("selected power effect is not Damage");
  }
  if (
    profile.action !== "padrao" ||
    profile.range !== "distancia" ||
    profile.duration !== "instantaneo"
  ) {
    throw new Error("Ranged Damage Area profile is not supported by this flow");
  }
  if (
    countModifierApplications(power.modifiers, effectId, AREA_MODIFIER_ID) !== 1
  ) {
    throw new Error("Ranged Damage Area requires exactly one Area application");
  }
  const areaShape = getAreaOptions(power, effectId).areaShape;
  if (areaShape !== undefined && areaShape !== "burst") {
    throw new Error("Ranged Damage Area shape is not supported by this flow");
  }
  const unsupportedModifier = UNSUPPORTED_DAMAGE_AREA_MODIFIER_IDS.find(
    (modifierId) =>
      countModifierApplications(power.modifiers, effectId, modifierId) > 0,
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Ranged Damage Area modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Dano em Área";
}

export function listCharacterDamageRangedAreaOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterDamageRangedAreaOption[] {
  const options: EncounterDamageRangedAreaOption[] = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "dano") continue;
      try {
        const profile = getRangedAreaProfile(power, effect.id);
        options.push({
          powerId: power.id,
          effectId: effect.id,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: "ranged",
          areaShape: "burst",
          rangeFeet: getRangedShortRangeFeet(profile.rank),
          radiusFeet: getBurstAreaDistanceFeet(0),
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

function getTargetCharacter(
  targetId: string,
  actorId: string,
  actorCharacter: CharacterDocument,
  targetCharacters: Readonly<Record<string, CharacterDocument>>,
): CharacterDocument {
  const character =
    targetId === actorId ? actorCharacter : targetCharacters[targetId];
  if (character === undefined) {
    throw new Error("Ranged Damage Area target character is required");
  }
  return character;
}

function getTargetSummary(
  target: PowerDamageAreaTargetResult,
  label: string,
  session: SessionState,
): EncounterDamageAreaTargetSummary {
  const targetState = session.participants[target.targetId];
  if (targetState === undefined) {
    throw new Error("Ranged Damage Area target session state was lost");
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
    return { ...base, effectiveDamageRank: null };
  }
  return {
    ...base,
    dodge: {
      outcome: target.dodge.outcome,
      total: target.dodge.total,
      difficultyClass: target.dodge.dc,
      degree: target.dodge.degree,
      effectiveDamageRank: target.dodge.effectiveDamageRank,
    },
    effectiveDamageRank: target.effectiveDamageRank,
    ...(target.resistance === null
      ? {}
      : {
          resistance: {
            outcome: target.resistance.outcome,
            total: target.resistance.check.total,
            difficultyClass: target.resistance.request.difficulty.value,
            degree: target.resistance.check.degree,
          },
        }),
  };
}

export function executeCharacterDamageRangedArea(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterDamageRangedAreaRequest,
  rollD20?: D20Roller,
): ExecuteCharacterDamageRangedAreaResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Ranged Damage Area actor is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Ranged Damage Area power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Ranged Damage Area effect is required",
  );
  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Ranged Damage Area actor must be the active participant");
  }
  if (!encounter.participants[actorId] || !session.participants[actorId]) {
    throw new Error(
      "Ranged Damage Area actor must belong to encounter and session",
    );
  }

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (power === undefined) {
    throw new Error(
      "Ranged Damage Area power was not found on the actor sheet",
    );
  }
  const profile = getRangedAreaProfile(power, effectId);
  if (!isValidEncounterPosition(request.origin)) {
    throw new Error("Ranged Damage Area origin position is required");
  }
  const actorPosition = encounter.participants[actorId]?.position;
  if (!isValidEncounterPosition(actorPosition)) {
    throw new Error("Ranged Damage Area actor position is required");
  }

  const rangeFeet = getRangedShortRangeFeet(profile.rank);
  if (!isWithinDistance(actorPosition, request.origin, rangeFeet)) {
    throw new Error("Ranged Damage Area origin is outside the actor's range");
  }

  if (blockedOrigin(actorPosition, request.origin, encounter.lineOfEffectBlockers)) {
    throw new Error("A origem não está disponível para este efeito.");
  }
  const targetEntries = getAreaTargetEntries(encounter, session);
  if (targetEntries.length === 0) {
    throw new Error(
      "Ranged Damage Area requires at least one character target",
    );
  }
  const radiusFeet = getBurstAreaDistanceFeet(
    countModifierApplications(power.modifiers, effectId, AREA_MODIFIER_ID) - 1,
  );
  const targets = targetEntries.map((entry) => {
    const spatial = assessAreaSpatialTarget(
      encounter, actorId, entry.targetId, request.origin,
      (position) => isWithinDistance(request.origin, position, radiusFeet),
      { kind: "dodge-area" },
    );
    if (spatial.status === "awaiting-map") throw new Error("Ranged Damage Area target position is required");
    const selected = spatial.status === "verified";
    return {
      targetId: entry.targetId,
      selected,
      spatialAssessment: spatial.status,
      ...(spatial.status === "verified" && spatial.dodgeCoverBonus !== 0 ? { dodgeCoverBonus: spatial.dodgeCoverBonus } : {}),
      targetCharacter: getTargetCharacter(
        entry.targetId,
        actorId,
        request.actorCharacter,
        request.targetCharacters,
      ),
    };
  });
  const engine = executePowerSavingThrowWithDamageArea(
    encounter,
    session,
    {
      power,
      actorId,
      rule: { effectId, actionType: "standard" },
      areaRange: "ranged",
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
      mode: "area-ranged-burst",
      actorId,
      powerId,
      effectId,
      origin: request.origin,
      rangeFeet,
      radiusFeet,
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

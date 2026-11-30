import { assessAreaSpatialTarget } from "./spatial-target-eligibility";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import {
  getConeAreaDistanceFeet,
  isValidEncounterDirection,
  isValidEncounterPosition,
  isWithinConeArea,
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
const INCLUDE_SELF_MODIFIER_ID = "afeta-usuario";
const UNSUPPORTED_DAMAGE_AREA_MODIFIER_IDS = [
  "acurado",
  "multiataque",
  "dividido",
  "teleguiado",
  "efeito-secundario",
  "seletivo",
] as const;

export interface EncounterDamageCloseConeAreaOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: "close";
  areaShape: "cone";
  widthFeet: number;
  lengthFeet: number;
  includeSelf: boolean;
}

export interface EncounterDamageCloseConeAreaSummary {
  mode: "area-close-cone";
  actorId: string;
  powerId: string;
  effectId: string;
  origin: EncounterPosition;
  direction: EncounterPosition;
  widthFeet: number;
  lengthFeet: number;
  includeSelf: boolean;
  targets: readonly EncounterDamageAreaTargetSummary[];
}

export interface ExecuteCharacterDamageCloseConeAreaRequest {
  actorId: string;
  powerId: string;
  effectId: string;
  direction: EncounterPosition;
  actorCharacter: CharacterDocument;
  targetCharacters: Readonly<Record<string, CharacterDocument>>;
}

export interface ExecuteCharacterDamageCloseConeAreaResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterDamageCloseConeAreaSummary;
  engine: PowerSavingThrowWithDamageAreaResult;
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
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "dano") {
    throw new Error("selected power effect is not Damage");
  }
  if (
    profile.action !== "padrao" ||
    profile.range !== "perto" ||
    profile.duration !== "instantaneo"
  ) {
    throw new Error(
      "Close Cone Damage Area profile is not supported by this flow",
    );
  }
  if (
    countModifierApplications(power.modifiers, effectId, AREA_MODIFIER_ID) !== 1
  ) {
    throw new Error(
      "Close Cone Damage Area requires exactly one Area application",
    );
  }
  if (getAreaOptions(power, effectId).areaShape !== "cone") {
    throw new Error("Close Cone Damage Area requires the Cone shape");
  }
  const unsupportedModifier = UNSUPPORTED_DAMAGE_AREA_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      "Close Cone Damage Area modifier " +
        unsupportedModifier +
        " is not supported by this flow",
    );
  }
  return profile;
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Dano em Área Cone";
}

export function listCharacterDamageCloseConeAreaOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterDamageCloseConeAreaOption[] {
  const options: EncounterDamageCloseConeAreaOption[] = [];
  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "dano") continue;
      try {
        const profile = getAreaProfile(power, effect.id);
        const distanceFeet = getConeAreaDistanceFeet(
          countModifierApplications(
            power.modifiers,
            effect.id,
            AREA_MODIFIER_ID,
          ) - 1,
        );
        options.push({
          powerId: power.id,
          effectId: effect.id,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: "close",
          areaShape: "cone",
          widthFeet: distanceFeet,
          lengthFeet: distanceFeet,
          includeSelf: modifierAppliesToEffect(
            power,
            effect.id,
            INCLUDE_SELF_MODIFIER_ID,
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
  actorId: string,
  includeSelf: boolean,
): { targetId: string; label: string }[] {
  return encounter.initiativeOrder.flatMap((participantId) => {
    if (participantId === actorId && !includeSelf) return [];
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
    throw new Error("Close Cone Damage Area target character is required");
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
    throw new Error("Close Cone Damage Area target session state was lost");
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

export function executeCharacterDamageCloseConeArea(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterDamageCloseConeAreaRequest,
  rollD20?: D20Roller,
): ExecuteCharacterDamageCloseConeAreaResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Close Cone Damage Area actor is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Close Cone Damage Area power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Close Cone Damage Area effect is required",
  );
  if (encounter.activeParticipantId !== actorId) {
    throw new Error(
      "Close Cone Damage Area actor must be the active participant",
    );
  }
  if (!encounter.participants[actorId] || !session.participants[actorId]) {
    throw new Error(
      "Close Cone Damage Area actor must belong to encounter and session",
    );
  }

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (power === undefined) {
    throw new Error(
      "Close Cone Damage Area power was not found on the actor sheet",
    );
  }
  getAreaProfile(power, effectId);
  const includeSelf = modifierAppliesToEffect(
    power,
    effectId,
    INCLUDE_SELF_MODIFIER_ID,
  );
  if (!isValidEncounterDirection(request.direction)) {
    throw new Error("Close Cone Damage Area direction is required");
  }
  const origin = encounter.participants[actorId]?.position;
  if (!isValidEncounterPosition(origin)) {
    throw new Error("Close Cone Damage Area actor origin position is required");
  }

  const targetEntries = getAreaTargetEntries(
    encounter,
    session,
    actorId,
    includeSelf,
  );
  if (targetEntries.length === 0) {
    throw new Error(
      "Close Cone Damage Area requires at least one character target",
    );
  }
  const distanceFeet = getConeAreaDistanceFeet(
    countModifierApplications(power.modifiers, effectId, AREA_MODIFIER_ID) - 1,
  );
  const targets = targetEntries.map((entry) => {
    const spatial = assessAreaSpatialTarget(
      encounter, actorId, entry.targetId, origin,
      (position) => isWithinConeArea(origin, request.direction, position, distanceFeet, distanceFeet),
      { kind: "dodge-area" },
    );
    if (spatial.status === "awaiting-map") throw new Error("Close Cone Damage Area target position is required");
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
      areaRange: "close",
      areaShape: "cone",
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
      mode: "area-close-cone",
      actorId,
      powerId,
      effectId,
      origin,
      direction: request.direction,
      widthFeet: distanceFeet,
      lengthFeet: distanceFeet,
      includeSelf,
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

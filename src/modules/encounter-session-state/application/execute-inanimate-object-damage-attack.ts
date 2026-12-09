import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { getEncounterObjectToughness } from "./project-object-toughness";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import {
  createCharacterDefenseTarget,
  resolveSavingThrow,
  type AttackTarget,
  type SavingThrowResolution,
} from "@/modules/combat-resolution";
import type { D20Roller, CheckModifier } from "@/modules/check-resolution";
import type { EncounterState } from "@/modules/encounter-state";
import {
  applySessionEvent,
  getInanimateObjectDamageStatus,
  type InanimateObjectDamageIntent,
  type InanimateObjectProfile,
  type SessionEvent,
  type SessionState,
} from "@/modules/session-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerAttack,
  type PowerAttackUseResult,
} from "@/modules/power-uses";
import {
  getDamageResistancePenalty,
  type EncounterDamageAttackSummary,
} from "./execute-character-damage-attack";

const ACCURATE_MODIFIER_ID = "acurado";
const IMPROVED_SMASH_ADVANTAGE_ID = "quebrar_aprimorado";
const UNSUPPORTED_DAMAGE_MODIFIER_IDS = [
  "area",
  "multiataque",
  "dividido",
  "teleguiado",
  "efeito-secundario",
] as const;

export type EncounterObjectAttackMode =
  | "finishing-routine"
  | "finishing-normal"
  | "smash";

export interface ExecuteInanimateObjectDamageAttackRequest {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  objectAttackMode: EncounterObjectAttackMode;
  intent: InanimateObjectDamageIntent;
  actorCharacter: CharacterDocument;
  holderCharacter?: CharacterDocument;
}

export interface EncounterObjectDamageDetails {
  attackMode: EncounterObjectAttackMode;
  intent: InanimateObjectDamageIntent;
  effectiveToughness: number;
  structuralState: ReturnType<typeof getInanimateObjectDamageStatus>;
  holderParticipantId?: string;
  holderDefenseClass?: number;
  attackPenalty: number;
}

export type EncounterObjectDamageAttackSummary = Omit<
  EncounterDamageAttackSummary,
  "target"
> & {
  object: EncounterObjectDamageDetails;
  target: EncounterDamageAttackSummary["target"];
};

export interface InanimateObjectDamageAttackEngineResult {
  attack: PowerAttackUseResult;
  resistance: SavingThrowResolution | null;
  events: readonly SessionEvent[];
}

export interface ExecuteInanimateObjectDamageAttackResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterObjectDamageAttackSummary;
  engine: InanimateObjectDamageAttackEngineResult;
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
}

function assertObjectAttackMode(
  value: unknown,
): asserts value is EncounterObjectAttackMode {
  if (
    value !== "finishing-routine" &&
    value !== "finishing-normal" &&
    value !== "smash"
  ) {
    throw new Error("object attack mode is invalid");
  }
}

function assertDamageIntent(
  value: unknown,
): asserts value is InanimateObjectDamageIntent {
  if (value !== "damage" && value !== "bend-break-destroy") {
    throw new Error("object damage intent is invalid");
  }
}

function getAttributeRank(
  character: CharacterDocument,
  attributeId: "LUT" | "DES",
): number {
  const attribute = character.attributes.find(
    (candidate) => candidate.id === attributeId,
  );
  if (!attribute || !Number.isInteger(attribute.value)) {
    throw new Error(`character ${attributeId} rank must be an integer`);
  }
  return attribute.value;
}

function modifierAppliesToEffect(
  power: Power,
  effectId: string,
  modifierId: string,
): boolean {
  return countModifierApplications(power.modifiers, effectId, modifierId) > 0;
}

function getSupportedDamageProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia" } {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "dano") {
    throw new Error("selected power effect is not Damage");
  }
  if (profile.action !== "padrao") {
    throw new Error("Damage attack action is not supported by this flow");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Damage attack duration is not supported by this flow");
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error("Damage attack range is not supported by this flow");
  }
  const unsupportedModifier = UNSUPPORTED_DAMAGE_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Damage attack modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  return profile as PowerEffectProfile & { range: "perto" | "distancia" };
}

function getObjectProfile(
  session: SessionState,
  targetId: string,
): InanimateObjectProfile {
  const participant = session.participants[targetId];
  if (participant?.kind !== "object") {
    throw new Error("Damage attack target must be an inanimate object");
  }
  if (participant.objectProfile === undefined) {
    throw new Error("inanimate object target requires a material profile");
  }
  return participant.objectProfile;
}

function createAttackModifiers(
  power: Power,
  effectId: string,
  character: CharacterDocument,
  range: "perto" | "distancia",
  attackPenalty: number,
  rank: number, session: SessionState, participantId: string,
): CheckModifier[] {
  const modifiers: CheckModifier[] = [
    {
      label: range === "perto" ? "Luta" : "Destreza",
      value: getAttributeRank(character, range === "perto" ? "LUT" : "DES"),
    },
  ];
  const accurateRanks = countModifierApplications(
    power.modifiers,
    effectId,
    ACCURATE_MODIFIER_ID,
  );
  if (accurateRanks > 0) {
    modifiers.push({ label: "Acurado", value: accurateRanks * 2 });
  }
  modifiers.push(...linkedSheetAttackModifiers({ character, power, effectId, range, rank, permanentBase: modifiers, session, participantId }));
  if (attackPenalty !== 0) {
    modifiers.push({ label: "Smash", value: attackPenalty });
  }
  return modifiers;
}

export function getObjectDamageFailureDegrees(resistance: SavingThrowResolution): number {
  if (resistance.outcome !== "failed") return 0;
  return Math.min(4, Math.max(1, Math.abs(resistance.check.degree)));
}

function getObjectTargetState(
  session: SessionState,
  targetId: string,
): NonNullable<SessionState["participants"][string]> {
  const target = session.participants[targetId];
  if (target === undefined) {
    throw new Error("Damage attack target session state was lost");
  }
  return target;
}

export function executeInanimateObjectDamageAttack(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteInanimateObjectDamageAttackRequest,
  rollD20?: D20Roller,
): ExecuteInanimateObjectDamageAttackResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Damage attack actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Damage attack target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Damage attack power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Damage attack effect is required",
  );
  assertObjectAttackMode(request.objectAttackMode);
  assertDamageIntent(request.intent);

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Damage attack actor must be the active participant");
  }
  if (actorId === targetId) {
    throw new Error("Damage attack target must be another participant");
  }
  const actorParticipant = encounter.participants[actorId];
  const objectParticipant = encounter.participants[targetId];
  if (!actorParticipant || !objectParticipant) {
    throw new Error("Damage attack participants must belong to the encounter");
  }
  if (objectParticipant.kind !== "object") {
    throw new Error("Damage attack target must be an inanimate object");
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error("Damage attack participants must belong to the session");
  }
  if (
    actorParticipant.characterId !== undefined &&
    actorParticipant.characterId !== request.actorCharacter.id
  ) {
    throw new Error(
      "Damage attack actor sheet does not match encounter identity",
    );
  }

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (!power) {
    throw new Error("Damage attack power was not found on the actor sheet");
  }
  const profile = getSupportedDamageProfile(power, effectId);
  const objectProfile = getObjectProfile(session, targetId);
  const heldByParticipantId = objectParticipant.heldByParticipantId;
  const isFinishing =
    request.objectAttackMode === "finishing-routine" ||
    request.objectAttackMode === "finishing-normal";

  if (isFinishing) {
    if (heldByParticipantId !== undefined) {
      throw new Error(
        "Finishing Attack is only valid for an object without a bearer",
      );
    }
    if (profile.range !== "perto") {
      throw new Error("Finishing Attack requires a close-range Damage effect");
    }
  } else if (heldByParticipantId === undefined) {
    throw new Error("Smash requires an object held or worn by a character");
  }

  let targetDefense: AttackTarget;
  let holderDefenseClass: number | undefined;
  let attackPenalty = 0;
  if (isFinishing) {
    targetDefense = {
      label: "Objeto",
      value: 10,
      kind: "defesa",
      defenseless: true,
    };
  } else {
    const holderId = heldByParticipantId;
    if (holderId === undefined || holderId === actorId) {
      throw new Error("Smash holder must be another character participant");
    }
    const holderParticipant = encounter.participants[holderId];
    if (!holderParticipant || holderParticipant.kind === "object") {
      throw new Error("Smash holder must be a character participant");
    }
    if (holderParticipant.characterId === undefined) {
      throw new Error("Smash holder must have a character sheet");
    }
    if (request.holderCharacter === undefined) {
      throw new Error("Smash holder character is required");
    }
    if (request.holderCharacter.id !== holderParticipant.characterId) {
      throw new Error("Smash holder sheet does not match encounter identity");
    }
    if (!session.participants[holderId]) {
      throw new Error("Smash holder must belong to the session");
    }
    targetDefense = createCharacterDefenseTarget({
      character: request.holderCharacter,
      defense: profile.range === "perto" ? "aparar" : "esquiva",
      session,
      participantId: holderId,
    });
    holderDefenseClass = targetDefense.value;
    if (
      objectParticipant.objectAttachment !== "worn" &&
      !hasPositiveAdvantage(
        request.actorCharacter.advantages,
        IMPROVED_SMASH_ADVANTAGE_ID,
      )
    ) {
      attackPenalty = -5;
    }
  }

  const attack = executePowerAttack(
    encounter,
    {
      power,
      actorId,
      targetId,
      rule: {
        effectId,
        actionType: "standard",
        ...(isFinishing
          ? {
              defenselessMode:
                request.objectAttackMode === "finishing-routine"
                  ? ("routine" as const)
                  : ("normal" as const),
            }
          : {}),
      },
      modifiers: createAttackModifiers(
        power,
        effectId,
        request.actorCharacter,
        profile.range,
        attackPenalty, profile.rank, session, actorId,
      ),
      targetDefense,
      ...(profile.range === "perto" ? { checkTrait: "fighting" as const } : {}),
    },
    rollD20,
    session,
  );

  const sessionAfterAttack = attack.execution.session ?? session;
  let finalSession = sessionAfterAttack;
  let resistance: SavingThrowResolution | null = null;
  const events: SessionEvent[] = [...attack.execution.sessionEvents];
  if (attack.execution.resolution.outcome === "hit") {
    const initialPenalty = getDamageResistancePenalty(
      sessionAfterAttack.participants[targetId],
    );
    resistance = resolveSavingThrow(
      {
        attackerId: actorId,
        targetId,
        effectId,
        save: "resistencia",
        modifiers: [
          {
            label: "Resistência",
            value: getEncounterObjectToughness(encounter, session, targetId, objectProfile),
          },
          ...(initialPenalty === 0
            ? []
            : [
                {
                  label: "Dano: penalidade de Resistência",
                  value: initialPenalty,
                },
              ]),
        ],
        difficulty: {
          label: "CD de Resistência",
          value: profile.rank + 15 + (attack.execution.criticalHit ? 5 : 0),
          kind: "cd",
        },
      },
      rollD20,
    );
    if (resistance.outcome === "failed") {
      const event: SessionEvent = {
        type: "adjudicate-object-damage",
        participantId: targetId,
        intent: request.intent,
        failureDegrees: getObjectDamageFailureDegrees(resistance),
        source: "toughness-check",
      };
      finalSession = applySessionEvent(finalSession, event).state;
      events.push(event);
    }
  }

  const targetState = getObjectTargetState(finalSession, targetId);
  const structuralState = getInanimateObjectDamageStatus(targetState);
  return {
    encounter: attack.execution.encounter,
    session: finalSession,
    summary: {
      actorId,
      targetId,
      powerId,
      effectId,
      outcome: attack.execution.resolution.outcome,
      attackTotal: attack.execution.resolution.check.total,
      defenseClass: targetDefense.value,
      criticalHit: attack.execution.criticalHit,
      ...(resistance === null
        ? {}
        : {
            resistance: {
              outcome: resistance.outcome,
              total: resistance.check.total,
              difficultyClass: resistance.request.difficulty.value,
              degree: resistance.check.degree,
            },
          }),
      object: {
        attackMode: request.objectAttackMode,
        intent: request.intent,
        effectiveToughness: getEncounterObjectToughness(encounter, session, targetId, objectProfile),
        structuralState,
        ...(heldByParticipantId === undefined
          ? {}
          : { holderParticipantId: heldByParticipantId }),
        ...(holderDefenseClass === undefined ? {} : { holderDefenseClass }),
        attackPenalty,
      },
      target: {
        damage: targetState.damage,
        damageResistancePenalty: getDamageResistancePenalty(targetState),
        conditions: targetState.conditions.map((condition) => condition.label),
      },
    },
    engine: { attack, resistance, events },
  };
}

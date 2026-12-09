import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { arePositionsAdjacent } from "@/modules/encounter-state/domain/area-geometry";
import { assertNoAttackTradeoffForProfile } from "../../session-state/domain/attack-tradeoff-stance";
import { withGrabCheckConditions } from "./grab-check-conditions";
import { getEncounterManeuverDefenseFlags } from "./maneuver-defense-flags";
import { consumeEncounterFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { resolveMaintainedAimBonus } from "./aim-attack-circumstance";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import { createCharacterDefenseTarget } from "@/modules/combat-resolution";
import {
  hasPowerAttackAdvantage,
  resolvePowerAttackTradeoff,
} from "@/modules/advantages";
import {
  declarePowerAttackManeuver,
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerMultiattackWithDamageResistance,
  type PowerMultiattackDamageResult,
} from "@/modules/power-uses";
import type { CheckModifier, D20Roller } from "@/modules/check-resolution";
import { getImprovedCriticalThreatMinimum } from "@/modules/advantages/domain/combat-advantage-profile";
import {
  collectSessionAttackModifiers,
  consumeTemporaryModifiersForCheck,
  type SessionEvent,
  type SessionState,
} from "@/modules/session-state";
import {
  getDamageResistancePenalty,
  type EncounterDamageAttackRange,
} from "./execute-character-damage-attack";

const MULTIATTACK_MODIFIER_ID = "multiataque";
const ACCURATE_MODIFIER_ID = "acurado";
const UNSUPPORTED_MULTIATTACK_MODIFIER_IDS = [
  "area",
  "teleguiado",
  "efeito-secundario",
  "dividido",
] as const;

export interface EncounterDamageMultiattackOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: EncounterDamageAttackRange;
}

export interface ExecuteCharacterDamageMultiattackRequest {
  actorId: string;
  targetIds: readonly string[];
  powerId: string;
  effectId: string;
  powerAttackPenalty?: number;
  actorCharacter: CharacterDocument;
  targetCharacters: Readonly<Record<string, CharacterDocument>>;
}

export interface EncounterDamageMultiattackTargetSummary {
  targetId: string;
  outcome: "hit" | "miss";
  attackTotal: number;
  defenseClass: number;
  criticalHit: boolean;
  resistance?: {
    outcome: "resisted" | "failed";
    total: number;
    difficultyClass: number;
    degree: number;
  };
  target: {
    damage: number;
    damageResistancePenalty: number;
    conditions: readonly string[];
  };
}

export interface EncounterDamageMultiattackSummary {
  mode: "multiattack";
  actorId: string;
  powerId: string;
  effectId: string;
  powerAttackPenalty: number;
  effectiveDamageRank: number;
  targetIds: readonly string[];
  attacks: readonly EncounterDamageMultiattackTargetSummary[];
}

export interface ExecuteCharacterDamageMultiattackResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterDamageMultiattackSummary;
  engine: PowerMultiattackDamageResult;
}

function normalizeRequiredString(value: string, message: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(message);
  return normalized;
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

function getSupportedMultiattackDamageProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia" } {
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "dano") {
    throw new Error("selected power effect is not Damage");
  }
  if (profile.action !== "padrao") {
    throw new Error("Multiattack Damage requires a standard action");
  }
  if (profile.duration !== "instantaneo") {
    throw new Error("Multiattack Damage requires instant duration");
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error("Multiattack Damage range is not supported by this flow");
  }
  if (
    countModifierApplications(
      power.modifiers,
      effectId,
      MULTIATTACK_MODIFIER_ID,
    ) !== 1
  ) {
    throw new Error(
      "Multiattack Damage requires exactly one multiataque modifier",
    );
  }
  const unsupportedModifier = UNSUPPORTED_MULTIATTACK_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Multiattack Damage modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }
  return profile as PowerEffectProfile & { range: "perto" | "distancia" };
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Dano Multiataque";
}

export function listCharacterDamageMultiattackOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterDamageMultiattackOption[] {
  const options: EncounterDamageMultiattackOption[] = [];

  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "dano") continue;
      try {
        const profile = getSupportedMultiattackDamageProfile(power, effect.id);
        options.push({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: profile.range === "perto" ? "close" : "ranged",
        });
      } catch {
        // Unsupported targeting combinations remain unavailable until a
        // dedicated boundary defines their complete semantics.
      }
    }
  }

  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

function assertLinkedCharacter(
  encounter: EncounterState,
  participantId: string,
  character: CharacterDocument,
  message: string,
): void {
  const participant = encounter.participants[participantId];
  if (!participant?.characterId) {
    throw new Error(message);
  }
  if (
    character.id !== participant.characterId ||
    character.userId !== getEncounterParticipantUserId(participant)
  ) {
    throw new Error(message);
  }
}

function createTargetSummary(
  result: PowerMultiattackDamageResult["attacks"][number],
  session: SessionState,
): EncounterDamageMultiattackTargetSummary {
  const targetState = session.participants[result.targetId];
  if (!targetState) {
    throw new Error("Multiattack Damage target session state was lost");
  }

  return {
    targetId: result.targetId,
    outcome: result.attack.resolution.outcome,
    attackTotal: result.attack.resolution.check.total,
    defenseClass: result.attack.resolution.request.targetDefense.value,
    criticalHit: result.attack.criticalHit,
    ...(result.resistance === null
      ? {}
      : {
          resistance: {
            outcome: result.resistance.outcome,
            total: result.resistance.check.total,
            difficultyClass: result.resistance.request.difficulty.value,
            degree: result.resistance.check.degree,
          },
        }),
    target: {
      damage: targetState.damage,
      damageResistancePenalty: getDamageResistancePenalty(targetState),
      conditions: targetState.conditions.map((condition) => condition.label),
    },
  };
}

export function executeCharacterDamageMultiattack(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterDamageMultiattackRequest,
  rollD20?: D20Roller,
): ExecuteCharacterDamageMultiattackResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Multiattack Damage actor is required",
  );
  assertNoAttackTradeoffForProfile(session, actorId);
  const powerId = normalizeRequiredString(
    request.powerId,
    "Multiattack Damage power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Multiattack Damage effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Multiattack Damage actor must be the active participant");
  }
  if (!encounter.participants[actorId] || !session.participants[actorId]) {
    throw new Error("Multiattack Damage actor must belong to the session");
  }
  assertLinkedCharacter(
    encounter,
    actorId,
    request.actorCharacter,
    "Multiattack Damage actor character is not linked to the participant",
  );
  if (!Array.isArray(request.targetIds) || request.targetIds.length < 2) {
    throw new Error("Multiattack Damage requires at least two targets");
  }

  const targetIds = request.targetIds.map((targetId) =>
    normalizeRequiredString(targetId, "Multiattack Damage target is required"),
  );
  const uniqueTargetIds = new Set(targetIds);
  if (uniqueTargetIds.size !== targetIds.length) {
    throw new Error("Multiattack Damage target ids must be unique");
  }

  for (const targetId of targetIds) {
    if (targetId === actorId) {
      throw new Error("Multiattack Damage target must be another participant");
    }
    if (!encounter.participants[targetId] || !session.participants[targetId]) {
      throw new Error(
        "Multiattack Damage targets must belong to the encounter session",
      );
    }
    const targetCharacter = request.targetCharacters[targetId];
    if (!targetCharacter) {
      throw new Error("Multiattack Damage target character is required");
    }
    assertLinkedCharacter(
      encounter,
      targetId,
      targetCharacter,
      "Multiattack Damage target character is not linked to the participant",
    );
  }

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (!power) {
    throw new Error(
      "Multiattack Damage power was not found on the actor sheet",
    );
  }
  const profile = getSupportedMultiattackDamageProfile(power, effectId);
  const isClose = profile.range === "perto";
  const attackAbility = isClose ? "LUT" : "DES";
  const attackAbilityLabel = isClose ? "Luta" : "Destreza";
  const attackModifiers = [
    {
      label: attackAbilityLabel,
      value: getAttributeRank(request.actorCharacter, attackAbility),
    },
  ];
  const accurateRanks = countModifierApplications(
    power.modifiers,
    effectId,
    ACCURATE_MODIFIER_ID,
  );
  if (accurateRanks > 0) {
    attackModifiers.push({
      label: "Acurado",
      value: accurateRanks * 2,
    });
  }
  attackModifiers.push(...linkedSheetAttackModifiers({
    character: request.actorCharacter, power, effectId, range: isClose ? "perto" : "distancia",
    rank: profile.rank, permanentBase: attackModifiers, session, participantId: actorId,
  }));

  const activePowerAttackPenalty =
    encounter.participants[actorId]?.powerAttackManeuver?.penalty;
  if (
    activePowerAttackPenalty !== undefined &&
    request.powerAttackPenalty !== undefined &&
    request.powerAttackPenalty !== activePowerAttackPenalty
  ) {
    throw new Error("Power Attack cannot be changed before the next turn");
  }
  const targetAttackModifiers = new Map<string, readonly CheckModifier[]>();
  const attackModifierEvents: SessionEvent[] = [];
  const targetAttackBonuses: number[] = [];
  let sessionAfterAttackModifiers = session;
  for (const targetId of targetIds) {
    const sessionModifiers = collectSessionAttackModifiers(
      withGrabCheckConditions(encounter, sessionAfterAttackModifiers, actorId, "ataque", isClose ? "fighting" : undefined),
      {
        attackerId: actorId,
        targetId,
        adjacent: arePositionsAdjacent(
          encounter.participants[actorId]?.position,
          encounter.participants[targetId]?.position,
        ),
        range: isClose ? "close" : "ranged",
        ...(isClose ? { checkTrait: "fighting" as const } : {}),
      },
    );
    const aid = consumeTemporaryModifiersForCheck(
      sessionAfterAttackModifiers,
      actorId,
      "ataque",
      [targetId],
      "aid",
    );
    sessionAfterAttackModifiers = aid.state;
    const modifiers = [...sessionModifiers, ...aid.modifiers];
    targetAttackModifiers.set(targetId, modifiers);
    attackModifierEvents.push(...aid.events);
    targetAttackBonuses.push(
      [...attackModifiers, ...modifiers].reduce(
        (total, modifier) => total + modifier.value,
        0,
      ),
    );
  }
  const tradeoff = resolvePowerAttackTradeoff({
    attackBonus: Math.min(...targetAttackBonuses),
    effectRank: profile.rank,
    hasPowerAttack: hasPowerAttackAdvantage(request.actorCharacter.advantages),
    selectedPenalty:
      activePowerAttackPenalty ?? request.powerAttackPenalty ?? 0,
  });
  const attackEncounter =
    activePowerAttackPenalty === undefined && tradeoff.attackPenalty > 0
      ? declarePowerAttackManeuver(encounter, actorId, tradeoff.attackPenalty, session)
      : encounter;
  const effectivePower: Power =
    tradeoff.attackPenalty === 0
      ? power
      : {
          ...power,
          effectOptions: {
            ...(power.effectOptions ?? {}),
            [effectId]: {
              ...(power.effectOptions?.[effectId] ?? {}),
              rank: tradeoff.effectRank,
            },
          },
        };
  if (tradeoff.attackPenalty > 0) {
    attackModifiers.push({
      label: "Ataque Poderoso",
      value: -tradeoff.attackPenalty,
    });
  }

  const aim = resolveMaintainedAimBonus(
    encounter, actorId, targetIds[0], isClose ? "close" : "ranged", request.actorCharacter.advantages,
  );
  const resolvedEngine = executePowerMultiattackWithDamageResistance(
    consumeEncounterFeint(attackEncounter, actorId, targetIds),
    sessionAfterAttackModifiers,
    {
      power: effectivePower,
      actorId,
      rule: { effectId, actionType: "standard" },
      modifiers: attackModifiers,
      criticalThreatMinimum: getImprovedCriticalThreatMinimum(request.actorCharacter.advantages, { powerId, effectId }),
      targets: targetIds.map((targetId) => {
        const targetCharacter = request.targetCharacters[targetId];
        const targetDefense = createCharacterDefenseTarget({
          character: targetCharacter,
          defense: isClose ? "aparar" : "esquiva",
          session: sessionAfterAttackModifiers,
          participantId: targetId,
          ...getEncounterManeuverDefenseFlags(encounter, actorId, targetId, targetId === targetIds[0]),
        });
        return {
          targetId,
          targetDefense,
          resistanceModifiers: [],
          targetCharacter,
          modifiers: [
          ...(targetAttackModifiers.get(targetId) ?? []),
          ...(targetId === targetIds[0] && aim ? [aim] : []),
        ],
        };
      }),
      criticalEffect: "increased-effect",
      ...(isClose ? { checkTrait: "fighting" as const } : {}),
    },
    rollD20,
  );
  const engine: PowerMultiattackDamageResult = {
    ...resolvedEngine,
    events: [...attackModifierEvents, ...resolvedEngine.events],
  };

  return {
    encounter: engine.encounter,
    session: engine.session,
    summary: {
      mode: "multiattack",
      actorId,
      powerId,
      effectId,
      powerAttackPenalty: tradeoff.attackPenalty,
      effectiveDamageRank: tradeoff.effectRank,
      targetIds,
      attacks: engine.attacks.map((attack) =>
        createTargetSummary(attack, engine.session),
      ),
    },
    engine,
  };
}

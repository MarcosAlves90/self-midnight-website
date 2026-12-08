import { canUseEncounterMinionRoutine } from "@/modules/encounter-state/domain/takedown";
import { getProjectedPowerLevelCheckedAttackAdvantage } from "./check-projected-attack-power-level";
import { applyPreparedDeflect } from "./execute-deflect";
import { assertIndividualOffensiveUseAvailable } from "@/modules/powers/domain/linked-offensive-profile";
import { arePositionsAdjacent } from "@/modules/encounter-state/domain/area-geometry";
import { countAttackConcentrationApplications } from "@/modules/power-uses/domain/attack-concentration-profile";
import { assessDirectSpatialTarget, getDirectPowerRangeProfile } from "./spatial-target-eligibility";
import {
  getImprovedCriticalThreatMinimum,
} from "../../advantages/domain/combat-advantage-profile";
import type { AttackTradeoffChoice } from "../../advantages/domain/attack-tradeoff";
import { resolveEncounterAttackTradeoff } from "./resolve-encounter-attack-tradeoff";
import { createConcentrationWeakenRecord } from "@/modules/power-uses/domain/concentration-weaken-ledger";
import { createConcentrationPowerWeakenRequest } from "@/modules/power-uses/domain/execute-concentration-power-weaken";
import { withGrabCheckConditions } from "./grab-check-conditions";
import { getEncounterGrabDefense } from "@/modules/encounter-state/domain/grab-maneuver";
import {
  consumeEncounterFeint,
  isVulnerableToFeint,
} from "@/modules/encounter-state/domain/feint-maneuver";
import { resolveMaintainedAimBonus } from "./aim-attack-circumstance";
import { requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterDocument } from "@/lib/types/character";
import {
  hasPowerAttackAdvantage,
  resolvePowerAttackTradeoff,
} from "@/modules/advantages";
import {
  createCharacterDefenseTarget,
  type SavingThrowKind,
} from "@/modules/combat-resolution";
import {
  applyEncounterEvent,
  declarePowerAttackManeuver,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
  type PowerEffectProfile,
} from "@/modules/powers";
import {
  executePowerAttackWithWeakenOutcome,
  type PowerAttackWithWeakenOutcomeResult,
} from "@/modules/power-uses";
import { getWeakenResistance } from "@/modules/power-uses/domain/weaken-resolution";
import { getWeakenDefenseTargetInvestment } from "@/modules/character-defense/domain/project-character-defenses";
import type { D20Roller } from "@/modules/check-resolution";
import {
  applySessionEvent,
  collectSessionAttackModifiers,
  collectTemporaryModifiers,
  type SessionState,
} from "@/modules/session-state";

const ACCURATE_MODIFIER_ID = "acurado";
const UNSUPPORTED_WEAKEN_MODIFIER_IDS = [
  "area",
  "teleguiado",
  "efeito-secundario",
  "multiataque",
  "progressiva",
  "dividido",
] as const;

export type EncounterWeakenAttackRange = "close" | "ranged";

export interface EncounterWeakenAttackOption {
  powerId: string;
  effectId: string;
  label: string;
  rank: number;
  range: EncounterWeakenAttackRange;
  targetTrait: string;
  resistance: SavingThrowKind;
}

export interface ExecuteCharacterWeakenAttackRequest {
  minionRoutine?: true;
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  actorCharacter: CharacterDocument;
  targetCharacter: CharacterDocument;
  powerAttackPenalty?: number;
  attackTradeoff?: AttackTradeoffChoice;
}

export interface EncounterWeakenAttackSummary {
  actorId: string;
  targetId: string;
  powerId: string;
  effectId: string;
  outcome: "hit" | "miss";
  attackTotal: number;
  defenseClass: number;
  spatialAssessment?: "verified" | "awaiting-map";
  criticalHit: boolean;
  resistance?: {
    save: SavingThrowKind;
    outcome: "resisted" | "failed";
    total: number;
    difficultyClass: number;
    degree: number;
  };
  automaticFailure?: {
    save: SavingThrowKind;
    absentAbilities: readonly string[];
  };
  lostPoints: number;
  target: {
    traitId: string;
    weakenedPoints: number;
    weakenedMaximum: number;
  };
  powerAttackPenalty?: number;
  effectiveWeakenRank?: number;
}

export interface ExecuteCharacterWeakenAttackResult {
  encounter: EncounterState;
  session: SessionState;
  summary: EncounterWeakenAttackSummary;
  engine: PowerAttackWithWeakenOutcomeResult;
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

function getSupportedWeakenProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile & { range: "perto" | "distancia" } {
  assertIndividualOffensiveUseAvailable(power);
  const profile = getPowerEffectProfile(power, effectId);
  if (profile.effectId !== "enfraquecer") {
    throw new Error("selected power effect is not Weaken");
  }
  if (profile.action !== "padrao") {
    throw new Error("Weaken attack action is not supported by this flow");
  }
  const concentrationCount = countAttackConcentrationApplications(power, effectId);
  if (concentrationCount > 1) throw new Error("Configure somente um extra de Concentração.");
  if (profile.duration !== "instantaneo" && !(concentrationCount === 1 && profile.duration === "concentracao")) {
    throw new Error("Weaken attack duration is not supported by this flow");
  }
  if (profile.range !== "perto" && profile.range !== "distancia") {
    throw new Error("Weaken attack range is not supported by this flow");
  }

  const unsupportedModifier = UNSUPPORTED_WEAKEN_MODIFIER_IDS.find(
    (modifierId) => modifierAppliesToEffect(power, effectId, modifierId),
  );
  if (unsupportedModifier !== undefined) {
    throw new Error(
      `Weaken attack modifier ${unsupportedModifier} is not supported by this flow`,
    );
  }

  return profile as PowerEffectProfile & { range: "perto" | "distancia" };
}

function getTargetTrait(power: Power, effectId: string): string {
  const configured = power.effectOptions?.[effectId]?.enfraquecerAlvo;
  if (typeof configured !== "string" || configured.trim() === "") {
    throw new Error("Weaken target trait is required");
  }
  return configured.trim();
}

function getPowerLabel(power: Power, profile: PowerEffectProfile): string {
  return power.name.trim() || profile.effect.name.trim() || "Enfraquecer";
}

export function listCharacterWeakenAttackOptions(
  character: Pick<CharacterDocument, "powers">,
): EncounterWeakenAttackOption[] {
  const options: EncounterWeakenAttackOption[] = [];

  for (const power of character.powers) {
    for (const effect of power.effects) {
      if (effect.id !== "enfraquecer") continue;
      try {
        const profile = getSupportedWeakenProfile(power, effect.id);
        const targetTrait = getTargetTrait(power, effect.id);
        const resistance = getWeakenResistance(power, effect.id);
        options.push({
          powerId: power.id,
          effectId: profile.effectId,
          label: getPowerLabel(power, profile),
          rank: profile.rank,
          range: profile.range === "perto" ? "close" : "ranged",
          targetTrait,
          resistance,
        });
      } catch {
        // Advanced or incomplete variants stay unavailable until their
        // dedicated targeting and scheduling flows are integrated.
      }
    }
  }

  return options.sort((left, right) =>
    left.label.localeCompare(right.label, "pt-BR"),
  );
}

export function executeCharacterWeakenAttack(
  encounter: EncounterState,
  session: SessionState,
  request: ExecuteCharacterWeakenAttackRequest,
  rollD20?: D20Roller,
): ExecuteCharacterWeakenAttackResult {
  const actorId = normalizeRequiredString(
    request.actorId,
    "Weaken attack actor is required",
  );
  const targetId = normalizeRequiredString(
    request.targetId,
    "Weaken attack target is required",
  );
  const powerId = normalizeRequiredString(
    request.powerId,
    "Weaken attack power is required",
  );
  requireEncounterDevicePowerAvailable(encounter, session, actorId, powerId);
  const effectId = normalizeRequiredString(
    request.effectId,
    "Weaken attack effect is required",
  );

  if (encounter.activeParticipantId !== actorId) {
    throw new Error("Weaken attack actor must be the active participant");
  }
  if (request.minionRoutine && (!canUseEncounterMinionRoutine(encounter, actorId, targetId) ||
      request.attackTradeoff !== undefined || (request.powerAttackPenalty ?? 0) > 0))
    throw new Error("Ataque de rotina só está disponível para um personagem comum contra um capanga, sem outra manobra.");
  if (actorId === targetId) {
    throw new Error("Weaken attack target must be another participant");
  }
  if (!encounter.participants[actorId] || !encounter.participants[targetId]) {
    throw new Error("Weaken attack participants must belong to the encounter");
  }
  if (!session.participants[actorId] || !session.participants[targetId]) {
    throw new Error("Weaken attack participants must belong to the session");
  }

  const power = request.actorCharacter.powers.find(
    (candidate) => candidate.id === powerId,
  );
  if (!power) {
    throw new Error("Weaken attack power was not found on the actor sheet");
  }
  const profile = getSupportedWeakenProfile(power, effectId);
  const concentrationCount = countAttackConcentrationApplications(power, effectId);
  if (concentrationCount > 1) throw new Error("Configure somente um extra de Concentração.");
  const targetTrait = getTargetTrait(power, effectId);
  getWeakenDefenseTargetInvestment(targetTrait, request.targetCharacter);
  const resistance = getWeakenResistance(power, effectId);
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
  const generalAdvantage = getProjectedPowerLevelCheckedAttackAdvantage(session, actorId, {
    advantages: request.actorCharacter.advantages,
    range: isClose ? "close" : "ranged",
    permanentAttackBonus: attackModifiers.reduce((total, modifier) => total + modifier.value, 0),
    effectRank: profile.rank,
    powerLevel: request.actorCharacter.status.powerLevel,
  });
  if (generalAdvantage) attackModifiers.push(generalAdvantage);
  const threatMinimum = getImprovedCriticalThreatMinimum(
    request.actorCharacter.advantages,
    { powerId, effectId },
  );
  const spatial = assessDirectSpatialTarget(
    encounter, actorId, targetId, getDirectPowerRangeProfile(power, profile),
    request.actorCharacter.advantages, session,
  );
  if (spatial?.status === "outside-range" || spatial?.status === "unavailable" ||
    (spatial?.status === "awaiting-map" && !spatial.legacyFallback)) throw new Error(spatial.message);
  if (spatial?.status === "verified") {
    attackModifiers.push(...spatial.modifiers);
    if (spatial.attackPenalty !== 0) attackModifiers.push({
      label: spatial.attackPenalty === -2 ? "Alcance médio" : "Alcance longo",
      value: spatial.attackPenalty,
    });
  }

  const grabDefense = getEncounterGrabDefense(encounter, targetId);
  const targetDefense = applyPreparedDeflect(encounter, session, targetId, request.targetCharacter, createCharacterDefenseTarget({
    character: request.targetCharacter,
    defense: isClose ? "aparar" : "esquiva",
    session,
    participantId: targetId,
    opponentId: actorId,
    encounterDefending: encounter.participants[targetId]?.defending === true,
    encounterDefenseless: grabDefense === "defenseless",
    encounterVulnerable:
      grabDefense === "vulnerable" ||
      encounter.participants[targetId].aimManeuver !== undefined ||
      isVulnerableToFeint(encounter, actorId, targetId),
  }));

  const activePowerAttackPenalty =
    encounter.participants[actorId]?.powerAttackManeuver?.penalty;
  if (
    activePowerAttackPenalty !== undefined &&
    (!Number.isInteger(activePowerAttackPenalty) ||
      activePowerAttackPenalty < 1 ||
      activePowerAttackPenalty > 5)
  ) {
    throw new Error("Power Attack maneuver penalty is invalid");
  }
  if (
    activePowerAttackPenalty !== undefined &&
    request.powerAttackPenalty !== undefined &&
    request.powerAttackPenalty !== activePowerAttackPenalty
  ) {
    throw new Error("Power Attack cannot be changed before the next turn");
  }
  // Eligibility uses the same modifiers the engine adds to the roll. Do not
  // consume or inject them here: the engine owns their actual application.
  const sessionAttackModifiers = collectSessionAttackModifiers(withGrabCheckConditions(encounter, session, actorId, "ataque", isClose ? "fighting" : undefined), {
    attackerId: actorId,
    targetId,
    adjacent: arePositionsAdjacent(
      encounter.participants[actorId]?.position,
      encounter.participants[targetId]?.position,
    ),
    range: isClose ? "close" : "ranged",
    ...(isClose ? { checkTrait: "fighting" as const } : {}),
  });
  const aidAttackModifiers = collectTemporaryModifiers(
    session,
    actorId,
    "ataque",
    "aid",
    [targetId],
  );
  const attackBonus = [
    ...attackModifiers,
    ...sessionAttackModifiers,
    ...aidAttackModifiers,
  ].reduce((total, modifier) => total + modifier.value, 0);
  const stance = resolveEncounterAttackTradeoff(
    encounter, session, actorId, request.actorCharacter, {
      choice: request.attackTradeoff,
      attackBonus,
      effectRank: profile.rank,
      powerAttackPenalty: request.powerAttackPenalty,
    },
  );
  const tradeoff = resolvePowerAttackTradeoff({
    attackBonus,
    effectRank: profile.rank,
    hasPowerAttack: hasPowerAttackAdvantage(request.actorCharacter.advantages),
    selectedPenalty:
      activePowerAttackPenalty ?? request.powerAttackPenalty ?? 0,
  });
  if (concentrationCount > 0 && tradeoff.attackPenalty > 0)
    throw new Error("Ataque Poderoso não é suportado neste Enfraquecer por Concentração.");
  const attackEncounter =
    activePowerAttackPenalty === undefined && tradeoff.attackPenalty > 0
      ? declarePowerAttackManeuver(encounter, actorId, tradeoff.attackPenalty, session)
      : encounter;
  const effectRank = stance.effectRank - profile.rank + tradeoff.effectRank;
  const effectivePower: Power =
    effectRank === profile.rank
      ? power
      : {
          ...power,
          rank: Math.max(power.rank, effectRank),
          effectOptions: {
            ...(power.effectOptions ?? {}),
            [effectId]: {
              ...(power.effectOptions?.[effectId] ?? {}),
              rank: effectRank,
            },
          },
        };
  if (tradeoff.attackPenalty > 0) {
    attackModifiers.push({
      label: "Ataque Poderoso",
      value: -tradeoff.attackPenalty,
    });
  }

  if (stance.attackModifier) attackModifiers.push(stance.attackModifier);

  const aim = resolveMaintainedAimBonus(
    encounter,
    actorId,
    targetId,
    isClose ? "close" : "ranged",
    request.actorCharacter.advantages,
  );
  if (aim) attackModifiers.push(aim);

  const engine = executePowerAttackWithWeakenOutcome(
    consumeEncounterFeint(attackEncounter, actorId, targetId),
    stance.session,
    {
      use: {
        power: effectivePower,
        actorId,
        targetId,
        rule: { effectId, actionType: "standard" },
        ...(request.minionRoutine ? { attackRollSource: "minion-routine" as const } : {}),
        modifiers: attackModifiers,
        ...(threatMinimum === 20 ? {} : { criticalThreatMinimum: threatMinimum }),
        targetDefense,
        ...(isClose ? { checkTrait: "fighting" as const } : {}),
      },
      traitId: targetTrait,
      resistanceModifiers: [],
      targetCharacter: request.targetCharacter,
      ...(effectRank === profile.rank ? {} : { effectRank }),
    },
    rollD20,
  );

  const attack = engine.kind === "resolved" ? engine.use.attack : engine.attack;
  const effectSession =
    engine.kind === "resolved" ? engine.use.session : engine.session;
  // Retain the attack's consumed-Aid events alongside the Weaken/save events.
  // The correction is limited to this direct bridge, including legacy N=0.
  const resolvedSession = attack.execution.sessionEvents.reduce(
    (state, event) => applySessionEvent(state, event).state,
    effectSession,
  );
  const targetState = resolvedSession.participants[targetId];
  if (!targetState) {
    throw new Error("Weaken attack target session state was lost");
  }

  const weakenedTrait =
    engine.kind === "resolved" ? engine.use.weakenedTrait : null;
  const resistanceResult =
    engine.kind === "resolved" ? engine.use.resistance : null;
  const lostPoints = engine.kind === "resolved" ? engine.use.lostPoints : 0;

  const seed = concentrationCount === 1 && engine.kind === "resolved"
    ? createConcentrationPowerWeakenRequest(engine.use.request, engine.use, { confirmedInitialHit: true })
    : undefined;
  const finalEncounter = seed?.confirmedHitRank
    ? applyEncounterEvent(attack.execution.encounter, {
        type: "upsert-concentration-weaken",
        concentration: createConcentrationWeakenRecord(encounter.id, encounter.round, seed),
      }).state
    : attack.execution.encounter;

  return {
    encounter: finalEncounter,
    session: resolvedSession,
    summary: {
      actorId,
      targetId,
      powerId,
      effectId,
      outcome: attack.execution.resolution.outcome,
      attackTotal: attack.execution.resolution.check.total,
      defenseClass: attack.execution.resolution.check.request.target.value,
      ...(spatial ? { spatialAssessment: spatial.status } : {}),
      criticalHit: attack.execution.criticalHit,
      ...(resistanceResult === null
        ? {}
        : {
            resistance: {
              save: resistanceResult.request.save,
              outcome: resistanceResult.outcome,
              total: resistanceResult.check.total,
              difficultyClass: resistanceResult.request.difficulty.value,
              degree: resistanceResult.check.degree,
            },
          }),
      ...(engine.kind === "automatic-failure"
        ? {
            automaticFailure: {
              save: engine.savingThrow.save,
              absentAbilities: engine.absentAbilities,
            },
          }
        : {}),
      lostPoints,
      powerAttackPenalty: tradeoff.attackPenalty,
      effectiveWeakenRank: effectRank,
      target: {
        traitId: targetTrait,
        weakenedPoints: weakenedTrait?.points ?? 0,
        weakenedMaximum: weakenedTrait?.maximum ?? effectRank,
      },
    },
    engine,
  };
}

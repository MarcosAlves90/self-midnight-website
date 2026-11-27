import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import { assertEncounterActionAllowed } from "@/modules/combat-actions/domain/consume-encounter-action";
import {
  applyEncounterEvent,
  type EncounterState,
} from "@/modules/encounter-state";
import { findEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import {
  getDamageResistanceRank,
  getTargetImpervious,
  resolvePowerDamageResistance,
} from "@/modules/power-uses/domain/execute-power-attack-damage-resistance";
import {
  getSessionActionRestriction,
  type SessionState,
} from "@/modules/session-state";

/** The hold already establishes contact. Send this to the normal Damage
 * resistance and consequence pipeline without making a second attack. */
export function executeHeldStrengthDamage(
  encounter: EncounterState,
  session: SessionState,
  input: {
    actorId: string;
    targetCharacter: CharacterDocument;
    strength: number;
  },
  roll: D20Roller,
) {
  const { actorId, targetCharacter, strength } = input;
  const hold = findEncounterGrabHold(encounter, actorId);
  if (
    !hold ||
    hold.startedRound >= encounter.round ||
    hold.maintainedRound !== encounter.round
  )
    throw new Error(
      "Mantenha o agarrão em um turno posterior para aplicar Dano.",
    );
  if (!Number.isSafeInteger(strength))
    throw new Error("A graduação de Força é inválida.");

  assertEncounterActionAllowed(
    encounter,
    actorId,
    "standard",
    session,
    undefined,
    "physical",
  );
  const spent = applyEncounterEvent(encounter, {
    type: "spend-action",
    participantId: actorId,
    actionType:
      getSessionActionRestriction(session, actorId) === "dazed"
        ? "full"
        : "standard",
    actionNature: "physical",
  }).state;
  const rank = getDamageResistanceRank(
    strength,
    getTargetImpervious(targetCharacter, session, hold.targetId),
    0,
  );
  if (rank === null)
    return {
      encounter: spent,
      session,
      outcome: "grab-damage-immune" as const,
    };
  const resolved = resolvePowerDamageResistance({
    encounter: spent,
    session,
    rank: Math.max(0, rank),
    resistanceDifficultyBonus: Math.min(0, rank),
    criticalHit: false,
    activeParticipantId: actorId,
    rollD20: roll,
    request: {
      use: {
        power: {
          id: "grab-strength",
          name: "Dano de Força no agarrão",
          rank: Math.max(0, strength),
          effects: [],
          descriptors: ["físico", "impacto"],
          modifiers: [],
        },
        actorId,
        targetId: hold.targetId,
        rule: { effectId: "grab-strength-damage", actionType: "standard" },
        modifiers: [],
        targetDefense: { label: "Agarrado", value: 0, kind: "defesa" },
      },
      resistanceModifiers: [],
      targetCharacter,
    },
  });
  return {
    encounter: resolved.encounter,
    session: resolved.session,
    outcome:
      resolved.resistance.outcome === "resisted"
        ? ("grab-damage-resisted" as const)
        : ("grab-damage-applied" as const),
  };
}

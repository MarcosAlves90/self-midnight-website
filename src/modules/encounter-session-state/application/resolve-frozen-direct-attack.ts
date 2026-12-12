import { canScoreEncounterCritical } from "@/modules/encounter-state/domain/takedown";
import { consumeEncounterFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import type { TakedownContinuation } from "@/modules/encounter-state/domain/takedown";
import { getDamageResistancePenalty } from "./execute-character-damage-attack";
import { listInterposeCandidates, openInterposeWindow, type DirectAttackInterposeContext } from "./interpose-damage";
import { getEncounterManeuverDefenseFlags } from "./maneuver-defense-flags";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import { createCharacterDefenseTarget } from "@/modules/combat-resolution";
import type { EncounterState } from "@/modules/encounter-state";
import type { FrozenDirectAttack } from "@/modules/encounter-state/domain/redirect-trick";
import type { Power } from "@/modules/powers";
import {
  getDamageResistanceRank, getTargetImpervious, resolvePowerDamageResistance,
} from "@/modules/power-uses/domain/execute-power-attack-damage-resistance";
import { resolvePowerAttackTarget } from "@/modules/power-uses/domain/resolve-power-attack-target";
import type { SessionState } from "@/modules/session-state";

/** Applies a snapshot from a completed attack, without spending/repeating an
 * originating action or re-evaluating its attacker-side modifiers. */
export function resolveFrozenDirectAttack(input: {
  encounter: EncounterState;
  session: SessionState;
  attack: FrozenDirectAttack;
  attackerId: string;
  targetId: string;
  target: CharacterDocument;
  roller: D20Roller;
  interpose?: DirectAttackInterposeContext;
  takedown?: TakedownContinuation;
  observeOwnAttackFace?: (face: number) => void;
}) {
  const { encounter, session, attack, attackerId, targetId, target, roller } = input;
  const close = attack.range.range === "close";
  const combatant = encounter.participants[targetId];
  const defense = createCharacterDefenseTarget({
    character: target, defense: close ? "aparar" : "esquiva", session, participantId: targetId,
    encounterDefending: combatant.defending,
    ...getEncounterManeuverDefenseFlags(encounter, attackerId, targetId),
  });
  const modifiers = [{ label: "Modificadores do ataque original", value: attack.attackModifier }];
  const resolved = resolvePowerAttackTarget({
    attackerId, targetId, effectId: "dano", targetDefense: defense, modifiers,
    ...(defense.defenseless ? { defenselessMode: "normal" as const } : {}),
    ...(close ? { checkTrait: "fighting" as const } : {}),
  }, roller);
  const { check, outcome, request } = resolved.resolution;
  if (!request.attackRollSource && !check.request.rollSource)
    input.observeOwnAttackFace?.(check.request.d20);
  const criticalHit = canScoreEncounterCritical(encounter, attackerId, targetId) && outcome === "hit" && (resolved.criticalHit ||
    (check.request.d20 >= attack.criticalThreatMinimum && check.total >= check.request.target.value));
  const afterAttempt = consumeEncounterFeint(encounter, attackerId, targetId, true);
  const base = { encounter: afterAttempt, session, outcome, total: check.total, criticalHit };
  if (outcome !== "hit") return base;
  const power: Power = {
    id: attack.powerId, name: "Ataque original", rank: attack.damageRank, descriptors: [...attack.descriptors],
    effects: [{ id: "dano", name: "Dano", category: "ataque", description: "", baseCost: 1,
      action: "padrao", duration: "instantaneo", range: close ? "perto" : "distancia" }],
    modifiers: [
      ...(attack.incurable ? [{
        id: "incuravel", modifierId: "incuravel", modifier: {
          id: "incuravel", name: "Incurável", description: "", type: "extra" as const, costPerRank: 1, isFlat: true,
        },
      }] : []),
      ...(attack.penetratingRank > 0 ? [{
        id: "penetrante", modifierId: "penetrante", options: { rank: attack.penetratingRank }, modifier: {
          id: "penetrante", name: "Penetrante", description: "", type: "extra" as const, costPerRank: 1, isFlat: true,
        },
      }] : []),
    ],
  };
  const use = { actorId: attackerId, targetId, power, rule: { effectId: "dano", actionType: "standard" as const },
    modifiers, targetDefense: defense };
  const eligibleIds = input.interpose
    ? listInterposeCandidates(afterAttempt, session, attackerId, targetId)
      .filter((id) => input.interpose!.eligibleIds.includes(id))
    : [];
  if (input.interpose && eligibleIds.length > 0) {
    const holder = session.participants[targetId];
    return { ...base, encounter: openInterposeWindow(afterAttempt, input.interpose.id, {
      actorId: attackerId, targetId, powerId: power.id, effectId: "dano", outcome: "hit",
      attackTotal: check.total, defenseClass: check.request.target.value, criticalHit, effectiveDamageRank: attack.damageRank,
      target: { damage: holder.damage, damageResistancePenalty: getDamageResistancePenalty(holder),
        conditions: holder.conditions.map(({ label }) => label) },
    }, use, eligibleIds, input.takedown ? { takedown: input.takedown } : undefined) };
  }
  const rank = getDamageResistanceRank(attack.damageRank, getTargetImpervious(target, session, targetId), attack.penetratingRank);
  if (rank === null) return base;
  const damage = resolvePowerDamageResistance({
    encounter: afterAttempt, session, rank, criticalHit, criticalEffect: "increased-effect",
    activeParticipantId: encounter.activeParticipantId, rollD20: roller, rollMoribundFortitude: roller,
    request: { use, targetCharacter: target, resistanceModifiers: [] },
  });
  return { ...base, encounter: damage.encounter, session: damage.session };
}

import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import { createCharacterDefenseTarget } from "@/modules/combat-resolution";
import type { EncounterState } from "@/modules/encounter-state";
import { getEncounterGrabDefense } from "@/modules/encounter-state/domain/grab-maneuver";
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
}) {
  const { encounter, session, attack, attackerId, targetId, target, roller } = input;
  const close = attack.range.range === "close";
  const combatant = encounter.participants[targetId];
  const grab = getEncounterGrabDefense(encounter, targetId);
  const defense = createCharacterDefenseTarget({
    character: target, defense: close ? "aparar" : "esquiva", session, participantId: targetId,
    encounterDefending: combatant.defending,
    encounterDefenseless: grab === "defenseless",
    encounterVulnerable: grab === "vulnerable" || combatant.aimManeuver !== undefined,
  });
  const modifiers = [{ label: "Modificadores do ataque original", value: attack.attackModifier }];
  const resolved = resolvePowerAttackTarget({
    attackerId, targetId, effectId: "dano", targetDefense: defense, modifiers,
    ...(defense.defenseless ? { defenselessMode: "normal" as const } : {}),
    ...(close ? { checkTrait: "fighting" as const } : {}),
  }, roller);
  const { check, outcome } = resolved.resolution;
  const criticalHit = outcome === "hit" && (resolved.criticalHit ||
    (check.request.d20 >= attack.criticalThreatMinimum && check.total >= check.request.target.value));
  const base = { encounter, session, outcome, total: check.total, criticalHit };
  if (outcome !== "hit") return base;
  const rank = getDamageResistanceRank(attack.damageRank, getTargetImpervious(target, session, targetId), attack.penetratingRank);
  if (rank === null) return base;
  const power: Power = {
    id: attack.powerId, name: "Ataque original", rank: attack.damageRank, descriptors: [...attack.descriptors],
    effects: [{ id: "dano", name: "Dano", category: "ataque", description: "", baseCost: 1,
      action: "padrao", duration: "instantaneo", range: close ? "perto" : "distancia" }],
    modifiers: attack.incurable ? [{
      id: "incuravel", modifierId: "incuravel", modifier: {
        id: "incuravel", name: "Incurável", description: "", type: "extra", costPerRank: 1, isFlat: true,
      },
    }] : [],
  };
  const damage = resolvePowerDamageResistance({
    encounter, session, rank, criticalHit, criticalEffect: "increased-effect",
    activeParticipantId: encounter.activeParticipantId, rollD20: roller, rollMoribundFortitude: roller,
    request: { use: { actorId: attackerId, targetId, power, rule: { effectId: "dano", actionType: "standard" },
      modifiers, targetDefense: defense }, targetCharacter: target, resistanceModifiers: [] },
  });
  return { ...base, encounter: damage.encounter, session: damage.session };
}

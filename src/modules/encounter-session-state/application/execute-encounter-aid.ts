import { linkedSheetAttackModifiers } from "./linked-sheet-attack-modifiers";
import { getGeneralAttackAdvantage } from "@/modules/advantages/domain/combat-advantage-profile";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { countModifierApplications, getPowerEffectProfile } from "@/modules/powers";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { getActiveElongation } from "./active-elongation";
import { listCharacterDamageAttackOptions } from "./execute-character-damage-attack";
import { projectEncounterPowerOptions } from "./project-encounter-power-options";
import { assessDirectSpatialTarget } from "./spatial-target-eligibility";
import type { CharacterDocument } from "@/lib/types/character";
import type { CheckModifier, D20Roller } from "@/modules/check-resolution";
import { executeAid, type AidBenefit } from "@/modules/combat-actions/domain/execute-aid";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { canReachForAid } from "@/modules/encounter-state/domain/aid-eligibility";
import { assertSessionAttackAllowed, collectSessionAttackModifiers, type SessionState } from "@/modules/session-state";
import { unarmedSkill } from "./execute-unarmed-disarm";
import { withGrabCheckConditions } from "./grab-check-conditions";

export interface EncounterAidRequest {
  participantId: string;
  allyId: string;
  targetId: string;
  benefit: AidBenefit;
}

type SupportCheck = {
  checkTrait?: "fighting";
  modifiers: readonly CheckModifier[];
};

function resolveSupportCheck(
  encounter: EncounterState, session: SessionState, participantId: string,
  targetId: string, supporter: CharacterDocument,
): SupportCheck {
  const powers = projectEncounterPowerOptions(encounter, session, participantId, supporter).powers;
  const options = listCharacterDamageAttackOptions({ powers }, { session, actorId: participantId })
    .filter(({ powerId }) => isEncounterDevicePowerAvailable(encounter, session, participantId, powerId) &&
      !hasSuppressedActivePower(encounter.nullifySuppressions, participantId, powerId));
  const tryProfile = (profile: { range: "close" | "ranged"; rank: number }, powerId?: string, effectId?: string): SupportCheck | undefined => {
    const spatial = assessDirectSpatialTarget(encounter, participantId, targetId, profile, supporter.advantages, session);
    if (spatial.status !== "verified") return;
    try {
      assertSessionAttackAllowed(session, participantId, profile.range, "physical");
    } catch {
      return;
    }
    const close = profile.range === "close";
    const value = supporter.attributes.find(({ id }) => id === (close ? "LUT" : "DES"))?.value;
    if (typeof value !== "number" || !Number.isSafeInteger(value)) return;
    const power = powers.find(({ id }) => id === powerId);
    const accuracy = power && effectId ? countModifierApplications(power.modifiers, effectId, "acurado") * 2 : 0;
    const baseline = [{ label: close ? "Luta" : "Destreza", value },
      ...(accuracy ? [{ label: "Acurado", value: accuracy }] : [])];
    let profileModifiers: CheckModifier[];
    if (power && effectId) {
      try {
        profileModifiers = linkedSheetAttackModifiers({
          character: supporter, power, effectId, range: close ? "perto" : "distancia",
          rank: getPowerEffectProfile(power, effectId).rank,
          permanentBase: baseline, session, participantId,
        });
      } catch {
        return; // Invalid/stale powers cannot be chosen as the supporting attack.
      }
    } else {
      const general = getGeneralAttackAdvantage(supporter.advantages, profile.range);
      profileModifiers = [
        ...(powerId === undefined ? [{ label: "Combate corpo a corpo desarmado", value: unarmedSkill(supporter, session, participantId) }] : []),
        ...(general ? [general] : []),
      ];
    }
    const checkTrait = close ? "fighting" as const : undefined;
    const checkSession = withGrabCheckConditions(encounter, session, participantId, "ataque", checkTrait);
    return {
      ...(checkTrait ? { checkTrait } : {}),
      modifiers: [
        ...baseline, ...profileModifiers,
        ...(spatial.attackPenalty ? [{ label: "Alcance", value: spatial.attackPenalty }] : []),
        ...spatial.modifiers,
        ...collectSessionAttackModifiers(checkSession, {
          attackerId: participantId, targetId, range: profile.range,
          adjacent: canReachForAid(encounter, participantId, targetId, 5), checkTrait,
        }),
      ],
    };
  };
  const legal = [
    tryProfile({ range: "close", rank: 0 }),
    ...options.map((option) => tryProfile(option, option.powerId, option.effectId)),
  ].filter((check): check is SupportCheck => check !== undefined);
  const score = (check: SupportCheck) => check.modifiers.reduce((total, modifier) => total + modifier.value, 0);
  const best = legal.reduce<SupportCheck | undefined>(
    (candidate, check) => !candidate || score(check) > score(candidate) ? check : candidate, undefined,
  );
  if (best) return best;
  throw new Error("O personagem ativo não tem um ataque desarmado ou perfil de Dano direto disponível e ao alcance.");
}

/** Handbook p. 246. The GM identifies ally and opponent; the server checks the
 * linked sheet, actual attack position, and the ally's melee position. */
export function executeEncounterAid(
  encounter: EncounterState, session: SessionState, request: EncounterAidRequest,
  supporter: CharacterDocument, rollD20: D20Roller,
) {
  const { participantId, allyId, targetId, benefit } = request;
  if (encounter.activeParticipantId !== participantId || !encounter.started ||
      (benefit !== "attack" && benefit !== "defense") ||
      !canReachForAid(encounter, participantId, targetId) ||
      !canReachForAid(encounter, allyId, targetId, Math.max(5, getActiveElongation(encounter, session, allyId)?.reachFeet ?? 0))) {
    throw new Error("Auxílio precisa acontecer no turno ativo, com um aliado em combate corpo a corpo e um oponente ao alcance.");
  }
  const actor = encounter.participants[participantId];
  if (actor.characterId !== supporter.id || getEncounterParticipantUserId(actor) !== supporter.userId ||
      ![participantId, allyId, targetId].every((id) =>
        Object.hasOwn(session.participants, id) && session.participants[id].kind === "character")) {
    throw new Error("Auxílio exige personagens válidos e a ficha do personagem ativo.");
  }
  const check = resolveSupportCheck(encounter, session, participantId, targetId, supporter);
  const result = executeAid(encounter, session, {
    actionType: "standard",
    actionNature: "physical",
    benefit,
    contextModifiersIncluded: true,
    aid: {
      supporterId: participantId, allyId, targetId, checkTrait: check.checkTrait, advantages: supporter.advantages,
      modifiers: check.modifiers,
    },
  }, rollD20);
  return {
    session: result.session,
    encounter: {
      ...result.encounter,
      lastAid: {
        actorId: participantId, allyId, targetId, round: encounter.round, benefit,
        bonus: result.resolution.bonus, checkTotal: result.resolution.check.total,
      },
    },
  };
}

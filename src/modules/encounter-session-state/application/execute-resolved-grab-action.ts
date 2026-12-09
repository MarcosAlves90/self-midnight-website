import { resolveSecondChance } from "@/modules/advantages/domain/second-chance";
import { assertEncounterActionAllowed } from "@/modules/combat-actions/domain/consume-encounter-action";
import type { D20Roller } from "@/modules/check-resolution";
import {
  applyEncounterEvent,
  isValidEncounterPosition,
  type EncounterPosition,
} from "@/modules/encounter-state";
import {
  changeEncounterGrabHold,
  findEncounterGrabHold,
  projectEncounterGrabMovement,
} from "@/modules/encounter-state/domain/grab-maneuver";
import type { EncounterState } from "@/modules/encounter-state/domain/types";
import { type SessionState } from "@/modules/session-state";
import { isEncounterMinion } from "@/modules/encounter-state/domain/takedown";
import { resolveGrabEscape, resolveGrabResistance } from "./grab-checks";
import {
  assertGrabMovementPath,
  resolveGrabDragResistance,
} from "./grab-movement";
import { getCombatMovementFeet } from "./prepare-ground-charge";

// This is an application-internal command. The API must resolve attack and
// trait facts from the authoritative participant sheets, not accept them.
export type ResolvedGrabAction =
  | {
      kind: "grab";
      actorId: string;
      targetId: string;
      attackHit: () => boolean;
      allowSecondChance?: boolean;
      rank: number;
      strength: number;
      dodge: number;
      improvedGrab: boolean;
      extraLimbsDistracting?: true;
      grabCircumstanceBonus?: number;
      improvedHold: boolean;
      grabbingFinesse?: true;
    }
  | { kind: "maintain" | "release"; actorId: string }
  | {
      kind: "drag";
      actorId: string;
      destination: EncounterPosition;
      holderStrength: number;
      targetStrength: number;
      groundMovementRank?: number;
    }
  | {
      kind: "escape";
      actorId: string;
      holderId: string;
      skill: "athletics" | "acrobatics";
      skillBonus: number;
      groundMovementRank?: number;
      destination?: EncounterPosition;
    };

export function executeResolvedGrabAction(
  encounter: EncounterState,
  session: SessionState,
  action: ResolvedGrabAction,
  roll: D20Roller,
) {
  const { actorId, kind } = action;
  if (!encounter.started || encounter.activeParticipantId !== actorId)
    throw new Error("A ação exige o turno ativo.");
  const participant = encounter.participants[actorId];
  if (!participant || participant.kind === "object")
    throw new Error("Ação indisponível para o participante.");

  if (kind === "grab") {
    const target = Object.prototype.hasOwnProperty.call(
      encounter.participants,
      action.targetId,
    )
      ? encounter.participants[action.targetId]
      : undefined;
    const previous = findEncounterGrabHold(encounter, actorId);
    if (!target || target.kind === "object" || target.id === actorId)
      throw new Error("Selecione outro personagem.");
    if (
      previous &&
      (previous.targetId !== target.id ||
        previous.startedRound >= encounter.round)
    )
      throw new Error(
        "Solte o alvo ou aguarde o próximo turno para melhorar o agarrão.",
      );

    assertEncounterActionAllowed(
      encounter,
      actorId,
      "standard",
      session,
      undefined,
      "physical",
    );
    const after = applyEncounterEvent(
      encounter,
      {
        type: "spend-action",
        participantId: actorId,
        actionType: "standard",
        actionNature: "physical",
      },
      session,
    ).state;
    if (!action.attackHit()) {
      return {
        encounter: previous
          ? changeEncounterGrabHold(after, actorId, null)
          : after,
        outcome: "missed" as const,
      };
    }

    const { result, reroll } = resolveSecondChance(
      action.allowSecondChance === true,
      () => resolveGrabResistance({
      grabRank: action.rank,
      circumstanceBonus: action.grabCircumstanceBonus,
      strength: action.strength,
      dodge: action.dodge,
      priorDegree: previous?.degree,
      targetIsMinion: isEncounterMinion(encounter, target.id),
      roll: roll(),
      }),
      (attempt) => ({ total: attempt.check.total, failed: attempt.degree > 0 }),
    );
    const hold =
      result.degree === 0
        ? null
        : {
            targetId: target.id,
            rank: action.rank,
            degree: result.degree,
            startedRound: previous?.startedRound ?? encounter.round,
            maintainedRound: encounter.round,
            improvedGrab: action.improvedGrab,
            ...(action.extraLimbsDistracting ? { extraLimbsDistracting: true as const } : {}),
            improvedHold: action.improvedHold,
            ...(action.grabbingFinesse
              ? { grabbingFinesse: true as const }
              : {}),
            ...(previous?.suffocationExposureId === undefined
              ? {}
              : { suffocationExposureId: previous.suffocationExposureId }),
            ...(previous?.dragBlockedRound === undefined
              ? {}
              : { dragBlockedRound: previous.dragBlockedRound }),
          };
    return {
      encounter: changeEncounterGrabHold(after, actorId, hold),
      outcome: hold ? ("holding" as const) : ("resisted" as const),
      result,
      ...(reroll === undefined ? {} : { secondChance: reroll }),
    };
  }

  if (kind === "drag") {
    const hold = findEncounterGrabHold(encounter, actorId);
    if (!hold) throw new Error("O personagem não está segurando ninguém.");
    const target = encounter.participants[hold.targetId];
    if (
      projectEncounterGrabMovement(encounter, session, actorId) === "immobile"
    )
      throw new Error("O personagem não pode se mover.");
    if (!isValidEncounterPosition(target.position))
      throw new Error("O alvo precisa estar posicionado no mapa.");
    const heldBySomeoneElse = Object.keys(encounter.participants).some(
      (id) =>
        id !== actorId &&
        findEncounterGrabHold(encounter, id)?.targetId === target.id,
    );
    if (heldBySomeoneElse || findEncounterGrabHold(encounter, target.id))
      throw new Error("Solte os outros agarrões antes de arrastar o alvo.");
    const maxFeet = getCombatMovementFeet(action.groundMovementRank ?? 0, 1);
    const delta = assertGrabMovementPath(
      encounter,
      participant.position,
      action.destination,
      maxFeet,
    );
    const targetDestination = {
      x: target.position.x + delta.dx,
      y: target.position.y + delta.dy,
    };
    assertGrabMovementPath(
      encounter,
      target.position,
      targetDestination,
      maxFeet,
    );
    const after = applyEncounterEvent(
      encounter,
      {
        type: "spend-action",
        participantId: actorId,
        actionType: "move",
        actionNature: "physical",
      },
      session,
    ).state;
    const result = resolveGrabDragResistance({
      holderStrength: action.holderStrength,
      targetStrength: action.targetStrength,
      roll: roll(),
    });
    if (result.resists) {
      const blocked = { ...hold, dragBlockedRound: encounter.round };
      return {
        encounter: changeEncounterGrabHold(after, actorId, blocked),
        outcome: "drag-resisted" as const,
        result,
      };
    }
    const moved = applyEncounterEvent(
      after,
      {
        type: "set-position",
        participantId: actorId,
        position: action.destination,
      },
      session,
    ).state;
    return {
      encounter: applyEncounterEvent(
        moved,
        {
          type: "set-position",
          participantId: target.id,
          position: targetDestination,
        },
        session,
      ).state,
      outcome: "dragged" as const,
      result,
    };
  }

  if (kind === "escape") {
    const hold = findEncounterGrabHold(encounter, action.holderId);
    if (!hold || hold.targetId !== actorId)
      throw new Error("Este participante não está segurando o personagem.");
    if (action.destination) {
      const wouldRelease = changeEncounterGrabHold(
        encounter,
        action.holderId,
        null,
      );
      const movement = projectEncounterGrabMovement(
        wouldRelease,
        session,
        actorId,
      );
      if (movement === "immobile")
        throw new Error("Não é possível recuar enquanto estiver imóvel.");
      assertGrabMovementPath(
        encounter,
        participant.position,
        action.destination,
        getCombatMovementFeet(
          action.groundMovementRank ?? 0,
          movement === "hindered" ? 2 : 1,
        ),
      );
    }
    const after = applyEncounterEvent(
      encounter,
      {
        type: "spend-action",
        participantId: actorId,
        actionType: "move",
        actionNature: "physical",
      },
      session,
    ).state;
    const result = resolveGrabEscape({
      grabRank: hold.rank,
      skill: action.skill,
      skillBonus: action.skillBonus,
      improvedHold: hold.improvedHold,
      roll: roll(),
    });
    const released = result.escaped
      ? changeEncounterGrabHold(after, action.holderId, null)
      : after;
    const final =
      result.escaped && action.destination
        ? applyEncounterEvent(
            released,
            {
              type: "set-position",
              participantId: actorId,
              position: action.destination,
            },
            session,
          ).state
        : released;
    return {
      encounter: final,
      outcome: result.escaped ? ("escaped" as const) : ("stayed" as const),
      result,
    };
  }

  const hold = findEncounterGrabHold(encounter, actorId);
  if (!hold) throw new Error("O personagem não está segurando ninguém.");
  if (kind === "maintain" && hold.maintainedRound === encounter.round)
    throw new Error("O agarrão já está mantido neste turno.");
  const after = applyEncounterEvent(
    encounter,
    {
      type: "spend-action",
      participantId: actorId,
      actionType: "free",
      actionNature: "physical",
    },
    session,
  ).state;
  return {
    encounter: changeEncounterGrabHold(
      after,
      actorId,
      kind === "release"
        ? null
        : {
            ...hold,
            maintainedRound: encounter.round,
          },
    ),
    outcome:
      kind === "release" ? ("released" as const) : ("maintained" as const),
  };
}

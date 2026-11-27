import { assertEncounterActionAllowed } from "@/modules/combat-actions/domain/consume-encounter-action";
import type { D20Roller } from "@/modules/check-resolution";
import { applyEncounterEvent } from "@/modules/encounter-state";
import {
  changeEncounterGrabHold,
  findEncounterGrabHold,
} from "@/modules/encounter-state/domain/grab-maneuver";
import type { EncounterState } from "@/modules/encounter-state/domain/types";
import {
  getSessionActionRestriction,
  type SessionState,
} from "@/modules/session-state";
import { resolveGrabEscape, resolveGrabResistance } from "./grab-checks";

// This is an application-internal command. The API must resolve attack and
// trait facts from the authoritative participant sheets, not accept them.
export type ResolvedGrabAction =
  | {
      kind: "grab";
      actorId: string;
      targetId: string;
      attackHit: () => boolean;
      rank: number;
      strength: number;
      dodge: number;
      improvedGrab: boolean;
      improvedHold: boolean;
    }
  | { kind: "maintain" | "release"; actorId: string }
  | {
      kind: "escape";
      actorId: string;
      holderId: string;
      skill: "athletics" | "acrobatics";
      skillBonus: number;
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
    const after = applyEncounterEvent(encounter, {
      type: "spend-action",
      participantId: actorId,
      actionType:
        getSessionActionRestriction(session, actorId) === "dazed"
          ? "full"
          : "standard",
      actionNature: "physical",
    }).state;
    if (!action.attackHit()) {
      return {
        encounter: previous
          ? changeEncounterGrabHold(after, actorId, null)
          : after,
        outcome: "missed" as const,
      };
    }

    const result = resolveGrabResistance({
      grabRank: action.rank,
      strength: action.strength,
      dodge: action.dodge,
      priorDegree: previous?.degree,
      roll: roll(),
    });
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
            improvedHold: action.improvedHold,
          };
    return {
      encounter: changeEncounterGrabHold(after, actorId, hold),
      outcome: hold ? ("holding" as const) : ("resisted" as const),
      result,
    };
  }

  if (kind === "escape") {
    const hold = findEncounterGrabHold(encounter, action.holderId);
    if (!hold || hold.targetId !== actorId)
      throw new Error("Este participante não está segurando o personagem.");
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
    return {
      encounter: result.escaped
        ? changeEncounterGrabHold(after, action.holderId, null)
        : after,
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

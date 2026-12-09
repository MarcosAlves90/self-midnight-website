import type {
  EncounterConstructAuthority,
  EncounterConstructCommand,
  EncounterState,
} from "@/modules/encounter-state";
import {
  getSessionAbsentAbilityIds,
  type SessionState,
} from "@/modules/session-state";
import type { CharacterConstructProfile } from "@/modules/constructs";
import { CONSTRUCT_BUYBACK_ABILITIES } from "@/modules/constructs/domain/types";
import {
  issueConstructOrder,
  registerConstructControl,
} from "./construct-command";

export class ConstructCommandError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 409 = 400,
  ) {
    super(message);
  }
}

function lookup<T>(
  items: Readonly<Record<string, T>> | undefined,
  id: string,
): T | undefined {
  return items && Object.prototype.hasOwnProperty.call(items, id)
    ? items[id]
    : undefined;
}

export function getRegisteredConstructProfile(
  session: SessionState,
  id: string,
): CharacterConstructProfile | undefined {
  const participant = lookup(session.participants, id);
  if (
    !participant ||
    participant.kind !== "character" ||
    participant.noStamina !== true
  ) {
    return undefined;
  }
  const absent = getSessionAbsentAbilityIds(session, id);
  if (!absent.includes("VIG")) return undefined;
  const absentAbilities = participant.constructBasePair ?? (absent.length !== 3 ? undefined :
    absent.includes("INT") && absent.includes("PRE")
      ? "intellect-presence"
      : absent.includes("FOR") && absent.includes("AGI")
        ? "strength-agility"
        : undefined);
  const restoredAbilities = absentAbilities ? CONSTRUCT_BUYBACK_ABILITIES[absentAbilities].filter((id) => !absent.includes(id)) : [];
  return absentAbilities
    ? {
        kind: "construct",
        absentAbilities,
        ...(restoredAbilities.length ? { restoredAbilities } : {}),
        noStamina: true,
        fortitudeImmunity: true,
      }
    : undefined;
}

export function executeEncounterConstructCommand(input: {
  state: EncounterState;
  session: SessionState | undefined;
  gmUserId: string;
  actorUserId: string;
  isAdministrator: boolean;
  participantUserIds: readonly string[];
  event: EncounterConstructCommand;
}): EncounterState {
  const {
    state,
    session,
    gmUserId,
    actorUserId,
    isAdministrator,
    participantUserIds,
    event,
  } = input;
  const isGm = isAdministrator && actorUserId === gmUserId;
  if (!isGm && !participantUserIds.includes(actorUserId)) {
    throw new ConstructCommandError(
      "Usuário não é participante deste encontro.",
      403,
    );
  }
  const id = event.participantId;
  const previous = lookup(state.constructAuthorityById, id);
  if (event.type === "set-construct-authority" && !isGm) {
    throw new ConstructCommandError(
      "Somente o GM deste encontro pode alterar a autoridade do Construct.",
      403,
    );
  }
  if (!session || !lookup(state.participants, id)) {
    throw new ConstructCommandError(
      "O Construct precisa estar na sessão deste encontro.",
      409,
    );
  }
  const profile = getRegisteredConstructProfile(session, id);
  if (!profile)
    throw new ConstructCommandError(
      "O alvo não possui perfil de Construct registrado.",
    );
  const mode =
    profile.absentAbilities === "intellect-presence"
      ? "automaton"
      : "immobile-intellect";
  let encounter = state;
  let authority: EncounterConstructAuthority;

  if (event.type === "set-construct-authority") {
    const ownerId = event.ownerParticipantId;
    if (ownerId !== null) {
      const owner = lookup(state.participants, ownerId);
      if (
        ownerId === id ||
        !owner?.characterId ||
        !owner.userId ||
        !participantUserIds.includes(owner.userId)
      ) {
        throw new ConstructCommandError(
          "Escolha outra ficha de um participante deste encontro.",
        );
      }
      const visited = new Set([id]);
      let next: string | null = ownerId;
      while (next !== null) {
        if (visited.has(next))
          throw new ConstructCommandError(
            "A autoridade não pode formar um ciclo de comando.",
          );
        visited.add(next);
        next =
          lookup(state.constructAuthorityById, next)?.ownerParticipantId ??
          null;
      }
    }
    authority = {
      gmUserId,
      mode,
      ownerParticipantId: ownerId,
      ...(previous?.lastOrder ? { lastOrder: previous.lastOrder } : {}),
    };
  } else {
    const ownerId = previous?.ownerParticipantId;
    const owner = ownerId ? lookup(state.participants, ownerId) : undefined;
    if (
      !previous ||
      !ownerId ||
      previous.gmUserId !== gmUserId ||
      previous.mode !== mode ||
      !owner?.userId ||
      owner.userId !== actorUserId ||
      !participantUserIds.includes(actorUserId)
    ) {
      throw new ConstructCommandError(
        "Somente o controlador atual pode dar ordens a este Construct.",
        403,
      );
    }
    const text = event.text.trim();
    if (!text || text.length > 280) {
      throw new ConstructCommandError(
        "Informe uma ordem com até 280 caracteres.",
      );
    }
    const control = registerConstructControl({
      constructId: id,
      ownerId,
      profile,
    });
    try {
      const result = issueConstructOrder(state, session, control, {
        actorId: ownerId,
        text,
      });
      encounter = result.encounter;
      authority = { ...previous, lastOrder: result.order };
    } catch (cause) {
      throw new ConstructCommandError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível dar a ordem.",
        409,
      );
    }
  }

  return {
    ...encounter,
    constructAuthorityById: {
      ...state.constructAuthorityById,
      [id]: authority,
    },
    constructControlHistory: [
      ...(state.constructControlHistory ?? []).slice(-99),
      {
        kind: event.type === "set-construct-authority" ? "authority" : "order",
        participantId: id,
        actorUserId,
        round: state.round,
        authority,
      },
    ],
  };
}

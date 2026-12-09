import type { CharacterDocument } from "@/lib/types/character";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";
import {
  canManageEncounter,
  type EncounterComplicationTargetOption,
  type EncounterDocument,
} from "@/services/repository/encounter-repo";
import {
  grantEncounterHeroPoint,
  recordEncounterComplication,
} from "./record-encounter-complication";

export class ComplicationProposalError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export type ComplicationProposalCommand =
  | {
      action: "propose";
      id: string;
      participantId: string;
      complicationId: string;
      context: string;
    }
  | {
      action: "review";
      id: string;
      decision: "confirmed" | "declined";
      reason: string;
    };

export type ComplicationProposal = {
  id: string;
  participantId: string;
  participantLabel: string;
  complicationId: string;
  complicationName: string;
  complicationDescription: string;
  context: string;
  proposerId: string;
  proposedAt: string;
} & (
  | { status: "pending" }
  | {
      status: "confirmed" | "declined";
      reason: string;
      reviewerId: string;
      reviewedAt: string;
    }
);

export interface ComplicationProposalInbox {
  canReview: boolean;
  targets: readonly EncounterComplicationTargetOption[];
  proposals: readonly ComplicationProposal[];
}

function required(value: unknown, max: number, label: string): string {
  if (typeof value === "string" && value.trim() && value.trim().length <= max) {
    return value.trim();
  }
  throw new ComplicationProposalError(
    400,
    `Informe ${label} (até ${max} caracteres).`,
  );
}

export function parseComplicationProposalCommand(
  input: unknown,
): ComplicationProposalCommand {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ComplicationProposalError(400, "Pedido de complicação inválido.");
  }
  const data = input as Record<string, unknown>;
  const id = required(data.id, 128, "o identificador");
  if (!/^proposal-[a-zA-Z0-9-]+$/.test(id)) {
    throw new ComplicationProposalError(
      400,
      "Identificador de sugestão inválido.",
    );
  }
  if (
    data.action === "propose" &&
    Object.keys(data).every((key) =>
      ["action", "id", "participantId", "complicationId", "context"].includes(
        key,
      ),
    )
  ) {
    return {
      action: "propose",
      id,
      participantId: required(data.participantId, 512, "o participante"),
      complicationId: required(data.complicationId, 512, "a complicação"),
      context: required(data.context, 2000, "o contexto"),
    };
  }
  if (
    data.action === "review" &&
    (data.decision === "confirmed" || data.decision === "declined") &&
    Object.keys(data).every((key) =>
      ["action", "id", "decision", "reason"].includes(key),
    )
  ) {
    return {
      action: "review",
      id,
      decision: data.decision,
      reason: required(data.reason, 2000, "a justificativa"),
    };
  }
  throw new ComplicationProposalError(400, "Ação de complicação inválida.");
}

export function assertProposalAccess(
  encounter: EncounterDocument,
  uid: string,
  forReview = false,
  isAdministrator = false,
): asserts encounter is EncounterDocument & { session: SessionState } {
  const canReview = encounter.tabletop
    ? canManageEncounter(encounter, uid, isAdministrator)
    : encounter.adminId === uid;
  if (
    !canReview &&
    (forReview || !encounter.participantUserIds.includes(uid))
  ) {
    throw new ComplicationProposalError(
      403,
      "Você não tem permissão para esta ação no encontro.",
    );
  }
  if (encounter.status !== "active" || !encounter.session) {
    throw new ComplicationProposalError(
      409,
      "O encontro não possui uma sessão ativa.",
    );
  }
}

export function getProposalParticipant(
  encounter: EncounterDocument & { session: SessionState },
  participantId: string,
  uid: string,
) {
  if (
    !Object.hasOwn(encounter.state.participants, participantId) ||
    !Object.hasOwn(encounter.session.participants, participantId)
  )
    return undefined;
  const participant = encounter.state.participants[participantId];
  if (
    !participant.characterId ||
    participant.kind === "object" ||
    encounter.session.participants[participantId].kind === "object"
  )
    return undefined;
  return getEncounterParticipantUserId(participant) === uid
    ? participant
    : undefined;
}

export function proposalTarget(
  participant: { id: string; label: string },
  character: CharacterDocument,
): EncounterComplicationTargetOption {
  return {
    participantId: participant.id,
    label: participant.label,
    complications: (character.identity.complications ?? []).flatMap(
      (definition) => {
        const id = definition.id.trim();
        const name = definition.name.trim();
        const description = definition.description.trim();
        return id && name && description ? [{ id, name, description }] : [];
      },
    ),
  };
}

type Submit = Extract<ComplicationProposalCommand, { action: "propose" }>;
type Review = Extract<ComplicationProposalCommand, { action: "review" }>;

export function checkProposalReplay(
  existing: ComplicationProposal,
  input: Submit,
  uid: string,
) {
  if (
    existing.proposerId !== uid ||
    existing.participantId !== input.participantId ||
    existing.complicationId !== input.complicationId ||
    existing.context !== input.context
  ) {
    throw new ComplicationProposalError(
      409,
      "Identificador de sugestão já utilizado.",
    );
  }
  return existing;
}

export function makeComplicationProposal(
  input: Submit,
  uid: string,
  target: EncounterComplicationTargetOption,
  proposedAt: string,
): ComplicationProposal {
  const definition = target.complications.find(
    ({ id }) => id === input.complicationId,
  );
  if (!definition)
    throw new ComplicationProposalError(
      409,
      "Complicação não encontrada na ficha vinculada.",
    );
  return {
    id: input.id,
    participantId: target.participantId,
    participantLabel: target.label,
    complicationId: definition.id,
    complicationName: definition.name,
    complicationDescription: definition.description,
    context: input.context,
    proposerId: uid,
    proposedAt,
    status: "pending",
  };
}

export function reviewComplicationProposal(
  encounter: EncounterDocument & { session: SessionState },
  proposal: ComplicationProposal,
  input: Review,
  uid: string,
  reviewedAt: string,
  isAdministrator = false,
) {
  assertProposalAccess(encounter, uid, true, isAdministrator);
  if (proposal.status !== "pending") {
    if (
      proposal.status === input.decision &&
      proposal.reason === input.reason
    ) {
      return { proposal, session: encounter.session, duplicate: true };
    }
    throw new ComplicationProposalError(409, "Esta sugestão já foi decidida.");
  }
  const reviewed: ComplicationProposal = {
    ...proposal,
    reviewerId: uid,
    reviewedAt,
    status: input.decision,
    reason: input.reason,
  };
  if (input.decision === "declined") {
    return { proposal: reviewed, session: encounter.session, duplicate: false };
  }
  if (
    !getProposalParticipant(
      encounter,
      proposal.participantId,
      proposal.proposerId,
    )
  ) {
    throw new ComplicationProposalError(
      409,
      "O participante não está mais vinculado ao jogador neste encontro.",
    );
  }
  if (
    encounter.session.complicationOccurrences?.some(
      ({ id }) => id === proposal.id,
    )
  ) {
    throw new ComplicationProposalError(
      409,
      "Já existe outra ocorrência com este identificador.",
    );
  }
  const recorded = recordEncounterComplication(encounter.session, {
    sceneId: encounter.id,
    occurrenceId: proposal.id,
    participantId: proposal.participantId,
    complicationId: proposal.complicationId,
    complicationName: proposal.complicationName,
    complicationDescription: proposal.complicationDescription,
    description: proposal.context,
  });
  const granted = grantEncounterHeroPoint(recorded.session, {
    occurrenceId: proposal.id,
    participantId: proposal.participantId,
    reason: input.reason,
  });
  return { proposal: reviewed, session: granted.session, duplicate: false };
}

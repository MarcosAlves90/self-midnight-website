import type { D20Roller } from "@/modules/check-resolution";
import { consumeEncounterAction } from "@/modules/combat-actions";
import type { EncounterState } from "@/modules/encounter-state";
import type { Power } from "@/modules/powers";
import type { SessionState } from "@/modules/session-state";
import {
  approveCounteringInterrupt,
  describeCounteringInterruptCounter,
  releaseCounteringReady,
  prepareInterruptResources,
  isPendingCounteringInterruptLive,
  resolveCounteringInterrupt,
  type ConfirmedIncomingCounteringEffect,
  type CounteringInterruptDecision,
  type CounteringInterruptRequest,
} from "./resolve-countering-interrupt";

const MAX_INTERRUPTS = 96;
function sameReference(
  left: CounteringInterruptRequest["incoming"],
  right: CounteringInterruptRequest["incoming"],
) {
  return (
    left.participantId === right.participantId &&
    left.powerId === right.powerId &&
    left.effectId === right.effectId
  );
}
function turn(state: EncounterState) {
  return `${state.round}:${state.activeParticipantId}`;
}
function replace(
  session: SessionState,
  receipt: CounteringInterruptDecision,
): SessionState {
  return {
    ...session,
    counteringInterrupts: (session.counteringInterrupts ?? []).map((row) =>
      row.id === receipt.id ? receipt : row,
    ),
  };
}

export function proposeCounteringInterrupt(
  encounter: EncounterState,
  session: SessionState,
  request: CounteringInterruptRequest,
  ownerId: string,
  counterPower?: Power,
) {
  const records = session.counteringInterrupts ?? [];
  const previous = records.find(({ id }) => id === request.id);
  if (previous) {
    if (
      previous.counterOwnerId !== ownerId ||
      previous.method !== request.method ||
      previous.declarationId !== request.declarationId ||
      previous.subjectId !== request.subjectId ||
      !sameReference(previous.counter, request.counter) ||
      !sameReference(previous.incoming, request.incoming)
    )
      throw new Error("Identificador já registrado para outra reação.");
    return { encounter, session, receipt: previous };
  }
  if (records.length >= MAX_INTERRUPTS)
    throw new Error(
      "Limite de contraposições reativas deste encontro atingido.",
    );
  if (
    records.some(
      (row) =>
        row.counter.participantId === request.counter.participantId &&
        row.status === "approved" &&
        row.authorizedTurn === turn(encounter) &&
        row.subjectId === request.subjectId &&
        sameReference(row.incoming, request.incoming),
    )
  ) {
    throw new Error("Já há uma contraposição ativa para esse efeito.");
  }
  if (!counterPower)
    throw new Error("A ficha vinculada precisa estar disponível.");
  const next = prepareInterruptResources(
    encounter,
    session,
    request,
    counterPower,
  );
  const receipt: CounteringInterruptDecision = {
    ...request,
    status: "pending",
    counterOwnerId: ownerId,
    requestedTurn: turn(encounter),
    ...describeCounteringInterruptCounter(request, counterPower),
  };
  return {
    encounter: next,
    session: { ...session, counteringInterrupts: [...records, receipt] },
    receipt,
  };
}

export function adjudicateCounteringInterrupt(input: {
  encounter: EncounterState;
  session: SessionState;
  id: string;
  approve: boolean;
  masterId: string;
  powers?: { counterPower: Power; incomingPower: Power };
}) {
  const { encounter, session, id } = input;
  const records = session.counteringInterrupts ?? [];
  const pending = records.find((row) => row.id === id);
  if (!pending)
    throw new Error("Pedido de contraposição reativa não encontrado.");
  if (
    !input.approve &&
    (pending.status === "approved" || pending.status === "pending")
  ) {
    const receipt = { ...pending, status: "rejected" as const };
    return {
      encounter: releaseCounteringReady(encounter, pending),
      session: replace(session, receipt),
      receipt,
    };
  }
  if (pending.status !== "pending")
    return { encounter, session, receipt: pending };
  if (!input.powers)
    throw new Error("As fichas vinculadas precisam estar disponíveis.");
  if (!isPendingCounteringInterruptLive(encounter, pending))
    throw new Error("O turno ou a ação preparada desta resposta expirou.");
  if (
    records.some(
      (row) =>
        row.status === "approved" &&
        row.authorizedTurn === turn(encounter) &&
        row.subjectId === pending.subjectId &&
        sameReference(row.incoming, pending.incoming),
    )
  )
    throw new Error(
      "Esse efeito já tem uma contraposição aprovada neste turno.",
    );
  const receipt = approveCounteringInterrupt({
    encounter,
    session,
    pending,
    ...input.powers,
    adjudicatorId: input.masterId,
  });
  return { encounter, session: replace(session, receipt), receipt };
}

export function findApprovedCounteringInterrupt(
  encounter: EncounterState,
  session: SessionState,
  reference: CounteringInterruptRequest["incoming"],
  subjectId: string,
  occurrenceId?: string,
): CounteringInterruptDecision | undefined {
  return session.counteringInterrupts?.find(
    (row) =>
      row.status === "approved" &&
      (row.declarationId === undefined || row.declarationId === occurrenceId) &&
      row.authorizedTurn === turn(encounter) &&
      row.subjectId === subjectId &&
      sameReference(row.incoming, reference),
  );
}

/** The source attack must already have passed its authoritative validation. */
export function applyApprovedCounteringInterrupt(input: {
  encounter: EncounterState;
  session: SessionState;
  opportunity: ConfirmedIncomingCounteringEffect;
  counterPower: Power;
  roll: D20Roller;
}) {
  const { encounter, session, opportunity } = input;
  const replay = session.counteringInterrupts?.find(
    (row) =>
      row.status === "resolved" &&
      row.resolvedAt === opportunity.occurrenceId &&
      row.subjectId === opportunity.subjectId &&
      sameReference(row.incoming, opportunity.reference),
  );
  if (replay)
    return {
      encounter,
      session,
      receipt: replay,
      cancelIncoming: replay.result?.outcome === "countered",
      repeated: true,
    };
  const approved = findApprovedCounteringInterrupt(
    encounter,
    session,
    opportunity.reference,
    opportunity.subjectId,
    opportunity.occurrenceId,
  );
  if (!approved) return undefined;
  // Assert budget before the counter rolls; the provisional state is not committed.
  consumeEncounterAction(
    encounter,
    opportunity.reference.participantId,
    "standard",
    session,
  );
  const resolution = resolveCounteringInterrupt({ ...input, approved });
  const next = resolution.cancelIncoming
    ? consumeEncounterAction(
        resolution.encounter,
        opportunity.reference.participantId,
        "standard",
        resolution.session,
      ).encounter
    : resolution.encounter;
  return {
    ...resolution,
    encounter: next,
    session: replace(resolution.session, resolution.receipt),
    repeated: false,
  };
}

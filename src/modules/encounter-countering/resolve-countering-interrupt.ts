import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { ATTACKED_REACTION_TRIGGER_KIND } from "@/modules/encounter-state/domain/reaction-trigger-catalog";
import { assertPowerReactionTriggerMatches } from "@/modules/power-uses/domain/validate-power-reaction-trigger";
import { consumeEncounterAction } from "@/modules/combat-actions";
import type { D20Roller } from "@/modules/check-resolution";
import {
  applyEncounterEvent,
  type EncounterReactionTrigger,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  commitEncounterReadyReaction,
  expireEncounterReady,
  setEncounterReady,
} from "@/modules/encounter-state/domain/ready-maneuver";
import { getPowerEffectProfile, type Power } from "@/modules/powers";
import { applySessionEvent, type SessionState } from "@/modules/session-state";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import type { CounteringEffectRef } from "./countering-types";
import { resolveCounteringCheck } from "./resolve-countering-check";

export type CounteringInterruptMethod = "ready" | "reaction" | "hero-point";

export interface CounteringInterruptRequest {
  id: string;
  declarationId?: string;
  method: CounteringInterruptMethod;
  counter: CounteringEffectRef;
  incoming: CounteringEffectRef;
  subjectId: string;
}

export interface CounteringInterruptDecision extends CounteringInterruptRequest {
  status: "pending" | "approved" | "rejected" | "resolved";
  counterOwnerId: string;
  approvedBy?: string;
  counterFingerprint?: string;
  counterDescription?: {
    label: string;
    descriptors: readonly string[];
    reactionTrigger?: string;
  };
  incomingDescriptors?: string;
  requestedTurn?: string;
  authorizedTurn?: string;
  resolvedAt?: string;
  result?: ReturnType<typeof resolveCounteringCheck>;
}

export interface ConfirmedIncomingCounteringEffect {
  /** Produced only at a validated server attack boundary. */
  occurrenceId: string;
  reference: CounteringEffectRef;
  subjectId: string;
  label: string;
  effectiveRank: number;
  descriptors: readonly string[];
}

const readyActions = {
  padrao: "standard",
  movimento: "move",
  livre: "free",
} as const;
const descriptors = (values: readonly string[]) =>
  JSON.stringify([...new Set(values)].sort());
const readyKey = (id: string) => `Contrapor · ${id}`;
const turn = (state: EncounterState) =>
  `${state.round}:${state.activeParticipantId}`;

export function isPendingCounteringInterruptLive(
  state: EncounterState,
  record: CounteringInterruptDecision,
): boolean {
  if (record.status !== "pending") return false;
  if (record.method === "ready") {
    return (
      state.participants[record.counter.participantId]?.readiedAction
        ?.action === readyKey(record.id)
    );
  }
  return record.requestedTurn === turn(state);
}

function sameEffect(left: CounteringEffectRef, right: CounteringEffectRef) {
  return (
    left.participantId === right.participantId &&
    left.powerId === right.powerId &&
    left.effectId === right.effectId
  );
}

function getCounterProfile(command: CounteringInterruptRequest, power: Power) {
  if (
    command.counter.powerId !== power.id ||
    !getEffectDescriptors(power, command.counter.effectId).length ||
    command.counter.effectId === "nulificar"
  ) {
    throw new Error(
      "Escolha um efeito compatível da ficha. Nulificar tem fluxo próprio.",
    );
  }
  const profile = getPowerEffectProfile(power, command.counter.effectId);
  const readyAction = readyActions[profile.action as keyof typeof readyActions];
  if (
    !Number.isSafeInteger(profile.rank) ||
    profile.rank < 1 ||
    !Number.isSafeInteger(profile.rank + 20) ||
    (command.method === "reaction" ? profile.action !== "reacao" : !readyAction)
  )
    throw new Error("O efeito escolhido não pode responder por esse método.");
  if (
    profile.range === "pessoal" &&
    command.counter.participantId !== command.subjectId
  )
    throw new Error("Um efeito pessoal só alcança seu usuário.");
  if (command.method === "reaction") {
    if (command.counter.participantId !== command.subjectId)
      throw new Error(
        "O gatilho Ao ser atacado exige que a ficha seja o alvo.",
      );
    assertPowerReactionTriggerMatches(profile, {
      id: command.id,
      kind: ATTACKED_REACTION_TRIGGER_KIND,
      participantId: command.counter.participantId,
      sourceParticipantId: command.incoming.participantId,
    });
  }
  const fingerprint = JSON.stringify([
    power.id,
    profile.effectId,
    profile.rank,
    profile.action,
    profile.range,
    descriptors(getEffectDescriptors(power, profile.effectId)),
    profile.reactionTrigger
      ? [profile.reactionTrigger.kind, profile.reactionTrigger.description]
      : null,
  ]);
  return { profile, readyAction, fingerprint };
}

function assertParticipants(
  state: EncounterState,
  session: SessionState,
  command: CounteringInterruptRequest,
) {
  if (
    !state.started ||
    command.counter.participantId === command.incoming.participantId ||
    [
      command.counter.participantId,
      command.incoming.participantId,
      command.subjectId,
    ].some(
      (id) =>
        !Object.hasOwn(state.participants, id) ||
        !Object.hasOwn(session.participants, id) ||
        session.participants[id]?.kind !== "character",
    )
  )
    throw new Error(
      "A contraposição precisa de personagens vinculados neste encontro.",
    );
}

export function describeCounteringInterruptCounter(
  command: CounteringInterruptRequest,
  power: Power,
) {
  const { profile, fingerprint } = getCounterProfile(command, power);
  return {
    counterFingerprint: fingerprint,
    counterDescription: {
      label: `${power.name} · ${profile.effect.name}`,
      descriptors: [...getEffectDescriptors(power, profile.effectId)],
      ...(command.method === "reaction" && profile.reactionTrigger
        ? { reactionTrigger: profile.reactionTrigger.description }
        : {}),
    },
  };
}

export function releaseCounteringReady(
  state: EncounterState,
  record: CounteringInterruptDecision,
): EncounterState {
  if (
    record.method !== "ready" ||
    state.participants[record.counter.participantId]?.readiedAction?.action !==
      readyKey(record.id)
  )
    return state;
  return expireEncounterReady(state, record.counter.participantId);
}

export function prepareInterruptResources(
  state: EncounterState,
  session: SessionState,
  command: CounteringInterruptRequest,
  power: Power,
): EncounterState {
  assertParticipants(state, session, command);
  const { readyAction } = getCounterProfile(command, power);
  if (command.method === "ready") {
    const spent = consumeEncounterAction(
      state,
      command.counter.participantId,
      "standard",
      session,
    ).encounter;
    return setEncounterReady(spent, command.counter.participantId, {
      actionKind: readyAction!,
      action: readyKey(command.id),
      trigger: "Quando ocorrer o efeito de oposição indicado",
    });
  }
  if (state.activeParticipantId !== command.incoming.participantId)
    throw new Error("Prepare a resposta ao efeito no turno da fonte.");
  if (
    command.method === "hero-point" &&
    (command.counter.participantId !== command.subjectId ||
      session.participants[command.subjectId]!.heroPoints < 1)
  ) {
    throw new Error(
      "A reação instantânea exige um Ponto Heroico do alvo do efeito.",
    );
  }
  assertSessionActionAllowed(
    session,
    command.counter.participantId,
    "reaction",
  );
  return state;
}

export function approveCounteringInterrupt(input: {
  encounter: EncounterState;
  session: SessionState;
  pending: CounteringInterruptDecision;
  counterPower: Power;
  incomingPower: Power;
  /** Caller verifies the authenticated encounter GM. */
  adjudicatorId: string;
}): CounteringInterruptDecision {
  const {
    pending,
    encounter,
    session,
    counterPower,
    incomingPower,
    adjudicatorId,
  } = input;
  if (
    pending.status !== "pending" ||
    !adjudicatorId ||
    encounter.activeParticipantId !== pending.incoming.participantId ||
    incomingPower.id !== pending.incoming.powerId ||
    getEffectDescriptors(incomingPower, pending.incoming.effectId).length === 0
  ) {
    throw new Error("Julgue a contraposição no turno da fonte vinculada.");
  }
  assertParticipants(encounter, session, pending);
  const { readyAction, fingerprint } = getCounterProfile(pending, counterPower);
  if (pending.counterFingerprint && pending.counterFingerprint !== fingerprint)
    throw new Error(
      "A ficha de contrapartida mudou; peça uma nova resposta antes de aprovar.",
    );
  getPowerEffectProfile(incomingPower, pending.incoming.effectId);
  const readied =
    encounter.participants[pending.counter.participantId]?.readiedAction;
  if (
    pending.method === "ready" &&
    (readied?.action !== readyKey(pending.id) ||
      readied.actionKind !== readyAction)
  ) {
    throw new Error("A ação preparada para este efeito expirou.");
  }
  if (
    pending.method === "hero-point" &&
    (pending.counter.participantId !== pending.subjectId ||
      session.participants[pending.subjectId]!.heroPoints < 1)
  ) {
    throw new Error(
      "A reação instantânea exige um Ponto Heroico do alvo do efeito.",
    );
  }
  return {
    ...pending,
    status: "approved",
    approvedBy: adjudicatorId,
    authorizedTurn: turn(encounter),
    counterFingerprint: fingerprint,
    incomingDescriptors: descriptors(getEffectDescriptors(incomingPower, pending.incoming.effectId)),
  };
}

export function resolveCounteringInterrupt(input: {
  encounter: EncounterState;
  session: SessionState;
  approved: CounteringInterruptDecision;
  opportunity: ConfirmedIncomingCounteringEffect;
  /** The transaction must load and authorize the current counter power. */
  counterPower: Power;
  roll: D20Roller;
}): {
  encounter: EncounterState;
  session: SessionState;
  receipt: CounteringInterruptDecision;
  cancelIncoming: boolean;
} {
  const { encounter, session, approved, opportunity } = input;
  if (
    approved.status !== "approved" ||
    !approved.approvedBy ||
    approved.authorizedTurn !== turn(encounter) ||
    !sameEffect(approved.incoming, opportunity.reference) ||
    approved.subjectId !== opportunity.subjectId ||
    encounter.activeParticipantId !== opportunity.reference.participantId ||
    !opportunity.occurrenceId ||
    (approved.declarationId !== undefined &&
      approved.declarationId !== opportunity.occurrenceId) ||
    !opportunity.descriptors.length ||
    approved.incomingDescriptors !== descriptors(opportunity.descriptors) ||
    !Number.isSafeInteger(opportunity.effectiveRank) ||
    opportunity.effectiveRank < 1 ||
    !Number.isSafeInteger(opportunity.effectiveRank + 20)
  )
    throw new Error("A aprovação não corresponde a este efeito ou turno.");
  assertParticipants(encounter, session, approved);
  const { profile, readyAction, fingerprint } = getCounterProfile(
    approved,
    input.counterPower,
  );
  if (approved.counterFingerprint !== fingerprint)
    throw new Error("A contrapartida da ficha mudou depois da aprovação.");
  const id = approved.counter.participantId;
  let nextEncounter = encounter;
  let nextSession = session;
  if (approved.method === "ready") {
    assertSessionActionAllowed(session, id, "reaction");
    assertSessionActionAllowed(session, id, readyAction!);
    const readied = encounter.participants[id]?.readiedAction;
    if (
      readied?.action !== readyKey(approved.id) ||
      readied.actionKind !== readyAction
    )
      throw new Error("A ação preparada para este efeito expirou.");
    nextEncounter = commitEncounterReadyReaction(
      encounter,
      id,
      opportunity.reference.participantId,
    );
  } else if (approved.method === "hero-point") {
    if (id !== opportunity.subjectId)
      throw new Error(
        "Só o alvo pode contrapor instantaneamente com um Ponto Heroico.",
      );
    assertSessionActionAllowed(session, id, "reaction");
    nextSession = applySessionEvent(session, {
      type: "spend-hero-point",
      participantId: id,
      purpose: "instant-counter",
    }).state;
  } else {
    const trigger: EncounterReactionTrigger = {
      id: JSON.stringify(["countering", opportunity.occurrenceId, approved.id]),
      kind: ATTACKED_REACTION_TRIGGER_KIND,
      participantId: id,
      sourceParticipantId: opportunity.reference.participantId,
    };
    assertPowerReactionTriggerMatches(profile, trigger);
    nextEncounter = applyEncounterEvent(encounter, {
      type: "record-reaction-trigger",
      trigger,
    }).state;
    nextEncounter = consumeEncounterAction(
      nextEncounter,
      id,
      "reaction",
      session,
      trigger,
    ).encounter;
  }
  const result = resolveCounteringCheck(
    {
      label: `${input.counterPower.name} · ${profile.effect.name}`,
      rank: profile.rank,
    },
    { label: opportunity.label, rank: opportunity.effectiveRank },
    input.roll,
  );
  return {
    encounter: nextEncounter,
    session: nextSession,
    cancelIncoming: result.outcome === "countered",
    receipt: {
      ...approved,
      status: "resolved",
      resolvedAt: opportunity.occurrenceId,
      result,
    },
  };
}

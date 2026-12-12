import { hasSuppressedProtection, type NullifySuppression } from "./nullify-suppression-ledger";
import { isSessionDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { isParalyzedCondition } from "@/modules/session-state/domain/condition-implications";
import { assertVoluntarySessionAgency, getSessionActionRestriction } from "@/modules/session-state/domain/session-action-restriction";
import type { Power } from "@/modules/powers/domain/types";
import {
  countModifierApplications,
  getPowerEffectProfile,
} from "@/modules/powers";
import type {
  ParticipantSessionState,
  SessionState,
} from "@/modules/session-state/domain/types";

export interface MaintainedProtection {
  powerId: string;
  label: string;
  duration: "sustentado" | "continuo";
  rank: number;
  impervious: number;
  status: "inactive" | "active" | "ended" | "interrupted" | "lapsed";
  maintainedRound?: number;
  /** Ordered audit trail of the newest transitions; never drives other effects. */
  history?: readonly ProtectionTransition[];
}

type ProtectionTransition = {
  type: "activated" | "maintained" | "ended" | "interrupted" | "lapsed";
  round?: number;
  requestId?: string;
};

export const PROTECTION_COMMANDS = ["activate", "maintain", "end"] as const;
export type ProtectionOperation = (typeof PROTECTION_COMMANDS)[number];

export interface ManageProtectionCommand {
  type: "manage-protection";
  participantId: string;
  powerId: string;
  operation: ProtectionOperation;
  round: number;
  requestId: string;
  expectedVersion?: number;
}

export interface ProtectionRoundReceipts {
  round: number;
  commands: readonly Pick<
    ManageProtectionCommand,
    "requestId" | "operation" | "powerId"
  >[];
}

const PROTECTION = "protecao";
const PROTECTION_HISTORY_LIMIT = 64;

function recordTransition(
  effect: MaintainedProtection,
  event: ProtectionTransition,
) {
  return {
    ...effect,
    history: [
      ...(effect.history ?? []).slice(1 - PROTECTION_HISTORY_LIMIT),
      event,
    ],
  };
}

export function createProtectionEffectOptions(powers: readonly Power[]) {
  return powers.flatMap((power): MaintainedProtection[] => {
    if (!power.effects.some((effect) => effect.id === PROTECTION)) return [];
    const profile = getPowerEffectProfile(power, PROTECTION);
    if (
      (profile.duration !== "sustentado" && profile.duration !== "continuo") ||
      (profile.action !== "livre" && profile.action !== "nenhuma") ||
      profile.range !== "pessoal" ||
      profile.rank < 1
    )
      return [];
    return [
      {
        powerId: power.id,
        label: power.name,
        duration: profile.duration,
        rank: profile.rank,
        impervious: countModifierApplications(
          power.modifiers,
          PROTECTION,
          "impenetravel",
        ),
        status: "inactive",
      },
    ];
  });
}

export function protectionCanTakeFreeAction(
  session: SessionState,
  participantId: string,
): boolean {
  const participant = session.participants[participantId];
  if (
    !participant ||
    getSessionActionRestriction(session, participantId) === "stunned"
  )
    return false;

  // This supported self-Protection profile uses a physical free action.
  // Preserve legacy terminal incapacitation IDs not surfaced by the action helper.
  const blocksPhysicalFreeAction = (id: string) =>
    isParalyzedCondition(id) || id === "morto" || id === "inconsciente";
  return !participant.conditions.some(
    ({ conditionId, components }) =>
      blocksPhysicalFreeAction(conditionId) ||
      components.some(blocksPhysicalFreeAction),
  );
}

function updateParticipant(
  session: SessionState,
  participantId: string,
  participant: ParticipantSessionState,
): SessionState {
  return {
    ...session,
    participants: { ...session.participants, [participantId]: participant },
  };
}

function endEffect(
  effect: MaintainedProtection,
  status: "interrupted" | "lapsed" | "ended",
  metadata?: { round?: number; requestId?: string },
): MaintainedProtection {
  const cleared = { ...effect, status };
  delete cleared.maintainedRound;
  return recordTransition(cleared, { type: status, ...metadata });
}

export function interruptProtectionPower(
  session: SessionState,
  participantId: string,
  powerId: string,
): SessionState {
  const participant = session.participants[participantId];
  if (!participant?.protectionEffects?.some((effect) => effect.powerId === powerId && effect.status === "active"))
    return session;
  return updateParticipant(session, participantId, {
    ...participant,
    protectionEffects: participant.protectionEffects.map((effect) =>
      effect.powerId === powerId && effect.status === "active" ? endEffect(effect, "interrupted") : effect,
    ),
  });
}

export function interruptUnavailableProtection(
  session: SessionState,
): SessionState {
  let state = session;
  for (const [participantId, participant] of Object.entries(
    session.participants,
  )) {
    const canSustain = protectionCanTakeFreeAction(session, participantId);
    const interrupted = (effect: MaintainedProtection) =>
      effect.status === "active" &&
      (!isSessionDevicePowerAvailable(session, participantId, effect.powerId) ||
        (effect.duration === "sustentado" && !canSustain));
    if (!participant.protectionEffects?.some(interrupted)) continue;
    state = updateParticipant(state, participantId, {
      ...participant,
      protectionEffects: participant.protectionEffects.map((effect) =>
        interrupted(effect) ? endEffect(effect, "interrupted") : effect,
      ),
    });
  }
  return state;
}

export function finishProtectionTurn(
  session: SessionState,
  participantId: string,
  round: number,
): SessionState {
  const reconciled = interruptUnavailableProtection(session);
  const participant = reconciled.participants[participantId];
  if (
    !participant?.protectionEffects?.some(
      (effect) =>
        effect.status === "active" &&
        effect.duration === "sustentado" &&
        effect.maintainedRound !== round,
    )
  )
    return reconciled;
  return updateParticipant(reconciled, participantId, {
    ...participant,
    protectionEffects: participant.protectionEffects.map((effect) =>
      effect.status === "active" &&
      effect.duration === "sustentado" &&
      effect.maintainedRound !== round
        ? endEffect(effect, "lapsed", { round })
        : effect,
    ),
  });
}

export function executeProtectionCommand(
  session: SessionState,
  turn: { started: boolean; round: number; activeParticipantId: string | null; nullifySuppressions?: readonly NullifySuppression[] },
  command: ManageProtectionCommand,
): SessionState {
  if (
    !turn.started ||
    turn.activeParticipantId !== command.participantId ||
    turn.round !== command.round
  )
    throw new Error(
      "A Proteção só pode ser gerenciada no turno ativo do participante.",
    );
  const participant = session.participants[command.participantId];
  const effect = participant?.protectionEffects?.find(
    (candidate) => candidate.powerId === command.powerId,
  );
  if (!participant || !effect)
    throw new Error(
      "Proteção sustentada ou contínua não encontrada nesta ficha.",
    );
  const receipts =
    participant.protectionReceipts?.round === command.round
      ? participant.protectionReceipts.commands
      : [];
  const prior = receipts.find((item) => item.requestId === command.requestId);
  if (prior) {
    if (
      prior.operation !== command.operation ||
      prior.powerId !== command.powerId
    )
      throw new Error("Identificador de ação de Proteção já utilizado.");
    return session;
  }
  // An existing receipt is a read-only replay, not another voluntary action.
  assertVoluntarySessionAgency(session, command.participantId);
  if (command.operation !== "end" && hasSuppressedProtection(turn.nullifySuppressions, command.participantId, command.powerId))
    throw new Error("A Proteção está suprimida por Nulificar.");
  if (command.operation !== "end" &&
      !isSessionDevicePowerAvailable(session, command.participantId, command.powerId))
    throw new Error("Esta Proteção está ligada a um Device indisponível.");
  if (receipts.length >= 48)
    throw new Error("Limite de ações de Proteção atingido neste turno.");
  if (!protectionCanTakeFreeAction(session, command.participantId))
    throw new Error("O participante não pode executar ações livres.");
  if (
    command.operation === "maintain" &&
    (effect.duration !== "sustentado" || effect.status !== "active")
  )
    throw new Error("Somente uma Proteção sustentada ativa requer manutenção.");
  if (command.operation === "activate" && effect.status === "active")
    throw new Error("A Proteção já está ativa.");
  if (command.operation === "end" && effect.status !== "active")
    throw new Error("A Proteção não está ativa.");
  const replacement: MaintainedProtection =
    command.operation === "end"
      ? endEffect(effect, "ended", {
          round: command.round,
          requestId: command.requestId,
        })
      : {
          ...effect,
          status: "active",
          ...(effect.duration === "sustentado"
            ? { maintainedRound: command.round }
            : {}),
        };
  const { operation, powerId, requestId } = command;
  const audited =
    operation === "end"
      ? replacement
      : recordTransition(replacement, {
          type: operation === "maintain" ? "maintained" : "activated",
          round: command.round,
          requestId,
        });
  return updateParticipant(session, command.participantId, {
    ...participant,
    protectionEffects: participant.protectionEffects!.map((item) =>
      item === effect ? audited : item,
    ),
    protectionReceipts: {
      round: command.round,
      commands: [...receipts, { requestId, operation, powerId }],
    },
  });
}

export function getActiveMaintainedProtectionRanks(
  session: SessionState | undefined,
  participantId: string | undefined,
) {
  const participant =
    participantId === undefined
      ? undefined
      : session?.participants[participantId];
  const canSustain =
    session !== undefined &&
    participantId !== undefined &&
    protectionCanTakeFreeAction(session, participantId);
  return (participant?.protectionEffects ?? []).reduce(
    (total, effect) => {
      if (
        effect.status !== "active" ||
        (session && participantId !== undefined && !isSessionDevicePowerAvailable(session, participantId, effect.powerId)) ||
        (effect.duration === "sustentado" && !canSustain)
      )
        return total;
      return {
        rank: total.rank + effect.rank,
        impervious: total.impervious + effect.impervious,
      };
    },
    { rank: 0, impervious: 0 },
  );
}

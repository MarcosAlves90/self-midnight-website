import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import type { MindReadingContact } from "@/modules/encounter-state/domain/mind-reading-contact";
import type { IllusionRecognition } from "@/modules/encounter-state/domain/sensory-illusion";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

type Link = {
  readonly participantId: string;
  readonly sheetId: string;
  readonly ownerId: string;
};
type Scope = Pick<EncounterDocument, "id" | "adminId" | "participantUserIds" | "state" | "tabletop">;

type PrivateSensoryOutcome =
  | { readonly kind: "communication"; readonly text: string }
  | { readonly kind: "mind-reading"; readonly contact: MindReadingContact | "resisted" }
  | { readonly kind: "illusion"; readonly recognition: IllusionRecognition }
  | { readonly kind: "comprehend"; readonly interpretable: boolean }
  | { readonly kind: "observation"; readonly result: "unconfirmed" | "concealed" | "detected" | "pinpointed" }
  | { readonly kind: "sustained-effect"; readonly status: "active" | "ended" };

export type PrivateSensoryReceipt = {
  readonly encounterId: string;
  readonly gmId: string;
  readonly ownerId: string;
  readonly targetOwnerId?: string;
  readonly actionVersion: number;
  readonly actor: Link;
  readonly target?: Link;
  readonly outcome: PrivateSensoryOutcome;
};

export type SensoryReceiptView = {
  readonly encounterVersion: number;
  readonly actorId: string;
  readonly targetId?: string;
  readonly outcome: PrivateSensoryOutcome;
};

function getLink(state: EncounterState, id: string): Link | undefined {
  const actor = Object.hasOwn(state.participants, id) ? state.participants[id] : undefined;
  if (!actor?.characterId || actor.kind === "object") return;
  const ownerId = getEncounterParticipantUserId(actor);
  if (ownerId) return { participantId: id, sheetId: actor.characterId, ownerId };
}

function stillBound(scope: Scope, saved: Link): boolean {
  const fresh = getLink(scope.state, saved.participantId);
  return fresh?.ownerId === saved.ownerId && fresh.sheetId === saved.sheetId &&
    (fresh.ownerId === scope.adminId || scope.participantUserIds.includes(fresh.ownerId));
}

/** Never attach this record to the shared encounter, archive or public log. */
export function buildPrivateSensoryReceipt(
  scope: Scope, version: number, actorId: string, targetId: string | undefined, outcome: PrivateSensoryOutcome,
): PrivateSensoryReceipt {
  const actor = getLink(scope.state, actorId);
  const target = targetId === undefined ? undefined : getLink(scope.state, targetId);
  const needsTarget = outcome.kind !== "comprehend" && outcome.kind !== "sustained-effect";
  if (!Number.isSafeInteger(version) || version < 1 ||
      !actor || !stillBound(scope, actor) ||
      (needsTarget ? !target || target.participantId === actorId || !stillBound(scope, target) : targetId !== undefined))
    throw new Error("A ação sensorial precisa de fichas vinculadas.");
  return {
    encounterId: scope.id, gmId: scope.adminId, ownerId: actor.ownerId, actionVersion: version, actor, outcome,
    ...(target ? { target, targetOwnerId: target.ownerId } : {}),
  };
}

/** Server-side projection using the authenticated UID and current bindings:
 * a participant's role in the scene does not grant visibility on its own. */
export function getSensoryReceiptView(
  scope: Scope, viewerId: string, receipt: PrivateSensoryReceipt, isAdministrator = false,
): SensoryReceiptView | undefined {
  if (!viewerId || receipt.encounterId !== scope.id || receipt.gmId !== scope.adminId ||
      receipt.ownerId !== receipt.actor.ownerId || receipt.targetOwnerId !== receipt.target?.ownerId ||
      !stillBound(scope, receipt.actor) || (receipt.target && !stillBound(scope, receipt.target))) return;

  const canReferee = scope.tabletop ? isAdministrator : viewerId === scope.adminId;
  if (!canReferee) {
    if (!scope.participantUserIds.includes(viewerId)) return;
    const kind = receipt.outcome.kind;
    // Failed recognition does not tell the observer that an illusion exists.
    // Mind Reading never silently alerts the target or other players.
    const eligible = kind === "communication"
      ? viewerId === receipt.actor.ownerId || viewerId === receipt.target?.ownerId
      : kind === "illusion"
        ? viewerId === receipt.target?.ownerId && receipt.outcome.recognition === "recognized"
        : viewerId === receipt.actor.ownerId;
    if (!eligible) return;
  }
  if (!canReferee && receipt.outcome.kind === "observation") {
    // A failed or imprecise observation never reveals whether the subject existed.
    const result = receipt.outcome.result === "concealed" ? "unconfirmed" : receipt.outcome.result;
    return { encounterVersion: receipt.actionVersion, actorId: receipt.actor.participantId, outcome: { kind: "observation", result } };
  }
  if (!canReferee && receipt.outcome.kind === "illusion" && receipt.target) {
    // Seeing through an illusion does not unmask its caster.
    return { encounterVersion: receipt.actionVersion, actorId: receipt.target.participantId, outcome: receipt.outcome };
  }
  return {
    encounterVersion: receipt.actionVersion, actorId: receipt.actor.participantId,
    ...(receipt.target ? { targetId: receipt.target.participantId } : {}),
    outcome: receipt.outcome,
  };
}

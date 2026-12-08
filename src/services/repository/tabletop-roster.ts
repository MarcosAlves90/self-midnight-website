import { applyEncounterEvent, getEncounterParticipantUserId } from "@/modules/encounter-state";
import {
  createEncounterDocument,
  type EncounterDocument,
  type ResolvedEncounterParticipant,
  type TabletopCommand,
} from "./encounter-repo";

export class TabletopError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const LIMIT = 64;

export function parseTabletopCommand(value: unknown): TabletopCommand {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new TabletopError(400, "Atualização inválida.");
  const input = value as Record<string, unknown>;
  if (input.type === "invite" && Object.keys(input).every((key) => ["type", "email"].includes(key))) {
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new TabletopError(400, "Informe o e-mail usado pela pessoa no MidNight.");
    return { type: "invite", email };
  }
  const id = (id: unknown): id is string =>
    typeof id === "string" && id.length > 0 && id.length <= 128 &&
    id.trim() === id && id !== "." && id !== ".." && !id.includes("/") && !/[\x00-\x1f]/.test(id);
  if (input.type === "revoke" && id(input.userId) &&
      Object.keys(input).every((key) => ["type", "userId"].includes(key)))
    return { type: "revoke", userId: input.userId };
  if (input.type === "add-character" &&
      Object.keys(input).every((key) => ["type", "characterId", "vehicleAssetId"].includes(key)) &&
      id(input.characterId) && (input.vehicleAssetId === undefined || id(input.vehicleAssetId)))
    return {
      type: "add-character",
      characterId: input.characterId,
      ...(input.vehicleAssetId === undefined ? {} : { vehicleAssetId: input.vehicleAssetId }),
    };
  throw new TabletopError(400, "Atualização inválida.");
}

export function assertTabletopCommand(
  document: EncounterDocument,
  uid: string,
  command: TabletopCommand,
): void {
  const host = document.adminId === uid;
  if (command.type !== "add-character" ? !host : !host && !document.participantUserIds.includes(uid))
    throw new TabletopError(403, "Você não tem permissão para esta atualização.");
  if (!document.tabletop || document.status !== "active")
    throw new TabletopError(409, "A mesa não está disponível para esta atualização.");
  if (command.type === "add-character" && (document.state.started || !document.session))
    throw new TabletopError(409, "Adicione fichas antes de iniciar o combate.");
}

export function inviteToTabletop(document: EncounterDocument, uid: string): EncounterDocument {
  if (document.adminId === uid || document.participantUserIds.includes(uid)) return document;
  if (document.participantUserIds.length >= LIMIT)
    throw new TabletopError(409, "A mesa atingiu o limite de participantes.");
  return {
    ...document,
    participantUserIds: [...document.participantUserIds, uid],
    version: document.version + 1,
    updatedAt: new Date(),
  };
}

export function revokeTabletopAccess(document: EncounterDocument, uid: string): EncounterDocument {
  if (uid === document.adminId)
    throw new TabletopError(409, "O criador não pode sair da própria mesa.");
  if (!document.participantUserIds.includes(uid))
    throw new TabletopError(404, "Essa conta não está na lista de acesso da mesa.");
  if (Object.values(document.state.participants).some((entry) =>
    entry.kind !== "object" && getEncounterParticipantUserId(entry) === uid))
    throw new TabletopError(409, "Essa pessoa ainda tem uma ficha nesta mesa. Mantenha o acesso ou comece uma mesa sem essa ficha.");
  return {
    ...document,
    participantUserIds: document.participantUserIds.filter((id) => id !== uid),
    version: document.version + 1,
    updatedAt: new Date(),
  };
}

export function addTabletopCharacter(
  document: EncounterDocument,
  participant: ResolvedEncounterParticipant,
): EncounterDocument {
  if (!document.session || document.state.started || !participant.userId)
    throw new TabletopError(409, "A mesa não está disponível para adicionar fichas.");
  const addition = createEncounterDocument(
    { title: document.title, tabletop: true, participants: [participant] },
    document.id, document.adminId,
  );
  const id = Object.keys(addition.state.participants)[0];
  if (Object.hasOwn(document.state.participants, id))
    throw new TabletopError(409, "Esta ficha já está na mesa.");
  if (Object.keys(document.state.participants).length >= LIMIT)
    throw new TabletopError(409, "A mesa atingiu o limite de peças.");
  const state = applyEncounterEvent(document.state, {
    type: "add-participant", participant: addition.state.participants[id],
  }).state;
  const session = addition.session!;
  const equipmentLifecycle = session.equipmentLifecycle;
  return {
    ...document,
    state,
    session: {
      ...document.session,
      participants: { ...document.session.participants, ...session.participants },
      ...(equipmentLifecycle ? {
        equipmentLifecycle: { ...document.session.equipmentLifecycle, ...equipmentLifecycle },
      } : {}),
    },
    version: document.version + 1,
    updatedAt: new Date(),
  };
}

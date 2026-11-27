import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export const ENCOUNTER_ARCHIVE_FORMAT = "midnight-encounter-archive";
export const ENCOUNTER_ARCHIVE_LIMIT = 256 * 1024;
export const ENCOUNTER_ARCHIVE_VERSION = 1;

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

interface Frame {
  revision: number;
  at: string;
  author: string;
  state: JsonObject;
  session?: JsonObject;
}

interface Archive {
  format: typeof ENCOUNTER_ARCHIVE_FORMAT;
  version: typeof ENCOUNTER_ARCHIVE_VERSION;
  scope: "private-archive";
  encounterId: string;
  owner: string;
  title: string;
  status: "active" | "ended";
  createdAt: string;
  exportedAt: string;
  checkpoint: Frame;
  events: Array<{
    previous: string;
    action: string;
    frame: Frame;
  }>;
}

function invalid(message: string): never {
  throw new Error(message);
}

function object(value: unknown): JsonObject {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    invalid("Objeto inválido no arquivo");
  return value as JsonObject;
}

function date(value: unknown): string {
  if (
    typeof value !== "string" ||
    Number.isNaN(Date.parse(value)) ||
    new Date(value).toISOString() !== value
  )
    invalid("Data inválida no arquivo");
  return value;
}

function id(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 160 ||
    /[\/\u0000-\u001f]/.test(value) ||
    ["__proto__", "constructor", "prototype"].includes(value)
  )
    invalid("Identificador inválido no arquivo");
  return value;
}

function sameKeys(left: string[], right: string[]) {
  const other = new Set(right);
  return left.length === other.size && left.every((key) => other.has(key));
}

export function encounterArchiveFrameDigest(frame: unknown) {
  function canonical(value: Json): string {
    if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
    if (value !== null && typeof value === "object") {
      return (
        "{" +
        Object.keys(value)
          .sort()
          .map((key) => JSON.stringify(key) + ":" + canonical(value[key]))
          .join(",") +
        "}"
      );
    }
    return JSON.stringify(value);
  }
  return createHash("sha256")
    .update(canonical(JSON.parse(JSON.stringify(frame))))
    .digest("hex");
}

function assertFrame(
  frameValue: unknown,
  owner: string,
  encounter: string,
): Frame {
  const frame = object(frameValue);
  if (!Number.isSafeInteger(frame.revision) || Number(frame.revision) < 1)
    invalid("Revisão inválida no arquivo");
  date(frame.at);
  if (frame.author !== owner) invalid("Autor externo não autorizado");
  const state = object(frame.state);
  if (
    state.id !== encounter ||
    typeof state.started !== "boolean" ||
    !Number.isSafeInteger(state.round) ||
    Number(state.round) < 0
  )
    invalid("Estado do encontro inválido");
  const participants = object(state.participants);
  const participantIds = Object.keys(participants);
  if (participantIds.length > 128) invalid("Número de participantes excedido");

  function requireParticipant(value: unknown) {
    if (!Object.hasOwn(participants, id(value)))
      invalid("Referência a participante inexistente");
  }

  for (const key of participantIds) {
    const participant = object(participants[key]);
    if (
      id(key) !== participant.id ||
      typeof participant.label !== "string" ||
      typeof participant.initiative !== "number" ||
      !Number.isFinite(participant.initiative)
    )
      invalid("Registro de participante inválido");
    if (participant.kind !== "object") {
      if (participant.userId !== owner)
        invalid("Participante externo não autorizado");
      id(participant.characterId);
    } else if (
      participant.userId !== undefined ||
      participant.characterId !== undefined
    ) {
      invalid("Objeto não pode referenciar uma conta ou ficha");
    }
  }

  const order = state.initiativeOrder;
  if (!Array.isArray(order) || new Set(order).size !== order.length)
    invalid("Ordem de iniciativa inválida");
  order.forEach(requireParticipant);
  if (state.activeParticipantId !== null) {
    requireParticipant(state.activeParticipantId);
    if (!order.includes(state.activeParticipantId))
      invalid("Participante ativo ausente da iniciativa");
  }

  for (const key of [
    "actionsByParticipant",
    "delayedTurnsByParticipant",
    "cureUseTurnByParticipant",
  ]) {
    if (key === "actionsByParticipant" || state[key] !== undefined)
      Object.keys(object(state[key])).forEach(requireParticipant);
  }

  const session =
    frame.session === undefined ? undefined : object(frame.session);
  if (
    session &&
    !sameKeys(participantIds, Object.keys(object(session.participants)))
  )
    invalid("Participantes da sessão não correspondem ao encontro");
  if (session?.equipmentLifecycle !== undefined)
    Object.keys(object(session.equipmentLifecycle)).forEach(requireParticipant);

  function check(value: Json, depth = 0): void {
    if (depth > 60) invalid("Estrutura excede a profundidade máxima");
    if (Array.isArray(value)) {
      value.forEach((item) => check(item, depth + 1));
    } else if (value !== null && typeof value === "object") {
      for (const [key, item] of Object.entries(value)) {
        if (/^(__proto__|constructor|prototype)$/.test(key))
          invalid("Propriedade inválida no arquivo");
        if (/campaign/i.test(key))
          invalid("Referência externa de campanha não autorizada");
        if (/userId$/i.test(key) && item !== owner)
          invalid("Conta externa não autorizada");
        if (/participantId$/i.test(key) && item !== null)
          requireParticipant(item);
        if (/participantIds$/i.test(key)) {
          if (!Array.isArray(item))
            invalid("Referências a participantes inválidas");
          item.forEach(requireParticipant);
        }
        check(item, depth + 1);
      }
    }
  }
  check(state);
  if (session) check(session);
  return frameValue as Frame;
}

function validateArchive(value: unknown, owner: string): Archive {
  const archive = object(value);
  if (
    archive.format !== ENCOUNTER_ARCHIVE_FORMAT ||
    archive.version !== ENCOUNTER_ARCHIVE_VERSION ||
    archive.scope !== "private-archive"
  )
    invalid("Formato ou versão de arquivo não suportado");
  if (archive.owner !== owner) invalid("Arquivo não pertence à conta");
  const encounter = id(archive.encounterId);
  if (
    typeof archive.title !== "string" ||
    !archive.title.trim() ||
    archive.title.length > 250 ||
    (archive.status !== "active" && archive.status !== "ended")
  )
    invalid("Metadados inválidos");
  const created = date(archive.createdAt);
  const exported = date(archive.exportedAt);
  let frame = assertFrame(archive.checkpoint, owner, encounter);
  if (frame.at < created || frame.at > exported)
    invalid("Data do checkpoint fora do intervalo do arquivo");
  if (!Array.isArray(archive.events) || archive.events.length > 128)
    invalid("Histórico inválido ou longo demais");
  for (const record of archive.events) {
    const event = object(record);
    id(event.action);
    const next = assertFrame(event.frame, owner, encounter);
    if (
      event.previous !== encounterArchiveFrameDigest(frame) ||
      next.revision !== frame.revision + 1 ||
      next.at < frame.at ||
      next.at > exported
    )
      invalid("Histórico não pode ser reproduzido na ordem fornecida");
    frame = next;
  }
  return value as Archive;
}

function signature(payload: string, secret: string) {
  if (Buffer.byteLength(secret) < 32) invalid("Chave de arquivo indisponível");
  return createHmac("sha256", secret).update(payload).digest();
}

export function sealEncounterArchive(
  archive: unknown,
  owner: string,
  secret: string,
): string {
  const payload = JSON.stringify(archive);
  if (
    typeof payload !== "string" ||
    Buffer.byteLength(payload) > ENCOUNTER_ARCHIVE_LIMIT - 120
  )
    invalid("Arquivo excede o tamanho máximo");
  validateArchive(JSON.parse(payload), owner);
  const envelope = JSON.stringify({
    payload,
    signature: signature(payload, secret).toString("hex"),
  });
  if (Buffer.byteLength(envelope) > ENCOUNTER_ARCHIVE_LIMIT)
    invalid("Arquivo excede o tamanho máximo");
  return envelope;
}

export function openEncounterArchive(
  text: string,
  owner: string,
  secret: string,
) {
  if (Buffer.byteLength(text) > ENCOUNTER_ARCHIVE_LIMIT)
    invalid("Arquivo excede o tamanho máximo");
  const envelope = object(JSON.parse(text));
  if (
    typeof envelope.payload !== "string" ||
    typeof envelope.signature !== "string" ||
    !/^[0-9a-f]{64}$/.test(envelope.signature) ||
    !timingSafeEqual(
      signature(envelope.payload, secret),
      Buffer.from(envelope.signature, "hex"),
    )
  )
    invalid("Assinatura inválida");
  const archive = validateArchive(JSON.parse(envelope.payload), owner);
  const current = archive.events.at(-1)?.frame ?? archive.checkpoint;
  return { archive, current };
}

export function createPrivateEncounterArchive(
  document: EncounterDocument,
  owner: string,
  exportedAt: Date,
) {
  if (
    !owner ||
    document.adminId !== owner ||
    document.participantUserIds.some((userId) => userId !== owner)
  )
    invalid("Encontro possui acesso ou participantes externos");
  return {
    format: ENCOUNTER_ARCHIVE_FORMAT,
    version: ENCOUNTER_ARCHIVE_VERSION,
    scope: "private-archive",
    encounterId: document.id,
    owner,
    title: document.title,
    status: document.status,
    createdAt: document.createdAt.toISOString(),
    exportedAt: exportedAt.toISOString(),
    checkpoint: {
      revision: document.version,
      at: document.updatedAt.toISOString(),
      author: owner,
      state: document.state,
      ...(document.session !== undefined ? { session: document.session } : {}),
    },
    events: [],
  };
}

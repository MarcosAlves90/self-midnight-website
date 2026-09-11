import type { EncounterEvent } from "@/modules/encounter-state";
import type { EncounterParticipantDraft } from "@/services/repository/encounter-repo";

const REMOTE_EVENT_TYPES = new Set<EncounterEvent["type"]>([
  "add-participant",
  "remove-participant",
  "set-initiative",
  "set-position",
  "start-encounter",
  "spend-action",
  "delay-turn",
  "spend-team-attack",
  "advance-turn",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${field} é obrigatório`);
  }
  return value.trim();
}

function integer(value: unknown, field: string): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    !Number.isFinite(value)
  ) {
    throw new Error(`${field} deve ser um número inteiro`);
  }
  return value;
}

function safeInteger(value: unknown, field: string): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    !Number.isFinite(value)
  ) {
    throw new Error(field + " deve ser um número inteiro seguro");
  }
  return value;
}

function parseSpatialPosition(value: unknown): { x: number; y: number } | null {
  if (value === null) return null;
  if (!isRecord(value) || Array.isArray(value)) {
    throw new Error("posição deve ser nula ou um objeto");
  }
  const allowedFields = new Set(["x", "y"]);
  const fields = Object.keys(value);
  if (
    fields.length !== allowedFields.size ||
    fields.some((field) => !allowedFields.has(field))
  ) {
    throw new Error("posição deve conter apenas x e y");
  }
  return {
    x: safeInteger(value.x, "posição x"),
    y: safeInteger(value.y, "posição y"),
  };
}

export function parseCreateEncounterInput(body: unknown): {
  title: string;
  participants: readonly EncounterParticipantDraft[];
} {
  if (!isRecord(body)) throw new Error("corpo de criação inválido");
  const title = requiredString(body.title, "título");
  if (!Array.isArray(body.participants) || body.participants.length === 0) {
    throw new Error("participantes são obrigatórios");
  }
  if (body.participants.length > 64) {
    throw new Error("o encontro excede o limite de participantes");
  }

  const participants = body.participants.map((value) => {
    if (!isRecord(value)) throw new Error("participante inválido");
    const userId = requiredString(value.userId, "usuário do participante");

    if (value.characterId !== undefined) {
      const characterId = requiredString(value.characterId, "ficha do participante");
      if (
        value.initiative !== undefined ||
        value.tiebreaker !== undefined ||
        value.label !== undefined
      ) {
        throw new Error(
          "participante com ficha não pode definir nome, iniciativa ou desempate",
        );
      }
      return { userId, characterId } satisfies EncounterParticipantDraft;
    }

    const participant: EncounterParticipantDraft = {
      userId,
      label: requiredString(value.label, "nome do participante"),
      initiative: integer(value.initiative, "iniciativa"),
    };
    if (value.tiebreaker !== undefined) {
      participant.tiebreaker = integer(value.tiebreaker, "desempate");
    }
    return participant;
  });

  return { title, participants };
}

export function parseEncounterEvent(body: unknown): EncounterEvent {
  if (!isRecord(body) || !isRecord(body.event)) {
    throw new Error("evento de encontro é obrigatório");
  }
  const eventType = body.event.type;
  if (
    typeof eventType !== "string" ||
    !REMOTE_EVENT_TYPES.has(eventType as EncounterEvent["type"])
  ) {
    throw new Error("evento de encontro não permitido");
  }

  if (eventType === "set-position") {
    const event = body.event;
    const allowedFields = new Set(["type", "participantId", "position"]);
    const fields = Object.keys(event);
    if (
      fields.length !== allowedFields.size ||
      fields.some((field) => !allowedFields.has(field))
    ) {
      throw new Error("evento de posição contém campos inválidos");
    }
    return {
      type: "set-position",
      participantId: requiredString(
        event.participantId,
        "participante da posição",
      ),
      position: parseSpatialPosition(event.position),
    };
  }

  return body.event as EncounterEvent;
}

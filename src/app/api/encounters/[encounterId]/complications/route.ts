import { NextResponse } from "next/server";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import {
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  grantEncounterHeroPoint,
  recordEncounterComplication,
} from "@/modules/encounter-session-state";
import type { SessionState } from "@/modules/session-state";
import {
  parseEncounterComplicationInput,
  parseEncounterHeroPointGrantInput,
} from "@/app/api/encounters/encounter-api";
import type {
  EncounterComplicationOptions,
  EncounterDocument,
  EncounterComplicationExecution,
  EncounterHeroPointGrantExecution,
  ExecuteEncounterComplicationInput,
  ExecuteEncounterHeroPointGrantInput,
} from "@/services/repository/encounter-repo";

export const runtime = "nodejs";

class EncounterComplicationHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function verifyRequest(request: Request) {
  const header = request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  if (!token) return null;

  try {
    const decoded = await verifyIdToken(token);
    return { uid: decoded.uid };
  } catch {
    return null;
  }
}

function mapStoredEncounter(
  id: string,
  data: FirebaseFirestore.DocumentData,
): EncounterDocument {
  return {
    id,
    adminId: String(data.adminId ?? ""),
    title: String(data.title ?? "Encontro"),
    participantUserIds: Array.isArray(data.participantUserIds)
      ? data.participantUserIds.filter(
          (value: unknown): value is string => typeof value === "string",
        )
      : [],
    state: data.state as EncounterState,
    ...(data.session === undefined
      ? {}
      : { session: data.session as SessionState }),
    status: data.status === "ended" ? "ended" : "active",
    version: Number(data.version ?? 1),
    createdAt: data.createdAt?.toDate?.() ?? new Date(),
    updatedAt: data.updatedAt?.toDate?.() ?? new Date(),
  };
}

function serializeEncounter(document: EncounterDocument) {
  return {
    ...document,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}

function assertAdministrator(
  current: EncounterDocument,
  userId: string,
  action = "registrar complicações",
): asserts current is EncounterDocument & { session: SessionState } {
  if (current.adminId !== userId) {
    throw new EncounterComplicationHttpError(
      403,
      `Somente o administrador do encontro pode ${action}`,
    );
  }
  if (current.status !== "active") {
    throw new EncounterComplicationHttpError(409, "O encontro não está ativo");
  }
  if (!current.session) {
    throw new EncounterComplicationHttpError(
      409,
      "Este encontro legado não possui estado de combate persistido",
    );
  }
}

function getParticipantIds(current: EncounterDocument): readonly string[] {
  return current.state.initiativeOrder.length > 0
    ? current.state.initiativeOrder
    : Object.keys(current.state.participants);
}

function getComplicationDefinitions(
  character: ReturnType<typeof mapFirestoreToCharacter>,
) {
  return (character.identity.complications ?? [])
    .filter(
      (complication) =>
        complication.id.trim() !== "" &&
        complication.name.trim() !== "" &&
        complication.description.trim() !== "",
    )
    .map((complication) => ({
      id: complication.id.trim(),
      name: complication.name.trim(),
      description: complication.description.trim(),
    }));
}

async function loadCharacter(
  db: FirebaseFirestore.Firestore,
  current: EncounterDocument,
  participantId: string,
) {
  const participant = current.state.participants[participantId];
  if (!participant?.characterId || participant.kind === "object") return null;
  const ownerId = getEncounterParticipantUserId(participant);
  if (!ownerId) return null;
  const snapshot = await db
    .collection("users")
    .doc(ownerId)
    .collection("characters")
    .doc(participant.characterId)
    .get();
  if (!snapshot.exists) {
    throw new EncounterComplicationHttpError(
      409,
      "A ficha vinculada ao encontro não pôde ser carregada",
    );
  }
  const character = mapFirestoreToCharacter(snapshot.id, snapshot.data()!);
  if (character.id !== participant.characterId || character.userId !== ownerId) {
    throw new EncounterComplicationHttpError(
      409,
      "A ficha vinculada ao encontro é inválida",
    );
  }
  return character;
}

function findComplication(
  character: ReturnType<typeof mapFirestoreToCharacter>,
  complicationId: string,
) {
  return (character.identity.complications ?? []).find(
    (complication) => complication.id.trim() === complicationId,
  );
}

async function executeNarrativeHeroPointGrant(
  encounterId: string,
  userId: string,
  input: ExecuteEncounterHeroPointGrantInput,
): Promise<EncounterHeroPointGrantExecution> {
  const db = getAdminDb();
  const encounterReference = db.collection("encounters").doc(encounterId);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(encounterReference);
    if (!snapshot.exists) {
      throw new EncounterComplicationHttpError(404, "Encontro não encontrado");
    }
    const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
    assertAdministrator(current, userId, "conceder Hero Points");

    const existingComplication = current.session.complicationOccurrences?.find(
      (occurrence) => occurrence.id === input.occurrenceId,
    );
    if (existingComplication) {
      throw new EncounterComplicationHttpError(
        409,
        "O id da ocorrência já foi usado por uma complicação",
      );
    }
    const existingGrant = Object.values(current.session.participants)
      .flatMap((participant) => participant.heroPointGrants ?? [])
      .find((grant) => grant.id === input.occurrenceId);
    if (existingGrant) {
      if (
        existingGrant.participantId !== input.participantId ||
        existingGrant.source !== input.source ||
        existingGrant.reason !== input.reason
      ) {
        throw new EncounterComplicationHttpError(
          409,
          "O id da ocorrência já foi usado por outra concessão de Hero Point",
        );
      }
      return { encounter: current, grant: existingGrant, duplicate: true };
    }

    const participant = current.state.participants[input.participantId];
    const sessionParticipant = current.session.participants[input.participantId];
    if (!participant || participant.kind === "object") {
      throw new EncounterComplicationHttpError(
        400,
        "O alvo da concessão deve ser um personagem",
      );
    }
    if (!sessionParticipant || sessionParticipant.kind === "object") {
      throw new EncounterComplicationHttpError(
        409,
        "O alvo da concessão não possui estado de personagem",
      );
    }

    const award = grantEncounterHeroPoint(current.session, {
      occurrenceId: input.occurrenceId,
      participantId: input.participantId,
      reason: input.reason,
      source: input.source,
    });
    if (!award.changed) {
      throw new EncounterComplicationHttpError(
        409,
        "A concessão já foi registrada com dados diferentes",
      );
    }
    const updated: EncounterDocument = {
      ...current,
      session: award.session,
      version: current.version + 1,
      updatedAt: new Date(),
    };
    transaction.update(encounterReference, {
      session: updated.session,
      version: updated.version,
      updatedAt: updated.updatedAt,
    });
    return { encounter: updated, grant: award.occurrence, duplicate: false };
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ encounterId: string }> },
) {
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json(
      { message: "Usuário não autenticado" },
      { status: 401 },
    );
  }

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const snapshot = await db.collection("encounters").doc(encounterId).get();
    if (!snapshot.exists) {
      throw new EncounterComplicationHttpError(404, "Encontro não encontrado");
    }
    const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
    assertAdministrator(current, user.uid);

    const targets = await Promise.all(
      getParticipantIds(current).map(async (participantId) => {
        const participant = current.state.participants[participantId];
        const sessionParticipant = current.session.participants[participantId];
        if (
          !participant?.characterId ||
          participant.kind === "object" ||
          sessionParticipant?.kind === "object"
        ) {
          return null;
        }
        const character = await loadCharacter(db, current, participantId);
        if (!character) return null;
        const complications = getComplicationDefinitions(character);
        if (complications.length === 0) return null;
        return {
          participantId,
          label: participant.label,
          complications,
        };
      }),
    );
    const options: EncounterComplicationOptions = {
      targets: targets.filter((target) => target !== null),
    };
    return NextResponse.json({ options });
  } catch (cause) {
    if (cause instanceof EncounterComplicationHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Complication options failed", cause);
    return NextResponse.json(
      { message: "Não foi possível consultar as complicações do encontro" },
      { status: 500 },
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ encounterId: string }> },
) {
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json(
      { message: "Usuário não autenticado" },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  if (typeof body === "object" && body !== null && "source" in body) {
    let grantInput: ExecuteEncounterHeroPointGrantInput;
    try {
      grantInput = parseEncounterHeroPointGrantInput(body);
    } catch (cause) {
      return NextResponse.json(
        { message: cause instanceof Error ? cause.message : "Entrada inválida" },
        { status: 400 },
      );
    }
    try {
      const { encounterId } = await params;
      const execution = await executeNarrativeHeroPointGrant(
        encounterId,
        user.uid,
        grantInput,
      );
      return NextResponse.json({
        encounter: serializeEncounter(execution.encounter),
        grant: execution.grant,
        duplicate: execution.duplicate,
      });
    } catch (cause) {
      if (cause instanceof EncounterComplicationHttpError) {
        return NextResponse.json(
          { message: cause.message },
          { status: cause.status },
        );
      }
      console.error("[EncounterAPI] Hero Point grant failed", cause);
      return NextResponse.json(
        { message: "Não foi possível conceder o Hero Point" },
        { status: 500 },
      );
    }
  }

  let input: ExecuteEncounterComplicationInput;
  try {
    input = parseEncounterComplicationInput(body);
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const encounterReference = db.collection("encounters").doc(encounterId);
    const execution = await db.runTransaction(
      async (transaction): Promise<EncounterComplicationExecution> => {
        const snapshot = await transaction.get(encounterReference);
        if (!snapshot.exists) {
          throw new EncounterComplicationHttpError(
            404,
            "Encontro não encontrado",
          );
        }
        const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
        assertAdministrator(current, user.uid);
        const existing = current.session.complicationOccurrences?.find(
          (occurrence) => occurrence.id === input.occurrenceId,
        );
        if (existing !== undefined) {
          if (
            existing.sceneId !== encounterId ||
            existing.participantId !== input.participantId ||
            existing.complicationId !== input.complicationId ||
            existing.description !== input.description
          ) {
            throw new EncounterComplicationHttpError(
              409,
              "O id da ocorrência já foi usado por outra complicação",
            );
          }
          return {
            encounter: current,
            occurrence: existing,
            duplicate: true,
          };
        }
        const participant = current.state.participants[input.participantId];
        const sessionParticipant =
          current.session.participants[input.participantId];
        if (!participant?.characterId || participant.kind === "object") {
          throw new EncounterComplicationHttpError(
            400,
            "O alvo da complicação deve ser um personagem",
          );
        }
        if (!sessionParticipant || sessionParticipant.kind === "object") {
          throw new EncounterComplicationHttpError(
            409,
            "O alvo da complicação não possui estado de personagem",
          );
        }
        const ownerId = getEncounterParticipantUserId(participant);
        if (!ownerId) {
          throw new EncounterComplicationHttpError(
            409,
            "O participante não possui identidade confiável",
          );
        }
        const characterReference = db
          .collection("users")
          .doc(ownerId)
          .collection("characters")
          .doc(participant.characterId);
        const characterSnapshot = await transaction.get(characterReference);
        if (!characterSnapshot.exists) {
          throw new EncounterComplicationHttpError(
            409,
            "A ficha vinculada ao encontro não pôde ser carregada",
          );
        }
        const character = mapFirestoreToCharacter(
          characterSnapshot.id,
          characterSnapshot.data()!,
        );
        if (
          character.id !== participant.characterId ||
          character.userId !== ownerId
        ) {
          throw new EncounterComplicationHttpError(
            409,
            "A ficha vinculada ao encontro é inválida",
          );
        }
        const complication = findComplication(
          character,
          input.complicationId,
        );
        if (!complication) {
          throw new EncounterComplicationHttpError(
            400,
            "A complicação não foi encontrada na ficha vinculada",
          );
        }
        const definitions = getComplicationDefinitions(character);
        const trustedComplication = definitions.find(
          (candidate) => candidate.id === input.complicationId,
        );
        if (!trustedComplication) {
          throw new EncounterComplicationHttpError(
            409,
            "A definição da complicação vinculada é inválida",
          );
        }

        const result = recordEncounterComplication(current.session, {
          sceneId: encounterId,
          occurrenceId: input.occurrenceId,
          participantId: input.participantId,
          complicationId: trustedComplication.id,
          complicationName: trustedComplication.name,
          complicationDescription: trustedComplication.description,
          description: input.description,
        });
        if (!result.changed) {
          return {
            encounter: current,
            occurrence: result.occurrence,
            duplicate: true,
          };
        }
        const award = grantEncounterHeroPoint(result.session, {
          occurrenceId: input.occurrenceId,
          participantId: input.participantId,
          reason: input.description,
        });
        const updated: EncounterDocument = {
          ...current,
          session: award.session,
          version: current.version + 1,
          updatedAt: new Date(),
        };
        transaction.update(encounterReference, {
          session: updated.session,
          version: updated.version,
          updatedAt: updated.updatedAt,
        });
        return {
          encounter: updated,
          occurrence: award.occurrence,
          duplicate: false,
        };
      },
    );

    return NextResponse.json({
      encounter: serializeEncounter(execution.encounter),
      occurrence: execution.occurrence,
      duplicate: execution.duplicate,
    });
  } catch (cause) {
    if (cause instanceof EncounterComplicationHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Complication execution failed", cause);
    return NextResponse.json(
      { message: "Não foi possível registrar a complicação do encontro" },
      { status: 500 },
    );
  }
}

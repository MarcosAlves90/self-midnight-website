import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { prepareEncounterArchiveCapture } from "@/lib/encounter-archive/storage";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import {
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  grantEncounterHeroPoint,
  recordEncounterComplication,
} from "@/modules/encounter-session-state";
import { parseEncounterComplicationInput } from "@/app/api/encounters/encounter-api";
import {
  assertAdministrator,
  EncounterRouteHttpError,
  mapStoredEncounter,
  serializeEncounter,
  verifyRequest,
} from "../encounter-route-support";
import type {
  EncounterComplicationOptions,
  EncounterDocument,
  EncounterComplicationExecution,
  ExecuteEncounterComplicationInput,
} from "@/services/repository/encounter-repo";

export const runtime = "nodejs";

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
    throw new EncounterRouteHttpError(
      409,
      "A ficha vinculada ao encontro não pôde ser carregada",
    );
  }
  const character = mapFirestoreToCharacter(snapshot.id, snapshot.data()!);
  if (
    character.id !== participant.characterId ||
    character.userId !== ownerId
  ) {
    throw new EncounterRouteHttpError(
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
      throw new EncounterRouteHttpError(404, "Encontro não encontrado");
    }
    await assertTableAccess(db, undefined, snapshot.data(), user, () => new EncounterRouteHttpError(404, "Encontro não encontrado"));
    const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
    assertAdministrator(current, user.uid, undefined, user.isAdministrator);

    const targets = await Promise.all(
      getParticipantIds(current).map(async (participantId) => {
        const participant = current.state.participants[participantId];
        const sessionParticipant = current.session.participants[participantId];
        if (
          !participant?.characterId ||
          participant.kind === "object" ||
          participant.npcCampaignId ||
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
    if (cause instanceof EncounterRouteHttpError) {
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
          throw new EncounterRouteHttpError(404, "Encontro não encontrado");
        }
        await assertTableAccess(db, transaction, snapshot.data(), user, () => new EncounterRouteHttpError(404, "Encontro não encontrado"));
        const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
        const captureArchive = await prepareEncounterArchiveCapture(
          db,
          transaction,
          current,
          user.uid,
          "complications",
        );
        assertAdministrator(current, user.uid, undefined, user.isAdministrator);
        assertEncounterMutationAllowed(current.state);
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
            throw new EncounterRouteHttpError(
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
        if (
          !participant?.characterId ||
          participant.kind === "object" ||
          participant.npcCampaignId
        ) {
          throw new EncounterRouteHttpError(
            400,
            "O alvo da complicação deve ser um personagem",
          );
        }
        if (!sessionParticipant || sessionParticipant.kind === "object") {
          throw new EncounterRouteHttpError(
            409,
            "O alvo da complicação não possui estado de personagem",
          );
        }
        const ownerId = getEncounterParticipantUserId(participant);
        if (!ownerId) {
          throw new EncounterRouteHttpError(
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
          throw new EncounterRouteHttpError(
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
          throw new EncounterRouteHttpError(
            409,
            "A ficha vinculada ao encontro é inválida",
          );
        }
        const complication = findComplication(character, input.complicationId);
        if (!complication) {
          throw new EncounterRouteHttpError(
            400,
            "A complicação não foi encontrada na ficha vinculada",
          );
        }
        const definitions = getComplicationDefinitions(character);
        const trustedComplication = definitions.find(
          (candidate) => candidate.id === input.complicationId,
        );
        if (!trustedComplication) {
          throw new EncounterRouteHttpError(
            409,
            "A definição da complicação vinculada é inválida",
          );
        }

        const audit = await prepareCombatAudit(transaction, encounterReference, current, snapshot.data() ?? {}, user,
          "complication", request, input, (status, message) => new EncounterRouteHttpError(status, message));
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
        captureArchive(updated);
        const persisted = {
          session: updated.session,
          version: updated.version,
          updatedAt: updated.updatedAt,
        };
        audit.record(persisted);
        transaction.update(encounterReference, persisted);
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
    if (cause instanceof InterposePendingError) {
      return NextResponse.json({ message: cause.message }, { status: 409 });
    }
    if (cause instanceof EncounterRouteHttpError) {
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

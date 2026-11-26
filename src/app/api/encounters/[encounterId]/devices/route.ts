import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { prepareEncounterArchiveCapture } from "@/lib/encounter-archive/storage";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import {
  adjudicateDeviceLifecycle,
  DEVICE_OPERATIONS,
  type DeviceLifecycleCommand,
  type DeviceOperation,
} from "@/modules/asset-uses/domain/device-lifecycle";
import {
  mapStoredEncounter,
  serializeEncounter,
} from "../../encounter-document";
import {
  assertAdministrator,
  verifyRequest,
  EncounterRouteHttpError,
} from "../encounter-route-support";

export const runtime = "nodejs";

function parseCommand(body: unknown): DeviceLifecycleCommand {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new Error("Resultado de Device inválido.");
  const data = body as Record<string, unknown>;
  if (
    Object.keys(data).length !== 3 ||
    Object.keys(data).some(
      (key) => !["participantId", "assetId", "operation"].includes(key),
    ) ||
    typeof data.operation !== "string" ||
    !DEVICE_OPERATIONS.includes(data.operation as DeviceOperation) ||
    typeof data.participantId !== "string" ||
    !data.participantId.trim() ||
    data.participantId.length > 300 ||
    typeof data.assetId !== "string" ||
    !data.assetId.trim() ||
    data.assetId.length > 160
  )
    throw new Error("Resultado de Device inválido.");
  return {
    participantId: data.participantId,
    assetId: data.assetId,
    operation: data.operation as DeviceOperation,
  };
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ encounterId: string }> },
) {
  const actor = await verifyRequest(request);
  if (!actor)
    return NextResponse.json(
      { message: "Usuário não autenticado" },
      { status: 401 },
    );
  let command: DeviceLifecycleCommand;
  try {
    command = parseCommand(await request.json());
  } catch {
    return NextResponse.json(
      { message: "Resultado de Device inválido." },
      { status: 400 },
    );
  }

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const reference = db.collection("encounters").doc(encounterId);
    const encounter = await db.runTransaction(async (transaction) => {
      const stored = await transaction.get(reference);
      const raw = stored.data();
      if (!raw)
        throw new EncounterRouteHttpError(404, "Encontro não encontrado");
      const current = mapStoredEncounter(stored.id, raw);
      assertAdministrator(current, actor.uid, "adjudicar Devices");
      const participant = Object.hasOwn(
        current.state.participants,
        command.participantId,
      )
        ? current.state.participants[command.participantId]
        : undefined;
      const ownerId = participant && getEncounterParticipantUserId(participant);
      if (
        !participant?.characterId ||
        !ownerId ||
        participant.kind === "object"
      )
        throw new EncounterRouteHttpError(
          409,
          "Participante de Device sem ficha vinculada.",
        );
      if (command.operation === "disarm-or-grab" && !current.state.started)
        throw new EncounterRouteHttpError(
          409,
          "Não há combate ativo para registrar desarme ou agarrão.",
        );
      const characterReference = db
        .collection("users")
        .doc(ownerId)
        .collection("characters")
        .doc(participant.characterId);
      const snapshot = await transaction.get(characterReference);
      const characterData = snapshot.data();
      if (!characterData)
        throw new EncounterRouteHttpError(
          409,
          "Ficha do Device não encontrada.",
        );
      const character = mapFirestoreToCharacter(snapshot.id, characterData);
      let session;
      try {
        session = adjudicateDeviceLifecycle(
          current.session,
          character.assets ?? [],
          new Set(character.powers.map(({ id }) => id)),
          command,
        );
      } catch (cause) {
        throw new EncounterRouteHttpError(
          409,
          cause instanceof Error
            ? cause.message
            : "Device não pode ser alterado.",
        );
      }
      if (session === current.session) return current;
      const next = {
        ...current,
        session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      (
        await prepareEncounterArchiveCapture(
          db,
          transaction,
          current,
          actor.uid,
          "device-" + command.operation,
        )
      )(next);
      transaction.update(reference, {
        session,
        version: next.version,
        updatedAt: next.updatedAt,
      });
      return next;
    });
    return NextResponse.json({ encounter: serializeEncounter(encounter) });
  } catch (cause) {
    if (cause instanceof EncounterRouteHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[DeviceLifecycle] adjudication failed", cause);
    return NextResponse.json(
      { message: "Não foi possível atualizar o Device." },
      { status: 500 },
    );
  }
}

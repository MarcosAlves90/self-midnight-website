import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { reconcileSustainedEncounterEffects } from "@/modules/encounter-session-state/application/reconcile-sustained-personal-effects";
import { expandDeviceArrayLinks } from "@/modules/asset-uses/domain/array-device-links";
import { reconcileSessionMovement } from "@/modules/power-uses/domain/movement-effect-session";
import { pruneDeviceWeakenConcentration } from "@/modules/encounter-session-state/application/manage-weaken-concentration";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { interruptUnavailableProtection } from "@/modules/power-uses/domain/maintained-protection";
import { pruneDeviceAfflictionConcentration } from "@/modules/encounter-session-state/application/manage-affliction-concentration";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { prepareEncounterArchiveCapture } from "@/lib/encounter-archive/storage";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import {
  adjudicateDeviceLifecycle,
  DEVICE_OPERATIONS,
  getDeviceCondition,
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

type VersionedDeviceCommand = DeviceLifecycleCommand & {
  expectedVersion: number;
};

function parseCommand(body: unknown): VersionedDeviceCommand {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new Error("Resultado de Device inválido.");
  const data = body as Record<string, unknown>;
  if (
    Object.keys(data).length !== 4 ||
    Object.keys(data).some(
      (key) =>
        !["participantId", "assetId", "operation", "expectedVersion"].includes(
          key,
        ),
    ) ||
    typeof data.expectedVersion !== "number" ||
    !Number.isSafeInteger(data.expectedVersion) ||
    data.expectedVersion < 0 ||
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
    expectedVersion: data.expectedVersion,
  };
}

type Database = ReturnType<typeof getAdminDb>;
type Encounter = ReturnType<typeof mapStoredEncounter>;

function linkedCharacterReference(
  db: Database,
  current: Encounter,
  participantId: string,
) {
  const participant = Object.hasOwn(current.state.participants, participantId)
    ? current.state.participants[participantId]
    : undefined;
  const ownerId = participant && getEncounterParticipantUserId(participant);
  if (!participant?.characterId || !ownerId || participant.kind === "object")
    throw new EncounterRouteHttpError(
      409,
      "Participante de Device sem ficha vinculada.",
    );
  return db
    .collection("users")
    .doc(ownerId)
    .collection("characters")
    .doc(participant.characterId);
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ encounterId: string }> },
) {
  const actor = await verifyRequest(request);
  if (!actor)
    return NextResponse.json(
      { message: "Usuário não autenticado" },
      { status: 401 },
    );
  const participantId = new URL(request.url).searchParams.get("participantId");
  if (!participantId?.trim() || participantId.length > 300)
    return NextResponse.json(
      { message: "Participante de Device inválido." },
      { status: 400 },
    );

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const stored = await db.collection("encounters").doc(encounterId).get();
    const raw = stored.data();
    if (!raw) throw new EncounterRouteHttpError(404, "Encontro não encontrado");
    await assertTableAccess(db, undefined, raw, actor, () => new EncounterRouteHttpError(404, "Encontro não encontrado"));
    const current = mapStoredEncounter(stored.id, raw);
    assertAdministrator(current, actor.uid, "consultar Devices", actor.isAdministrator);
    const character = await linkedCharacterReference(
      db,
      current,
      participantId,
    ).get();
    const characterData = character.data();
    if (!characterData)
      throw new EncounterRouteHttpError(409, "Ficha do Device não encontrada.");
    const row = current.session.participants[participantId];
    if (!row || row.kind === "object")
      throw new EncounterRouteHttpError(
        409,
        "Participante de Device sem sessão.",
      );
    const mapped = mapFirestoreToCharacter(character.id, characterData);
    const availableAssets = (mapped.assets ?? []).flatMap((asset) => {
      const expanded = expandDeviceArrayLinks(asset, mapped.assets ?? [], mapped.powers);
      return expanded ? [expanded] : [];
    });
    const devices = new Map(availableAssets.map((asset) => [asset.id, asset]));
    for (const asset of row.deviceLifecycle?.assets ?? [])
      devices.set(asset.id, asset);
    return NextResponse.json(
      {
        version: current.version,
        devices: [...devices.values()].map((asset) => ({
          id: asset.id,
          name: asset.name,
          condition: getDeviceCondition(
            current.session,
            participantId,
            asset.id,
          ),
          removability: asset.deviceRemovability ?? "removable",
          indestructible: asset.deviceIndestructible === true,
        })),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (cause) {
    if (cause instanceof EncounterRouteHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[DeviceLifecycle] listing failed", cause);
    return NextResponse.json(
      { message: "Não foi possível consultar os Devices." },
      { status: 500 },
    );
  }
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
  let command: VersionedDeviceCommand;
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
      await assertAccountNotUnderErasure(db, actor.uid, transaction);
      const stored = await transaction.get(reference);
      const raw = stored.data();
      if (!raw)
        throw new EncounterRouteHttpError(404, "Encontro não encontrado");
      await assertTableAccess(db, transaction, raw, actor, () => new EncounterRouteHttpError(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(stored.id, raw);
      await assertAccountsNotUnderErasure(db, current.participantUserIds, transaction);
      assertAdministrator(current, actor.uid, "adjudicar Devices", actor.isAdministrator);
      assertEncounterMutationAllowed(current.state);
      if (current.version !== command.expectedVersion)
        throw new EncounterRouteHttpError(
          409,
          "O encontro mudou. Atualize a lista de Devices antes de registrar o resultado.",
        );
      if (command.operation === "disarm-or-grab" && !current.state.started)
        throw new EncounterRouteHttpError(
          409,
          "Não há combate ativo para registrar desarme ou agarrão.",
        );
      const audit = await prepareCombatAudit(transaction, reference, current, raw, actor,
        "device-" + command.operation, request, command, (status, message) => new EncounterRouteHttpError(status, message));
      const characterReference = linkedCharacterReference(
        db,
        current,
        command.participantId,
      );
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
        const assets = (character.assets ?? []).flatMap((asset) => {
          const expanded = expandDeviceArrayLinks(asset, character.assets ?? [], character.powers);
          return expanded ? [expanded] : [];
        });
        session = adjudicateDeviceLifecycle(
          current.session,
          assets,
          new Set(assets.flatMap((asset) => asset.linkedPowerIds ?? [])),
          command,
          character.powers,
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
      session = reconcileSessionMovement(interruptUnavailableProtection(session), { suppressions: current.state.nullifySuppressions });
      const prunedState = pruneDeviceWeakenConcentration(pruneDeviceAfflictionConcentration(current.state, session), session);
      const reconciled = reconcileSustainedEncounterEffects(prunedState, session);
      const state = reconciled.encounter;
      session = reconciled.session;
      const next = {
        ...current,
        state,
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
      const persisted = {
        ...(state === current.state ? {} : { state }),
        session,
        version: next.version,
        updatedAt: next.updatedAt,
      };
      audit.record(persisted);
      transaction.update(reference, persisted);
      return next;
    });
    return NextResponse.json({ encounter: serializeEncounter(encounter) });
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
    console.error("[DeviceLifecycle] adjudication failed", cause);
    return NextResponse.json(
      { message: "Não foi possível atualizar o Device." },
      { status: 500 },
    );
  }
}

import { projectOwnSingleCheckDice, scheduleOwnDice } from "../../actor-attack-dice";
import { prepareCombatAudit } from "../../combat-audit";
import { authorizeGmActiveTurnSheet, readGmTurnVersion, readOptionalGmTabletopSheet, TABLETOP_GM_SHEET_UNAVAILABLE } from "@/lib/tabletop-gm-active-sheet";
import { assertTableAccess } from "../../private-table-access";
import { settleHostedEnhancedTraitSession } from "../../hosted-enhanced-traits";
import { reconcileSustainedEncounterEffects } from "@/modules/encounter-session-state/application/reconcile-sustained-personal-effects";
import { normalizeConfirmedShapeableVolume, parseConfirmedShapeableElevation,
} from "@/modules/encounter-session-state/application/confirmed-shapeable-nullify";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { projectEncounterPowerOptions } from "@/modules/encounter-session-state/application/project-encounter-power-options";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { projectDynamicPowers } from "@/modules/power-uses/domain/dynamic-alternate-effects";
import { isElevatableAreaShape, isElevatedDirectedShape, parseNullifyAreaElevation } from "@/modules/encounter-session-state/application/elevated-nullify-cylinder";
import { prepareEncounterArchiveCapture } from "@/lib/encounter-archive/storage";
import { NextResponse } from "next/server";
import { canUseOwnLinkedAction } from "@/lib/own-linked-action-access";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import type { CharacterDocument } from "@/lib/types/character";
import {
  getActiveEncounterParticipantIdForUser,
  getEncounterParticipantUserId,
  isValidEncounterDirection,
  isValidEncounterPosition,
  validateShapeableArea,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  executeCharacterNullifyArea,
  listCharacterNullifyAreaOptions,
} from "@/modules/encounter-session-state";
import type { EncounterNullifyAreaPerceptionEvidence } from "@/modules/encounter-session-state/application/execute-character-nullify-area";
import type { SessionState } from "@/modules/session-state";
import type {
  EncounterDocument,
  EncounterNullifyAreaOptions,
  ExecuteEncounterNullifyAreaInput,
} from "@/services/repository/encounter-repo";

export const runtime = "nodejs";

class EncounterNullifyAreaHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const fail = (status: number, message: string) => new EncounterNullifyAreaHttpError(status, message);
const noStore = { headers: { "Cache-Control": "private, no-store" } };

async function verifyRequest(request: Request) {
  const header = request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  if (!token) return null;

  try {
    const decoded = await verifyIdToken(token);
    return { uid: decoded.uid, isAdministrator: decoded.admin === true };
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
    ...(data.tabletop === true ? { tabletop: true as const } : {}),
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

function requiredText(value: unknown, message: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
  return value.trim();
}

function parseTarget(value: unknown): {
  targetId: string;
  targetPowerId: string;
  targetEffectId: string;
} {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("O alvo de Nulificar em Área é inválido");
  }
  const target = value as Record<string, unknown>;
  const allowedFields = new Set([
    "targetId",
    "targetPowerId",
    "targetEffectId",
  ]);
  if (
    Object.keys(target).length !== allowedFields.size ||
    Object.keys(target).some((field) => !allowedFields.has(field))
  ) {
    throw new Error("O alvo de Nulificar em Área contém campos não permitidos");
  }
  return {
    targetId: requiredText(
      target.targetId,
      "O participante alvo de Nulificar em Área é obrigatório",
    ),
    targetPowerId: requiredText(
      target.targetPowerId,
      "O poder alvo de Nulificar em Área é obrigatório",
    ),
    targetEffectId: requiredText(
      target.targetEffectId,
      "O efeito alvo de Nulificar em Área é obrigatório",
    ),
  };
}

function parsePerceptionEvidence(
  value: unknown,
): EncounterNullifyAreaPerceptionEvidence[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(
      "A evidência de Perception de Nulificar em Área é inválida",
    );
  }
  const evidence = value.map((entry) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      throw new Error("A evidência de Perception deve ser um objeto");
    }
    const candidate = entry as Record<string, unknown>;
    const allowedFields = new Set([
      "targetId",
      "sense",
      "targetPointPerceived",
    ]);
    if (
      Object.keys(candidate).length !== allowedFields.size ||
      Object.keys(candidate).some((field) => !allowedFields.has(field))
    ) {
      throw new Error("A evidência de Perception contém campos não permitidos");
    }
    if (typeof candidate.targetPointPerceived !== "boolean") {
      throw new Error(
        "A evidência de Perception deve confirmar o ponto percebido",
      );
    }
    return {
      targetId: requiredText(
        candidate.targetId,
        "O alvo da evidência de Perception é obrigatório",
      ),
      sense: requiredText(
        candidate.sense,
        "O sentido da evidência de Perception é obrigatório",
      ),
      targetPointPerceived: candidate.targetPointPerceived,
    };
  });
  if (
    new Set(evidence.map((entry) => entry.targetId)).size !== evidence.length
  ) {
    throw new Error("Os alvos da evidência de Perception devem ser únicos");
  }
  return evidence;
}

function parseRangePerception(
  value: unknown,
): ExecuteEncounterNullifyAreaInput["perception"] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(
      "A configuração de Range Perception de Nulificar em Área é inválida",
    );
  }
  const perception = value as Record<string, unknown>;
  const allowedFields = new Set(["sense", "originPerceived", "targetEvidence"]);
  if (
    Object.keys(perception).length !== allowedFields.size ||
    Object.keys(perception).some((field) => !allowedFields.has(field))
  ) {
    throw new Error(
      "A configuração de Range Perception contém campos não permitidos",
    );
  }
  if (perception.originPerceived !== true) {
    throw new Error(
      "A configuração de Range Perception deve confirmar a origem percebida",
    );
  }
  return {
    sense: requiredText(
      perception.sense,
      "O sentido de Range Perception é obrigatório",
    ),
    originPerceived: true,
    targetEvidence: parsePerceptionEvidence(perception.targetEvidence),
  };
}

function parseGeometry(
  value: unknown,
): ExecuteEncounterNullifyAreaInput["geometry"] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("A geometria de Nulificar em Área é inválida");
  }
  const geometry = value as Record<string, unknown>;
  const allowedFields =
    isElevatedDirectedShape(geometry.shape)
      ? new Set(Object.prototype.hasOwnProperty.call(geometry, "elevation")
          ? ["shape", "origin", "direction", "elevation"]
          : ["shape", "origin", "direction"])
      : geometry.shape === "shapeable"
        ? new Set(Object.prototype.hasOwnProperty.call(geometry, "elevation")
            ? ["shape", "origin", "cells", "elevation"]
            : ["shape", "origin", "cells"])
        : geometry.shape === "perception"
          ? new Set(["shape", "origin", "evidence", "expectedVersion"])
          : isElevatableAreaShape(geometry.shape) &&
              Object.prototype.hasOwnProperty.call(geometry, "elevation")
            ? new Set(["shape", "origin", "elevation"])
            : new Set(["shape", "origin"]);
  if (
    Object.keys(geometry).length !== allowedFields.size ||
    Object.keys(geometry).some((field) => !allowedFields.has(field))
  ) {
    throw new Error(
      "A geometria de Nulificar em Área contém campos não permitidos",
    );
  }
  if (!isValidEncounterPosition(geometry.origin)) {
    throw new Error(
      "A origem de Nulificar em Área deve conter x e y inteiros seguros",
    );
  }
  if (geometry.shape === "shapeable") {
    if (Object.prototype.hasOwnProperty.call(geometry, "elevation")) {
      const elevation = parseConfirmedShapeableElevation(geometry.elevation);
      const origin = { x: geometry.origin.x, y: geometry.origin.y };
      const cells = normalizeConfirmedShapeableVolume({ ...origin, z: elevation.originZ }, geometry.cells);
      return { shape: "shapeable", origin, cells, elevation };
    }
    const cells = geometry.cells;
    validateShapeableArea(
      { x: geometry.origin.x, y: geometry.origin.y },
      cells,
    );
    return {
      shape: "shapeable",
      origin: { x: geometry.origin.x, y: geometry.origin.y },
      cells,
    };
  }
  if (
    isElevatableAreaShape(geometry.shape) &&
    Object.prototype.hasOwnProperty.call(geometry, "elevation")
  ) {
    const elevation = parseNullifyAreaElevation(geometry.shape, geometry.elevation);
    return {
      shape: geometry.shape,
      origin: { x: geometry.origin.x, y: geometry.origin.y },
      elevation,
    };
  }
  if (
    geometry.shape === "burst" ||
    geometry.shape === "cylinder" ||
    geometry.shape === "cloud"
  ) {
    // Cloud is planar in this slice; the domain persists its uma rodada linger.
    return {
      shape: geometry.shape,
      origin: { x: geometry.origin.x, y: geometry.origin.y },
    };
  }
  if (geometry.shape === "perception") {
    const expectedVersion = geometry.expectedVersion;
    if (typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
      throw new Error("Confirme a percepção na versão atual do encontro.");
    }
    return {
      shape: "perception",
      origin: { x: geometry.origin.x, y: geometry.origin.y },
      evidence: parsePerceptionEvidence(geometry.evidence),
      expectedVersion,
    };
  }
  if (
    geometry.shape !== "line" &&
    geometry.shape !== "cone" &&
    geometry.shape !== "cylinder" &&
    geometry.shape !== "cloud"
  ) {
    throw new Error(
      "A geometria de Nulificar em Área deve ser Burst, Line, Cone, Cylinder, Cloud, Perception ou Shapeable",
    );
  }
  if (!isValidEncounterDirection(geometry.direction)) {
    throw new Error(
      "A direção de Nulificar em Área deve conter x e y inteiros seguros não nulos",
    );
  }
  return {
    shape: geometry.shape,
    origin: { x: geometry.origin.x, y: geometry.origin.y },
    direction: { x: geometry.direction.x, y: geometry.direction.y },
    ...(Object.prototype.hasOwnProperty.call(geometry, "elevation") ? {
      elevation: parseNullifyAreaElevation(geometry.shape, geometry.elevation),
    } : {}),
  };
}

function parseNullifyAreaInput(
  value: unknown,
): ExecuteEncounterNullifyAreaInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Entrada de Nulificar em Área inválida");
  }
  const input = value as Record<string, unknown>;
  // prettier-ignore
  const allowedFields = new Set([
    "powerId",
    "effectId",
    "targets",
    "expectedVersion",
    "geometry",
    "perception",
  ]);
  if (
    ["powerId", "effectId", "targets"].some(
      (field) => !Object.prototype.hasOwnProperty.call(input, field),
    ) ||
    Object.keys(input).some((field) => !allowedFields.has(field))
  ) {
    throw new Error("Nulificar em Área contém campos não permitidos");
  }
  if (!Array.isArray(input.targets) || input.targets.length === 0) {
    throw new Error("Nulificar em Área exige ao menos um alvo");
  }
  const version = input.expectedVersion;
  if (version !== undefined && (typeof version !== "number" || !Number.isSafeInteger(version) || version < 1)) {
    throw new Error("Versão do encontro inválida.");
  }
  const targets = input.targets.map(parseTarget);
  if (
    new Set(targets.map((target) => target.targetId)).size !== targets.length
  ) {
    throw new Error("Os alvos de Nulificar em Área devem ser únicos");
  }
  return {
    powerId: requiredText(
      input.powerId,
      "O poder de Nulificar em Área é obrigatório",
    ),
    effectId: requiredText(
      input.effectId,
      "O efeito de Nulificar em Área é obrigatório",
    ),
    targets,
    ...(typeof version === "number" ? { expectedVersion: version } : {}),
    ...(input.geometry === undefined
      ? {}
      : { geometry: parseGeometry(input.geometry) }),
    ...(input.perception === undefined
      ? {}
      : { perception: parseRangePerception(input.perception) }),
  };
}

function assertActionContext(
  current: EncounterDocument,
  userId: string,
  isAdministrator: boolean,
): asserts current is EncounterDocument & { session: SessionState } {
  if (current.status !== "active") {
    throw new EncounterNullifyAreaHttpError(409, "O encontro não está ativo");
  }
  if (!current.session) {
    throw new EncounterNullifyAreaHttpError(
      409,
      "Este encontro legado não possui estado de combate persistido",
    );
  }
  const actorId = getActiveEncounterParticipantIdForUser(current.state, userId);
  if (!actorId) {
    throw new EncounterNullifyAreaHttpError(
      403,
      "Somente o participante do turno atual pode executar Nulificar em Área",
    );
  }
  if (!canUseOwnLinkedAction(current, userId, isAdministrator)) {
    throw new EncounterNullifyAreaHttpError(
      403,
      "Participante fora do encontro",
    );
  }
  const actor = current.state.participants[actorId];
  if (!actor?.characterId) {
    throw new EncounterNullifyAreaHttpError(
      409,
      "O participante ativo não possui uma ficha vinculada",
    );
  }
  if (!current.session.participants[actorId]) {
    throw new EncounterNullifyAreaHttpError(
      409,
      "O participante ativo não possui estado de sessão",
    );
  }
}

function getTargetParticipants(
  current: EncounterDocument & { session: SessionState },
  actorId: string,
): Array<{ participantId: string; label: string }> {
  return current.state.initiativeOrder.flatMap((participantId) => {
    if (participantId === actorId) return [];
    const participant = current.state.participants[participantId];
    if (!participant?.characterId) return [];
    if (!current.session.participants[participantId]) return [];
    return [{ participantId, label: participant.label }];
  });
}

async function loadCharacter(
  db: FirebaseFirestore.Firestore,
  ownerId: string,
  characterId: string,
): Promise<CharacterDocument> {
  const snapshot = await db
    .collection("users")
    .doc(ownerId)
    .collection("characters")
    .doc(characterId)
    .get();
  if (!snapshot.exists) {
    throw new EncounterNullifyAreaHttpError(
      404,
      "Ficha vinculada ao encontro não encontrada",
    );
  }
  const character = mapFirestoreToCharacter(snapshot.id, snapshot.data()!);
  if (character.id !== characterId || character.userId !== ownerId) {
    throw new EncounterNullifyAreaHttpError(
      409,
      "A ficha vinculada ao encontro é inválida",
    );
  }
  return character;
}

function randomD20(): number {
  return Math.floor(Math.random() * 20) + 1;
}

function fixedRoller(values: number[], limit: number) {
  let index = 0;
  return () => {
    if (index >= limit) {
      throw new Error(
        "A resolução consumiu mais rolagens do que o fluxo suporta",
      );
    }
    const value = values[index] ?? (values[index] = randomD20());
    index += 1;
    return value;
  };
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
    const ref = db.collection("encounters").doc(encounterId);
    const gmVersion = readGmTurnVersion(request, fail);
    const loadOptions = async (tx?: FirebaseFirestore.Transaction) => {
      const encounterSnapshot = tx ? await tx.get(ref) : await ref.get();
      if (!encounterSnapshot.exists) throw fail(404, "Encontro não encontrado");
      await assertTableAccess(db, tx, encounterSnapshot.data(), user, () => fail(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(encounterSnapshot.id, encounterSnapshot.data() ?? {});
      const scope = gmVersion !== undefined && tx
        ? await authorizeGmActiveTurnSheet(db, tx, current, user, gmVersion, fail) : undefined;
      if (!scope) assertActionContext(current, user.uid, user.isAdministrator);
      const actorId = scope?.participantId ?? getActiveEncounterParticipantIdForUser(current.state, user.uid);
      if (!actorId || !current.session) throw fail(403, "Participante fora do encontro");
      const session = current.session;
      const actor = current.state.participants[actorId];
      const actorCharacter = projectEncounterPowerOptions(
        current.state,
        session,
        actorId,
        scope ? mapFirestoreToCharacter(scope.sheet.id, scope.sheet.data()!)
          : await loadCharacter(db, user.uid, actor.characterId!),
      );
      const targets = await Promise.all(getTargetParticipants({ ...current, session }, actorId).map(async (target) => {
        const participant = current.state.participants[target.participantId];
        const ownerId = getEncounterParticipantUserId(participant);
        const sheet = scope && tx
          ? await readOptionalGmTabletopSheet(db, tx, user.uid, ownerId, participant.characterId!) : undefined;
        if (scope && !sheet) return null;
        const character = sheet ? mapFirestoreToCharacter(sheet.id, sheet.data()!)
          : await loadCharacter(db, ownerId, participant.characterId!);
        return { ...target, character: projectEncounterPowerOptions(current.state, session, target.participantId, character) };
      }));
      const derived = listCharacterNullifyAreaOptions(actorCharacter, targets.filter((target) => target !== null));
      const options: EncounterNullifyAreaOptions = { actorId, attacks: derived.attacks, targets: derived.targets };
      return options;
    };
    const options = gmVersion === undefined ? await loadOptions() : await db.runTransaction(loadOptions, { readOnly: true });
    return NextResponse.json({ options }, noStore);
  } catch (cause) {
    if (cause instanceof EncounterNullifyAreaHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Nullify Area options failed", cause);
    return NextResponse.json(
      { message: "Não foi possível consultar os ataques de Nulificar em Área" },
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

  let input: ExecuteEncounterNullifyAreaInput;
  try {
    input = parseNullifyAreaInput(await request.json());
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
    const gmVersion = readGmTurnVersion(request, fail);
    const checkRolls: number[] = [];

    const execution = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const encounterSnapshot = await transaction.get(encounterReference);
      if (!encounterSnapshot.exists) {
        throw new EncounterNullifyAreaHttpError(404, "Encontro não encontrado");
      }
      await assertTableAccess(db, transaction, encounterSnapshot.data(), user, () => new EncounterNullifyAreaHttpError(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(
        encounterSnapshot.id,
        encounterSnapshot.data() ?? {},
      );
      const audit = await prepareCombatAudit(transaction, encounterReference, current, encounterSnapshot.data() ?? {},
        user, "nullify-area", request, input, (status, message) => new EncounterNullifyAreaHttpError(status, message));
      await assertAccountsNotUnderErasure(db, [...current.participantUserIds, user.uid], transaction);
      const elevation =
        input.geometry && "elevation" in input.geometry
          ? input.geometry.elevation
          : undefined;
      if (elevation) {
        if (current.tabletop ? !user.isAdministrator : current.adminId !== user.uid)
          throw new EncounterNullifyAreaHttpError(
            403,
            "Somente o mestre pode confirmar elevação.",
          );
        if (current.version !== elevation.expectedVersion)
          throw new EncounterNullifyAreaHttpError(
            409,
            "O encontro mudou; confirme as alturas novamente.",
          );
      }
      if (input.geometry?.shape === "perception" &&
          input.geometry.expectedVersion !== current.version) {
        throw new EncounterNullifyAreaHttpError(
          409,
          "O encontro mudou; confirme novamente quem percebe a origem.",
        );
      }
      const captureArchive = await prepareEncounterArchiveCapture(
        db,
        transaction,
        current,
        user.uid,
        "nullify-area",
      );
      const scope = gmVersion === undefined ? undefined
        : await authorizeGmActiveTurnSheet(db, transaction, current, user, gmVersion, fail);
      if (!scope) assertActionContext(current, user.uid, user.isAdministrator);
      const ownerId = scope?.ownerId ?? user.uid;
      assertEncounterMutationAllowed(current.state);

      const actorId = scope?.participantId ?? getActiveEncounterParticipantIdForUser(current.state, user.uid);
      if (!actorId || !current.session)
        throw new EncounterNullifyAreaHttpError(
          403,
          "Participante fora do encontro",
        );
      if (input.expectedVersion !== undefined && input.expectedVersion !== current.version) {
        throw new EncounterNullifyAreaHttpError(409, "O encontro mudou; selecione a origem novamente.");
      }
      if (current.session) current.session = await settleHostedEnhancedTraitSession(db, transaction, current, current.session);
      const actor = current.state.participants[actorId];
      const areaSession = current.session;
      const targetParticipantIds = input.geometry
        ? getTargetParticipants({ ...current, session: current.session }, actorId).map(
            (target) => target.participantId,
          )
        : input.targets.map((target) => target.targetId);
      const targetParticipants = targetParticipantIds.map((targetId) => {
        const participant = current.state.participants[targetId];
        if (
          targetId === actorId ||
          !participant?.characterId ||
          !areaSession.participants[targetId]
        ) {
          throw new EncounterNullifyAreaHttpError(
            400,
            "Alvo de Nulificar em Área inválido",
          );
        }
        return participant;
      });

      const actorCharacterReference = db
        .collection("users")
        .doc(ownerId)
        .collection("characters")
        .doc(actor.characterId!);
      const targetCharacterReferences = targetParticipants.map((participant) =>
        db
          .collection("users")
          .doc(getEncounterParticipantUserId(participant))
          .collection("characters")
          .doc(participant.characterId!),
      );
      const snapshots = await Promise.all([
        scope?.sheet ?? transaction.get(actorCharacterReference),
        ...targetCharacterReferences.map((reference, index) => {
          if (!scope) return transaction.get(reference);
          const participant = targetParticipants[index];
          return readOptionalGmTabletopSheet(db, transaction, user.uid,
            getEncounterParticipantUserId(participant), participant.characterId!);
        }),
      ]);
      // The geometry engine needs the complete candidate set. Do not secretly
      // omit an inaccessible sheet or expose its powers; deny before rolling.
      if (snapshots.some((snapshot) => !snapshot)) throw fail(403, TABLETOP_GM_SHEET_UNAVAILABLE);
      if (snapshots.some((snapshot) => !snapshot?.exists)) {
        throw new EncounterNullifyAreaHttpError(
          404,
          "Uma das fichas vinculadas a Nulificar em Área não foi encontrada",
        );
      }

      const actorCharacter = projectDynamicPowers(
        current.state,
        actorId,
        mapFirestoreToCharacter(snapshots[0]!.id, snapshots[0]!.data()!),
      );
      const targetCharacters = Object.fromEntries(
        targetParticipants.map((participant, index) => {
          const snapshot = snapshots[index + 1]!;
          const character = mapFirestoreToCharacter(
            snapshot.id,
            snapshot.data()!,
          );
          if (
            character.id !== participant.characterId ||
            character.userId !== getEncounterParticipantUserId(participant)
          ) {
            throw new EncounterNullifyAreaHttpError(
              409,
              "Uma das fichas vinculadas a Nulificar em Área é inválida",
            );
          }
          return [participant.id, character] as const;
        }),
      );
      if (
        actorCharacter.id !== actor.characterId ||
        actorCharacter.userId !== ownerId
      ) {
        throw new EncounterNullifyAreaHttpError(
          409,
          "A ficha do participante ativo é inválida",
        );
      }

      let result;
      try {
        result = executeCharacterNullifyArea(
          current.state,
          current.session,
          {
            actorId,
            powerId: input.powerId,
            effectId: input.effectId,
            targets: input.targets,
            actorCharacter,
            targetCharacters,
            ...(input.geometry === undefined
              ? {}
              : { geometry: input.geometry }),
            ...(input.perception === undefined
              ? {}
              : { perception: input.perception }),
          },
          audit.roll(fixedRoller(checkRolls, 1 + input.targets.length * 2)),
        );
      } catch (cause) {
        throw new EncounterNullifyAreaHttpError(
          400,
          cause instanceof Error
            ? cause.message
            : "Ataque de Nulificar em Área inválido",
        );
      }

      const objectEffects = reconcileSustainedEncounterEffects(result.encounter, result.session);
      const updated: EncounterDocument = {
        ...current,
        state: objectEffects.encounter,
        session: objectEffects.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      captureArchive(updated);
      const persisted = {
        state: updated.state,
        session: updated.session,
        version: updated.version,
        updatedAt: updated.updatedAt,
      };
      audit.record(persisted);
      transaction.update(encounterReference, persisted);
      return { encounter: updated, summary: result.summary,
        presentation: updated.tabletop ? projectOwnSingleCheckDice([result.engine.powerCheck.d20], actorId) : undefined };
    });

    scheduleOwnDice(encounterReference, user, execution.encounter, execution.presentation);
    return NextResponse.json({
      encounter: serializeEncounter(execution.encounter),
      summary: execution.summary,
    });
  } catch (cause) {
    if (cause instanceof InterposePendingError) {
      return NextResponse.json({ message: cause.message }, { status: 409 });
    }
    if (cause instanceof EncounterNullifyAreaHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Nullify Area execution failed", cause);
    return NextResponse.json(
      { message: "Não foi possível executar Nulificar em Área" },
      { status: 500 },
    );
  }
}

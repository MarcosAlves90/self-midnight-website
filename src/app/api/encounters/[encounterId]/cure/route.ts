import { projectOwnCureDice, scheduleOwnDice } from "../../actor-attack-dice";
import { prepareCombatAudit } from "../../combat-audit";
import type { Transaction } from "firebase-admin/firestore";
import { authorizeGmActiveTurnSheet, readGmTurnVersion } from "@/lib/tabletop-gm-active-sheet";
import { assertTableAccess } from "../../private-table-access";
import { settleHostedEnhancedTraitSession } from "../../hosted-enhanced-traits";
import { createCureTransactionRolls } from "./cure-transaction-rolls";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { projectEncounterPowerOptions } from "@/modules/encounter-session-state/application/project-encounter-power-options";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { projectDynamicPowers } from "@/modules/power-uses/domain/dynamic-alternate-effects";
import { prepareEncounterArchiveCapture } from "@/lib/encounter-archive/storage";
import { NextResponse } from "next/server";
import { canUseOwnLinkedAction } from "@/lib/own-linked-action-access";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import type { CharacterDocument } from "@/lib/types/character";
import {
  getActiveEncounterParticipantIdForUser,
  getEncounterParticipantUserId,
  hasEncounterParticipant,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  executeCharacterCure,
  executeCharacterCureEmpathetic,
  executeCharacterCureEnergizing,
  executeCharacterCureAtDistance,
  executeCharacterCureAtPerception,
  executeCharacterCureDiseasePoison,
  executeCharacterCureDiseasePoisonArea,
  executeCharacterCureArea,
  executeCharacterCureStabilizeArea,
  executeCharacterCureAfflictionRecovery,
  executeCharacterCureResurrection,
  executeCharacterCureRestorative,
  executeCharacterCureRestorativePersistent,
  executeCharacterCureStabilize,
  listCharacterCureOptions,
  listCharacterCureEmpatheticOptions,
  listCharacterCureEnergizingOptions,
  listCharacterCureAtDistanceOptions,
  listCharacterCureAtPerceptionOptions,
  listCharacterCureDiseasePoisonOptions,
  listCharacterCureDiseasePoisonAreaOptions,
  listCharacterCureAreaOptions,
  listCharacterCureStabilizeAreaOptions,
  listCharacterCureAfflictionRecoveryOptions,
  listCharacterCureResurrectionOptions,
  listCharacterCureRestorativeOptions,
  listCharacterCureRestorativePersistentOptions,
  listCharacterCureStabilizeOptions,
  type EncounterCureRestorativeTargetInput,
} from "@/modules/encounter-session-state";
import type { SessionState } from "@/modules/session-state";
import type {
  EncounterCureOptions,
  EncounterDocument,
  ExecuteEncounterCureInput,
} from "@/services/repository/encounter-repo";

export const runtime = "nodejs";

class EncounterCureHttpError extends Error {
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

function parseCureInput(value: unknown): ExecuteEncounterCureInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Entrada de Cura inválida");
  }
  const input = value as Record<string, unknown>;
  const allowedFields = new Set([
    "powerId",
    "effectId",
    "targetId",
    "targetIds",
    "traitId",
    "afflictionSourceParticipantId",
    "afflictionPowerId",
    "afflictionEffectId",
    "minutesSinceDeath",
    "mode",
    "expectedVersion",
  ]);
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    throw new Error("A ação de Cura contém campos não permitidos");
  }
  if (
    input.mode !== undefined &&
    input.mode !== "stabilize" &&
    input.mode !== "restorative" &&
    input.mode !== "restorative-persistent" &&
    input.mode !== "at-distance" &&
    input.mode !== "at-perception" &&
    input.mode !== "empathetic" &&
    input.mode !== "energizing" &&
    input.mode !== "disease-poison" &&
    input.mode !== "disease-poison-area" &&
    input.mode !== "area" &&
    input.mode !== "stabilize-area" &&
    input.mode !== "affliction-recovery" &&
    input.mode !== "resurrection"
  ) {
    throw new Error("O modo da ação de Cura é inválido");
  }
  const powerId = requiredText(input.powerId, "O poder de Cura é obrigatório");
  if (input.expectedVersion !== undefined &&
      (input.mode !== undefined || typeof input.expectedVersion !== "number" ||
        !Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 0)) {
    throw new Error("Versão inválida para a Cura pelo mapa.");
  }
  const effectId = requiredText(
    input.effectId,
    "O efeito de Cura é obrigatório",
  );
  if (input.mode === "resurrection") {
    if (
      Object.prototype.hasOwnProperty.call(input, "targetIds") ||
      Object.prototype.hasOwnProperty.call(input, "traitId") ||
      Object.prototype.hasOwnProperty.call(
        input,
        "afflictionSourceParticipantId",
      ) ||
      Object.prototype.hasOwnProperty.call(input, "afflictionPowerId") ||
      Object.prototype.hasOwnProperty.call(input, "afflictionEffectId")
    ) {
      throw new Error(
        "A Ressurreição exige apenas um alvo e os minutos desde a morte",
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(input, "targetId") ||
      !Object.prototype.hasOwnProperty.call(input, "minutesSinceDeath")
    ) {
      throw new Error("A Ressurreição exige alvo e minutos desde a morte");
    }
    if (
      typeof input.minutesSinceDeath !== "number" ||
      !Number.isInteger(input.minutesSinceDeath) ||
      input.minutesSinceDeath < 0
    ) {
      throw new Error(
        "Os minutos desde a morte devem ser um inteiro não negativo",
      );
    }
    return {
      powerId,
      effectId,
      targetId: requiredText(
        input.targetId,
        "O alvo de Ressurreição é obrigatório",
      ),
      minutesSinceDeath: input.minutesSinceDeath,
      mode: "resurrection",
    };
  }
  if (Object.prototype.hasOwnProperty.call(input, "minutesSinceDeath")) {
    throw new Error(
      "minutesSinceDeath só pode ser informado no modo Ressurreição",
    );
  }
  if (input.mode === "affliction-recovery") {
    if (
      Object.prototype.hasOwnProperty.call(input, "targetIds") ||
      Object.prototype.hasOwnProperty.call(input, "traitId")
    ) {
      throw new Error(
        "A recuperação de Aflição exige apenas um alvo e uma fonte explícitos",
      );
    }
    for (const field of [
      "targetId",
      "afflictionSourceParticipantId",
      "afflictionPowerId",
      "afflictionEffectId",
    ]) {
      if (!Object.prototype.hasOwnProperty.call(input, field)) {
        throw new Error("A recuperação de Aflição exige sua seleção explícita");
      }
    }
    return {
      powerId,
      effectId,
      targetId: requiredText(
        input.targetId,
        "O alvo da recuperação de Aflição é obrigatório",
      ),
      afflictionSourceParticipantId: requiredText(
        input.afflictionSourceParticipantId,
        "A fonte da Aflição é obrigatória",
      ),
      afflictionPowerId: requiredText(
        input.afflictionPowerId,
        "O poder da Aflição é obrigatório",
      ),
      afflictionEffectId: requiredText(
        input.afflictionEffectId,
        "O efeito da Aflição é obrigatório",
      ),
      mode: "affliction-recovery",
    };
  }
  if (
    Object.prototype.hasOwnProperty.call(
      input,
      "afflictionSourceParticipantId",
    ) ||
    Object.prototype.hasOwnProperty.call(input, "afflictionPowerId") ||
    Object.prototype.hasOwnProperty.call(input, "afflictionEffectId")
  ) {
    throw new Error(
      "A fonte da Aflição só pode ser informada no modo de recuperação de Aflição",
    );
  }
  if (
    input.mode === "area" ||
    input.mode === "disease-poison-area" ||
    input.mode === "stabilize-area"
  ) {
    if (
      !Object.prototype.hasOwnProperty.call(input, "targetIds") ||
      Object.prototype.hasOwnProperty.call(input, "targetId") ||
      Object.prototype.hasOwnProperty.call(input, "traitId")
    ) {
      throw new Error(
        "A Cura em Área exige apenas o conjunto explícito de alvos",
      );
    }
    if (!Array.isArray(input.targetIds) || input.targetIds.length === 0) {
      throw new Error("A Cura em Área exige ao menos um alvo");
    }
    const targetIds = input.targetIds.map((targetId) =>
      requiredText(targetId, "O alvo de Cura em Área é obrigatório"),
    );
    if (new Set(targetIds).size !== targetIds.length) {
      throw new Error("Os alvos de Cura em Área devem ser únicos");
    }
    return { powerId, effectId, targetIds, mode: input.mode };
  }
  if (Object.prototype.hasOwnProperty.call(input, "targetIds")) {
    throw new Error("targetIds só pode ser informado no modo Cura em Área");
  }
  if (!Object.prototype.hasOwnProperty.call(input, "targetId")) {
    throw new Error("A ação de Cura exige poder, efeito e alvo");
  }
  if (
    input.traitId !== undefined &&
    input.mode !== "restorative" &&
    input.mode !== "restorative-persistent"
  ) {
    throw new Error("A trait só pode ser informada no modo Restaurativo");
  }
  if (
    (input.mode === "restorative" || input.mode === "restorative-persistent") &&
    !Object.prototype.hasOwnProperty.call(input, "traitId")
  ) {
    throw new Error("A ação Restaurativa exige a trait enfraquecida");
  }
  return {
    powerId,
    effectId,
    targetId: requiredText(input.targetId, "O alvo de Cura é obrigatório"),
    ...(input.mode === "restorative" || input.mode === "restorative-persistent"
      ? {
          traitId: requiredText(
            input.traitId,
            "A trait enfraquecida é obrigatória",
          ),
        }
      : {}),
    ...(input.mode === undefined ? {} : { mode: input.mode }),
    ...(typeof input.expectedVersion === "number" ? { expectedVersion: input.expectedVersion } : {}),
  };
}

function assertActionContext(
  current: EncounterDocument,
  userId: string,
  isAdministrator: boolean,
): asserts current is EncounterDocument & { session: SessionState } {
  if (current.status !== "active") {
    throw new EncounterCureHttpError(409, "O encontro não está ativo");
  }
  if (!current.session) {
    throw new EncounterCureHttpError(
      409,
      "Este encontro legado não possui estado de combate persistido",
    );
  }
  const actorId = getRequiredActorParticipantId(current, userId);
  if (!canUseOwnLinkedAction(current, userId, isAdministrator)) {
    throw new EncounterCureHttpError(403, "Participante fora do encontro");
  }
  const actor = current.state.participants[actorId];
  if (!actor?.characterId) {
    throw new EncounterCureHttpError(
      409,
      "O participante ativo não possui uma ficha vinculada",
    );
  }
  if (!current.session.participants[actorId]) {
    throw new EncounterCureHttpError(
      409,
      "O participante ativo não possui estado de sessão",
    );
  }
}

const cureFailure = (status: number, message: string) => new EncounterCureHttpError(status, message);

function assertCureSession(current: EncounterDocument): asserts current is EncounterDocument & { session: SessionState } {
  if (!current.session) throw cureFailure(409, "Este encontro legado não possui estado de combate persistido");
}

function getRequiredActorParticipantId(
  current: EncounterDocument,
  userId: string,
): string {
  const actorId = getActiveEncounterParticipantIdForUser(current.state, userId);
  if (!actorId) {
    throw new EncounterCureHttpError(
      403,
      "Somente o participante do turno atual pode executar Cura",
    );
  }
  return actorId;
}

function getTargetParticipants(
  current: EncounterDocument & { session: SessionState },
): Array<{ participantId: string; label: string }> {
  return current.state.initiativeOrder.flatMap((participantId) => {
    const participant = current.state.participants[participantId];
    if (!participant?.characterId) return [];
    if (!hasEncounterParticipant(current.state, participantId)) return [];
    if (!current.session.participants[participantId]) return [];
    return [{ participantId, label: participant.label }];
  });
}

function getStabilizationTargetParticipants(
  current: EncounterDocument & { session: SessionState },
): Array<{ participantId: string; label: string }> {
  return getTargetParticipants(current).filter(
    ({ participantId }) =>
      current.session.participants[participantId]?.kind !== "object" &&
      current.session.participants[participantId]?.conditions.some(
        (condition) => condition.conditionId === "moribundo",
      ),
  );
}

function getRestorativeTargetParticipants(
  current: EncounterDocument & { session: SessionState },
): EncounterCureRestorativeTargetInput[] {
  return getTargetParticipants(current).flatMap(({ participantId, label }) => {
    const sessionParticipant = current.session.participants[participantId];
    if (sessionParticipant?.kind === "object") return [];
    return [
      {
        participantId,
        label,
        weakenedTraits: sessionParticipant?.weakenedTraits ?? [],
      },
    ];
  });
}

function mapCharacterSnapshot(
  id: string,
  data: FirebaseFirestore.DocumentData,
): CharacterDocument {
  return mapFirestoreToCharacter(id, data);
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
    throw new EncounterCureHttpError(
      404,
      "Ficha vinculada ao encontro não encontrada",
    );
  }
  const character = mapCharacterSnapshot(snapshot.id, snapshot.data()!);
  if (character.id !== characterId || character.userId !== ownerId) {
    throw new EncounterCureHttpError(
      409,
      "A ficha vinculada ao encontro é inválida",
    );
  }
  return character;
}

async function loadAfflictionSourceCharacters(
  db: FirebaseFirestore.Firestore,
  current: EncounterDocument & { session: SessionState },
): Promise<Readonly<Record<string, CharacterDocument>>> {
  const participants = getTargetParticipants(current).filter(
    ({ participantId }) =>
      current.session.participants[participantId]?.kind === "character",
  );
  const entries = await Promise.all(
    participants.map(async ({ participantId }) => {
      const participant = current.state.participants[participantId];
      if (!participant?.characterId) return null;
      try {
        const ownerId = getEncounterParticipantUserId(participant);
        return [
          participantId,
          await loadCharacter(db, ownerId, participant.characterId),
        ] as const;
      } catch {
        return null;
      }
    }),
  );
  return Object.fromEntries(
    entries.filter(
      (entry): entry is readonly [string, CharacterDocument] => entry !== null,
    ),
  );
}

function randomD20(): number {
  return Math.floor(Math.random() * 20) + 1;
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
    const gmTurnVersion = readGmTurnVersion(request, cureFailure);
    const ref = db.collection("encounters").doc(encounterId);
    const readSource = async (transaction?: Transaction) => {
      const snapshot = transaction ? await transaction.get(ref) : await ref.get();
      if (!snapshot.exists) throw cureFailure(404, "Encontro não encontrado");
      await assertTableAccess(db, transaction, snapshot.data(), user, () => cureFailure(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
      if (gmTurnVersion !== undefined && transaction) {
        const scope = await authorizeGmActiveTurnSheet(db, transaction, current, user, gmTurnVersion, cureFailure);
        return { current: { ...current, session: scope.session }, actorId: scope.participantId,
          sheet: mapFirestoreToCharacter(scope.sheet.id, scope.sheet.data() ?? {}) };
      }
      assertActionContext(current, user.uid, user.isAdministrator);
      const actorId = getRequiredActorParticipantId(current, user.uid);
      return { current, actorId, sheet: await loadCharacter(db, user.uid, current.state.participants[actorId].characterId!) };
    };
    const { current, actorId, sheet } = gmTurnVersion === undefined ? await readSource()
      : await db.runTransaction(readSource, { readOnly: true });
    const actorCharacter = projectEncounterPowerOptions(current.state, current.session, actorId, sheet);
    const derived = listCharacterCureOptions(
      actorCharacter,
      getTargetParticipants(current),
      { encounter: current.state, actorId, session: current.session },
    );
    const empathetic = listCharacterCureEmpatheticOptions(
      actorCharacter,
      getTargetParticipants(current).filter(
        ({ participantId }) =>
          current.session.participants[participantId]?.kind === "character",
      ),
    );
    const energizing = listCharacterCureEnergizingOptions(
      actorCharacter,
      getTargetParticipants(current).filter(
        ({ participantId }) =>
          current.session.participants[participantId]?.kind === "character",
      ),
    );
    const diseasePoison = listCharacterCureDiseasePoisonOptions(
      actorCharacter,
      getTargetParticipants(current).filter(
        ({ participantId }) =>
          current.session.participants[participantId]?.kind === "character",
      ),
    );
    const diseasePoisonArea = listCharacterCureDiseasePoisonAreaOptions(
      actorCharacter,
      getTargetParticipants(current).filter(
        ({ participantId }) =>
          current.session.participants[participantId]?.kind === "character",
      ),
    );
    const area = listCharacterCureAreaOptions(
      actorCharacter,
      getTargetParticipants(current).filter(
        ({ participantId }) =>
          current.session.participants[participantId]?.kind === "character",
      ),
    );
    const afflictionRecoveryCures = listCharacterCureAfflictionRecoveryOptions(
      actorCharacter,
      current.session,
      getTargetParticipants(current).filter(
        ({ participantId }) =>
          participantId !== actorId &&
          current.session.participants[participantId]?.kind === "character",
      ),
      await loadAfflictionSourceCharacters(db, current),
    );
    const resurrection = listCharacterCureResurrectionOptions(
      actorCharacter,
      current.session,
      getTargetParticipants(current).filter(
        ({ participantId }) =>
          participantId !== actorId &&
          current.session.participants[participantId]?.kind === "character",
      ),
    );
    const stabilizeArea = listCharacterCureStabilizeAreaOptions(
      actorCharacter,
      getStabilizationTargetParticipants(current),
    );
    const distance = listCharacterCureAtDistanceOptions(
      actorCharacter,
      getTargetParticipants(current).filter(
        ({ participantId }) =>
          participantId !== actorId &&
          current.session.participants[participantId]?.kind === "character",
      ),
    );
    const perception = listCharacterCureAtPerceptionOptions(
      actorCharacter,
      getTargetParticipants(current).filter(
        ({ participantId }) =>
          participantId !== actorId &&
          current.session.participants[participantId]?.kind === "character",
      ),
    );
    const stabilization = listCharacterCureStabilizeOptions(
      actorCharacter,
      getStabilizationTargetParticipants(current),
    );
    const restorative = listCharacterCureRestorativeOptions(
      actorCharacter,
      getRestorativeTargetParticipants(current),
    );
    const persistentRestorative = listCharacterCureRestorativePersistentOptions(
      actorCharacter,
      getRestorativeTargetParticipants(current),
    );
    const options: EncounterCureOptions = {
      actorId,
      cures: derived.cures,
      empatheticCures: empathetic.empatheticCures,
      energizingCures: energizing.energizingCures,
      diseasePoisonCures: diseasePoison.diseasePoisonCures,
      diseasePoisonAreaCures: diseasePoisonArea.diseasePoisonAreaCures,
      areaCures: area.areaCures,
      stabilizeAreaCures: stabilizeArea.stabilizeAreaCures,
      afflictionRecoveryCures,
      resurrections: resurrection.resurrections,
      distanceCures: distance.distanceCures,
      perceptionCures: perception.perceptionCures,
      targets: derived.targets,
      empatheticTargets: empathetic.targets,
      energizingTargets: energizing.targets,
      diseasePoisonTargets: diseasePoison.targets,
      diseasePoisonAreaTargets: diseasePoisonArea.targets,
      areaTargets: area.targets,
      stabilizeAreaTargets: stabilizeArea.stabilizeAreaTargets,
      stabilizations: stabilization.stabilizations,
      stabilizationTargets: stabilization.targets,
      restorations: restorative.restorations,
      persistentRestorations: persistentRestorative.restorations,
      distanceTargets: distance.targets,
      perceptionTargets: perception.targets,
      resurrectionTargets: resurrection.targets,
    };
    return NextResponse.json({ options }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) {
    if (cause instanceof EncounterCureHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Cure options failed", cause);
    return NextResponse.json(
      { message: "Não foi possível consultar as ações de Cura" },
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

  let input: ExecuteEncounterCureInput;
  try {
    input = parseCureInput(await request.json());
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const gmTurnVersion = readGmTurnVersion(request, cureFailure);
    const encounterReference = db.collection("encounters").doc(encounterId);
    const checkRolls = createCureTransactionRolls(input.mode, randomD20);

    const execution = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const encounterSnapshot = await transaction.get(encounterReference);
      if (!encounterSnapshot.exists) {
        throw new EncounterCureHttpError(404, "Encontro não encontrado");
      }
      await assertTableAccess(db, transaction, encounterSnapshot.data(), user, () => new EncounterCureHttpError(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(
        encounterSnapshot.id,
        encounterSnapshot.data() ?? {},
      );
      const audit = await prepareCombatAudit(transaction, encounterReference, current, encounterSnapshot.data() ?? {},
        user, "cure", request, input, (status, message) => new EncounterCureHttpError(status, message));
      await assertAccountsNotUnderErasure(db, [...current.participantUserIds, user.uid], transaction);
      const captureArchive = await prepareEncounterArchiveCapture(
        db,
        transaction,
        current,
        user.uid,
        "cure",
      );
      const scope = gmTurnVersion === undefined ? undefined : await authorizeGmActiveTurnSheet(db, transaction, current, user, gmTurnVersion, cureFailure);
      if (!scope) assertActionContext(current, user.uid, user.isAdministrator);
      assertCureSession(current);
      assertEncounterMutationAllowed(current.state);
      if (input.mode === undefined && input.expectedVersion !== undefined &&
          input.expectedVersion !== current.version) {
        throw new EncounterCureHttpError(409, "A mesa mudou. Abra o menu do alvo novamente.");
      }
      const actorId = scope?.participantId ?? getRequiredActorParticipantId(current, user.uid);
      const ownDice: number[] = [];
      const observedCureRoll = () => {
        const canonical = audit.roll(checkRolls());
        return () => {
          const face = canonical();
          if (current.tabletop && ownDice.length < 3) ownDice.push(face);
          return face;
        };
      };
      if (current.session) current.session = await settleHostedEnhancedTraitSession(db, transaction, current, current.session);
      const actor = current.state.participants[actorId];

      if (input.mode === "affliction-recovery") {
        const targetId = input.targetId;
        const sourceParticipantId = input.afflictionSourceParticipantId;
        if (targetId === actorId) {
          throw new EncounterCureHttpError(
            400,
            "A recuperação de Aflição exige ajuda externa",
          );
        }

        const targetParticipant = current.state.participants[targetId];
        const sourceParticipant =
          current.state.participants[sourceParticipantId];
        const targetSessionParticipant = current.session.participants[targetId];
        const sourceSessionParticipant =
          current.session.participants[sourceParticipantId];
        if (
          !hasEncounterParticipant(current.state, targetId) ||
          !targetParticipant?.characterId ||
          !hasEncounterParticipant(current.state, sourceParticipantId) ||
          !sourceParticipant?.characterId
        ) {
          throw new EncounterCureHttpError(
            400,
            "O alvo ou a fonte da Aflição não pertence ao encontro",
          );
        }
        if (!targetSessionParticipant || !sourceSessionParticipant) {
          throw new EncounterCureHttpError(
            409,
            "O alvo ou a fonte da Aflição não possui estado de sessão",
          );
        }
        if (
          targetSessionParticipant.kind !== "character" ||
          sourceSessionParticipant.kind !== "character"
        ) {
          throw new EncounterCureHttpError(
            400,
            "A recuperação de Aflição exige alvo e fonte personagens",
          );
        }

        const participantIds = [
          ...new Set([actorId, targetId, sourceParticipantId]),
        ];
        const references = new Map(
          participantIds.map((participantId) => {
            const participant = current.state.participants[participantId];
            if (!participant?.characterId) {
              throw new EncounterCureHttpError(
                400,
                "Uma ficha da recuperação de Aflição é inválida",
              );
            }
            const ownerId = getEncounterParticipantUserId(participant);
            return [
              participantId,
              db
                .collection("users")
                .doc(ownerId)
                .collection("characters")
                .doc(participant.characterId),
            ] as const;
          }),
        );
        const snapshots = await Promise.all(
          [...references.entries()].map(async ([participantId, reference]) => ({
            participantId,
            snapshot: await transaction.get(reference),
          })),
        );
        if (snapshots.some(({ snapshot }) => !snapshot.exists)) {
          throw new EncounterCureHttpError(
            404,
            "Uma ficha da recuperação de Aflição não foi encontrada",
          );
        }

        const characters = new Map(
          snapshots.map(({ participantId, snapshot }) => {
            const character = mapCharacterSnapshot(
              snapshot.id,
              snapshot.data()!,
            );
            const participant = current.state.participants[participantId];
            if (
              !participant?.characterId ||
              character.userId !== getEncounterParticipantUserId(participant) ||
              character.id !== participant.characterId
            ) {
              throw new EncounterCureHttpError(
                409,
                "Uma ficha da recuperação de Aflição é inválida",
              );
            }
            return [participantId, character] as const;
          }),
        );
        const storedActorCharacter = characters.get(actorId);
        const actorCharacter =
          storedActorCharacter &&
          projectDynamicPowers(current.state, actorId, storedActorCharacter);
        const targetCharacter = characters.get(targetId);
        const afflictionSourceCharacter = characters.get(sourceParticipantId);
        if (!actorCharacter || !targetCharacter || !afflictionSourceCharacter) {
          throw new EncounterCureHttpError(
            409,
            "As fichas da recuperação de Aflição não foram resolvidas",
          );
        }

        let result;
        try {
          result = executeCharacterCureAfflictionRecovery(
            current.state,
            current.session,
            {
              actorId,
              targetId,
              powerId: input.powerId,
              effectId: input.effectId,
              afflictionSourceParticipantId: sourceParticipantId,
              afflictionPowerId: input.afflictionPowerId,
              afflictionEffectId: input.afflictionEffectId,
              actorCharacter,
              targetCharacter,
              afflictionSourceCharacter,
            },
            observedCureRoll(),
          );
        } catch (cause) {
          throw new EncounterCureHttpError(
            400,
            cause instanceof Error ? cause.message : "Ação de Cura inválida",
          );
        }

        const updated: EncounterDocument = {
          ...current,
          state: result.encounter,
          session: result.session,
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
          presentation: projectOwnCureDice(ownDice, input.mode, actorId) };
      }

      if (input.mode === "area") {
        const targetParticipants = input.targetIds.map((targetId) => {
          const participant = current.state.participants[targetId];
          const sessionParticipant = current.session.participants[targetId];
          if (
            !hasEncounterParticipant(current.state, targetId) ||
            !participant?.characterId
          ) {
            throw new EncounterCureHttpError(
              400,
              "Alvo de Cura em Área inválido",
            );
          }
          if (!sessionParticipant) {
            throw new EncounterCureHttpError(
              409,
              "Um dos alvos não possui estado de sessão",
            );
          }
          if (sessionParticipant.kind !== "character") {
            throw new EncounterCureHttpError(
              400,
              "A Cura em Área exige alvos personagens",
            );
          }
          return [targetId, participant] as const;
        });
        const participantIds = [...new Set([actorId, ...input.targetIds])];
        const references = new Map(
          participantIds.map((participantId) => {
            const participant = current.state.participants[participantId];
            if (!participant?.characterId) {
              throw new EncounterCureHttpError(
                400,
                "Uma ficha de Cura em Área é inválida",
              );
            }
            const ownerId = getEncounterParticipantUserId(participant);
            return [
              participantId,
              db
                .collection("users")
                .doc(ownerId)
                .collection("characters")
                .doc(participant.characterId),
            ] as const;
          }),
        );
        const snapshots = await Promise.all(
          [...references.entries()].map(async ([participantId, reference]) => ({
            participantId,
            snapshot: await transaction.get(reference),
          })),
        );
        if (snapshots.some(({ snapshot }) => !snapshot.exists)) {
          throw new EncounterCureHttpError(
            404,
            "Uma das fichas vinculadas à Cura em Área não foi encontrada",
          );
        }
        const characters = new Map(
          snapshots.map(({ participantId, snapshot }) => {
            const character = mapCharacterSnapshot(
              snapshot.id,
              snapshot.data()!,
            );
            const participant = current.state.participants[participantId];
            if (
              !participant?.characterId ||
              character.userId !== getEncounterParticipantUserId(participant) ||
              character.id !== participant.characterId
            ) {
              throw new EncounterCureHttpError(
                409,
                "Uma das fichas vinculadas à Cura em Área é inválida",
              );
            }
            return [participantId, character] as const;
          }),
        );
        const storedActorCharacter = characters.get(actorId);
        const actorCharacter =
          storedActorCharacter &&
          projectDynamicPowers(current.state, actorId, storedActorCharacter);
        if (!actorCharacter) {
          throw new EncounterCureHttpError(
            409,
            "A ficha do participante ativo não foi resolvida",
          );
        }
        const targetCharacters: Record<string, CharacterDocument> = {};
        for (const [targetId] of targetParticipants) {
          const targetCharacter = characters.get(targetId);
          if (!targetCharacter) {
            throw new EncounterCureHttpError(
              409,
              "A ficha de um alvo de Cura em Área não foi resolvida",
            );
          }
          targetCharacters[targetId] = targetCharacter;
        }

        let result;
        try {
          result = executeCharacterCureArea(
            current.state,
            current.session,
            {
              actorId,
              targetIds: input.targetIds,
              powerId: input.powerId,
              effectId: input.effectId,
              actorCharacter,
              targetCharacters,
            },
            observedCureRoll(),
          );
        } catch (cause) {
          throw new EncounterCureHttpError(
            400,
            cause instanceof Error ? cause.message : "Ação de Cura inválida",
          );
        }

        const updated: EncounterDocument = {
          ...current,
          state: result.encounter,
          session: result.session,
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
          presentation: projectOwnCureDice(ownDice, input.mode, actorId) };
      }

      if (input.mode === "disease-poison-area") {
        const targetParticipants = input.targetIds.map((targetId) => {
          const participant = current.state.participants[targetId];
          const sessionParticipant = current.session.participants[targetId];
          if (
            !hasEncounterParticipant(current.state, targetId) ||
            !participant?.characterId
          ) {
            throw new EncounterCureHttpError(
              400,
              "Alvo de Cura em Área inválido",
            );
          }
          if (!sessionParticipant) {
            throw new EncounterCureHttpError(
              409,
              "Um dos alvos não possui estado de sessão",
            );
          }
          if (sessionParticipant.kind !== "character") {
            throw new EncounterCureHttpError(
              400,
              "A Cura em Área exige alvos personagens",
            );
          }
          return [targetId, participant] as const;
        });
        const participantIds = [...new Set([actorId, ...input.targetIds])];
        const references = new Map(
          participantIds.map((participantId) => {
            const participant = current.state.participants[participantId];
            if (!participant?.characterId) {
              throw new EncounterCureHttpError(
                400,
                "Uma ficha de Cura em Área é inválida",
              );
            }
            const ownerId = getEncounterParticipantUserId(participant);
            return [
              participantId,
              db
                .collection("users")
                .doc(ownerId)
                .collection("characters")
                .doc(participant.characterId),
            ] as const;
          }),
        );
        const snapshots = await Promise.all(
          [...references.entries()].map(async ([participantId, reference]) => ({
            participantId,
            snapshot: await transaction.get(reference),
          })),
        );
        if (snapshots.some(({ snapshot }) => !snapshot.exists)) {
          throw new EncounterCureHttpError(
            404,
            "Uma das fichas vinculadas à Cura em Área não foi encontrada",
          );
        }
        const characters = new Map(
          snapshots.map(({ participantId, snapshot }) => {
            const character = mapCharacterSnapshot(
              snapshot.id,
              snapshot.data()!,
            );
            const participant = current.state.participants[participantId];
            if (
              !participant?.characterId ||
              character.userId !== getEncounterParticipantUserId(participant) ||
              character.id !== participant.characterId
            ) {
              throw new EncounterCureHttpError(
                409,
                "Uma das fichas vinculadas à Cura em Área é inválida",
              );
            }
            return [participantId, character] as const;
          }),
        );
        const storedActorCharacter = characters.get(actorId);
        const actorCharacter =
          storedActorCharacter &&
          projectDynamicPowers(current.state, actorId, storedActorCharacter);
        if (!actorCharacter) {
          throw new EncounterCureHttpError(
            409,
            "A ficha do participante ativo não foi resolvida",
          );
        }
        const targetCharacters: Record<string, CharacterDocument> = {};
        for (const [targetId] of targetParticipants) {
          const targetCharacter = characters.get(targetId);
          if (!targetCharacter) {
            throw new EncounterCureHttpError(
              409,
              "A ficha de um alvo de Cura em Área não foi resolvida",
            );
          }
          targetCharacters[targetId] = targetCharacter;
        }

        let result;
        try {
          result = executeCharacterCureDiseasePoisonArea(
            current.state,
            current.session,
            {
              actorId,
              targetIds: input.targetIds,
              powerId: input.powerId,
              effectId: input.effectId,
              actorCharacter,
              targetCharacters,
            },
          );
        } catch (cause) {
          throw new EncounterCureHttpError(
            400,
            cause instanceof Error ? cause.message : "Ação de Cura inválida",
          );
        }

        const updated: EncounterDocument = {
          ...current,
          state: result.encounter,
          session: result.session,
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
          presentation: projectOwnCureDice(ownDice, input.mode, actorId) };
      }

      if (input.mode === "stabilize-area") {
        const targetParticipants = input.targetIds.map((targetId) => {
          const participant = current.state.participants[targetId];
          const sessionParticipant = current.session.participants[targetId];
          if (
            !hasEncounterParticipant(current.state, targetId) ||
            !participant?.characterId
          ) {
            throw new EncounterCureHttpError(
              400,
              "Alvo de Estabilizar em Área inválido",
            );
          }
          if (!sessionParticipant) {
            throw new EncounterCureHttpError(
              409,
              "Um dos alvos não possui estado de sessão",
            );
          }
          if (sessionParticipant.kind !== "character") {
            throw new EncounterCureHttpError(
              400,
              "Estabilizar em Área exige alvos personagens",
            );
          }
          if (
            !sessionParticipant.conditions.some(
              (condition) => condition.conditionId === "moribundo",
            )
          ) {
            throw new EncounterCureHttpError(
              400,
              "Estabilizar em Área exige alvos Moribundos",
            );
          }
          return [targetId, participant] as const;
        });
        const participantIds = [...new Set([actorId, ...input.targetIds])];
        const references = new Map(
          participantIds.map((participantId) => {
            const participant = current.state.participants[participantId];
            if (!participant?.characterId) {
              throw new EncounterCureHttpError(
                400,
                "Uma ficha de Estabilizar em Área é inválida",
              );
            }
            const ownerId = getEncounterParticipantUserId(participant);
            return [
              participantId,
              db
                .collection("users")
                .doc(ownerId)
                .collection("characters")
                .doc(participant.characterId),
            ] as const;
          }),
        );
        const snapshots = await Promise.all(
          [...references.entries()].map(async ([participantId, reference]) => ({
            participantId,
            snapshot: await transaction.get(reference),
          })),
        );
        if (snapshots.some(({ snapshot }) => !snapshot.exists)) {
          throw new EncounterCureHttpError(
            404,
            "Uma das fichas vinculadas a Estabilizar em Área não foi encontrada",
          );
        }
        const characters = new Map(
          snapshots.map(({ participantId, snapshot }) => {
            const character = mapCharacterSnapshot(
              snapshot.id,
              snapshot.data()!,
            );
            const participant = current.state.participants[participantId];
            if (
              !participant?.characterId ||
              character.userId !== getEncounterParticipantUserId(participant) ||
              character.id !== participant.characterId
            ) {
              throw new EncounterCureHttpError(
                409,
                "Uma das fichas vinculadas a Estabilizar em Área é inválida",
              );
            }
            return [participantId, character] as const;
          }),
        );
        const storedActorCharacter = characters.get(actorId);
        const actorCharacter =
          storedActorCharacter &&
          projectDynamicPowers(current.state, actorId, storedActorCharacter);
        if (!actorCharacter) {
          throw new EncounterCureHttpError(
            409,
            "A ficha do participante ativo não foi resolvida",
          );
        }
        const targetCharacters: Record<string, CharacterDocument> = {};
        for (const [targetId] of targetParticipants) {
          const targetCharacter = characters.get(targetId);
          if (!targetCharacter) {
            throw new EncounterCureHttpError(
              409,
              "A ficha de um alvo de Estabilizar em Área não foi resolvida",
            );
          }
          targetCharacters[targetId] = targetCharacter;
        }

        let result;
        try {
          result = executeCharacterCureStabilizeArea(
            current.state,
            current.session,
            {
              actorId,
              targetIds: input.targetIds,
              powerId: input.powerId,
              effectId: input.effectId,
              actorCharacter,
              targetCharacters,
            },
          );
        } catch (cause) {
          throw new EncounterCureHttpError(
            400,
            cause instanceof Error ? cause.message : "Ação de Cura inválida",
          );
        }

        const updated: EncounterDocument = {
          ...current,
          state: result.encounter,
          session: result.session,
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
          presentation: projectOwnCureDice(ownDice, input.mode, actorId) };
      }

      const target = current.state.participants[input.targetId];
      if (
        !hasEncounterParticipant(current.state, input.targetId) ||
        !target?.characterId
      ) {
        throw new EncounterCureHttpError(400, "Alvo de Cura inválido");
      }
      if (!current.session.participants[input.targetId]) {
        throw new EncounterCureHttpError(
          409,
          "O alvo não possui estado de sessão",
        );
      }

      const actorCharacterReference = db
        .collection("users")
        .doc(scope?.ownerId ?? user.uid)
        .collection("characters")
        .doc(actor.characterId!);
      const targetCharacterReference = db
        .collection("users")
        .doc(getEncounterParticipantUserId(target))
        .collection("characters")
        .doc(target.characterId);
      const references = new Map([
        [actorId, actorCharacterReference],
        [input.targetId, targetCharacterReference],
      ]);
      const snapshots = await Promise.all(
        [...references.entries()].map(async ([participantId, reference]) => ({
          participantId,
          snapshot: await transaction.get(reference),
        })),
      );
      if (snapshots.some(({ snapshot }) => !snapshot.exists)) {
        throw new EncounterCureHttpError(
          404,
          "Uma das fichas vinculadas a Cura não foi encontrada",
        );
      }

      const characters = new Map(
        snapshots.map(({ participantId, snapshot }) => {
          const character = mapCharacterSnapshot(snapshot.id, snapshot.data()!);
          const participant = current.state.participants[participantId];
          const expectedCharacterId = participant?.characterId;
          const ownerId = participant
            ? getEncounterParticipantUserId(participant)
            : "";
          if (
            !participant ||
            !expectedCharacterId ||
            character.userId !== ownerId ||
            character.id !== expectedCharacterId
          ) {
            throw new EncounterCureHttpError(
              409,
              "Uma das fichas vinculadas a Cura é inválida",
            );
          }
          return [participantId, character] as const;
        }),
      );
      const storedActorCharacter = characters.get(actorId);
      const actorCharacter =
        storedActorCharacter &&
        projectDynamicPowers(current.state, actorId, storedActorCharacter);
      if (!actorCharacter) {
        throw new EncounterCureHttpError(
          409,
          "A ficha do participante ativo não foi resolvida",
        );
      }
      const targetCharacter = characters.get(input.targetId);
      if (!targetCharacter) {
        throw new EncounterCureHttpError(
          409,
          "A ficha do alvo de Cura não foi resolvida",
        );
      }

      let result;
      try {
        result =
          input.mode === "resurrection"
            ? executeCharacterCureResurrection(
                current.state,
                current.session,
                {
                  actorId,
                  targetId: input.targetId,
                  powerId: input.powerId,
                  effectId: input.effectId,
                  minutesSinceDeath: input.minutesSinceDeath,
                  actorCharacter,
                  targetCharacter,
                },
                observedCureRoll(),
              )
            : input.mode === "disease-poison"
              ? executeCharacterCureDiseasePoison(
                  current.state,
                  current.session,
                  {
                    actorId,
                    targetId: input.targetId,
                    powerId: input.powerId,
                    effectId: input.effectId,
                    actorCharacter,
                    targetCharacter,
                  },
                )
              : input.mode === "energizing"
                ? executeCharacterCureEnergizing(
                    current.state,
                    current.session,
                    {
                      actorId,
                      targetId: input.targetId,
                      powerId: input.powerId,
                      effectId: input.effectId,
                      actorCharacter,
                      targetCharacter,
                    },
                    observedCureRoll(),
                  )
                : input.mode === "empathetic"
                  ? executeCharacterCureEmpathetic(
                      current.state,
                      current.session,
                      {
                        actorId,
                        targetId: input.targetId,
                        powerId: input.powerId,
                        effectId: input.effectId,
                        actorCharacter,
                        targetCharacter,
                      },
                      observedCureRoll(),
                    )
                  : input.mode === "at-distance"
                    ? executeCharacterCureAtDistance(
                        current.state,
                        current.session,
                        {
                          actorId,
                          targetId: input.targetId,
                          powerId: input.powerId,
                          effectId: input.effectId,
                          actorCharacter,
                          targetCharacter,
                        },
                        observedCureRoll(),
                      )
                    : input.mode === "at-perception"
                      ? executeCharacterCureAtPerception(
                          current.state,
                          current.session,
                          {
                            actorId,
                            targetId: input.targetId,
                            powerId: input.powerId,
                            effectId: input.effectId,
                            actorCharacter,
                            targetCharacter,
                          },
                          observedCureRoll(),
                        )
                      : input.mode === "stabilize"
                        ? executeCharacterCureStabilize(
                            current.state,
                            current.session,
                            {
                              actorId,
                              targetId: input.targetId,
                              powerId: input.powerId,
                              effectId: input.effectId,
                              actorCharacter,
                            },
                          )
                        : input.mode === "restorative"
                          ? executeCharacterCureRestorative(
                              current.state,
                              current.session,
                              {
                                actorId,
                                targetId: input.targetId,
                                powerId: input.powerId,
                                effectId: input.effectId,
                                traitId: input.traitId ?? "",
                                actorCharacter,
                              },
                            )
                          : input.mode === "restorative-persistent"
                            ? executeCharacterCureRestorativePersistent(
                                current.state,
                                current.session,
                                {
                                  actorId,
                                  targetId: input.targetId,
                                  powerId: input.powerId,
                                  effectId: input.effectId,
                                  traitId: input.traitId ?? "",
                                  actorCharacter,
                                },
                              )
                            : executeCharacterCure(
                                current.state,
                                current.session,
                                {
                                  actorId,
                                  targetId: input.targetId,
                                  powerId: input.powerId,
                                  effectId: input.effectId,
                                  actorCharacter,
                                },
                                observedCureRoll(),
                              );
      } catch (cause) {
        throw new EncounterCureHttpError(
          400,
          cause instanceof Error ? cause.message : "Ação de Cura inválida",
        );
      }

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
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
          presentation: projectOwnCureDice(ownDice, input.mode, actorId) };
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
    if (cause instanceof EncounterCureHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Cure execution failed", cause);
    return NextResponse.json(
      { message: "Não foi possível executar Cura" },
      { status: 500 },
    );
  }
}

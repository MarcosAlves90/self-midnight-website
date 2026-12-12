import { projectOwnAttackDice, scheduleOwnDice } from "../../actor-attack-dice";
import { prepareCombatAudit } from "../../combat-audit";
import type { Transaction } from "firebase-admin/firestore";
import { authorizeGmActiveTurnSheet, readGmTurnVersion } from "@/lib/tabletop-gm-active-sheet";
import { assertTableAccess } from "../../private-table-access";
import { settleHostedEnhancedTraitSession } from "../../hosted-enhanced-traits";
import { withDirectPowerTargets } from "@/modules/encounter-session-state/application/spatial-target-eligibility";
import { reconcileSustainedEncounterEffects } from "@/modules/encounter-session-state/application/reconcile-sustained-personal-effects";
import { getAttackTradeoffCaps, readAttackTradeoffSubmission } from "@/modules/advantages/domain/attack-tradeoff";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { projectEncounterPowerOptions } from "@/modules/encounter-session-state/application/project-encounter-power-options";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { projectDynamicPowers } from "@/modules/power-uses/domain/dynamic-alternate-effects";
import { prepareEncounterArchiveCapture } from "@/lib/encounter-archive/storage";
import { hasPowerAttackAdvantage } from "@/modules/advantages";
import { NextResponse } from "next/server";
import { canUseOwnLinkedAction } from "@/lib/own-linked-action-access";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import {
  getActiveEncounterParticipantIdForUser,
  getEncounterParticipantUserId,
  isValidEncounterPosition,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  executeCharacterAfflictionAttack,
  executeCharacterAfflictionArea,
  executeCharacterAfflictionMultiattack,
  executeCharacterAfflictionSecondary,
  executeCharacterAfflictionSplit,
  listCharacterAfflictionAttackOptions,
  listMountedAfflictionAttackOptions,
  listCharacterAfflictionAreaOptions,
  listCharacterAfflictionMultiattackOptions,
  listCharacterAfflictionSecondaryOptions,
  listCharacterAfflictionSplitOptions,
} from "@/modules/encounter-session-state";
import type { SessionState } from "@/modules/session-state";
import type {
  EncounterAfflictionAttackOptions,
  EncounterDocument,
  ExecuteEncounterAfflictionAreaInput,
  ExecuteEncounterAfflictionInput,
  ExecuteEncounterAfflictionMultiattackInput,
  ExecuteEncounterAfflictionSecondaryInput,
  ExecuteEncounterAfflictionSplitInput,
} from "@/services/repository/encounter-repo";

export const runtime = "nodejs";

class EncounterAfflictionHttpError extends Error {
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

function parseAreaPosition(value: unknown, message: string) {
  if (!isValidEncounterPosition(value)) {
    throw new Error(message);
  }
  return value;
}

function parseAfflictionInput(value: unknown): ExecuteEncounterAfflictionInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Entrada da Aflição inválida");
  }
  const input = value as Record<string, unknown>;
  if (input.mode === "area-perception") {
    const allowedFields = new Set([
      "mode",
      "powerId",
      "effectId",
      "geometry",
      "perception",
      "expectedVersion",
    ]);
    if (Object.keys(input).some((field) => !allowedFields.has(field))) {
      throw new Error(
        "A Aflição em Área por Percepção contém campos não permitidos",
      );
    }
    if (Object.keys(input).filter((key) => key !== "expectedVersion").length !== allowedFields.size - 1) {
      throw new Error(
        "A Aflição em Área por Percepção exige modo, poder, efeito, geometria e percepção",
      );
    }
    if (
      !input.geometry ||
      typeof input.geometry !== "object" ||
      Array.isArray(input.geometry)
    ) {
      throw new Error(
        "A geometria da Aflição em Área por Percepção é inválida",
      );
    }
    const geometry = input.geometry as Record<string, unknown>;
    if (Object.keys(geometry).length !== 2 || geometry.shape !== "burst") {
      throw new Error("A Aflição em Área por Percepção exige uma explosão");
    }
    const origin = parseAreaPosition(
      geometry.origin,
      "A origem da Aflição em Área por Percepção é inválida",
    );
    if (
      !input.perception ||
      typeof input.perception !== "object" ||
      Array.isArray(input.perception)
    ) {
      throw new Error("A evidência de percepção da Aflição em Área é inválida");
    }
    const perception = input.perception as Record<string, unknown>;
    if (
      Object.keys(perception).length !== 3 ||
      typeof perception.sense !== "string" ||
      perception.sense.trim() === "" ||
      perception.originPerceived !== true ||
      !Array.isArray(perception.targetEvidence)
    ) {
      throw new Error("A evidência de percepção da Aflição em Área é inválida");
    }
    const targetEvidence = perception.targetEvidence.map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        throw new Error(
          "A evidência de percepção da Aflição em Área é inválida",
        );
      }
      const evidence = item as Record<string, unknown>;
      if (
        Object.keys(evidence).length !== 3 ||
        typeof evidence.sense !== "string" ||
        evidence.sense.trim() === "" ||
        evidence.targetPointPerceived !== true
      ) {
        throw new Error(
          "A evidência de percepção da Aflição em Área é inválida",
        );
      }
      return {
        targetId: requiredText(
          evidence.targetId,
          "O alvo da evidência de percepção da Aflição em Área é obrigatório",
        ),
        sense: evidence.sense.trim(),
        targetPointPerceived: true as const,
      };
    });
    const version = input.expectedVersion;
    if (version !== undefined && (typeof version !== "number" || !Number.isSafeInteger(version) || version < 1)) {
      throw new Error("Versão da mesa inválida.");
    }
    const areaInput: ExecuteEncounterAfflictionAreaInput = {
      ...(version === undefined ? {} : { expectedVersion: version }),
      mode: "area-perception",
      powerId: requiredText(
        input.powerId,
        "O poder da Aflição em Área por Percepção é obrigatório",
      ),
      effectId: requiredText(
        input.effectId,
        "O efeito da Aflição em Área por Percepção é obrigatório",
      ),
      geometry: { shape: "burst", origin },
      perception: {
        sense: perception.sense.trim(),
        originPerceived: true,
        targetEvidence,
      },
    };
    return areaInput;
  }
  if (input.mode === "split") {
    const allowedFields = new Set([
      "mode",
      "powerId",
      "effectId",
      "targetIds",
      "targetRanks",
      "powerAttackPenalty",
    ]);
    if (Object.keys(input).some((field) => !allowedFields.has(field))) {
      throw new Error("A Aflição Dividida contém campos não permitidos");
    }
    const hasPowerAttackPenalty = Object.prototype.hasOwnProperty.call(
      input,
      "powerAttackPenalty",
    );
    if (
      Object.keys(input).length !==
      allowedFields.size - 1 + Number(hasPowerAttackPenalty)
    ) {
      throw new Error(
        "A Aflição Dividida exige modo, poder, efeito, alvos e graduações",
      );
    }
    if (!Array.isArray(input.targetIds) || input.targetIds.length < 2) {
      throw new Error("A Aflição Dividida exige pelo menos dois alvos");
    }
    const targetIds = input.targetIds.map((targetId) =>
      requiredText(targetId, "Os alvos da Aflição Dividida são obrigatórios"),
    );
    if (new Set(targetIds).size !== targetIds.length) {
      throw new Error("A Aflição Dividida não aceita alvos duplicados");
    }
    if (
      !Array.isArray(input.targetRanks) ||
      input.targetRanks.length !== targetIds.length ||
      input.targetRanks.some(
        (rank) =>
          typeof rank !== "number" || !Number.isInteger(rank) || rank < 1,
      )
    ) {
      throw new Error(
        "A Aflição Dividida exige uma graduação positiva para cada alvo",
      );
    }
    if (
      hasPowerAttackPenalty &&
      (typeof input.powerAttackPenalty !== "number" ||
        !Number.isInteger(input.powerAttackPenalty) ||
        input.powerAttackPenalty < 0 ||
        input.powerAttackPenalty > 5)
    ) {
      throw new Error("O valor de Ataque Poderoso é inválido");
    }
    const splitInput: ExecuteEncounterAfflictionSplitInput = {
      mode: "split",
      powerId: requiredText(
        input.powerId,
        "O poder da Aflição Dividida é obrigatório",
      ),
      effectId: requiredText(
        input.effectId,
        "O efeito da Aflição Dividida é obrigatório",
      ),
      targetIds,
      targetRanks: input.targetRanks,
      ...(hasPowerAttackPenalty
        ? { powerAttackPenalty: input.powerAttackPenalty as number }
        : {}),
    };
    return splitInput;
  }
  if (input.mode === "secondary") {
    const allowedFields = new Set(["mode", "powerId", "effectId", "targetId"]);
    if (Object.keys(input).some((field) => !allowedFields.has(field))) {
      throw new Error(
        "A Aflição com Efeito Secundário contém campos não permitidos",
      );
    }
    if (Object.keys(input).length !== allowedFields.size) {
      throw new Error(
        "A Aflição com Efeito Secundário exige modo, poder, efeito e alvo",
      );
    }
    const secondaryInput: ExecuteEncounterAfflictionSecondaryInput = {
      mode: "secondary",
      powerId: requiredText(
        input.powerId,
        "O poder da Aflição com Efeito Secundário é obrigatório",
      ),
      effectId: requiredText(
        input.effectId,
        "O efeito da Aflição com Efeito Secundário é obrigatório",
      ),
      targetId: requiredText(
        input.targetId,
        "O alvo da Aflição com Efeito Secundário é obrigatório",
      ),
    };
    return secondaryInput;
  }
  if (input.mode === "multiattack") {
    const allowedFields = new Set([
      "mode",
      "powerId",
      "effectId",
      "targetIds",
      "powerAttackPenalty",
    ]);
    if (Object.keys(input).some((field) => !allowedFields.has(field))) {
      throw new Error("A Aflição Multiataque contém campos não permitidos");
    }
    const hasPowerAttackPenalty = Object.prototype.hasOwnProperty.call(
      input,
      "powerAttackPenalty",
    );
    if (
      Object.keys(input).length !==
      allowedFields.size - 1 + Number(hasPowerAttackPenalty)
    ) {
      throw new Error(
        "A Aflição Multiataque exige modo, poder, efeito e alvos",
      );
    }
    if (!Array.isArray(input.targetIds) || input.targetIds.length < 2) {
      throw new Error("A Aflição Multiataque exige pelo menos dois alvos");
    }
    const targetIds = input.targetIds.map((targetId) =>
      requiredText(
        targetId,
        "Os alvos da Aflição Multiataque são obrigatórios",
      ),
    );
    if (new Set(targetIds).size !== targetIds.length) {
      throw new Error("A Aflição Multiataque não aceita alvos duplicados");
    }
    if (
      hasPowerAttackPenalty &&
      (typeof input.powerAttackPenalty !== "number" ||
        !Number.isInteger(input.powerAttackPenalty) ||
        input.powerAttackPenalty < 0 ||
        input.powerAttackPenalty > 5)
    ) {
      throw new Error("O valor de Ataque Poderoso é inválido");
    }
    const multiattackInput: ExecuteEncounterAfflictionMultiattackInput = {
      mode: "multiattack",
      powerId: requiredText(
        input.powerId,
        "O poder da Aflição Multiataque é obrigatório",
      ),
      effectId: requiredText(
        input.effectId,
        "O efeito da Aflição Multiataque é obrigatório",
      ),
      targetIds,
      ...(hasPowerAttackPenalty
        ? { powerAttackPenalty: input.powerAttackPenalty as number }
        : {}),
    };
    return multiattackInput;
  }
  const allowedFields = new Set([
    "powerId",
    "effectId",
    "targetId",
    "powerAttackPenalty",
    "attackTradeoff",
    "attackTradeoffVersion",
    "minionRoutineVersion",
    "expectedVersion",
    "mountedVehicleAssetId",
  ]);
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    throw new Error("A Aflição contém campos não permitidos");
  }
  if (
    !Object.prototype.hasOwnProperty.call(input, "powerId") ||
    !Object.prototype.hasOwnProperty.call(input, "effectId") ||
    !Object.prototype.hasOwnProperty.call(input, "targetId")
  ) {
    throw new Error("A Aflição exige poder, efeito e alvo");
  }
  if (
    Object.prototype.hasOwnProperty.call(input, "powerAttackPenalty") &&
    (typeof input.powerAttackPenalty !== "number" ||
      !Number.isInteger(input.powerAttackPenalty) ||
      input.powerAttackPenalty < 0 ||
      input.powerAttackPenalty > 5)
  ) {
    throw new Error("O valor de Ataque Poderoso é inválido");
  }
  if (input.attackTradeoff !== undefined && input.mountedVehicleAssetId !== undefined) throw new Error("Manobra não disponível no ataque montado.");
  const version = input.expectedVersion;
  if (version !== undefined && (typeof version !== "number" || !Number.isSafeInteger(version) || version < 1)) {
    throw new Error("Versão da mesa inválida.");
  }
  const routineVersion = input.minionRoutineVersion;
  if (routineVersion !== undefined && (typeof routineVersion !== "number" ||
      !Number.isSafeInteger(routineVersion) || routineVersion < 1 ||
      input.attackTradeoff !== undefined || Number(input.powerAttackPenalty ?? 0) > 0 || input.mountedVehicleAssetId !== undefined))
    throw new Error("A solicitação de ataque de rotina é inválida.");
  return {
    ...readAttackTradeoffSubmission(input),
    ...(version === undefined ? {} : { expectedVersion: version }),
    ...(routineVersion === undefined ? {} : { minionRoutineVersion: routineVersion }),
    powerId: requiredText(input.powerId, "O poder da Aflição é obrigatório"),
    effectId: requiredText(input.effectId, "O efeito da Aflição é obrigatório"),
    targetId: requiredText(input.targetId, "O alvo da Aflição é obrigatório"),
    ...(Object.prototype.hasOwnProperty.call(input, "mountedVehicleAssetId")
      ? {
          mountedVehicleAssetId: requiredText(
            input.mountedVehicleAssetId,
            "O veículo da Aflição montada é obrigatório",
          ),
        }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(input, "powerAttackPenalty")
      ? { powerAttackPenalty: input.powerAttackPenalty as number }
      : {}),
  };
}

function assertSession(current: EncounterDocument): asserts current is EncounterDocument & { session: SessionState } {
  if (!current.session) throw new EncounterAfflictionHttpError(409, "Este encontro legado não possui estado de combate persistido");
}

function assertActionContext(
  current: EncounterDocument,
  userId: string,
  isAdministrator: boolean,
): asserts current is EncounterDocument & { session: SessionState } {
  if (current.status !== "active") {
    throw new EncounterAfflictionHttpError(409, "O encontro não está ativo");
  }
  if (!current.session) {
    throw new EncounterAfflictionHttpError(
      409,
      "Este encontro legado não possui estado de combate persistido",
    );
  }
  const actorId = getActiveEncounterParticipantIdForUser(current.state, userId);
  if (!actorId) {
    throw new EncounterAfflictionHttpError(
      403,
      "Somente o participante do turno atual pode executar a Aflição",
    );
  }
  if (!canUseOwnLinkedAction(current, userId, isAdministrator)) {
    throw new EncounterAfflictionHttpError(
      403,
      "Participante fora do encontro",
    );
  }
  const actor = current.state.participants[actorId];
  if (!actor?.characterId) {
    throw new EncounterAfflictionHttpError(
      409,
      "O participante ativo não possui uma ficha vinculada",
    );
  }
  if (!current.session.participants[actorId]) {
    throw new EncounterAfflictionHttpError(
      409,
      "O participante ativo não possui estado de sessão",
    );
  }
}

function getTargetOptions(
  current: EncounterDocument & { session: SessionState },
  actorId: string,
): EncounterAfflictionAttackOptions["targets"] {
  return current.state.initiativeOrder.flatMap((participantId) => {
    if (participantId === actorId) return [];
    const participant = current.state.participants[participantId];
    if (!participant?.characterId) return [];
    if (!current.session.participants[participantId]) return [];
    return [{ participantId, label: participant.label }];
  });
}

function getAreaTargetOptions(
  current: EncounterDocument & { session: SessionState },
): EncounterAfflictionAttackOptions["areaTargets"] {
  return current.state.initiativeOrder.flatMap((participantId) => {
    const participant = current.state.participants[participantId];
    if (!participant?.characterId) return [];
    const sessionParticipant = current.session.participants[participantId];
    if (!sessionParticipant || sessionParticipant.kind === "object") return [];
    return [{ participantId, label: participant.label }];
  });
}

function randomD20(): number {
  return Math.floor(Math.random() * 20) + 1;
}

function fixedRoller(values: readonly number[]) {
  let index = 0;
  return () => {
    const value = values[index];
    index += 1;
    if (value === undefined) {
      throw new Error(
        "A resolução consumiu mais rolagens do que o fluxo suporta",
      );
    }
    return value;
  };
}

function createStableD20RollerFactory() {
  const rolls: number[] = [];
  return () => {
    let index = 0;
    return () => {
      const cached = rolls[index];
      const result = cached ?? randomD20();
      rolls[index] = result;
      index += 1;
      return result;
    };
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
    const failure = (status: number, message: string) => new EncounterAfflictionHttpError(status, message);
    const gmTurnVersion = readGmTurnVersion(request, failure);
    const ref = db.collection("encounters").doc(encounterId);
    const readSource = async (transaction?: Transaction) => {
      const snapshot = transaction ? await transaction.get(ref) : await ref.get();
      if (!snapshot.exists) throw failure(404, "Encontro não encontrado");
      await assertTableAccess(db, transaction, snapshot.data(), user, () => failure(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
      if (gmTurnVersion !== undefined && transaction) {
        const scope = await authorizeGmActiveTurnSheet(db, transaction, current, user, gmTurnVersion, failure);
        return { current: { ...current, session: scope.session }, actorId: scope.participantId,
          sheet: mapFirestoreToCharacter(scope.sheet.id, scope.sheet.data() ?? {}) };
      }
      assertActionContext(current, user.uid, user.isAdministrator);
      const actorId = getActiveEncounterParticipantIdForUser(current.state, user.uid)!;
      const characterId = current.state.participants[actorId].characterId!;
      const character = await db.collection("users").doc(user.uid).collection("characters").doc(characterId).get();
      if (!character.exists) throw failure(404, "Ficha do participante não encontrada");
      const sheet = mapFirestoreToCharacter(character.id, character.data()!);
      if (sheet.id !== characterId || sheet.userId !== user.uid) throw failure(409, "A ficha vinculada ao encontro é inválida");
      return { current, actorId, sheet };
    };
    const { current, actorId, sheet } = gmTurnVersion === undefined ? await readSource()
      : await db.runTransaction(readSource, { readOnly: true });
    const character = projectEncounterPowerOptions(current.state, current.session, actorId, sheet);

    const activePowerAttackPenalty =
      current.state.participants[actorId]?.powerAttackManeuver?.penalty;
    const targets = getTargetOptions(current, actorId);
    const options: EncounterAfflictionAttackOptions = {
      actorId,
      attackTradeoffCaps: getAttackTradeoffCaps(character.advantages),
      maxPowerAttackPenalty: hasPowerAttackAdvantage(character.advantages)
        ? 5
        : 2,
      ...(activePowerAttackPenalty === undefined
        ? {}
        : { activePowerAttackPenalty }),
      attacks: withDirectPowerTargets(
        [
          ...listCharacterAfflictionAttackOptions(character),
          ...listMountedAfflictionAttackOptions(
            current.state,
            current.session,
            actorId,
            character,
          ),
        ], targets, current.state, current.session, actorId, character,
      ),
      secondaries: listCharacterAfflictionSecondaryOptions(character),
      multiattacks: listCharacterAfflictionMultiattackOptions(character),
      splits: listCharacterAfflictionSplitOptions(character),
      targets,
      areaPerceptions: listCharacterAfflictionAreaOptions(character),
      areaTargets: getAreaTargetOptions(current),
    };
    return NextResponse.json({ options }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) {
    if (cause instanceof EncounterAfflictionHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Affliction options failed", cause);
    return NextResponse.json(
      { message: "Não foi possível consultar as Aflições" },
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

  let input: ExecuteEncounterAfflictionInput;
  try {
    input = parseAfflictionInput(await request.json());
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const failure = (status: number, message: string) => new EncounterAfflictionHttpError(status, message);
    const gmTurnVersion = readGmTurnVersion(request, failure);
    const encounterReference = db.collection("encounters").doc(encounterId);

    // Area and ordinary attacks draw lazily; Firestore retries reuse dice.
    const stableAreaAfflictionRoller = createStableD20RollerFactory();
    const stableDirectAfflictionRoller = createStableD20RollerFactory();
    const stableMultiSplitAfflictionRoller = createStableD20RollerFactory();
    const checkRolls = input.mode === "secondary" ? Array.from({ length: 2 }, randomD20) : [];

    const execution = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const encounterSnapshot = await transaction.get(encounterReference);
      if (!encounterSnapshot.exists) {
        throw new EncounterAfflictionHttpError(404, "Encontro não encontrado");
      }
      await assertTableAccess(db, transaction, encounterSnapshot.data(), user, () => new EncounterAfflictionHttpError(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(
        encounterSnapshot.id,
        encounterSnapshot.data() ?? {},
      );
      const audit = await prepareCombatAudit(transaction, encounterReference, current, encounterSnapshot.data() ?? {},
        user, "affliction", request, input, (status, message) => new EncounterAfflictionHttpError(status, message));
      await assertAccountsNotUnderErasure(db, [...current.participantUserIds, user.uid], transaction);
      const captureArchive = await prepareEncounterArchiveCapture(
        db,
        transaction,
        current,
        user.uid,
        "affliction",
      );
      const scope = gmTurnVersion === undefined ? undefined
        : await authorizeGmActiveTurnSheet(db, transaction, current, user, gmTurnVersion, failure);
      if (!scope) assertActionContext(current, user.uid, user.isAdministrator);
      assertSession(current);
      const ownerId = scope?.ownerId ?? user.uid;
      if ("expectedVersion" in input && input.expectedVersion !== undefined && input.expectedVersion !== current.version) {
        throw new EncounterAfflictionHttpError(409, "A mesa mudou. Abra o menu do alvo de novo.");
      }
      assertEncounterMutationAllowed(current.state);
      const actorId = scope?.participantId ?? getActiveEncounterParticipantIdForUser(
        current.state,
        user.uid,
      );
      if (!actorId) {
        throw new EncounterAfflictionHttpError(
          403,
          "Participante fora do encontro",
        );
      }
      if ("attackTradeoffVersion" in input && input.attackTradeoffVersion !== undefined && input.attackTradeoffVersion !== current.version)
      throw new EncounterAfflictionHttpError(409, "O encontro mudou. Confirme a manobra novamente.");
      if ("minionRoutineVersion" in input && input.minionRoutineVersion !== undefined && input.minionRoutineVersion !== current.version)
      throw new EncounterAfflictionHttpError(409, "O encontro mudou. Confirme o ataque de rotina novamente.");
      if (current.session) current.session = await settleHostedEnhancedTraitSession(db, transaction, current, current.session);
      const actor = current.state.participants[actorId];

      if (input.mode === "area-perception") {
        const areaTargetIds = getAreaTargetOptions(current).map(
          (target) => target.participantId,
        );
        const areaTargetParticipants = areaTargetIds.map((targetId) => {
          const target = current.state.participants[targetId];
          if (!target?.characterId || !current.session.participants[targetId]) {
            throw new EncounterAfflictionHttpError(
              409,
              "Um participante da Aflição em Área não possui ficha ou sessão válida",
            );
          }
          return target;
        });
        const actorCharacterReference = db
          .collection("users")
          .doc(ownerId)
          .collection("characters")
          .doc(actor.characterId!);
        const nonActorTargets = areaTargetParticipants.filter(
          (_target, index) => areaTargetIds[index] !== actorId,
        );
        const [actorCharacterSnapshot, ...targetCharacterSnapshots] =
          await Promise.all([
            transaction.get(actorCharacterReference),
            ...nonActorTargets.map((target) =>
              transaction.get(
                db
                  .collection("users")
                  .doc(getEncounterParticipantUserId(target))
                  .collection("characters")
                  .doc(target.characterId!),
              ),
            ),
          ]);
        if (
          !actorCharacterSnapshot.exists ||
          targetCharacterSnapshots.some((snapshot) => !snapshot.exists)
        ) {
          throw new EncounterAfflictionHttpError(
            404,
            "Uma das fichas vinculadas à Aflição em Área não foi encontrada",
          );
        }
        const actorCharacter = projectDynamicPowers(
          current.state,
          actorId,
          mapFirestoreToCharacter(
            actorCharacterSnapshot.id,
            actorCharacterSnapshot.data()!,
          ),
        );
        const targetCharacters = Object.fromEntries(
          nonActorTargets.map((target, index) => [
            target.id,
            mapFirestoreToCharacter(
              targetCharacterSnapshots[index]!.id,
              targetCharacterSnapshots[index]!.data()!,
            ),
          ]),
        );
        if (
          actorCharacter.id !== actor.characterId ||
          actorCharacter.userId !== ownerId
        ) {
          throw new EncounterAfflictionHttpError(
            409,
            "A ficha do participante ativo vinculada à Aflição em Área é inválida",
          );
        }
        for (const target of nonActorTargets) {
          const targetCharacter = targetCharacters[target.id];
          if (
            targetCharacter === undefined ||
            targetCharacter.id !== target.characterId
          ) {
            throw new EncounterAfflictionHttpError(
              409,
              "Uma das fichas vinculadas à Aflição em Área é inválida",
            );
          }
          if (
            targetCharacter.userId !== getEncounterParticipantUserId(target)
          ) {
            throw new EncounterAfflictionHttpError(
              409,
              "Uma das fichas vinculadas à Aflição em Área é inválida",
            );
          }
        }

        let result: ReturnType<typeof executeCharacterAfflictionArea>;
        try {
          result = executeCharacterAfflictionArea(
            current.state,
            current.session,
            {
              actorId,
              maintenanceOccurrenceId: `area:version:${current.version + 1}`,
              powerId: input.powerId,
              effectId: input.effectId,
              origin: input.geometry.origin,
              perception: input.perception,
              actorCharacter,
              targetCharacters,
            },
            audit.roll(stableAreaAfflictionRoller()),
          );
        } catch (cause) {
          throw new EncounterAfflictionHttpError(
            400,
            cause instanceof Error ? cause.message : "Aflição em Área inválida",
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
        return { encounter: updated, summary: result.summary };
      }

      const targetIds =
        input.mode === "multiattack" || input.mode === "split"
          ? input.targetIds
          : [input.targetId];
      if (
        targetIds.length <
          (input.mode === "multiattack" || input.mode === "split" ? 2 : 1) ||
        new Set(targetIds).size !== targetIds.length
      ) {
        throw new EncounterAfflictionHttpError(
          400,
          "Alvos da Aflição inválidos",
        );
      }
      const targetParticipants = targetIds.map((targetId) => {
        const target = current.state.participants[targetId];
        if (targetId === actorId || !target?.characterId) {
          throw new EncounterAfflictionHttpError(
            400,
            "Alvo da Aflição inválido",
          );
        }
        if (!current.session.participants[targetId]) {
          throw new EncounterAfflictionHttpError(
            409,
            "Um alvo não possui estado de sessão",
          );
        }
        return target;
      });

      const actorCharacterReference = db
        .collection("users")
        .doc(ownerId)
        .collection("characters")
        .doc(actor.characterId!);
      const [actorCharacterSnapshot, ...targetCharacterSnapshots] =
        await Promise.all([
          transaction.get(actorCharacterReference),
          ...targetParticipants.map((target, index) =>
            transaction.get(
              db
                .collection("users")
                .doc(getEncounterParticipantUserId(target))
                .collection("characters")
                .doc(target.characterId!),
            ),
          ),
        ]);
      if (
        !actorCharacterSnapshot.exists ||
        targetCharacterSnapshots.some((snapshot) => !snapshot.exists)
      ) {
        throw new EncounterAfflictionHttpError(
          404,
          "Uma das fichas vinculadas à Aflição não foi encontrada",
        );
      }

      const actorCharacter = projectDynamicPowers(
        current.state,
        actorId,
        mapFirestoreToCharacter(
          actorCharacterSnapshot.id,
          actorCharacterSnapshot.data()!,
        ),
      );
      const targetCharacters = targetCharacterSnapshots.map((snapshot, index) =>
        mapFirestoreToCharacter(snapshot.id, snapshot.data()!),
      );
      if (
        actorCharacter.id !== actor.characterId ||
        actorCharacter.userId !== ownerId
      ) {
        throw new EncounterAfflictionHttpError(
          409,
          "A ficha do participante ativo vinculada à Aflição é inválida",
        );
      }
      for (const [index, targetCharacter] of targetCharacters.entries()) {
        const target = targetParticipants[index];
        if (
          targetCharacter.id !== target.characterId ||
          targetCharacter.userId !== getEncounterParticipantUserId(target)
        ) {
          throw new EncounterAfflictionHttpError(
            409,
            "Uma das fichas vinculadas à Aflição é inválida",
          );
        }
      }

      let result:
        | ReturnType<typeof executeCharacterAfflictionAttack>
        | ReturnType<typeof executeCharacterAfflictionMultiattack>
        | ReturnType<typeof executeCharacterAfflictionSecondary>
        | ReturnType<typeof executeCharacterAfflictionSplit>;
      try {
        if (input.mode === "secondary") {
          result = executeCharacterAfflictionSecondary(
            current.state,
            current.session,
            {
              actorId,
              targetId: targetIds[0],
              powerId: input.powerId,
              effectId: input.effectId,
              conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:secondary-affliction:${actorId}:${targetIds[0]}`,
              actorCharacter,
              targetCharacter: targetCharacters[0],
            },
            audit.roll(fixedRoller(checkRolls)),
          );
        } else if (input.mode === "split") {
          result = executeCharacterAfflictionSplit(
            current.state,
            current.session,
            {
              actorId,
              targetIds,
              targetRanks: input.targetRanks,
              powerId: input.powerId,
              effectId: input.effectId,
              powerAttackPenalty: input.powerAttackPenalty,
              conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:split-affliction:${actorId}`,
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacters.map((character, index) => [
                  targetIds[index],
                  character,
                ]),
              ),
            },
            audit.roll(stableMultiSplitAfflictionRoller()),
          );
        } else if (input.mode === "multiattack") {
          result = executeCharacterAfflictionMultiattack(
            current.state,
            current.session,
            {
              actorId,
              targetIds,
              powerId: input.powerId,
              effectId: input.effectId,
              powerAttackPenalty: input.powerAttackPenalty,
              conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:multiattack-affliction:${actorId}`,
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacters.map((character, index) => [
                  targetIds[index],
                  character,
                ]),
              ),
            },
            audit.roll(stableMultiSplitAfflictionRoller()),
          );
        } else {
          const stance = readAttackTradeoffSubmission({
            attackTradeoff: "attackTradeoff" in input ? input.attackTradeoff : undefined,
            attackTradeoffVersion: "attackTradeoffVersion" in input ? input.attackTradeoffVersion : undefined,
          });
          result = executeCharacterAfflictionAttack(
            current.state,
            current.session,
            {
              actorId,
              targetId: targetIds[0],
              powerId: input.powerId,
              effectId: input.effectId,
              attackTradeoff: stance.attackTradeoff,
              powerAttackPenalty: input.powerAttackPenalty,
              ...(input.minionRoutineVersion !== undefined ? { minionRoutine: true as const } : {}),
              mountedVehicleAssetId: input.mountedVehicleAssetId,
              conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:affliction:${actorId}:${targetIds[0]}`,
              actorCharacter,
              targetCharacter: targetCharacters[0],
            },
            audit.roll(stableDirectAfflictionRoller()),
          );
        }
      } catch (cause) {
        if (cause instanceof EncounterAfflictionHttpError) throw cause;
        throw new EncounterAfflictionHttpError(
          400,
          cause instanceof Error ? cause.message : "Aflição inválida",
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
        presentation: updated.tabletop ? (input.mode !== "secondary" ? projectOwnAttackDice(result.engine, actorId) : undefined) : undefined };
    });

    if ("presentation" in execution) scheduleOwnDice(encounterReference, user, execution.encounter, execution.presentation);
    return NextResponse.json({
      encounter: serializeEncounter(execution.encounter),
      summary: execution.summary,
    });
  } catch (cause) {
    if (cause instanceof InterposePendingError) {
      return NextResponse.json({ message: cause.message }, { status: 409 });
    }
    if (cause instanceof EncounterAfflictionHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Affliction execution failed", cause);
    return NextResponse.json(
      { message: "Não foi possível executar a Aflição" },
      { status: 500 },
    );
  }
}

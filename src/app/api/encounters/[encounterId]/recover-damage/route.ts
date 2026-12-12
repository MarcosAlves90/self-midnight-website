import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { canManageEncounter } from "@/services/repository/encounter-repo";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { prepareEncounterArchiveCapture } from "@/lib/encounter-archive/storage";
import { NextResponse } from "next/server";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { hasEncounterParticipant } from "@/modules/encounter-state";
import { getDamageResistancePenalty } from "@/modules/encounter-session-state";
import {
  getNaturalDamageRecoveryStep,
  recoverNaturalDamage,
  type NaturalDamageRecoveryStep,
  type SessionState,
} from "@/modules/session-state";
import type {
  EncounterDocument,
  EncounterNaturalDamageRecoveryOptions,
  EncounterNaturalDamageRecoverySummary,
  ExecuteEncounterNaturalDamageRecoveryInput,
} from "@/services/repository/encounter-repo";
import {
  mapStoredEncounter,
  serializeEncounter,
} from "../../encounter-document";

export const runtime = "nodejs";

const MAX_IDEMPOTENCY_KEY_LENGTH = 128;

class NaturalDamageRecoveryHttpError extends Error {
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

function requiredText(value: unknown, message: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
  return value.trim();
}

function parseInput(
  value: unknown,
): ExecuteEncounterNaturalDamageRecoveryInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Entrada de recuperação natural de Dano inválida");
  }
  const input = value as Record<string, unknown>;
  if (
    Object.keys(input).some(
      (field) => field !== "targetId" && field !== "idempotencyKey",
    )
  ) {
    throw new Error(
      "A recuperação natural de Dano contém campos não permitidos",
    );
  }

  const targetId = requiredText(
    input.targetId,
    "O alvo da recuperação natural de Dano é obrigatório",
  );
  const idempotencyKey = requiredText(
    input.idempotencyKey,
    "A chave de idempotência é obrigatória",
  );
  if (idempotencyKey.length > MAX_IDEMPOTENCY_KEY_LENGTH) {
    throw new Error("A chave de idempotência é muito longa");
  }
  return { targetId, idempotencyKey };
}

function assertAdministratorContext(
  current: EncounterDocument,
  user: { uid: string; isAdministrator: boolean },
): asserts current is EncounterDocument & { session: SessionState } {
  if (!user.isAdministrator && !current.tabletop) {
    throw new NaturalDamageRecoveryHttpError(
      403,
      "Somente administradores podem executar recuperação natural de Dano",
    );
  }
  if (!canManageEncounter(current, user.uid, user.isAdministrator)) {
    throw new NaturalDamageRecoveryHttpError(
      403,
      "Somente o administrador do encontro pode executar recuperação natural de Dano",
    );
  }
  if (current.status !== "active") {
    throw new NaturalDamageRecoveryHttpError(409, "O encontro não está ativo");
  }
  if (!current.session) {
    throw new NaturalDamageRecoveryHttpError(
      409,
      "Este encontro não possui estado de combate persistido",
    );
  }
}

function getParticipantIds(current: EncounterDocument): readonly string[] {
  return current.state.initiativeOrder.length > 0
    ? current.state.initiativeOrder
    : Object.keys(current.state.participants);
}

function getNaturalDamageRecoveryTargets(
  current: EncounterDocument & { session: SessionState },
): EncounterNaturalDamageRecoveryOptions["targets"] {
  return getParticipantIds(current).flatMap((participantId) => {
    const participant = current.state.participants[participantId];
    const sessionParticipant = current.session.participants[participantId];
    if (
      !participant?.characterId ||
      sessionParticipant === undefined ||
      sessionParticipant.kind === "object"
    ) {
      return [];
    }
    return [
      {
        participantId,
        label: participant.label,
        step: getNaturalDamageRecoveryStep(current.session, participantId),
        damage: sessionParticipant.damage,
        damageResistancePenalty: getDamageResistancePenalty(sessionParticipant),
        conditions: sessionParticipant.conditions.map(
          (condition) => condition.label,
        ),
      },
    ];
  });
}

function getRecoverySummary(
  current: EncounterDocument,
  session: SessionState,
  participantId: string,
  step: NaturalDamageRecoveryStep,
): EncounterNaturalDamageRecoverySummary {
  const participant = current.state.participants[participantId];
  const sessionParticipant = session.participants[participantId];
  if (!participant || !sessionParticipant) {
    throw new NaturalDamageRecoveryHttpError(
      409,
      "O alvo não possui estado de sessão válido",
    );
  }
  return {
    participantId,
    label: participant.label,
    step,
    damage: sessionParticipant.damage,
    damageResistancePenalty: getDamageResistancePenalty(sessionParticipant),
    conditions: sessionParticipant.conditions.map(
      (condition) => condition.label,
    ),
  };
}

function assertRecoverableTarget(
  current: EncounterDocument & { session: SessionState },
  targetId: string,
): void {
  const participant = current.state.participants[targetId];
  const sessionParticipant = current.session.participants[targetId];
  if (!participant || !hasEncounterParticipant(current.state, targetId)) {
    throw new NaturalDamageRecoveryHttpError(
      400,
      "Alvo de recuperação inválido",
    );
  }
  if (!participant.characterId) {
    throw new NaturalDamageRecoveryHttpError(
      400,
      "O alvo não possui uma ficha vinculada",
    );
  }
  if (!sessionParticipant) {
    throw new NaturalDamageRecoveryHttpError(
      409,
      "O alvo não possui estado de sessão",
    );
  }
  if (sessionParticipant.kind === "object") {
    throw new NaturalDamageRecoveryHttpError(
      400,
      "Objetos não recuperam Dano naturalmente",
    );
  }
}

function responseForError(cause: unknown, fallback: string) {
  if (cause instanceof NaturalDamageRecoveryHttpError) {
    return NextResponse.json(
      { message: cause.message },
      { status: cause.status },
    );
  }
  console.error("[EncounterAPI] Natural damage recovery failed", cause);
  return NextResponse.json({ message: fallback }, { status: 500 });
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
    const snapshot = await db
      .collection("encounters")
      .doc(encounterId)
      .get();
    if (!snapshot.exists) {
      throw new NaturalDamageRecoveryHttpError(404, "Encontro não encontrado");
    }
    await assertTableAccess(db, undefined, snapshot.data(), user, () => new NaturalDamageRecoveryHttpError(404, "Encontro não encontrado"));
    const current = mapStoredEncounter(
      snapshot.id,
      snapshot.data() as Record<string, unknown>,
    );
    assertAdministratorContext(current, user);
    return NextResponse.json({
      options: { targets: getNaturalDamageRecoveryTargets(current) },
    });
  } catch (cause) {
    return responseForError(
      cause,
      "Não foi possível consultar a recuperação natural de Dano",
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

  let input: ExecuteEncounterNaturalDamageRecoveryInput;
  try {
    input = parseInput(await request.json());
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const reference = db.collection("encounters").doc(encounterId);
    const execution = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const snapshot = await transaction.get(reference);
      if (!snapshot.exists) {
        throw new NaturalDamageRecoveryHttpError(
          404,
          "Encontro não encontrado",
        );
      }
      await assertTableAccess(db, transaction, snapshot.data(), user, () => new NaturalDamageRecoveryHttpError(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(
        snapshot.id,
        snapshot.data() as Record<string, unknown>,
      );
      await assertAccountsNotUnderErasure(db, current.participantUserIds, transaction);
      const captureArchive = await prepareEncounterArchiveCapture(
        db,
        transaction,
        current,
        user.uid,
        "recover-damage",
      );
      assertAdministratorContext(current, user);
      assertEncounterMutationAllowed(current.state);

      const ledger = current.naturalDamageRecoveryLedger ?? {};
      if (Object.prototype.hasOwnProperty.call(ledger, input.idempotencyKey)) {
        const previous = ledger[input.idempotencyKey];
        if (!previous) {
          throw new NaturalDamageRecoveryHttpError(
            409,
            "O registro de idempotência da recuperação é inválido",
          );
        }
        return { encounter: current, summary: previous };
      }

      const audit = await prepareCombatAudit(transaction, reference, current, snapshot.data() ?? {},
        user, "recover-damage", request, input, (status, message) => new NaturalDamageRecoveryHttpError(status, message));
      assertRecoverableTarget(current, input.targetId);
      const result = recoverNaturalDamage(current.session, input.targetId);
      if (result.step.kind === "ineligible") {
        throw new NaturalDamageRecoveryHttpError(
          409,
          result.step.reason === "morto"
            ? "Um alvo morto não recupera Dano naturalmente"
            : result.step.reason === "moribundo"
              ? "Um alvo moribundo não recupera Dano naturalmente"
              : "Objetos não recuperam Dano naturalmente",
        );
      }

      const summary = getRecoverySummary(
        current,
        result.state,
        input.targetId,
        result.step,
      );
      const updated: EncounterDocument = {
        ...current,
        ...(result.changed ? { session: result.state } : {}),
        naturalDamageRecoveryLedger: {
          ...ledger,
          [input.idempotencyKey]: summary,
        },
        version: current.version + 1,
        updatedAt: new Date(),
      };
      captureArchive(updated);
      audit.record({ ...(result.changed ? { session: updated.session } : {}),
        version: updated.version, updatedAt: updated.updatedAt });
      transaction.update(reference, {
        ...(result.changed ? { session: updated.session } : {}),
        naturalDamageRecoveryLedger: updated.naturalDamageRecoveryLedger,
        version: updated.version,
        updatedAt: updated.updatedAt,
      });
      return { encounter: updated, summary };
    });

    return NextResponse.json({
      encounter: serializeEncounter(execution.encounter),
      summary: execution.summary,
    });
  } catch (cause) {
    if (cause instanceof InterposePendingError) {
      return NextResponse.json({ message: cause.message }, { status: 409 });
    }
    return responseForError(
      cause,
      "Não foi possível executar recuperação natural de Dano",
    );
  }
}

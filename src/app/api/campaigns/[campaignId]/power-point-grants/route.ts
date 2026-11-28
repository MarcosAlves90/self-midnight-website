import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { campaignPowerPointRecipientKey } from "@/services/repository/campaign-repo";
import {
  campaignFromDocument,
  requireCampaignAdministrator,
  verifyCampaignRequest,
} from "../../campaign-api";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ campaignId: string }>;
}

interface GrantRecipientInput {
  userId: string;
  characterId: string;
}

interface GrantInput {
  idempotencyKey: string;
  amount: number;
  source: string;
  reason: string;
  recipients: GrantRecipientInput[];
}

class GrantRequestError extends Error {
  constructor(
    message: string,
    readonly status: number = 400,
  ) {
    super(message);
  }
}

function parseGrantInput(body: Record<string, unknown>): GrantInput {
  const allowedFields = [
    "idempotencyKey",
    "amount",
    "source",
    "reason",
    "recipients",
  ];
  if (Object.keys(body).some((field) => !allowedFields.includes(field))) {
    throw new GrantRequestError("A concessão contém campos desconhecidos.");
  }
  const { idempotencyKey, amount, source, reason, recipients } = body;
  if (
    typeof idempotencyKey !== "string" ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(idempotencyKey)
  ) {
    throw new GrantRequestError("A chave da concessão é inválida.");
  }
  if (
    typeof amount !== "number" ||
    !Number.isSafeInteger(amount) ||
    amount <= 0
  ) {
    throw new GrantRequestError("A quantidade deve ser um inteiro positivo.");
  }
  if (typeof source !== "string" || !source.trim() || source.length > 200) {
    throw new GrantRequestError(
      "Informe uma origem válida (máximo de 200 caracteres).",
    );
  }
  if (typeof reason !== "string" || !reason.trim() || reason.length > 1000) {
    throw new GrantRequestError(
      "Informe um motivo válido (máximo de 1000 caracteres).",
    );
  }
  if (
    !Array.isArray(recipients) ||
    recipients.length < 1 ||
    recipients.length > 499
  ) {
    throw new GrantRequestError("Selecione entre 1 e 499 personagens.");
  }
  const parsedRecipients = recipients.map((value): GrantRecipientInput => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new GrantRequestError("A lista de personagens é inválida.");
    }
    const recipient = value as Record<string, unknown>;
    if (
      Object.keys(recipient).length !== 2 ||
      typeof recipient.userId !== "string" ||
      !recipient.userId.trim() ||
      recipient.userId.trim() !== recipient.userId ||
      typeof recipient.characterId !== "string" ||
      !recipient.characterId.trim() ||
      recipient.characterId.trim() !== recipient.characterId
    ) {
      throw new GrantRequestError(
        "Cada personagem precisa informar usuário e ficha válidos.",
      );
    }
    return { userId: recipient.userId, characterId: recipient.characterId };
  });
  const keys = parsedRecipients.map(({ userId, characterId }) =>
    campaignPowerPointRecipientKey(userId, characterId),
  );
  if (new Set(keys).size !== keys.length) {
    throw new GrantRequestError("Há personagens duplicados na concessão.");
  }
  return {
    idempotencyKey,
    amount,
    source: source.trim(),
    reason: reason.trim(),
    recipients: parsedRecipients.sort((left, right) =>
      campaignPowerPointRecipientKey(
        left.userId,
        left.characterId,
      ).localeCompare(
        campaignPowerPointRecipientKey(right.userId, right.characterId),
      ),
    ),
  };
}

async function parseGrantRequest(request: Request): Promise<GrantInput> {
  let body: unknown;
  try {
    body = await request.json();
  } catch (cause) {
    if (cause instanceof SyntaxError) {
      throw new GrantRequestError("A solicitação precisa conter JSON válido.");
    }
    throw cause;
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new GrantRequestError(
      "O corpo da solicitação precisa ser um objeto.",
    );
  }
  return parseGrantInput(body as Record<string, unknown>);
}

function isSameRequest(
  existing: Record<string, unknown>,
  input: GrantInput,
): boolean {
  if (
    existing.amount !== input.amount ||
    existing.source !== input.source ||
    existing.reason !== input.reason ||
    !Array.isArray(existing.recipients) ||
    existing.recipients.length !== input.recipients.length
  )
    return false;
  return existing.recipients.every((value, index) => {
    if (typeof value !== "object" || value === null) return false;
    const recipient = value as Record<string, unknown>;
    return (
      recipient.userId === input.recipients[index].userId &&
      recipient.characterId === input.recipients[index].characterId
    );
  });
}

export async function POST(request: Request, context: RouteContext) {
  const actor = await verifyCampaignRequest(request);
  if (!actor) {
    return NextResponse.json(
      { message: "Autenticação necessária." },
      { status: 401 },
    );
  }
  try {
    const input = await parseGrantRequest(request);
    const { campaignId } = await context.params;
    const db = getAdminDb();
    const campaignRef = db.collection("campaigns").doc(campaignId);
    const grantRef = campaignRef
      .collection("powerPointGrants")
      .doc(input.idempotencyKey);
    const now = new Date();
    const grant = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, actor.uid, transaction);
      await assertAccountsNotUnderErasure(db, input.recipients.map(({ userId }) => userId), transaction);
      const campaignSnapshot = await transaction.get(campaignRef);
      if (!campaignSnapshot.exists)
        throw new GrantRequestError("Campanha não encontrada.", 404);
      const campaign = campaignFromDocument(
        campaignSnapshot.id,
        campaignSnapshot.data()!,
      );
      try {
        requireCampaignAdministrator(campaign, actor.uid);
      } catch {
        throw new GrantRequestError(
          "Somente um administrador da campanha pode conceder Power Points.",
          403,
        );
      }

      const existingSnapshot = await transaction.get(grantRef);
      if (existingSnapshot.exists) {
        const existing = existingSnapshot.data()!;
        if (!isSameRequest(existing, input)) {
          throw new GrantRequestError(
            "A chave da concessão já foi usada com dados diferentes.",
            409,
          );
        }
        return { duplicate: true, data: existing };
      }

      for (const recipient of input.recipients) {
        const member = campaign.members.find(
          (candidate) => candidate.userId === recipient.userId,
        );
        if (!member?.characterIds.includes(recipient.characterId)) {
          throw new GrantRequestError(
            "O personagem não está vinculado a um membro da campanha.",
          );
        }
      }
      const characterRefs = input.recipients.map(({ userId, characterId }) =>
        db
          .collection("users")
          .doc(userId)
          .collection("characters")
          .doc(characterId),
      );
      const characterSnapshots = await Promise.all(
        characterRefs.map((reference) => transaction.get(reference)),
      );
      const grantRecipients = characterSnapshots.map((snapshot, index) => {
        const requested = input.recipients[index];
        const data = snapshot.data();
        if (!snapshot.exists || data?.userId !== requested.userId) {
          throw new GrantRequestError(
            "Personagem não encontrado ou sem acesso.",
          );
        }
        const balanceBefore = data.awardedPowerPoints ?? 0;
        if (
          typeof balanceBefore !== "number" ||
          !Number.isSafeInteger(balanceBefore) ||
          balanceBefore < 0
        ) {
          throw new GrantRequestError("O saldo do personagem está inválido.");
        }
        const balanceAfter = balanceBefore + input.amount;
        if (!Number.isSafeInteger(balanceAfter)) {
          throw new GrantRequestError(
            "O saldo do personagem excede o limite seguro.",
          );
        }
        const version =
          typeof data.version === "number" &&
          Number.isSafeInteger(data.version) &&
          data.version >= 0
            ? data.version
            : 0;
        transaction.update(characterRefs[index], {
          awardedPowerPoints: balanceAfter,
          version: version + 1,
          updatedAt: now,
        });
        return {
          userId: requested.userId,
          characterId: requested.characterId,
          balanceBefore,
          balanceAfter,
        };
      });
      const grantData = {
        id: input.idempotencyKey,
        campaignId,
        amount: input.amount,
        source: input.source,
        reason: input.reason,
        createdBy: actor.uid,
        createdAt: now,
        recipients: grantRecipients,
      };
      transaction.create(grantRef, grantData);
      return { duplicate: false, data: grantData };
    });
    return NextResponse.json(
      { grant: grant.data, duplicate: grant.duplicate },
      { status: grant.duplicate ? 200 : 201 },
    );
  } catch (cause) {
    const knownRequestError = cause instanceof GrantRequestError;
    const status = knownRequestError ? cause.status : 500;
    if (!knownRequestError) console.error("[CampaignAPI] grant failed", cause);
    const message = knownRequestError
      ? cause.message
      : "Não foi possível conceder Power Points.";
    return NextResponse.json({ message }, { status });
  }
}

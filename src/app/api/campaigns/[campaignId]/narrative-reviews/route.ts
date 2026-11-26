import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import {
  verifyCampaignRequest,
  campaignFromDocument,
  requestObject,
} from "../../campaign-api";
import {
  canRecordNarrativeDecision,
  narrativeReviewStatus,
  parseNarrativeCommand,
  type NarrativeDecision,
  type NarrativeReview,
} from "@/modules/character-approval/domain/narrative-review";

export const runtime = "nodejs";
type Context = { params: Promise<{ campaignId: string }> };

class ReviewError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function safeId(value: string | null): value is string {
  return (
    !!value &&
    value.length <= 500 &&
    !value.includes("/") &&
    value !== "." &&
    value !== ".." &&
    !/^__.*__$/.test(value)
  );
}

async function handle(request: Request, { params }: Context, write: boolean) {
  const actor = await verifyCampaignRequest(request);
  if (!actor)
    return NextResponse.json(
      { message: "Autenticação necessária." },
      { status: 401 },
    );

  try {
    const { campaignId } = await params;
    const url = new URL(request.url);
    const ownerId = url.searchParams.get("userId");
    const characterId = url.searchParams.get("characterId");
    if (!safeId(campaignId) || !safeId(ownerId) || !safeId(characterId)) {
      throw new ReviewError("Campanha ou ficha inválida.", 400);
    }

    let command = null;
    if (write) {
      try {
        command = parseNarrativeCommand(await requestObject(request));
      } catch {
        throw new ReviewError("Parecer inválido.", 400);
      }
      if (!command)
        throw new ReviewError("Informe uma ação e um comentário válido.", 400);
    }

    const db = getAdminDb();
    const campaignRef = db.collection("campaigns").doc(campaignId);
    const characterRef = db
      .collection("users")
      .doc(ownerId)
      .collection("characters")
      .doc(characterId);
    const key = createHash("sha256")
      .update(JSON.stringify([campaignId, ownerId, characterId]))
      .digest("hex");
    const reviewRef = db.collection("narrativeReviews").doc(key);
    const events = reviewRef.collection("history");
    const review = await db.runTransaction(
      async (transaction): Promise<NarrativeReview> => {
        const campaignSnapshot = await transaction.get(campaignRef);
        if (!campaignSnapshot.exists)
          throw new ReviewError("Campanha não encontrada.", 404);
        const campaign = campaignFromDocument(
          campaignId,
          campaignSnapshot.data()!,
        );
        const role = campaign.members.find(
          (member) => member.userId === actor.uid,
        )?.role;
        const canDecide = canRecordNarrativeDecision(actor.uid, ownerId, role);
        if (
          !role ||
          (write ? !canDecide : !(actor.uid === ownerId || canDecide))
        ) {
          throw new ReviewError(
            "Você não pode acessar esta revisão narrativa.",
            403,
          );
        }
        if (
          !campaign.members.some(
            (member) =>
              member.userId === ownerId &&
              member.characterIds.includes(characterId),
          )
        ) {
          throw new ReviewError("A ficha não está vinculada à campanha.", 404);
        }

        const [sheet, log, reviewHead] = await Promise.all([
          transaction.get(characterRef),
          transaction.get(events.orderBy("sequence", "desc")),
          transaction.get(reviewRef),
        ]);
        const data = sheet.data();
        if (!sheet.updateTime || data?.userId !== ownerId) {
          throw new ReviewError("Ficha não encontrada.", 404);
        }
        // Firestore assigns this token, independently of editable fields such as version and updatedAt.
        const revision = `${sheet.updateTime.seconds}:${sheet.updateTime.nanoseconds}`;
        const history = log.docs.map(
          (event) => event.data() as NarrativeDecision,
        );

        if (command) {
          const latest = history[0];
          if (
            command.revision !== revision ||
            command.sequence !==
              (reviewHead.data()?.sequence ?? latest?.sequence ?? 0)
          ) {
            throw new ReviewError(
              "A ficha ou o parecer mudou. Atualize a revisão e tente novamente.",
              409,
            );
          }
          if (command.kind === "revoked" && latest?.kind !== "approved") {
            throw new ReviewError("Não há aprovação para retirar.", 409);
          }
          const { kind, comment } = command;
          const decision = {
            kind,
            comment,
            revision,
            actorId: actor.uid,
            decidedAt: new Date().toISOString(),
            sequence: command.sequence + 1,
          };
          transaction.set(reviewRef, { sequence: decision.sequence });
          transaction.create(events.doc(String(decision.sequence)), decision);
          history.unshift(decision);
        }

        const identity = data.identity;
        const complications = Array.isArray(identity?.complications)
          ? identity.complications.flatMap((entry: unknown) => {
              if (!entry || typeof entry !== "object") return [];
              const { name, description } = entry as Record<string, unknown>;
              return typeof name === "string" && typeof description === "string"
                ? [{ name, description }]
                : [];
            })
          : [];
        const characterName =
          [identity?.heroName, identity?.name].find(
            (value): value is string =>
              typeof value === "string" && !!value.trim(),
          ) ?? characterId;
        return {
          revision,
          characterName,
          complications,
          history,
          status: narrativeReviewStatus(history[0], revision),
        };
      },
    );

    return NextResponse.json(review, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof ReviewError) {
      return NextResponse.json(
        { message: error.message },
        { status: error.status },
      );
    }
    console.error("[NarrativeReview] review failed", error);
    return NextResponse.json(
      { message: "Não foi possível acessar a revisão narrativa." },
      { status: 500 },
    );
  }
}

export function GET(request: Request, context: Context) {
  return handle(request, context, false);
}

export function POST(request: Request, context: Context) {
  return handle(request, context, true);
}

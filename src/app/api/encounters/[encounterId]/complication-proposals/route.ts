import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { isEncounterReferee } from "../encounter-route-support";
import { assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import {
  assertProposalAccess,
  checkProposalReplay,
  ComplicationProposalError,
  getProposalParticipant,
  makeComplicationProposal,
  parseComplicationProposalCommand,
  proposalTarget,
  reviewComplicationProposal,
  type ComplicationProposal,
} from "@/modules/encounter-session-state/application/complication-proposals";
import { mapStoredEncounter, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";

type Params = { params: Promise<{ encounterId: string }> };

function errorResponse(cause: unknown) {
  if (cause instanceof ComplicationProposalError) {
    return NextResponse.json(
      { message: cause.message },
      { status: cause.status },
    );
  }
  console.error("[EncounterAPI] Complication proposal failed", cause);
  return NextResponse.json(
    { message: "Não foi possível processar a sugestão." },
    { status: 500 },
  );
}

function getProposalItems(
  db: FirebaseFirestore.Firestore,
  encounterId: string,
) {
  return db
    .collection("encounterComplicationProposals")
    .doc(encounterId)
    .collection("items");
}

function readEncounter(snapshot: FirebaseFirestore.DocumentSnapshot) {
  if (!snapshot.exists)
    throw new ComplicationProposalError(404, "Encontro não encontrado.");
  return mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
}

function readCharacter(
  snapshot: FirebaseFirestore.DocumentSnapshot,
  userId: string,
  characterId: string,
) {
  if (!snapshot.exists) return undefined;
  const character = mapFirestoreToCharacter(snapshot.id, snapshot.data() ?? {});
  return character.id === characterId && character.userId === userId
    ? character
    : undefined;
}

function characterRef(
  db: FirebaseFirestore.Firestore,
  uid: string,
  characterId: string,
) {
  return db
    .collection("users")
    .doc(uid)
    .collection("characters")
    .doc(characterId);
}

export async function GET(request: Request, { params }: Params) {
  const user = await verifyRequest(request);
  if (!user)
    return NextResponse.json(
      { message: "Usuário não autenticado." },
      { status: 401 },
    );

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const table = await db.collection("encounters").doc(encounterId).get();
    await assertTableAccess(db, undefined, table.data(), user, () => new ComplicationProposalError(404, "Encontro não encontrado."));
    const encounter = readEncounter(table);
    assertProposalAccess(encounter, user.uid, false, user.isAdministrator);
    const canReview = isEncounterReferee(encounter, user.uid, user.isAdministrator);
    const items = getProposalItems(db, encounterId);
    const query = canReview ? items : items.where("proposerId", "==", user.uid);
    const [history, targets] = await Promise.all([
      query.get(),
      Promise.all(
        Object.keys(encounter.state.participants).map(async (id) => {
          const participant = getProposalParticipant(encounter, id, user.uid);
          if (!participant?.characterId) return null;
          const characterId = participant.characterId;
          const character = readCharacter(
            await characterRef(db, user.uid, characterId).get(),
            user.uid,
            characterId,
          );
          if (!character) return null;
          const target = proposalTarget(participant, character);
          return target.complications.length > 0 ? target : null;
        }),
      ),
    ]);
    const proposals = history.docs
      .map((doc) => doc.data() as ComplicationProposal)
      .sort((a, b) => b.proposedAt.localeCompare(a.proposedAt));
    return NextResponse.json({
      inbox: {
        canReview,
        targets: targets.filter((target) => target !== null),
        proposals,
      },
    });
  } catch (cause) {
    return errorResponse(cause);
  }
}

export async function POST(request: Request, { params }: Params) {
  const user = await verifyRequest(request);
  if (!user)
    return NextResponse.json(
      { message: "Usuário não autenticado." },
      { status: 401 },
    );

  try {
    const input = parseComplicationProposalCommand(
      await request.json().catch(() => null),
    );
    const { encounterId } = await params;
    const db = getAdminDb();
    const encounterRef = db.collection("encounters").doc(encounterId);
    const proposalRef = getProposalItems(db, encounterId).doc(input.id);
    const now = new Date();
    const proposal = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const table = await transaction.get(encounterRef);
      await assertTableAccess(db, transaction, table.data(), user, () => new ComplicationProposalError(404, "Encontro não encontrado."));
      const encounter = readEncounter(table);
      assertProposalAccess(encounter, user.uid, input.action === "review", user.isAdministrator);
      assertEncounterMutationAllowed(encounter.state);
      const snapshot = await transaction.get(proposalRef);
      const existing = snapshot.exists
        ? (snapshot.data() as ComplicationProposal)
        : undefined;

      const audit = await prepareCombatAudit(transaction, encounterRef, encounter, table.data() ?? {}, user,
        "complication-proposal-" + input.action, request, { ...input, ...(existing ? { participantId: existing.participantId } : {}) },
        (status, message) => new ComplicationProposalError(status, message), { privateRecord: true });
      if (input.action === "propose") {
        const participant = getProposalParticipant(
          encounter,
          input.participantId,
          user.uid,
        );
        if (!participant?.characterId) {
          throw new ComplicationProposalError(
            403,
            "Você só pode sugerir complicações para seu personagem no encontro.",
          );
        }
        if (existing) return checkProposalReplay(existing, input, user.uid);
        const characterId = participant.characterId;
        const character = readCharacter(
          await transaction.get(characterRef(db, user.uid, characterId)),
          user.uid,
          characterId,
        );
        if (!character)
          throw new ComplicationProposalError(
            409,
            "A ficha vinculada não está mais disponível.",
          );
        const created = makeComplicationProposal(
          input,
          user.uid,
          proposalTarget(participant, character),
          now.toISOString(),
        );
        transaction.set(proposalRef, created);
        audit.record({}, true);
        return created;
      }
      if (!existing)
        throw new ComplicationProposalError(404, "Sugestão não encontrada.");
      const result = reviewComplicationProposal(
        encounter,
        existing,
        input,
        user.uid,
        now.toISOString(),
        user.isAdministrator,
      );
      if (!result.duplicate) {
        transaction.set(proposalRef, result.proposal);
        const patch = result.session !== encounter.session
          ? { session: result.session, updatedAt: now, version: encounter.version + 1 } : undefined;
        if (patch) transaction.update(encounterRef, patch);
        audit.record(patch ?? {}, true);
      }
      return result.proposal;
    });
    return NextResponse.json({ proposal });
  } catch (cause) {
    if (cause instanceof InterposePendingError) {
      return NextResponse.json({ message: cause.message }, { status: 409 });
    }
    return errorResponse(cause);
  }
}

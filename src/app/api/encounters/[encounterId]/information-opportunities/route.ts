import { createHash, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { AccountErasureWriteLocked, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed, InterposePendingError } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { parseInformationCommand, type InformationResponse } from "@/modules/encounter-session-state/application/information-opportunity-command";
import { resolveInformationOpportunity, type InformationOpportunityLedger } from "@/modules/encounter-session-state/application/resolve-information-opportunity";
import { assertAdministrator, EncounterRouteHttpError, mapStoredEncounter, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";

const json = (body: object, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "no-store" },
});

type StoredOpportunity = {
  ownerId: string;
  gmId: string;
  targetOwnerId?: string;
  ledger: InformationOpportunityLedger;
};

export async function POST(request: Request, { params }: { params: Promise<{ encounterId: string }> }) {
  const user = await verifyRequest(request);
  if (!user) return json({ message: "Autenticação necessária." }, 401);
  let command;
  try {
    command = parseInformationCommand(await request.json());
  } catch (error) {
    return json({ message: error instanceof Error ? error.message : "Oportunidade inválida." }, 400);
  }
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const encounter = db.collection("encounters").doc(encounterId);
    const dice: number[] = [];
    const response = await db.runTransaction(async (tx): Promise<InformationResponse> => {
      const snap = await tx.get(encounter);
      if (!snap.exists) throw new EncounterRouteHttpError(404, "Encontro não encontrado.");
      const current = mapStoredEncounter(snap.id, snap.data() ?? {});
      assertAdministrator(current, user.uid, "adjudicar uma oportunidade de informação");
      assertEncounterMutationAllowed(current.state);
      if (current.version !== command.expectedVersion)
        throw new EncounterRouteHttpError(409, "O encontro mudou. Recarregue antes de rolar.");

      const link = (id: string) => {
        const item = Object.hasOwn(current.state.participants, id) ? current.state.participants[id] : undefined;
        const ownerId = item && getEncounterParticipantUserId(item);
        if (!item?.characterId || item.kind === "object" || !ownerId)
          throw new EncounterRouteHttpError(409, "Selecione uma ficha vinculada.");
        return { ownerId, sheetId: item.characterId };
      };
      const actor = link(command.participantId);
      const target = command.subject.kind === "participant" ? link(command.subject.participantId) : undefined;
      if (target?.ownerId === actor.ownerId && target.sheetId === actor.sheetId)
        throw new EncounterRouteHttpError(409, "Selecione um assunto diferente do próprio personagem.");
      // Participant aliases are encounter-local; ownership and sheet identity are stable.
      const subjectKey = target ? ["participant", target.ownerId, target.sheetId]
        : command.subject.kind !== "participant" ? ["collective", command.subject.canonicalName] : [];
      const prep = (await tx.get(db.collection("gmEncounterPrep").doc(encounterId))).data();
      const campaignId = typeof prep?.campaignId === "string" && prep.campaignId ? prep.campaignId : null;
      const key = createHash("sha256").update(JSON.stringify([
        campaignId, actor.ownerId, actor.sheetId, subjectKey,
      ])).digest("hex");
      const ref = db.collection("encounterInformationOpportunities").doc(key);
      const owners = [user.uid, actor.ownerId, ...(target ? [target.ownerId] : [])];
      await assertAccountsNotUnderErasure(db, [...new Set(owners)], tx);
      const [sheet, prior] = await Promise.all([
        tx.get(db.collection("users").doc(actor.ownerId).collection("characters").doc(actor.sheetId)),
        tx.get(ref),
      ]);
      if (!sheet.exists) throw new EncounterRouteHttpError(409, "A ficha vinculada não está disponível.");
      const character = mapFirestoreToCharacter(sheet.id, sheet.data() ?? {});
      if (character.userId !== actor.ownerId)
        throw new EncounterRouteHttpError(409, "A ficha vinculada mudou.");
      if (target) {
        const subject = await tx.get(db.collection("users").doc(target.ownerId).collection("characters").doc(target.sheetId));
        if (!subject.exists) throw new EncounterRouteHttpError(409, "A ficha do assunto não está disponível.");
      }
      const stored = prior.data() as StoredOpportunity | undefined;
      if (stored && (stored.ownerId !== actor.ownerId || stored.targetOwnerId !== target?.ownerId))
        throw new EncounterRouteHttpError(409, "A oportunidade não corresponde ao personagem.");
      let cursor = 0;
      let resolved;
      try {
        resolved = resolveInformationOpportunity({
          character, session: current.session, participantId: command.participantId, encounterId,
          round: current.state.round, prior: stored?.ledger, request: command.opportunity,
          roll: () => { const index = cursor++; return (dice[index] ??= randomInt(1, 21)); },
        });
      } catch (error) {
        throw new EncounterRouteHttpError(409, error instanceof Error ? error.message : "Oportunidade indisponível.");
      }
      const record: StoredOpportunity = {
        ownerId: actor.ownerId, gmId: user.uid, ledger: resolved.ledger,
        ...(target ? { targetOwnerId: target.ownerId } : {}),
      };
      // Do not store results, lore, subject names, or any private narrative in shared encounters or archives.
      tx.set(ref, record);
      const encounterVersion = current.version + 1;
      tx.update(encounter, { version: encounterVersion, updatedAt: new Date() });
      return { result: resolved.result, encounterVersion };
    });
    return json(response);
  } catch (error) {
    if (error instanceof EncounterRouteHttpError) return json({ message: error.message }, error.status);
    if (error instanceof AccountErasureWriteLocked || error instanceof InterposePendingError)
      return json({ message: error.message }, 409);
    return json({ message: "Não foi possível resolver a oportunidade de informação." }, 500);
  }
}

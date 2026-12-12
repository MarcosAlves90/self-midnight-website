import { projectOwnSingleCheckDice, scheduleOwnDice } from "../../actor-attack-dice";
import { prepareCombatAudit } from "../../combat-audit";
import { isDeepStrictEqual } from "node:util";
import { assertTableAccess } from "../../private-table-access";
import { createHash, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { AccountErasureWriteLocked, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { canBindPrepToEncounter } from "@/modules/gm-prep/prep";
import { campaignFromDocument } from "@/app/api/campaigns/campaign-api";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed, InterposePendingError } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { parseInformationCommand, type InformationResponse } from "@/modules/encounter-session-state/application/information-opportunity-command";
import { resolveInformationOpportunity, type InformationOpportunityLedger } from "@/modules/encounter-session-state/application/resolve-information-opportunity";
import { assertAdministrator, EncounterRouteHttpError, mapStoredEncounter, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";

const json = (body: object, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "no-store" },
});

type OpportunityScope =
  | { kind: "campaign"; id: string }
  | { kind: "encounter"; id: string; gmId: string };

type StoredOpportunity = {
  scope: OpportunityScope;
  ownerId: string;
  gmId?: string;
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
    const response = await db.runTransaction(async (tx) => {
      const snap = await tx.get(encounter);
      if (!snap.exists) throw new EncounterRouteHttpError(404, "Encontro não encontrado.");
      await assertTableAccess(db, tx, snap.data(), user, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
      const current = mapStoredEncounter(snap.id, snap.data() ?? {});
      assertAdministrator(current, user.uid, "adjudicar uma oportunidade de informação", user.isAdministrator);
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
      const prep = await tx.get(db.collection("gmEncounterPrep").doc(encounterId));
      let scope: OpportunityScope = { kind: "encounter", id: encounterId, gmId: current.adminId };
      if (prep.exists) {
        const campaignId = prep.data()?.campaignId;
        if (typeof campaignId !== "string" || !campaignId.trim() || campaignId.includes("/") ||
            campaignId === "." || campaignId === "..")
          throw new EncounterRouteHttpError(409, "O vínculo do encontro com a campanha é inválido.");
        const snapshot = await tx.get(db.collection("campaigns").doc(campaignId));
        if (!snapshot.exists)
          throw new EncounterRouteHttpError(409, "A campanha vinculada não está disponível.");
        const campaign = campaignFromDocument(snapshot.id, snapshot.data() ?? {});
        if (!campaign.members.some((member) => member.userId === user.uid && member.role === "administrator"))
          throw new EncounterRouteHttpError(403, "Somente o mestre da campanha pode acessar suas oportunidades.");
        if (!canBindPrepToEncounter(campaign, current.state))
          throw new EncounterRouteHttpError(409, "O encontro não corresponde à campanha vinculada.");
        scope = { kind: "campaign", id: campaign.id };
      }
      // Never read an old hash without a verified scope, even on a miss.
      const key = createHash("sha256").update(JSON.stringify([
        "v2", scope.kind, scope.id, scope.kind === "encounter" ? scope.gmId : null,
        actor.ownerId, actor.sheetId, subjectKey,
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
      const scopedGm = scope.kind === "encounter" ? scope.gmId : undefined;
      if (stored && (stored.scope?.kind !== scope.kind || stored.scope?.id !== scope.id ||
          (stored.scope.kind === "encounter" ? stored.scope.gmId : undefined) !== scopedGm ||
          stored.gmId !== scopedGm || stored.ownerId !== actor.ownerId ||
          stored.targetOwnerId !== target?.ownerId))
        throw new EncounterRouteHttpError(409, "A oportunidade não corresponde ao contexto.");
      const audit = await prepareCombatAudit(tx, encounter, current, snap.data() ?? {}, user,
        "information-opportunity", request, command, (status, message) => new EncounterRouteHttpError(status, message),
        { privateRecord: true });
      let cursor = 0;
      let resolved;
      try {
        resolved = resolveInformationOpportunity({
          character, session: current.session, participantId: command.participantId, encounterId,
          round: current.state.round, prior: stored?.ledger, request: command.opportunity,
          roll: audit.roll(() => { const index = cursor++; return (dice[index] ??= randomInt(1, 21)); }),
        });
      } catch (error) {
        throw new EncounterRouteHttpError(409, error instanceof Error ? error.message : "Oportunidade indisponível.");
      }
      const record: StoredOpportunity = {
        scope, ownerId: actor.ownerId, ledger: resolved.ledger,
        ...(scopedGm ? { gmId: scopedGm } : {}),
        ...(target ? { targetOwnerId: target.ownerId } : {}),
      };
      // Do not store results, lore, subject names, or any private narrative in shared encounters or archives.
      tx.set(ref, record);
      const encounterVersion = current.version + 1;
      const patch = { version: encounterVersion, updatedAt: new Date() };
      audit.record(patch, !isDeepStrictEqual(stored?.ledger, resolved.ledger));
      tx.update(encounter, patch);
      const payload: InformationResponse = { result: resolved.result, encounterVersion };
      // Only the already-authorized adjudicating GM sees the research draw.
      // Do not persist its subject name, lore, result, or narrative in the presentation.
      const privateRoll = current.tabletop && cursor === 1
        ? projectOwnSingleCheckDice([dice[0]], command.participantId) : undefined;
      if (privateRoll && command.subject.kind === "participant") privateRoll.subjectIds.push(command.subject.participantId);
      return { payload, privateRoll, patch };
    });
    scheduleOwnDice(encounter, user, response.patch, response.privateRoll);
    return json(response.payload);
  } catch (error) {
    if (error instanceof EncounterRouteHttpError) return json({ message: error.message }, error.status);
    if (error instanceof AccountErasureWriteLocked || error instanceof InterposePendingError)
      return json({ message: error.message }, 409);
    return json({ message: "Não foi possível resolver a oportunidade de informação." }, 500);
  }
}

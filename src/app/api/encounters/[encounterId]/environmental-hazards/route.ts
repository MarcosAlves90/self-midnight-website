import { NextResponse } from "next/server";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { executeEnvironmentHazard, type EnvironmentalHazardState } from "@/modules/encounter-session-state/application/execute-environment-hazard";
import { parseEnvironmentHazardCommand } from "@/modules/encounter-session-state/domain/environment-hazard-command";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import type { EncounterPrep } from "@/modules/gm-prep/prep";
import { assertAdministrator, EncounterRouteHttpError, mapStoredEncounter, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };

function refs(db: ReturnType<typeof getAdminDb>, id: string) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id)) throw new EncounterRouteHttpError(400, "Encontro inválido.");
  const prep = db.collection("gmEncounterPrep").doc(id);
  return { prep, ledger: prep.collection("runtime").doc("environmental-hazards"),
    encounter: db.collection("encounters").doc(id) };
}

function errorResponse(error: unknown) {
  const status = error instanceof EncounterRouteHttpError ? error.status : 500;
  return NextResponse.json({ message: error instanceof EncounterRouteHttpError
    ? error.message : "Não foi possível acessar os perigos ambientais." }, { status });
}

export async function GET(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return NextResponse.json({ message: "Autenticação necessária." }, { status: 401 });
  try {
    const { encounterId } = await params;
    const reference = refs(getAdminDb(), encounterId);
    const snapshot = await reference.encounter.get();
    if (!snapshot.exists) throw new EncounterRouteHttpError(404, "Encontro não encontrado.");
    const encounter = mapStoredEncounter(encounterId, snapshot.data()!);
    if (encounter.adminId !== actor.uid) throw new EncounterRouteHttpError(403, "Somente o mestre pode consultar os perigos.");
    const [prep, ledger] = await Promise.all([reference.prep.get(), reference.ledger.get()]);
    const hazards = ledger.data() as EnvironmentalHazardState | undefined;
    const setup = prep.data() as EncounterPrep | undefined;
    return NextResponse.json({
      version: encounter.version, active: encounter.status === "active" && !!encounter.session,
      round: encounter.state.round,
      sources: (setup?.obstacles ?? []).filter(({ kind }) => kind === "hazard").map(({ id, label }) => ({ id, label })),
      targets: Object.values(encounter.state.participants).filter((entry) => entry.kind !== "object" &&
        entry.characterId && encounter.session?.participants[entry.id]?.kind !== "object")
        .map(({ id, label }) => ({ id, label })),
      exposures: Object.values(hazards?.exposures ?? {}),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return NextResponse.json({ message: "Autenticação necessária." }, { status: 401 });
  let command;
  try {
    command = parseEnvironmentHazardCommand(await request.json());
  } catch (error) {
    return errorResponse(new EncounterRouteHttpError(400, (error as Error).message));
  }
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const reference = refs(db, encounterId);
    const dice: number[] = [];
    const response = await db.runTransaction(async (tx) => {
      const encounterSnapshot = await tx.get(reference.encounter);
      if (!encounterSnapshot.exists) throw new EncounterRouteHttpError(404, "Encontro não encontrado.");
      const current = mapStoredEncounter(encounterId, encounterSnapshot.data()!);
      assertAdministrator(current, actor.uid, "executar um perigo ambiental");
      await assertAccountNotUnderErasure(db, actor.uid, tx);
      const ledger = (await tx.get(reference.ledger)).data() as EnvironmentalHazardState | undefined;
      const isRepeat = !!ledger?.receipts && Object.hasOwn(ledger.receipts, command.operationId);
      const currentExposure = command.action === "start" || !ledger?.exposures ||
        !Object.hasOwn(ledger.exposures, command.exposureId) ? undefined : ledger.exposures[command.exposureId];
      const targetId = command.action === "start" ? command.participantId : currentExposure?.participantId;
      let source;
      if (!isRepeat && command.action === "start") {
        const prep = (await tx.get(reference.prep)).data() as EncounterPrep | undefined;
        source = prep?.obstacles.find(({ id, kind }) => id === command.sourceId && kind === "hazard");
      }
      let target;
      if (!isRepeat && targetId) {
        const participant = current.state.participants[targetId];
        const owner = participant && getEncounterParticipantUserId(participant);
        if (owner && participant.characterId) {
          await assertAccountsNotUnderErasure(db, [owner], tx);
          if (command.action !== "end") {
            const sheet = await tx.get(db.collection("users").doc(owner).collection("characters").doc(participant.characterId));
            if (sheet.exists) target = mapFirestoreToCharacter(sheet.id, sheet.data()!);
          }
        }
      }
      let position = 0;
      const roll = () => {
        const index = position++;
        return dice[index] ?? (dice[index] = Math.floor(Math.random() * 20) + 1);
      };
      let outcome;
      try {
        outcome = executeEnvironmentHazard({ encounter: current.state, session: current.session,
          version: current.version, stored: ledger, command, source, target, roll });
      } catch (error) {
        throw new EncounterRouteHttpError(409, (error as Error).message);
      }
      if (!outcome.repeated) {
        tx.set(reference.ledger, outcome.hazards);
        tx.update(reference.encounter, { session: outcome.session, version: current.version + 1, updatedAt: new Date() });
      }
      return { receipt: outcome.receipt, repeated: outcome.repeated,
        version: current.version + (outcome.repeated ? 0 : 1) };
    });
    return NextResponse.json(response);
  } catch (error) {
    return errorResponse(error);
  }
}

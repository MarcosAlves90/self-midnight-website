import { scheduleOwnDice } from "../../actor-attack-dice";
import { validD20Faces } from "../../tabletop-dice-receipts";
import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { settleHostedEnhancedTraitSession } from "../../hosted-enhanced-traits";
import { isEncounterReferee } from "../encounter-route-support";
import { settleHostedImmortality } from "../../hosted-immortality";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { executeEnvironmentHazard, type EnvironmentalHazardState } from "@/modules/encounter-session-state/application/execute-environment-hazard";
import { parseEnvironmentHazardCommand, type EnvironmentHazardProfile } from "@/modules/encounter-session-state/domain/environment-hazard-command";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { findEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import { isGrabSuffocationLinked } from "@/modules/encounter-session-state/domain/grab-suffocation-link";
import { reconcileSceneEnvironmentFields } from "@/modules/encounter-session-state/application/execute-scene-environment";
import { isInsideEnvironmentField } from "@/modules/encounter-state/domain/scene-environment-field";
import type { EncounterPrep, PrepObstacle } from "@/modules/gm-prep/prep";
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

const sceneSourceId = /^field-[a-f0-9]{64}$/;
type ThermalProfile = Extract<EnvironmentHazardProfile, { kind: "temperature" }>;
type StoredEncounter = ReturnType<typeof mapStoredEncounter>;

function thermalSources(encounter: StoredEncounter) {
  if (encounter.status !== "active" || !encounter.session) return [];
  const state = reconcileSceneEnvironmentFields(encounter.state, encounter.session);
  return (state.activeSceneEnvironment ?? []).flatMap((field) => {
    if (field.mode !== "heat" && field.mode !== "cold") return [];
    if (!Number.isSafeInteger(field.startedVersion) || field.startedVersion <= 0) return [];
    const caster = state.participants[field.participantId];
    const profile: ThermalProfile = {
      kind: "temperature", direction: field.mode, intensity: field.tier === 1 ? "intense" : "extreme",
    };
    const key = createHash("sha256").update(JSON.stringify([
      field.participantId, field.powerId, field.startedVersion, field.mode, field.tier,
    ])).digest("hex");
    const direction = field.mode === "heat" ? "Calor" : "Frio";
    const intensity = profile.intensity === "extreme" ? "extremo" : "intenso";
    return [{ id: "field-" + key, label: `Ambiente: ${direction} ${intensity} · ${caster.label}`,
      profile, position: caster.position, rank: field.rank }];
  });
}

function requireThermalSource(encounter: StoredEncounter, sourceId: string, targetId: string, profile: EnvironmentHazardProfile) {
  const field = thermalSources(encounter).find((entry) => entry.id === sourceId);
  const target = Object.hasOwn(encounter.state.participants, targetId) ? encounter.state.participants[targetId] : undefined;
  if (!field || !isInsideEnvironmentField(field.position, target?.position, field.rank))
    throw new EncounterRouteHttpError(409, "O participante não está no campo térmico ativo.");
  if (profile.kind !== "temperature" || profile.direction !== field.profile.direction ||
      profile.intensity !== field.profile.intensity)
    throw new EncounterRouteHttpError(409, "A temperatura deve corresponder ao campo ativo de Ambiente.");
  return field;
}

export async function GET(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return NextResponse.json({ message: "Autenticação necessária." }, { status: 401 });
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const reference = refs(db, encounterId);
    const snapshot = await reference.encounter.get();
    if (!snapshot.exists) throw new EncounterRouteHttpError(404, "Encontro não encontrado.");
    await assertTableAccess(db, undefined, snapshot.data(), actor, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
    const encounter = mapStoredEncounter(encounterId, snapshot.data()!);
    if (!isEncounterReferee(encounter, actor.uid, actor.isAdministrator)) throw new EncounterRouteHttpError(403, "Somente o mestre pode consultar os perigos.");
    const [prep, ledger] = await Promise.all([reference.prep.get(), reference.ledger.get()]);
    const hazards = ledger.data() as EnvironmentalHazardState | undefined;
    const setup = prep.data() as EncounterPrep | undefined;
    return NextResponse.json({
      version: encounter.version, active: encounter.status === "active" && !!encounter.session,
      round: encounter.state.round,
      sources: [
        ...(setup?.obstacles ?? []).filter(({ id, kind }) => kind === "hazard" && !sceneSourceId.test(id))
          .map(({ id, label }) => ({ id, label })),
        ...thermalSources(encounter).map(({ id, label, profile }) => ({ id, label, profile })),
      ],
      targets: Object.values(encounter.state.participants).filter((entry) => entry.kind !== "object" &&
        entry.characterId && encounter.session?.participants[entry.id]?.kind !== "object")
        .map(({ id, label }) => ({ id, label })),
      exposures: Object.values(hazards?.exposures ?? {}).map((entry) =>
        entry.grabHolderId !== undefined && !isGrabSuffocationLinked(
          encounter.state, entry.grabHolderId, entry.participantId, entry.id)
          ? { ...entry, status: "ended" } : entry),
      grabSuffocation: (() => {
        const holderId = encounter.state.activeParticipantId;
        const hold = holderId && findEncounterGrabHold(encounter.state, holderId);
        if (!holderId || !hold || hold.suffocationExposureId) return undefined;
        return {
          holderId,
          targetLabel: encounter.state.participants[hold.targetId]?.label ?? "Alvo agarrado",
        };
      })(),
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
      await assertTableAccess(db, tx, encounterSnapshot.data(), actor, () => new EncounterRouteHttpError(404, "Encontro não encontrado."));
      const current = mapStoredEncounter(encounterId, encounterSnapshot.data()!);
      assertAdministrator(current, actor.uid, "executar um perigo ambiental", actor.isAdministrator);
      if (current.state.standaloneAdventure?.paused)
        throw new EncounterRouteHttpError(409, "Ative este mapa na aventura antes de alterá-lo.");
      await assertAccountNotUnderErasure(db, actor.uid, tx);
      const ledger = (await tx.get(reference.ledger)).data() as EnvironmentalHazardState | undefined;
      const isRepeat = !!ledger?.receipts && Object.hasOwn(ledger.receipts, command.operationId);
      if (!isRepeat && command.expectedVersion !== current.version)
        throw new EncounterRouteHttpError(409, "O encontro mudou. Atualize antes de resolver.");
      const currentExposure = command.action === "resolve" || command.action === "end"
        ? (ledger?.exposures && Object.hasOwn(ledger.exposures, command.exposureId)
          ? ledger.exposures[command.exposureId] : undefined)
        : undefined;
      const targetId = command.action === "start" ? command.participantId
        : command.action === "start-grab-suffocation"
          ? findEncounterGrabHold(current.state, command.holderId)?.targetId
          : currentExposure?.participantId;
      let source: PrepObstacle | undefined;
      if (!isRepeat && command.action === "start") {
        if (sceneSourceId.test(command.sourceId)) {
          const field = requireThermalSource(current, command.sourceId, command.participantId, command.profile);
          source = { id: field.id, label: field.label, kind: "hazard", check: "Fortitude", difficulty: 10, trigger: "", effect: "" };
        } else {
          const prep = (await tx.get(reference.prep)).data() as EncounterPrep | undefined;
          source = prep?.obstacles.find(({ id, kind }) => id === command.sourceId && kind === "hazard");
        }
      }
      if (!isRepeat && command.action === "resolve" && currentExposure && sceneSourceId.test(currentExposure.sourceId)) {
        requireThermalSource(current, currentExposure.sourceId, currentExposure.participantId, currentExposure.profile);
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
      let holder;
      if (!isRepeat && command.action === "start-grab-suffocation") {
        const participant = Object.hasOwn(current.state.participants, command.holderId)
          ? current.state.participants[command.holderId] : undefined;
        const owner = participant && getEncounterParticipantUserId(participant);
        if (owner && participant.characterId) {
          await assertAccountsNotUnderErasure(db, [owner], tx);
          const sheet = await tx.get(db.collection("users").doc(owner).collection("characters").doc(participant.characterId));
          if (sheet.exists) holder = mapFirestoreToCharacter(sheet.id, sheet.data()!);
        }
      }
      const audit = isRepeat ? undefined : await prepareCombatAudit(tx, reference.encounter, current, encounterSnapshot.data()!,
        actor, "environmental-" + command.action, request, { ...command, targetId },
        (status, message) => new EncounterRouteHttpError(status, message));
      let position = 0;
      if (!isRepeat && current.session) current.session = await settleHostedEnhancedTraitSession(db, tx, current, current.session);
      const roll = () => {
        const index = position++;
        return dice[index] ?? (dice[index] = Math.floor(Math.random() * 20) + 1);
      };
      let outcome;
      try {
        outcome = executeEnvironmentHazard({ encounter: current.state, session: current.session,
          version: current.version, stored: ledger, command, source, target, holder, roll: audit?.roll(roll) ?? roll });
      } catch (error) {
        throw new EncounterRouteHttpError(409, (error as Error).message);
      }
      let presentationVersion: { version: number; updatedAt: Date } | undefined;
      if (!outcome.repeated) {
        const settled = await settleHostedImmortality(db, tx, current, outcome.encounter ?? current.state, outcome.session);
        tx.set(reference.ledger, outcome.hazards);
        const patch = {
          ...(settled.encounter === current.state ? {} : { state: settled.encounter }),
          session: settled.session, version: current.version + 1, updatedAt: new Date(),
        };
        audit?.record(patch, true);
        tx.update(reference.encounter, patch);
        presentationVersion = { version: patch.version, updatedAt: patch.updatedAt };
      }
      const faces = dice.slice(0, position);
      // A resolve command consumes checks only for the affected participant.
      // The GM adjudicates the exposure; no participant or source details are shared.
      const presentation = current.tabletop && !outcome.repeated && command.action === "resolve" &&
        targetId && position === faces.length && validD20Faces(faces)
        ? { faces, subjectIds: [targetId] } : undefined;
      return { presentationVersion, presentation, payload: {
        receipt: outcome.receipt, repeated: outcome.repeated, version: current.version + (outcome.repeated ? 0 : 1),
      } };
    });
    if (response.presentationVersion) scheduleOwnDice(reference.encounter, actor, response.presentationVersion, response.presentation);
    return NextResponse.json(response.payload);
  } catch (error) {
    return errorResponse(error);
  }
}

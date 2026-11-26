import { NextResponse } from "next/server";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import {
  executeUnarmedDisarm,
  getUnarmedDisarmTarget,
} from "@/modules/encounter-session-state/application/execute-unarmed-disarm";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { captureEncounterArchiveOutcome } from "@/lib/encounter-archive/storage";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import {
  applyEncounterEvent,
  assertEncounterEventAuthorized,
  getActiveEncounterParticipantIdForUser,
  isEncounterSessionEvent,
  isEncounterConstructCommand,
  startEncounterStateWithInitiative,
  type EncounterEvent,
  type EncounterEventCommand,
} from "@/modules/encounter-state";
import {
  advanceEncounterTurn,
  executeAlternateVehicleDeployment,
  executeEncounterConstructCommand,
  ConstructCommandError,
  executeSeizeInitiative,
  executeStandUp,
  executeDropProne,
  type ExecuteStandUpResult,
} from "@/modules/encounter-session-state";
import { applySessionEvent } from "@/modules/session-state";
import { executeHeroPointRecovery } from "@/modules/hero-point-uses";
import type {
  AfflictionRecoverySaveRequest,
  CloudAreaSchedule,
} from "@/modules/power-uses";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { parseEncounterEvent } from "../../encounter-api";
import {
  mapStoredEncounter,
  serializeEncounter,
} from "../../encounter-document";

export const runtime = "nodejs";

class EncounterHttpError extends Error {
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
  try {
    const decoded = await verifyIdToken(header.slice("Bearer ".length).trim());
    return { uid: decoded.uid, isAdministrator: decoded.admin === true };
  } catch {
    return null;
  }
}

function hashText(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createEncounterRecoveryRoller(seed: number) {
  return (recovery: AfflictionRecoverySaveRequest): number => {
    const key = [
      seed,
      recovery.actorId,
      recovery.targetId,
      recovery.power.id,
      recovery.effectId,
    ].join(":");
    return (hashText(key) % 20) + 1;
  };
}

function createEncounterCloudRoller(seed: number) {
  return (schedule: CloudAreaSchedule): number => {
    const key = [seed, schedule.id, schedule.dueTurnKey].join(":");
    return (hashText(key) % 20) + 1;
  };
}

function createEncounterInitiativeRoller(seed: number) {
  let index = 0;
  return () => (hashText(`${seed}:${index++}`) % 20) + 1;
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

  let event: EncounterEventCommand;
  try {
    event = parseEncounterEvent(await request.json());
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
    // Firestore may retry a transaction callback. Seed recovery rolls once per
    // HTTP event so retrying the same turn advance cannot reroll Affliction.
    const recoveryRollSeed =
      event.type === "advance-turn"
        ? Math.floor(Math.random() * 0x1_0000_0000)
        : 0;
    const initiativeRollSeed =
      event.type === "start-encounter"
        ? Math.floor(Math.random() * 0x1_0000_0000)
        : 0;
    // Keep a maneuver roll stable if Firestore retries the transaction.
    const vehicleManeuverRoll =
      event.type === "vehicle-maneuver"
        ? Math.floor(Math.random() * 20) + 1
        : undefined;
    // Keep the free Acrobatics check stable if Firestore retries this event.
    const standUpRoll =
      event.type === "stand-up" && event.method === "acrobatics"
        ? Math.floor(Math.random() * 20) + 1
        : undefined;
    // Keep both opposed rolls and the possible tie-break stable across retries.
    const vehiclePursuitRolls =
      event.type === "resolve-vehicle-pursuit"
        ? ([
            Math.floor(Math.random() * 20) + 1,
            Math.floor(Math.random() * 20) + 1,
            Math.floor(Math.random() * 20) + 1,
          ] as const)
        : undefined;
    const disarmDice: number[] = [];
    const execution = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(reference);
      if (!snapshot.exists)
        throw new EncounterHttpError(404, "Encontro não encontrado");

      const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
      if (current.status !== "active") {
        throw new EncounterHttpError(409, "O encontro não está ativo");
      }

      if (event.type === "disarm-unarmed") {
        if (user.uid !== current.adminId) {
          throw new EncounterHttpError(
            403,
            "Somente o mestre deste encontro pode adjudicar o desarme.",
          );
        }
        if (!current.session || current.version !== event.expectedVersion) {
          throw new EncounterHttpError(
            409,
            "A versão ou a sessão do encontro mudou.",
          );
        }
        try {
          const { actor, holder } = getUnarmedDisarmTarget(
            current.state,
            event,
          );
          const [actorSheet, holderSheet] = await Promise.all(
            [actor, holder].map(async (participant) => {
              const ownerId = getEncounterParticipantUserId(participant);
              if (!ownerId || !participant.characterId)
                throw new Error("Ficha vinculada inválida.");
              const sheet = await transaction.get(
                db
                  .collection("users")
                  .doc(ownerId)
                  .collection("characters")
                  .doc(participant.characterId),
              );
              if (!sheet.exists)
                throw new Error("Ficha vinculada não encontrada.");
              return mapFirestoreToCharacter(sheet.id, sheet.data()!);
            }),
          );
          let index = 0;
          const resolved = executeUnarmedDisarm(
            current.state,
            current.session,
            event,
            actorSheet,
            holderSheet,
            () => {
              const slot = index++;
              return (
                disarmDice[slot] ??
                (disarmDice[slot] = Math.floor(Math.random() * 20) + 1)
              );
            },
          );
          const data = {
            state: resolved.encounter,
            session: resolved.session,
            version: current.version + 1,
            updatedAt: new Date(),
          };
          const document = { ...current, ...data };
          await captureEncounterArchiveOutcome(
            db,
            transaction,
            current,
            document,
            user.uid,
            event.type,
          );
          transaction.update(reference, data);
          return { document, cloudAreaResolutions: [] };
        } catch (cause) {
          throw new EncounterHttpError(
            409,
            cause instanceof Error ? cause.message : "Desarme indisponível.",
          );
        }
      }

      if (isEncounterConstructCommand(event)) {
        try {
          const state = executeEncounterConstructCommand({
            state: current.state,
            session: current.session,
            gmUserId: current.adminId,
            actorUserId: user.uid,
            isAdministrator: user.isAdministrator,
            participantUserIds: current.participantUserIds,
            event,
          });
          const updated = {
            state,
            version: current.version + 1,
            updatedAt: new Date(),
          };
          transaction.update(reference, updated);
          return {
            document: { ...current, ...updated },
            cloudAreaResolutions: [],
          };
        } catch (cause) {
          if (cause instanceof ConstructCommandError)
            throw new EncounterHttpError(cause.status, cause.message);
          throw cause;
        }
      }

      try {
        const actorId =
          user.isAdministrator ||
          event.type === "recover-hero-point" ||
          event.type === "seize-initiative" ||
          event.type === "stand-up" ||
          event.type === "drop-prone"
            ? user.uid
            : (getActiveEncounterParticipantIdForUser(
                current.state,
                user.uid,
              ) ?? user.uid);
        assertEncounterEventAuthorized({
          actorId,
          isAdministrator: user.isAdministrator,
          adminId: current.adminId,
          participantUserIds: current.participantUserIds,
          state: current.state,
          event,
        });
      } catch (cause) {
        throw new EncounterHttpError(
          403,
          cause instanceof Error ? cause.message : "Evento não autorizado",
        );
      }

      const heroPointRecovery =
        event.type === "recover-hero-point"
          ? (() => {
              if (current.session === undefined) {
                throw new EncounterHttpError(
                  409,
                  "Este encontro não possui estado de combate persistido",
                );
              }
              try {
                return executeHeroPointRecovery(current.session, {
                  participantId: event.participantId,
                  conditionInstanceId: event.conditionInstanceId,
                });
              } catch (cause) {
                throw new EncounterHttpError(
                  409,
                  cause instanceof Error
                    ? cause.message
                    : "Não foi possível recuperar a condição com Hero Point",
                );
              }
            })()
          : null;

      const seizeInitiativeExecution =
        event.type === "seize-initiative"
          ? (() => {
              if (current.session === undefined) {
                throw new EncounterHttpError(
                  409,
                  "Este encontro não possui estado de combate persistido",
                );
              }
              try {
                return executeSeizeInitiative(current.state, current.session, {
                  participantId: event.participantId,
                });
              } catch (cause) {
                throw new EncounterHttpError(
                  409,
                  cause instanceof Error
                    ? cause.message
                    : "Não foi possível usar Tomar a Iniciativa",
                );
              }
            })()
          : null;

      const postureExecution: ExecuteStandUpResult | null =
        event.type === "stand-up" || event.type === "drop-prone"
          ? (() => {
              if (current.session === undefined) {
                throw new EncounterHttpError(
                  409,
                  "Este encontro não possui estado de combate persistido",
                );
              }
              try {
                if (event.type === "drop-prone") {
                  return executeDropProne(
                    current.state,
                    current.session,
                    event.participantId,
                  );
                }
                return executeStandUp(
                  current.state,
                  current.session,
                  {
                    participantId: event.participantId,
                    method: event.method,
                  },
                  standUpRoll === undefined ? undefined : () => standUpRoll,
                );
              } catch (cause) {
                throw new EncounterHttpError(
                  409,
                  cause instanceof Error
                    ? cause.message
                    : "Não foi possível ficar de pé",
                );
              }
            })()
          : null;

      const vehicleDeployment =
        event.type === "deploy-alternate-vehicle"
          ? (() => {
              if (current.session === undefined) {
                throw new EncounterHttpError(
                  409,
                  "Este encontro não possui estado de combate persistido",
                );
              }
              try {
                return executeAlternateVehicleDeployment(
                  current.state,
                  current.session,
                  event,
                );
              } catch (cause) {
                throw new EncounterHttpError(
                  409,
                  cause instanceof Error
                    ? cause.message
                    : "Não foi possível chamar o veículo alternativo",
                );
              }
            })()
          : null;
      const sessionEvent = isEncounterSessionEvent(event) ? event : null;
      const effectiveSessionEvent =
        event.type === "repair-construct" ||
        event.type === "adjudicate-object-damage" ||
        event.type === "repair-object"
          ? event
          : sessionEvent;
      const encounterEvent: EncounterEvent | null =
        effectiveSessionEvent === null &&
        vehicleDeployment === null &&
        heroPointRecovery === null &&
        seizeInitiativeExecution === null &&
        postureExecution === null
          ? event.type === "vehicle-maneuver"
            ? { ...event, d20: vehicleManeuverRoll }
            : event.type === "resolve-vehicle-pursuit" &&
                vehiclePursuitRolls !== undefined
              ? { ...event, d20Rolls: vehiclePursuitRolls }
              : (event as EncounterEvent)
          : null;
      if (effectiveSessionEvent !== null && current.session === undefined) {
        throw new EncounterHttpError(
          409,
          "Este encontro não possui estado de combate persistido",
        );
      }

      const sourceSession =
        vehicleDeployment !== null
          ? vehicleDeployment.session
          : heroPointRecovery !== null
            ? heroPointRecovery.session
            : seizeInitiativeExecution !== null
              ? seizeInitiativeExecution.session
              : postureExecution !== null
                ? postureExecution.session
                : effectiveSessionEvent !== null
                  ? applySessionEvent(current.session!, effectiveSessionEvent)
                      .state
                  : undefined;

      const advanced =
        event.type === "advance-turn" && current.session !== undefined
          ? advanceEncounterTurn(current.state, current.session, {
              rollAfflictionRecovery:
                createEncounterRecoveryRoller(recoveryRollSeed),
              cloudAreaSchedule: current.state.cloudAreaSchedule,
              rollCloudArea: createEncounterCloudRoller(recoveryRollSeed),
            })
          : undefined;
      const started =
        event.type === "start-encounter"
          ? startEncounterStateWithInitiative(
              current.state,
              createEncounterInitiativeRoller(initiativeRollSeed),
            )
          : undefined;
      const nextState =
        vehicleDeployment !== null
          ? vehicleDeployment.encounter
          : seizeInitiativeExecution !== null
            ? seizeInitiativeExecution.encounter
            : postureExecution !== null
              ? postureExecution.encounter
              : heroPointRecovery !== null || effectiveSessionEvent !== null
                ? current.state
                : (advanced?.encounter ??
                  started?.state ??
                  applyEncounterEvent(
                    current.state,
                    encounterEvent!,
                    current.session,
                  ).state);
      const sessionUpdate =
        sourceSession !== undefined
          ? { session: sourceSession }
          : advanced === undefined
            ? {}
            : { session: advanced.session };
      const failedStandUpCheck =
        postureExecution?.check?.outcome === "failure"
          ? postureExecution.check
          : undefined;
      if (failedStandUpCheck !== undefined) {
        return {
          document: current,
          cloudAreaResolutions: [],
          standUpCheck: failedStandUpCheck,
        };
      }
      const nextDocument: EncounterDocument = {
        ...current,
        state: nextState,
        ...sessionUpdate,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      await captureEncounterArchiveOutcome(
        db,
        transaction,
        current,
        nextDocument,
        user.uid,
        event.type,
      );
      transaction.update(reference, {
        state: nextState,
        ...sessionUpdate,
        version: nextDocument.version,
        updatedAt: nextDocument.updatedAt,
      });
      return {
        document: nextDocument,
        cloudAreaResolutions: advanced?.cloudAreaResolutions ?? [],
        ...(postureExecution?.check === undefined
          ? {}
          : { standUpCheck: postureExecution.check }),
      };
    });

    const standUpCheck =
      "standUpCheck" in execution ? execution.standUpCheck : undefined;
    return NextResponse.json({
      encounter: serializeEncounter(execution.document),
      cloudAreaResolutions: execution.cloudAreaResolutions,
      ...(standUpCheck === undefined ? {} : { standUpCheck }),
    });
  } catch (cause) {
    if (cause instanceof EncounterHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] event failed", cause);
    return NextResponse.json(
      { message: "Não foi possível aplicar o evento" },
      { status: 500 },
    );
  }
}

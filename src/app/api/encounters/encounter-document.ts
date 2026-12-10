import { cloneNullifySuppression } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { cloneConcentrationWeakenRecord } from "@/modules/power-uses/domain/concentration-weaken-ledger";
import { clonePowerConcentrationAfflictions } from "@/modules/power-uses/domain/concentration-affliction-ledger";
import type { EncounterState } from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";
import type {
  EncounterDocument,
  EncounterNaturalDamageRecoverySummary,
} from "@/services/repository/encounter-repo";

function serializePublicEncounterState(state: EncounterState): EncounterState {
  if (state?.concentrationAfflictions === undefined && state?.concentrationWeakens === undefined && state?.nullifySuppressions === undefined)
    return state;
  return {
    ...state,
    ...(state.concentrationAfflictions === undefined ? {} : {
      concentrationAfflictions: clonePowerConcentrationAfflictions(state.concentrationAfflictions),
    }),
    ...(state.concentrationWeakens === undefined ? {} : {
      concentrationWeakens: state.concentrationWeakens.map(cloneConcentrationWeakenRecord),
    }),
    ...(state.nullifySuppressions === undefined ? {} : {
      nullifySuppressions: state.nullifySuppressions.map(cloneNullifySuppression),
    }),
  };
}

function toDate(value: unknown): Date {
  if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof value.toDate === "function"
  ) {
    return value.toDate();
  }
  return value instanceof Date ? value : new Date(String(value ?? Date.now()));
}

export function mapStoredEncounter(
  id: string,
  data: Record<string, unknown>,
): EncounterDocument {
  return {
    id,
    adminId: String(data.adminId ?? ""),
    title: String(data.title ?? "Encontro"),
    participantUserIds: Array.isArray(data.participantUserIds)
      ? data.participantUserIds.filter(
          (value): value is string => typeof value === "string",
        )
      : [],
    ...(data.tabletop === true ? { tabletop: true as const } : {}),
    ...(data.tabletop === true && data.hiddenFromOtherAdmins === true ? { hiddenFromOtherAdmins: true as const } : {}),
    state: serializePublicEncounterState(data.state as EncounterState),
    ...(data.session === undefined
      ? {}
      : { session: data.session as SessionState }),
    status: data.status === "ended" ? "ended" : "active",
    version: Number(data.version ?? 1),
    ...(data.vehicleCollisionLedger &&
    typeof data.vehicleCollisionLedger === "object" &&
    !Array.isArray(data.vehicleCollisionLedger)
      ? {
          vehicleCollisionLedger:
            data.vehicleCollisionLedger as EncounterDocument["vehicleCollisionLedger"],
        }
      : {}),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    ...(data.naturalDamageRecoveryLedger !== undefined &&
    data.naturalDamageRecoveryLedger !== null &&
    typeof data.naturalDamageRecoveryLedger === "object" &&
    !Array.isArray(data.naturalDamageRecoveryLedger)
      ? {
          naturalDamageRecoveryLedger:
            data.naturalDamageRecoveryLedger as Readonly<
              Record<string, EncounterNaturalDamageRecoverySummary>
            >,
        }
      : {}),
  };
}

export function serializeEncounter(document: EncounterDocument) {
  const serialized = { ...document };
  delete serialized.naturalDamageRecoveryLedger;
  return {
    ...serialized,
    state: serializePublicEncounterState(serialized.state),
    createdAt: serialized.createdAt.toISOString(),
    updatedAt: serialized.updatedAt.toISOString(),
  };
}

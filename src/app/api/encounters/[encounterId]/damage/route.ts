import { projectOwnAttackDice, publishOwnAttackDice } from "../../actor-attack-dice";
import { prepareCombatAudit } from "../../combat-audit";
import type { Transaction } from "firebase-admin/firestore";
import { authorizeGmActiveTurnSheet, readGmTurnVersion, readOptionalGmTabletopSheet, TABLETOP_GM_SHEET_UNAVAILABLE } from "@/lib/tabletop-gm-active-sheet";
import { adjudicateCounteringInterrupt } from "@/modules/encounter-countering/countering-interrupt-ledger";
import { readCounteringDeclarationAuthority, readCounteringInterruptAuthority } from "../../hosted-countering-authority";
import { assertTableAccess } from "../../private-table-access";
import { settleHostedEnhancedTraitSession } from "../../hosted-enhanced-traits";
import { settleHostedImmortality } from "../../hosted-immortality";
import { reconcileSustainedEncounterEffects } from "@/modules/encounter-session-state/application/reconcile-sustained-personal-effects";
import { listEncounterMapParticipantIds } from "@/modules/encounter-state";
import { parseRicochetSelection } from "@/modules/encounter-session-state/application/ricochet-selection";
import { isPendingCounteringInterruptLive } from "@/modules/encounter-countering/resolve-countering-interrupt";
import type { Power } from "@/modules/powers";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import {
  findCounteringDamageReplay,
  isCounteringDeclarationCurrent,
  replaceCounteringDeclaration,
  requireCounteringDeclaration,
  sameCounteringDescriptors,
} from "@/modules/encounter-countering/countering-declaration";
import {
  applyApprovedCounteringInterrupt,
  findApprovedCounteringInterrupt,
} from "@/modules/encounter-countering/countering-interrupt-ledger";
import type { DirectDamageCounteringHook } from "@/modules/encounter-session-state/application/execute-character-damage-attack";
import { createRetryStableD20 } from "@/modules/check-resolution/application/retry-stable-d20";
import { getAttackTradeoffCaps, readAttackTradeoffSubmission } from "@/modules/advantages/domain/attack-tradeoff";
import { listChargeMovementModes } from "@/modules/encounter-session-state/application/prepare-ground-charge";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { projectEncounterPowerOptions } from "@/modules/encounter-session-state/application/project-encounter-power-options";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import {
  resolveConfiguredInterposerIds,
} from "@/modules/encounter-session-state/application/interpose-damage";
import { projectDynamicPowers } from "@/modules/power-uses/domain/dynamic-alternate-effects";
import { prepareEncounterArchiveCapture } from "@/lib/encounter-archive/storage";
import { after, NextResponse } from "next/server";
import { canUseOwnLinkedAction, hasLinkedActionAccess } from "@/lib/own-linked-action-access";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { hasPowerAttackAdvantage } from "@/modules/advantages";
import {
  getActiveEncounterParticipantIdForUser,
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  executeCharacterDamageAttack,
  executeCharacterDamageArea,
  executeCharacterDamageCloseConeArea,
  executeCharacterDamageCloseLineArea,
  executeCharacterDamageRangedArea,
  executeCharacterDamageRangedLineArea,
  executeCharacterDamagePerceptionArea,
  executeCharacterDamagePerceptionLineArea,
  executeCharacterDamageMultiattack,
  executeCharacterDamageSecondary,
  executeCharacterDamageSplit,
  executeInanimateObjectDamageAttack,
  executeVehicleDamageAttack,
  listVehicleDamageTargets,
  listCharacterDamageAttackOptions,
  listCharacterDamageAreaOptions,
  listCharacterDamageCloseConeAreaOptions,
  listCharacterDamageCloseLineAreaOptions,
  listCharacterDamageRangedAreaOptions,
  listCharacterDamageRangedLineAreaOptions,
  listCharacterDamagePerceptionAreaOptions,
  listCharacterDamagePerceptionLineAreaOptions,
  listCharacterDamageMultiattackOptions,
  listCharacterDamageSecondaryOptions,
  listCharacterDamageSplitOptions,
} from "@/modules/encounter-session-state";
import type { SessionState } from "@/modules/session-state";
import type {
  EncounterDamageAttackOptions,
  EncounterDocument,
  ExecuteEncounterDamageAreaInput,
  ExecuteEncounterDamageCloseConeAreaInput,
  ExecuteEncounterDamageCloseLineAreaInput,
  ExecuteEncounterDamageRangedAreaInput,
  ExecuteEncounterDamageRangedLineAreaInput,
  ExecuteEncounterDamagePerceptionAreaInput,
  ExecuteEncounterDamagePerceptionLineAreaInput,
  ExecuteEncounterDamageInput,
  ExecuteEncounterDamageVehicleInput,
  ExecuteEncounterDamageObjectInput,
  ExecuteEncounterDamageMultiattackInput,
  ExecuteEncounterDamageSecondaryInput,
  ExecuteEncounterDamageSplitInput,
} from "@/services/repository/encounter-repo";

export const runtime = "nodejs";

class EncounterDamageHttpError extends Error {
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

function mapStoredEncounter(
  id: string,
  data: FirebaseFirestore.DocumentData,
): EncounterDocument {
  return {
    id,
    adminId: String(data.adminId ?? ""),
    ...(data.tabletop === true ? { tabletop: true as const } : {}),
    title: String(data.title ?? "Encontro"),
    participantUserIds: Array.isArray(data.participantUserIds)
      ? data.participantUserIds.filter(
          (value: unknown): value is string => typeof value === "string",
        )
      : [],
    state: data.state as EncounterState,
    ...(data.session === undefined
      ? {}
      : { session: data.session as SessionState }),
    status: data.status === "ended" ? "ended" : "active",
    version: Number(data.version ?? 1),
    createdAt: data.createdAt?.toDate?.() ?? new Date(),
    updatedAt: data.updatedAt?.toDate?.() ?? new Date(),
  };
}

function serializeEncounter(document: EncounterDocument) {
  return {
    ...document,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}

function requiredText(value: unknown, message: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
  return value.trim();
}

function hasExactFields(value: object, fields: readonly string[]): boolean {
  return (
    Object.keys(value).length === fields.length &&
    Object.keys(value).every((field) => fields.includes(field)) &&
    fields.every((field) => Object.prototype.hasOwnProperty.call(value, field))
  );
}

function parseDamageAreaPosition(
  value: unknown,
  message: string,
): { x: number; y: number } {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    !hasExactFields(value, ["x", "y"])
  ) {
    throw new Error(message);
  }
  const position = value as { x: unknown; y: unknown };
  if (
    typeof position.x !== "number" ||
    typeof position.y !== "number" ||
    !Number.isSafeInteger(position.x) ||
    !Number.isSafeInteger(position.y)
  ) {
    throw new Error(message);
  }
  return { x: position.x, y: position.y };
}

function parseDamageAreaDirection(
  value: unknown,
  message: string,
): { x: number; y: number } {
  const direction = parseDamageAreaPosition(value, message);
  if (direction.x === 0 && direction.y === 0) {
    throw new Error(message);
  }
  return direction;
}

function parseDamagePerceptionSelection(
  value: unknown,
  message: string,
): { mode: "selective"; targetIds: string[] } | undefined {
  if (value === undefined) return undefined;
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    !hasExactFields(value, ["mode", "targetIds"])
  ) {
    throw new Error(message);
  }
  const selection = value as { mode: unknown; targetIds: unknown };
  if (selection.mode !== "selective" || !Array.isArray(selection.targetIds)) {
    throw new Error(message);
  }
  const targetIds = selection.targetIds.map((targetId) =>
    requiredText(targetId, message),
  );
  if (new Set(targetIds).size !== targetIds.length) {
    throw new Error(message);
  }
  return { mode: "selective", targetIds };
}

function parseDamageInput(value: unknown): ExecuteEncounterDamageInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Entrada do ataque de Dano inválida");
  }
  const input = value as Record<string, unknown>;
  const powerId = requiredText(
    input.powerId,
    "O poder do ataque é obrigatório",
  );
  const effectId = requiredText(
    input.effectId,
    "O efeito do ataque é obrigatório",
  );
  if (input.mode === "vehicle") {
    const allowedFields = new Set([
      "powerId",
      "effectId",
      "targetId",
      "vehicleAssetId",
      "mode",
      "damageMode",
    ]);
    if (!hasExactFields(input, [...allowedFields])) {
      throw new Error("O ataque contra veículo contém campos inválidos");
    }
    if (
      input.damageMode !== "feature-loss" &&
      input.damageMode !== "circumstance-penalty"
    ) {
      throw new Error("O modo de dano do veículo é inválido");
    }
    return {
      powerId,
      effectId,
      targetId: requiredText(
        input.targetId,
        "O alvo do ataque contra veículo é obrigatório",
      ),
      vehicleAssetId: requiredText(
        input.vehicleAssetId,
        "O asset do veículo é obrigatório",
      ),
      mode: "vehicle",
      damageMode: input.damageMode,
    } satisfies ExecuteEncounterDamageVehicleInput;
  }
  if (input.mode === "object") {
    const allowedFields = new Set([
      "powerId",
      "effectId",
      "targetId",
      "mode",
      "objectAttackMode",
      "intent",
    ]);
    if (!hasExactFields(input, [...allowedFields])) {
      throw new Error("O ataque contra objeto contém campos inválidos");
    }
    if (
      input.objectAttackMode !== "finishing-routine" &&
      input.objectAttackMode !== "finishing-normal" &&
      input.objectAttackMode !== "smash"
    ) {
      throw new Error("O modo do ataque contra objeto é inválido");
    }
    if (input.intent !== "damage" && input.intent !== "bend-break-destroy") {
      throw new Error("A intenção de dano contra objeto é inválida");
    }
    return {
      powerId,
      effectId,
      targetId: requiredText(
        input.targetId,
        "O alvo do ataque contra objeto é obrigatório",
      ),
      mode: "object",
      objectAttackMode: input.objectAttackMode,
      intent: input.intent,
    } satisfies ExecuteEncounterDamageObjectInput;
  }
  if (input.mode === "area-perception-line") {
    const allowedFields = new Set([
      "powerId",
      "effectId",
      "mode",
      "geometry",
      "perception",
      "selection",
    ]);
    if (
      Object.keys(input).some((field) => !allowedFields.has(field)) ||
      ["powerId", "effectId", "mode", "geometry", "perception"].some(
        (field) => !Object.prototype.hasOwnProperty.call(input, field),
      )
    ) {
      throw new Error(
        "O Dano em Área Line por Percepção contém campos não permitidos",
      );
    }
    if (
      !input.geometry ||
      typeof input.geometry !== "object" ||
      Array.isArray(input.geometry) ||
      !hasExactFields(input.geometry, ["shape", "origin", "direction"])
    ) {
      throw new Error(
        "A geometria do Dano em Área Line por Percepção é inválida",
      );
    }
    const geometry = input.geometry as {
      shape: unknown;
      origin: unknown;
      direction: unknown;
    };
    if (geometry.shape !== "line") {
      throw new Error("A forma do Dano em Área Line por Percepção é inválida");
    }
    const origin = parseDamageAreaPosition(
      geometry.origin,
      "A origem do Dano em Área Line por Percepção é inválida",
    );
    const direction = parseDamageAreaDirection(
      geometry.direction,
      "A direção do Dano em Área Line por Percepção é inválida",
    );
    if (
      !input.perception ||
      typeof input.perception !== "object" ||
      Array.isArray(input.perception) ||
      !hasExactFields(input.perception, [
        "sense",
        "originPerceived",
        "targetEvidence",
      ])
    ) {
      throw new Error(
        "A evidência do Dano em Área Line por Percepção é inválida",
      );
    }
    const perception = input.perception as {
      sense: unknown;
      originPerceived: unknown;
      targetEvidence: unknown;
    };
    if (perception.originPerceived !== true) {
      throw new Error(
        "A origem do Dano em Área Line por Percepção deve ser percebida",
      );
    }
    if (!Array.isArray(perception.targetEvidence)) {
      throw new Error(
        "A evidência de alvos do Dano em Área Line por Percepção é inválida",
      );
    }
    const sense = requiredText(
      perception.sense,
      "O sentido do Dano em Área Line por Percepção é obrigatório",
    );
    const targetEvidence = perception.targetEvidence.map((value) => {
      if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value) ||
        !hasExactFields(value, ["targetId", "sense", "targetPointPerceived"])
      ) {
        throw new Error(
          "A evidência de alvo do Dano em Área Line por Percepção é inválida",
        );
      }
      const evidence = value as {
        targetId: unknown;
        sense: unknown;
        targetPointPerceived: unknown;
      };
      if (evidence.targetPointPerceived !== true) {
        throw new Error(
          "A evidência de alvo do Dano em Área Line por Percepção é inválida",
        );
      }
      return {
        targetId: requiredText(
          evidence.targetId,
          "O alvo da evidência do Dano em Área Line por Percepção é obrigatório",
        ),
        sense: requiredText(
          evidence.sense,
          "O sentido da evidência do Dano em Área Line por Percepção é obrigatório",
        ),
        targetPointPerceived: true as const,
      };
    });
    const selection = parseDamagePerceptionSelection(
      input.selection,
      "A seleção do Dano em Área Line por Percepção é inválida",
    );
    return {
      powerId,
      effectId,
      mode: "area-perception-line",
      geometry: { shape: "line", origin, direction },
      perception: {
        sense,
        originPerceived: true,
        targetEvidence,
      },
      ...(selection === undefined ? {} : { selection }),
    } satisfies ExecuteEncounterDamagePerceptionLineAreaInput;
  }
  if (input.mode === "area-perception") {
    const allowedFields = new Set([
      "powerId",
      "effectId",
      "mode",
      "geometry",
      "perception",
      "selection",
    ]);
    if (
      Object.keys(input).some((field) => !allowedFields.has(field)) ||
      ["powerId", "effectId", "mode", "geometry", "perception"].some(
        (field) => !Object.prototype.hasOwnProperty.call(input, field),
      )
    ) {
      throw new Error(
        "O Dano em Área por Percepção contém campos não permitidos",
      );
    }
    if (
      !input.geometry ||
      typeof input.geometry !== "object" ||
      Array.isArray(input.geometry) ||
      !hasExactFields(input.geometry, ["shape", "origin"])
    ) {
      throw new Error("A geometria do Dano em Área por Percepção é inválida");
    }
    const geometry = input.geometry as {
      shape: unknown;
      origin: unknown;
    };
    if (geometry.shape !== "burst") {
      throw new Error("A forma do Dano em Área por Percepção é inválida");
    }
    const origin = parseDamageAreaPosition(
      geometry.origin,
      "A origem do Dano em Área por Percepção é inválida",
    );
    if (
      !input.perception ||
      typeof input.perception !== "object" ||
      Array.isArray(input.perception) ||
      !hasExactFields(input.perception, [
        "sense",
        "originPerceived",
        "targetEvidence",
      ])
    ) {
      throw new Error("A evidência do Dano em Área por Percepção é inválida");
    }
    const perception = input.perception as {
      sense: unknown;
      originPerceived: unknown;
      targetEvidence: unknown;
    };
    if (perception.originPerceived !== true) {
      throw new Error(
        "A origem do Dano em Área por Percepção deve ser percebida",
      );
    }
    if (!Array.isArray(perception.targetEvidence)) {
      throw new Error(
        "A evidência de alvos do Dano em Área por Percepção é inválida",
      );
    }
    const sense = requiredText(
      perception.sense,
      "O sentido do Dano em Área por Percepção é obrigatório",
    );
    const targetEvidence = perception.targetEvidence.map((value) => {
      if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value) ||
        !hasExactFields(value, ["targetId", "sense", "targetPointPerceived"])
      ) {
        throw new Error(
          "A evidência de alvo do Dano em Área por Percepção é inválida",
        );
      }
      const evidence = value as {
        targetId: unknown;
        sense: unknown;
        targetPointPerceived: unknown;
      };
      if (evidence.targetPointPerceived !== true) {
        throw new Error(
          "A evidência de alvo do Dano em Área por Percepção é inválida",
        );
      }
      return {
        targetId: requiredText(
          evidence.targetId,
          "O alvo da evidência do Dano em Área por Percepção é obrigatório",
        ),
        sense: requiredText(
          evidence.sense,
          "O sentido da evidência do Dano em Área por Percepção é obrigatório",
        ),
        targetPointPerceived: true as const,
      };
    });
    const selection = parseDamagePerceptionSelection(
      input.selection,
      "A seleção do Dano em Área por Percepção é inválida",
    );
    return {
      powerId,
      effectId,
      mode: "area-perception",
      geometry: { shape: "burst", origin },
      perception: {
        sense,
        originPerceived: true,
        targetEvidence,
      },
      ...(selection === undefined ? {} : { selection }),
    } satisfies ExecuteEncounterDamagePerceptionAreaInput;
  }
  if (input.mode === "area-close-cone") {
    const allowedFields = new Set(["powerId", "effectId", "mode", "geometry"]);
    if (!hasExactFields(input, [...allowedFields])) {
      throw new Error("O Dano Close em Área Cone contém campos não permitidos");
    }
    if (
      !input.geometry ||
      typeof input.geometry !== "object" ||
      Array.isArray(input.geometry) ||
      !hasExactFields(input.geometry, ["shape", "direction"])
    ) {
      throw new Error("A geometria do Dano Close em Área Cone é inválida");
    }
    const geometry = input.geometry as {
      shape: unknown;
      direction: unknown;
    };
    if (geometry.shape !== "cone") {
      throw new Error("A forma do Dano Close em Área Cone é inválida");
    }
    return {
      powerId,
      effectId,
      mode: "area-close-cone",
      geometry: {
        shape: "cone",
        direction: parseDamageAreaDirection(
          geometry.direction,
          "A direção do Dano Close em Área Cone é inválida",
        ),
      },
    } satisfies ExecuteEncounterDamageCloseConeAreaInput;
  }
  if (input.mode === "area-close-line") {
    const allowedFields = new Set(["powerId", "effectId", "mode", "geometry"]);
    if (!hasExactFields(input, [...allowedFields])) {
      throw new Error("O Dano Close em Área Line contém campos não permitidos");
    }
    if (
      !input.geometry ||
      typeof input.geometry !== "object" ||
      Array.isArray(input.geometry) ||
      !hasExactFields(input.geometry, ["shape", "direction"])
    ) {
      throw new Error("A geometria do Dano Close em Área Line é inválida");
    }
    const geometry = input.geometry as {
      shape: unknown;
      direction: unknown;
    };
    if (geometry.shape !== "line") {
      throw new Error("A forma do Dano Close em Área Line é inválida");
    }
    return {
      powerId,
      effectId,
      mode: "area-close-line",
      geometry: {
        shape: "line",
        direction: parseDamageAreaDirection(
          geometry.direction,
          "A direção do Dano Close em Área Line é inválida",
        ),
      },
    } satisfies ExecuteEncounterDamageCloseLineAreaInput;
  }
  if (input.mode === "area-burst") {
    const allowedFields = new Set(["powerId", "effectId", "mode"]);
    if (Object.keys(input).some((field) => !allowedFields.has(field))) {
      throw new Error("O Dano em Área contém campos não permitidos");
    }
    if (Object.keys(input).length !== allowedFields.size) {
      throw new Error("O Dano em Área exige poder, efeito e modo");
    }
    return {
      powerId,
      effectId,
      mode: "area-burst",
    } satisfies ExecuteEncounterDamageAreaInput;
  }
  if (input.mode === "area-ranged-burst") {
    const allowedFields = new Set(["powerId", "effectId", "mode", "geometry"]);
    if (!hasExactFields(input, [...allowedFields])) {
      throw new Error("O Dano Ranged em Área contém campos não permitidos");
    }
    if (
      !input.geometry ||
      typeof input.geometry !== "object" ||
      Array.isArray(input.geometry) ||
      !hasExactFields(input.geometry, ["shape", "origin"])
    ) {
      throw new Error("A geometria do Dano Ranged em Área é inválida");
    }
    const geometry = input.geometry as {
      shape: unknown;
      origin: unknown;
    };
    if (geometry.shape !== "burst") {
      throw new Error("A forma do Dano Ranged em Área é inválida");
    }
    return {
      powerId,
      effectId,
      mode: "area-ranged-burst",
      geometry: {
        shape: "burst",
        origin: parseDamageAreaPosition(
          geometry.origin,
          "A origem do Dano Ranged em Área é inválida",
        ),
      },
    } satisfies ExecuteEncounterDamageRangedAreaInput;
  }
  if (input.mode === "area-ranged-line") {
    const allowedFields = new Set(["powerId", "effectId", "mode", "geometry"]);
    if (!hasExactFields(input, [...allowedFields])) {
      throw new Error(
        "O Dano Ranged em Área Line contém campos não permitidos",
      );
    }
    if (
      !input.geometry ||
      typeof input.geometry !== "object" ||
      Array.isArray(input.geometry) ||
      !hasExactFields(input.geometry, ["shape", "origin", "direction"])
    ) {
      throw new Error("A geometria do Dano Ranged em Área Line é inválida");
    }
    const geometry = input.geometry as {
      shape: unknown;
      origin: unknown;
      direction: unknown;
    };
    if (geometry.shape !== "line") {
      throw new Error("A forma do Dano Ranged em Área Line é inválida");
    }
    return {
      powerId,
      effectId,
      mode: "area-ranged-line",
      geometry: {
        shape: "line",
        origin: parseDamageAreaPosition(
          geometry.origin,
          "A origem do Dano Ranged em Área Line é inválida",
        ),
        direction: parseDamageAreaDirection(
          geometry.direction,
          "A direção do Dano Ranged em Área Line é inválida",
        ),
      },
    } satisfies ExecuteEncounterDamageRangedLineAreaInput;
  }
  if (input.mode === "secondary") {
    const allowedFields = new Set(["powerId", "effectId", "targetId", "mode"]);
    if (Object.keys(input).some((field) => !allowedFields.has(field))) {
      throw new Error(
        "O Dano com Efeito Secundário contém campos não permitidos",
      );
    }
    if (Object.keys(input).length !== allowedFields.size) {
      throw new Error(
        "O Dano com Efeito Secundário exige poder, efeito, alvo e modo",
      );
    }
    return {
      powerId,
      effectId,
      targetId: requiredText(
        input.targetId,
        "O alvo do Dano com Efeito Secundário é obrigatório",
      ),
      mode: "secondary",
    } satisfies ExecuteEncounterDamageSecondaryInput;
  }
  if (input.mode === "split") {
    const allowedFields = new Set([
      "powerId",
      "effectId",
      "targetIds",
      "targetRanks",
      "mode",
      "powerAttackPenalty",
    ]);
    if (Object.keys(input).some((field) => !allowedFields.has(field))) {
      throw new Error("O Dano Dividido contém campos não permitidos");
    }
    if (
      ["powerId", "effectId", "targetIds", "targetRanks", "mode"].some(
        (field) => !Object.prototype.hasOwnProperty.call(input, field),
      )
    ) {
      throw new Error(
        "O Dano Dividido exige poder, efeito, alvos, graduações e modo",
      );
    }
    if (
      input.powerAttackPenalty !== undefined &&
      (typeof input.powerAttackPenalty !== "number" ||
        !Number.isInteger(input.powerAttackPenalty) ||
        input.powerAttackPenalty < 0 ||
        input.powerAttackPenalty > 5)
    ) {
      throw new Error("A penalidade de Ataque Poderoso é inválida");
    }
    if (
      !Array.isArray(input.targetIds) ||
      input.targetIds.some(
        (targetId) => typeof targetId !== "string" || targetId.trim() === "",
      )
    ) {
      throw new Error("Os alvos do Dano Dividido são inválidos");
    }
    if (
      !Array.isArray(input.targetRanks) ||
      input.targetRanks.some(
        (rank) =>
          typeof rank !== "number" || !Number.isInteger(rank) || rank < 1,
      )
    ) {
      throw new Error("As graduações do Dano Dividido são inválidas");
    }
    return {
      powerId,
      effectId,
      targetIds: input.targetIds.map((targetId) => targetId.trim()),
      targetRanks: input.targetRanks,
      mode: "split",
      ...(input.powerAttackPenalty === undefined
        ? {}
        : { powerAttackPenalty: input.powerAttackPenalty }),
    } satisfies ExecuteEncounterDamageSplitInput;
  }
  if (input.mode === "multiattack") {
    const allowedFields = new Set([
      "powerId",
      "effectId",
      "targetIds",
      "mode",
      "powerAttackPenalty",
    ]);
    const requiredFields = ["powerId", "effectId", "targetIds", "mode"];
    if (
      Object.keys(input).some((field) => !allowedFields.has(field)) ||
      requiredFields.some(
        (field) => !Object.prototype.hasOwnProperty.call(input, field),
      )
    ) {
      throw new Error("O Multiataque contém campos não permitidos");
    }
    if (
      input.powerAttackPenalty !== undefined &&
      (typeof input.powerAttackPenalty !== "number" ||
        !Number.isInteger(input.powerAttackPenalty) ||
        input.powerAttackPenalty < 0 ||
        input.powerAttackPenalty > 5)
    ) {
      throw new Error("A penalidade de Ataque Poderoso é inválida");
    }
    if (
      !Array.isArray(input.targetIds) ||
      input.targetIds.some(
        (targetId) => typeof targetId !== "string" || targetId.trim() === "",
      )
    ) {
      throw new Error("Os alvos do Multiataque são inválidos");
    }
    return {
      powerId,
      effectId,
      targetIds: input.targetIds.map((targetId) => targetId.trim()),
      ...(input.powerAttackPenalty === undefined
        ? {}
        : { powerAttackPenalty: input.powerAttackPenalty }),
      mode: "multiattack",
    } satisfies ExecuteEncounterDamageMultiattackInput;
  }

  const allowedFields = new Set([
    "powerId",
    "effectId",
    "targetId",
    "powerAttackPenalty",
    "attackTradeoff",
    "attackTradeoffVersion",
    "extraEffortBonusVersion",
    "chargeDestination",
    "chargeMode",
    "counteringDeclarationId",
    "ricochet",
    "minionRoutineVersion",
  ]);
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    throw new Error("O ataque de Dano contém campos não permitidos");
  }
  if (
    ["powerId", "effectId", "targetId"].some(
      (field) => !Object.prototype.hasOwnProperty.call(input, field),
    )
  ) {
    throw new Error("O ataque de Dano exige poder, efeito e alvo");
  }
  if (
    input.powerAttackPenalty !== undefined &&
    (typeof input.powerAttackPenalty !== "number" ||
      !Number.isInteger(input.powerAttackPenalty) ||
      input.powerAttackPenalty < 0 ||
      input.powerAttackPenalty > 5)
  ) {
    throw new Error("A penalidade de Ataque Poderoso é inválida");
  }
  const counteringDeclarationId = input.counteringDeclarationId;
  if (counteringDeclarationId !== undefined &&
      (typeof counteringDeclarationId !== "string" || !/^[a-zA-Z0-9_-]{1,96}$/.test(counteringDeclarationId) ||
       input.chargeDestination !== undefined || input.extraEffortBonusVersion !== undefined)) {
    throw new Error("O anúncio só pode ser usado no ataque direto indicado, sem Investida ou bônus imediato.");
  }
  const ricochet = input.ricochet === undefined ? undefined : parseRicochetSelection(input.ricochet);
  if (ricochet && (input.chargeDestination !== undefined || counteringDeclarationId !== undefined ||
      input.extraEffortBonusVersion !== undefined))
    throw new Error("O ricochete não se combina com Investida, anúncio ou Bônus de Esforço Extra.");
  const minionRoutineVersion = input.minionRoutineVersion;
  if (minionRoutineVersion !== undefined && (typeof minionRoutineVersion !== "number" ||
      !Number.isSafeInteger(minionRoutineVersion) || minionRoutineVersion < 1 ||
      input.chargeDestination !== undefined || input.extraEffortBonusVersion !== undefined ||
      counteringDeclarationId !== undefined || ricochet !== undefined))
    throw new Error("Ataque de rotina exige uma versão válida e um ataque direto sem manobra especial.");
  const chargeMode = input.chargeMode;
  if (chargeMode !== undefined && ((chargeMode !== "ground" && chargeMode !== "flight") || input.chargeDestination === undefined))
    throw new Error("Modo de Investida inválido ou sem destino.");
  return {
    ...(minionRoutineVersion === undefined ? {} : { minionRoutineVersion }),
    ...readAttackTradeoffSubmission(input),
    powerId,
    effectId,
    targetId: requiredText(input.targetId, "O alvo do ataque é obrigatório"),
    ...(counteringDeclarationId === undefined ? {} : { counteringDeclarationId }),
    ...(ricochet === undefined ? {} : { ricochet }),
    ...parseExtraEffortBonusVersion(input.extraEffortBonusVersion),
    ...(chargeMode === undefined ? {} : { chargeMode }),
    ...(input.chargeDestination === undefined
      ? {}
      : {
          chargeDestination: parseDamageAreaPosition(
            input.chargeDestination,
            "Destino da Investida inválido.",
          ),
        }),
    ...(input.powerAttackPenalty === undefined
      ? {}
      : { powerAttackPenalty: input.powerAttackPenalty }),
  };
}

function parseExtraEffortBonusVersion(value: unknown): {
  extraEffortBonusVersion?: number;
} {
  if (value === undefined) return {};
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error("Versão do encontro inválida para Esforço Extra.");
  }
  return { extraEffortBonusVersion: value };
}

function isMultiattackInput(
  input: ExecuteEncounterDamageInput,
): input is ExecuteEncounterDamageMultiattackInput {
  return "mode" in input && input.mode === "multiattack";
}

function isObjectInput(
  input: ExecuteEncounterDamageInput,
): input is ExecuteEncounterDamageObjectInput {
  return "mode" in input && input.mode === "object";
}

function isAreaInput(
  input: ExecuteEncounterDamageInput,
): input is ExecuteEncounterDamageAreaInput {
  return "mode" in input && input.mode === "area-burst";
}

function isAreaCloseConeInput(
  input: ExecuteEncounterDamageInput,
): input is ExecuteEncounterDamageCloseConeAreaInput {
  return "mode" in input && input.mode === "area-close-cone";
}

function isAreaCloseLineInput(
  input: ExecuteEncounterDamageInput,
): input is ExecuteEncounterDamageCloseLineAreaInput {
  return "mode" in input && input.mode === "area-close-line";
}

function isAreaRangedInput(
  input: ExecuteEncounterDamageInput,
): input is ExecuteEncounterDamageRangedAreaInput {
  return "mode" in input && input.mode === "area-ranged-burst";
}

function isAreaRangedLineInput(
  input: ExecuteEncounterDamageInput,
): input is ExecuteEncounterDamageRangedLineAreaInput {
  return "mode" in input && input.mode === "area-ranged-line";
}

function isAreaPerceptionLineInput(
  input: ExecuteEncounterDamageInput,
): input is ExecuteEncounterDamagePerceptionLineAreaInput {
  return "mode" in input && input.mode === "area-perception-line";
}

function isAreaPerceptionInput(
  input: ExecuteEncounterDamageInput,
): input is ExecuteEncounterDamagePerceptionAreaInput {
  return "mode" in input && input.mode === "area-perception";
}

function isSecondaryInput(
  input: ExecuteEncounterDamageInput,
): input is ExecuteEncounterDamageSecondaryInput {
  return "mode" in input && input.mode === "secondary";
}

function isSplitInput(
  input: ExecuteEncounterDamageInput,
): input is ExecuteEncounterDamageSplitInput {
  return "mode" in input && input.mode === "split";
}

function assertActionContext(
  current: EncounterDocument,
  userId: string,
  isAdministrator: boolean,
): asserts current is EncounterDocument & { session: SessionState } {
  if (current.status !== "active") {
    throw new EncounterDamageHttpError(409, "O encontro não está ativo");
  }
  assertCombatSession(current);
  const actorId = getActiveEncounterParticipantIdForUser(current.state, userId);
  if (!actorId) {
    throw new EncounterDamageHttpError(
      403,
      "Somente o participante do turno atual pode executar o ataque",
    );
  }
  if (!canUseOwnLinkedAction(current, userId, isAdministrator)) {
    throw new EncounterDamageHttpError(403, "Participante fora do encontro");
  }
  const actor = current.state.participants[actorId];
  if (!actor?.characterId) {
    throw new EncounterDamageHttpError(
      409,
      "O participante ativo não possui uma ficha vinculada",
    );
  }
  if (!current.session.participants[actorId]) {
    throw new EncounterDamageHttpError(
      409,
      "O participante ativo não possui estado de sessão",
    );
  }
}

function assertCombatSession(current: EncounterDocument): asserts current is EncounterDocument & { session: SessionState } {
  if (!current.session) throw new EncounterDamageHttpError(409, "Este encontro legado não possui estado de combate persistido");
}

const damageFailure = (status: number, message: string) => new EncounterDamageHttpError(status, message);

function getTargetOptions(
  current: EncounterDocument & { session: SessionState },
  actorId: string,
): EncounterDamageAttackOptions["targets"] {
  return current.state.initiativeOrder.flatMap((participantId) => {
    if (participantId === actorId) return [];
    const participant = current.state.participants[participantId];
    if (!participant?.characterId) return [];
    if (!current.session.participants[participantId]) return [];
    return [{ participantId, label: participant.label }];
  });
}

function getObjectTargetOptions(
  current: EncounterDocument & { session: SessionState },
): EncounterDamageAttackOptions["objectTargets"] {
  return listEncounterMapParticipantIds(current.state).flatMap<
    EncounterDamageAttackOptions["objectTargets"][number]
  >(
    (
      participantId,
    ): EncounterDamageAttackOptions["objectTargets"][number][] => {
      const participant = current.state.participants[participantId];
      const sessionParticipant = current.session.participants[participantId];
      if (
        participant?.kind !== "object" ||
        sessionParticipant?.kind !== "object"
      ) {
        return [];
      }
      const holderId = participant.heldByParticipantId;
      if (holderId === undefined) {
        return [
          {
            participantId,
            label: participant.label,
            objectAttackModes: [
              "finishing-routine",
              "finishing-normal",
            ] as const,
          },
        ];
      }
      const holder = current.state.participants[holderId];
      if (
        holder === undefined ||
        holder.kind === "object" ||
        holder.characterId === undefined ||
        current.session.participants[holderId] === undefined
      ) {
        return [];
      }
      return [
        {
          participantId,
          label: participant.label,
          objectAttackModes: ["smash"] as const,
          heldByParticipantId: holderId,
          ...(participant.objectAttachment === undefined
            ? {}
            : { objectAttachment: participant.objectAttachment }),
          holderLabel: holder.label,
        },
      ];
    },
  );
}

function getAreaTargetIds(
  current: EncounterDocument & { session: SessionState },
  actorId: string,
): string[] {
  return current.state.initiativeOrder.filter((participantId) => {
    if (participantId === actorId) return false;
    const participant = current.state.participants[participantId];
    const sessionParticipant = current.session.participants[participantId];
    return (
      participant?.characterId !== undefined &&
      sessionParticipant !== undefined &&
      sessionParticipant.kind !== "object"
    );
  });
}

function getAreaPerceptionTargetIds(
  current: EncounterDocument & { session: SessionState },
): string[] {
  return current.state.initiativeOrder.filter((participantId) => {
    const participant = current.state.participants[participantId];
    const sessionParticipant = current.session.participants[participantId];
    return (
      participant?.characterId !== undefined &&
      sessionParticipant !== undefined &&
      sessionParticipant.kind !== "object"
    );
  });
}

function getAreaPerceptionTargetOptions(
  current: EncounterDocument & { session: SessionState },
): EncounterDamageAttackOptions["areaPerceptionTargets"] {
  return getAreaPerceptionTargetIds(current).flatMap((participantId) => {
    const participant = current.state.participants[participantId];
    return participant === undefined
      ? []
      : [{ participantId, label: participant.label }];
  });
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
    const gmTurnVersion = readGmTurnVersion(request, damageFailure);
    const encounterRef = db.collection("encounters").doc(encounterId);
    const readOptions = async (transaction?: Transaction) => {
      const encounterSnapshot = transaction ? await transaction.get(encounterRef) : await encounterRef.get();
      if (!encounterSnapshot.exists) throw new EncounterDamageHttpError(404, "Encontro não encontrado");
      await assertTableAccess(db, transaction, encounterSnapshot.data(), user, () => new EncounterDamageHttpError(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(encounterSnapshot.id, encounterSnapshot.data() ?? {});
      let actorId: string, ownerId: string, characterSnapshot, session: SessionState;
      if (gmTurnVersion !== undefined && transaction) {
        const gm = await authorizeGmActiveTurnSheet(db, transaction, current, user, gmTurnVersion, damageFailure);
        ({ participantId: actorId, ownerId, sheet: characterSnapshot, session } = gm);
      } else {
        assertActionContext(current, user.uid, user.isAdministrator);
        actorId = getActiveEncounterParticipantIdForUser(current.state, user.uid)!;
        ownerId = user.uid;
        session = current.session;
        characterSnapshot = await db.collection("users").doc(ownerId).collection("characters")
          .doc(current.state.participants[actorId].characterId!).get();
      }
      const actor = current.state.participants[actorId];
      const characterId = actor.characterId;
      if (!characterSnapshot.exists) throw new EncounterDamageHttpError(404, "Ficha do participante não encontrada");
      const character = projectEncounterPowerOptions(
        current.state,
        session,
        actorId,
        mapFirestoreToCharacter(characterSnapshot.id, characterSnapshot.data()!),
      );
      if (character.id !== characterId || character.userId !== ownerId) {
        throw new EncounterDamageHttpError(
          409,
          "A ficha vinculada ao encontro é inválida",
        );
      }

      const options: EncounterDamageAttackOptions = {
        actorId,
        chargeModes: listChargeMovementModes(character, { session, participantId: actorId, suppressions: current.state.nullifySuppressions }).map(({ mode, label }) => ({ mode, label })),
        attackTradeoffCaps: getAttackTradeoffCaps(character.advantages),
        maxPowerAttackPenalty: hasPowerAttackAdvantage(character.advantages)
          ? 5
          : 2,
        ...(actor.powerAttackManeuver === undefined
          ? {}
          : { activePowerAttackPenalty: actor.powerAttackManeuver.penalty }),
        attacks: listCharacterDamageAttackOptions(
          character,
          { session, actorId, includeOrdinaryUnarmed: true },
        ),
        areaBursts: listCharacterDamageAreaOptions(character),
        areaCloseCones: listCharacterDamageCloseConeAreaOptions(character),
        areaCloseLines: listCharacterDamageCloseLineAreaOptions(character),
        areaRangedBursts: listCharacterDamageRangedAreaOptions(character),
        areaRangedLines: listCharacterDamageRangedLineAreaOptions(character),
        areaPerceptions: listCharacterDamagePerceptionAreaOptions(character),
        areaPerceptionLines:
          listCharacterDamagePerceptionLineAreaOptions(character),
        multiattacks: listCharacterDamageMultiattackOptions(character),
        secondaries: listCharacterDamageSecondaryOptions(character),
        splits: listCharacterDamageSplitOptions(character),
        targets: getTargetOptions({ ...current, session }, actorId),
        vehicleTargets: listVehicleDamageTargets(
          current.state,
          session,
          actorId,
        ),
        objectTargets: getObjectTargetOptions({ ...current, session }),
        areaPerceptionTargets: getAreaPerceptionTargetOptions({ ...current, session }),
      };
      return NextResponse.json({ options }, { headers: { "Cache-Control": "private, no-store" } });
    };
    return gmTurnVersion === undefined ? await readOptions() : await db.runTransaction(readOptions, { readOnly: true });
  } catch (cause) {
    if (cause instanceof EncounterDamageHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Damage options failed", cause);
    return NextResponse.json(
      { message: "Não foi possível consultar os ataques de Dano" },
      { status: 500 },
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

  let input: ExecuteEncounterDamageInput;
  try {
    input = parseDamageInput(await request.json());
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const gmTurnVersion = readGmTurnVersion(request, damageFailure);
    const encounterReference = db.collection("encounters").doc(encounterId);

    // Inclui Fortitude imediata quando um alvo fica Moribundo. Cada
    // tentativa da mesma transação repete a sequência sem limitar seus ramos.
    const rollForAttempt = createRetryStableD20();

    const execution = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const encounterSnapshot = await transaction.get(encounterReference);
      if (!encounterSnapshot.exists) {
        throw new EncounterDamageHttpError(404, "Encontro não encontrado");
      }
      await assertTableAccess(db, transaction, encounterSnapshot.data(), user, () => new EncounterDamageHttpError(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(
        encounterSnapshot.id,
        encounterSnapshot.data() ?? {},
      );
      const audit = await prepareCombatAudit(transaction, encounterReference, current, encounterSnapshot.data() ?? {},
        user, "damage", request, input, (status, message) => new EncounterDamageHttpError(status, message));
      await assertAccountsNotUnderErasure(db, [...current.participantUserIds, user.uid], transaction);
      const declaredId = "counteringDeclarationId" in input ? input.counteringDeclarationId : undefined;
      const scoped = gmTurnVersion === undefined ? undefined : await authorizeGmActiveTurnSheet(db, transaction, current, user, gmTurnVersion, damageFailure);
      const declaredOwnerId = scoped?.ownerId ?? user.uid;
      const loadScopedTarget = async (gmId: string, participantId: string) => {
        const target = Object.hasOwn(current.state.participants, participantId)
          ? current.state.participants[participantId] : undefined;
        return target?.characterId
          ? await readOptionalGmTabletopSheet(db, transaction, gmId, getEncounterParticipantUserId(target), target.characterId)
          : null;
      };
      const requireScopedTarget = async (gmId: string, participantId: string) => {
        const sheet = await loadScopedTarget(gmId, participantId);
        if (!sheet) throw damageFailure(403, TABLETOP_GM_SHEET_UNAVAILABLE);
        return sheet;
      };
      let announcementAuthority: Awaited<ReturnType<typeof readCounteringDeclarationAuthority>> | undefined;
      const retiredInterruptAuthorities: FirebaseFirestore.DocumentReference[] = [];
      const ricochet = "ricochet" in input ? input.ricochet : undefined;
      if ("minionRoutineVersion" in input && input.minionRoutineVersion !== undefined &&
          current.version !== input.minionRoutineVersion)
        throw new EncounterDamageHttpError(409, "O encontro mudou. Confirme o ataque de rotina novamente.");
      if (ricochet && current.version !== ricochet.expectedVersion)
        throw new EncounterDamageHttpError(409, "O mapa mudou. Confirme novamente a trajetória de ricochete.");
      if (declaredId && current.session && "targetId" in input) {
        const declaration = current.session.counteringDeclarations?.find(({ id }) => id === declaredId);
        const declaredActor = declaration && current.state.participants[declaration.incoming.participantId];
        if (!declaration || !declaredActor || declaration.ownerId !== declaredOwnerId ||
            (scoped ? scoped.participantId !== declaration.incoming.participantId
              : !hasLinkedActionAccess(current, user.uid, user.isAdministrator)) ||
            getEncounterParticipantUserId(declaredActor) !== declaredOwnerId) {
          throw new EncounterDamageHttpError(403, "Esse anúncio não pertence à sua ficha neste encontro.");
        }
        if (declaration.incoming.powerId !== input.powerId ||
            declaration.incoming.effectId !== input.effectId || declaration.subjectId !== input.targetId) {
          throw new EncounterDamageHttpError(409, "Os dados não correspondem ao anúncio original.");
        }
        if (declaration.status === "announced") {
          announcementAuthority = await readCounteringDeclarationAuthority(db, transaction, encounterReference, encounterSnapshot.data(), current, declaration);
          if (announcementAuthority.kind === "revoked" ||
              (scoped && announcementAuthority.kind === "delegated" && announcementAuthority.requestedBy !== user.uid))
            throw damageFailure(409, "As ações desta ficha não estão disponíveis. Retire o anúncio para continuar.");
        }
        const replay = findCounteringDamageReplay(current.session, {
          id: declaredId, incoming: { participantId: declaration.incoming.participantId, powerId: input.powerId, effectId: input.effectId },
          subjectId: input.targetId,
        }, declaredOwnerId);
        if (replay) {
          if (scoped) await requireScopedTarget(user.uid, input.targetId);
          return { encounter: current, summary: replay };
        }
      }
      const delegatedGmId = scoped ? user.uid
        : announcementAuthority?.kind === "delegated" ? announcementAuthority.requestedBy : undefined;
      const ownerId = scoped?.ownerId ?? user.uid;
      const actorId = scoped?.participantId ?? getActiveEncounterParticipantIdForUser(current.state, user.uid);
      if (!scoped) assertActionContext(current, user.uid, user.isAdministrator);
      if (!actorId) throw new EncounterDamageHttpError(403, "Participante fora do encontro");
      assertCombatSession(current);
      assertEncounterMutationAllowed(current.state);
      if ("extraEffortBonusVersion" in input && input.extraEffortBonusVersion !== undefined &&
          current.version !== input.extraEffortBonusVersion)
        throw new EncounterDamageHttpError(409, "O encontro mudou. Revise o ataque antes de usar Esforço Extra.");
      if ("attackTradeoffVersion" in input && input.attackTradeoffVersion !== undefined &&
          current.version !== input.attackTradeoffVersion)
        throw new EncounterDamageHttpError(409, "O encontro mudou. Confirme a manobra novamente.");
      const captureArchive = await prepareEncounterArchiveCapture(
        db,
        transaction,
        current,
        user.uid,
        "damage",
      );
      if (current.session) current.session = await settleHostedEnhancedTraitSession(db, transaction, current, current.session);
      const actor = current.state.participants[actorId];
      if (isObjectInput(input)) {
        const targetId = input.targetId.trim();
        const target = current.state.participants[targetId];
        if (!targetId || targetId === actorId || target?.kind !== "object") {
          throw new EncounterDamageHttpError(400, "Alvo do objeto inválido");
        }
        if (current.session.participants[targetId]?.kind !== "object") {
          throw new EncounterDamageHttpError(
            409,
            "O alvo não possui estado de objeto persistido",
          );
        }

        const holderId = target.heldByParticipantId;
        const holder =
          holderId === undefined
            ? undefined
            : current.state.participants[holderId];
        if (
          holderId !== undefined &&
          (holder === undefined ||
            holder.kind === "object" ||
            holder.characterId === undefined ||
            !current.session.participants[holderId])
        ) {
          throw new EncounterDamageHttpError(
            409,
            "O portador do objeto não possui uma ficha válida",
          );
        }

        const actorCharacterReference = db
          .collection("users")
          .doc(ownerId)
          .collection("characters")
          .doc(actor.characterId!);
        const holderCharacterReference =
          holderId === undefined || holder === undefined
            ? undefined
            : db
                .collection("users")
                .doc(getEncounterParticipantUserId(holder))
                .collection("characters")
                .doc(holder.characterId!);
        const [actorCharacterSnapshot, holderCharacterSnapshot] =
          await Promise.all([
            transaction.get(actorCharacterReference),
            ...(holderCharacterReference === undefined
              ? []
              : [delegatedGmId && holderId
                ? requireScopedTarget(delegatedGmId, holderId)
                : transaction.get(holderCharacterReference)]),
          ]);
        if (
          !actorCharacterSnapshot.exists ||
          (holderCharacterReference !== undefined &&
            !holderCharacterSnapshot?.exists)
        ) {
          throw new EncounterDamageHttpError(
            404,
            "Uma das fichas vinculadas ao ataque não foi encontrada",
          );
        }

        const actorCharacter = projectDynamicPowers(
          current.state,
          actorId,
          mapFirestoreToCharacter(
            actorCharacterSnapshot.id,
            actorCharacterSnapshot.data()!,
          ),
        );
        const holderCharacter =
          holderCharacterReference === undefined ||
          holderCharacterSnapshot === undefined
            ? undefined
            : mapFirestoreToCharacter(
                holderCharacterSnapshot.id,
                holderCharacterSnapshot.data()!,
              );
        if (
          actorCharacter.id !== actor.characterId ||
          actorCharacter.userId !== ownerId ||
          (holder !== undefined &&
            (holderCharacter === undefined ||
              holderCharacter.id !== holder.characterId ||
              holderCharacter.userId !== getEncounterParticipantUserId(holder)))
        ) {
          throw new EncounterDamageHttpError(
            409,
            "Uma das fichas vinculadas ao ataque é inválida",
          );
        }

        let result;
        try {
          result = executeInanimateObjectDamageAttack(
            current.state,
            current.session,
            {
              actorId,
              targetId,
              powerId: input.powerId,
              effectId: input.effectId,
              objectAttackMode: input.objectAttackMode,
              intent: input.intent,
              actorCharacter,
              ...(holderCharacter === undefined ? {} : { holderCharacter }),
            },
            audit.roll(rollForAttempt()),
          );
        } catch (cause) {
          throw new EncounterDamageHttpError(
            400,
            cause instanceof Error
              ? cause.message
              : "Ataque contra objeto inválido",
          );
        }

        const objectEffects = reconcileSustainedEncounterEffects(result.encounter, result.session);
        const settled = await settleHostedImmortality(db, transaction, current, objectEffects.encounter, objectEffects.session);
        const updated: EncounterDocument = {
          ...current,
          state: settled.encounter,
          session: settled.session,
          version: current.version + 1,
          updatedAt: new Date(),
        };
        captureArchive(updated);
        const persisted = {
          state: updated.state,
          session: updated.session,
          version: updated.version,
          updatedAt: updated.updatedAt,
        };
        audit.record(persisted);
        transaction.update(encounterReference, persisted);
        return { encounter: updated, summary: result.summary,
          presentation: updated.tabletop && "engine" in result ? projectOwnAttackDice(result.engine, actorId) : undefined };
      }
      if ("mode" in input && input.mode === "vehicle") {
        const targetId = input.targetId.trim();
        const target = current.state.participants[targetId];
        if (
          !targetId ||
          targetId === actorId ||
          target?.kind === "object" ||
          target?.characterId === undefined
        ) {
          throw new EncounterDamageHttpError(400, "Alvo do veículo inválido");
        }
        if (!current.session.participants[targetId]) {
          throw new EncounterDamageHttpError(
            409,
            "O alvo do veículo não possui estado de sessão",
          );
        }

        if (delegatedGmId) await requireScopedTarget(delegatedGmId, targetId);

        const actorCharacterReference = db
          .collection("users")
          .doc(ownerId)
          .collection("characters")
          .doc(actor.characterId!);
        const actorCharacterSnapshot = await transaction.get(
          actorCharacterReference,
        );
        if (!actorCharacterSnapshot.exists) {
          throw new EncounterDamageHttpError(
            404,
            "A ficha vinculada ao ataque não foi encontrada",
          );
        }
        const actorCharacter = projectDynamicPowers(
          current.state,
          actorId,
          mapFirestoreToCharacter(
            actorCharacterSnapshot.id,
            actorCharacterSnapshot.data()!,
          ),
        );
        if (
          actorCharacter.id !== actor.characterId ||
          actorCharacter.userId !== ownerId
        ) {
          throw new EncounterDamageHttpError(
            409,
            "A ficha vinculada ao ataque é inválida",
          );
        }

        let result;
        try {
          result = executeVehicleDamageAttack(
            current.state,
            current.session,
            {
              actorId,
              targetId,
              vehicleAssetId: input.vehicleAssetId,
              powerId: input.powerId,
              effectId: input.effectId,
              damageMode: input.damageMode,
              actorCharacter,
            },
            audit.roll(rollForAttempt()),
          );
        } catch (cause) {
          throw new EncounterDamageHttpError(
            400,
            cause instanceof Error
              ? cause.message
              : "Ataque contra veículo inválido",
          );
        }

        const objectEffects = reconcileSustainedEncounterEffects(result.encounter, result.session);
        const settled = await settleHostedImmortality(db, transaction, current, objectEffects.encounter, objectEffects.session);
        const updated: EncounterDocument = {
          ...current,
          state: settled.encounter,
          session: settled.session,
          version: current.version + 1,
          updatedAt: new Date(),
        };
        captureArchive(updated);
        const persisted = {
          state: updated.state,
          session: updated.session,
          version: updated.version,
          updatedAt: updated.updatedAt,
        };
        audit.record(persisted);
        transaction.update(encounterReference, persisted);
        return { encounter: updated, summary: result.summary,
          presentation: updated.tabletop && "engine" in result ? projectOwnAttackDice(result.engine, actorId) : undefined };
      }

      const targetIds =
        isAreaInput(input) ||
        isAreaCloseConeInput(input) ||
        isAreaCloseLineInput(input)
          ? getAreaTargetIds(current, actorId)
          : isAreaPerceptionInput(input) ||
              isAreaPerceptionLineInput(input) ||
              isAreaRangedInput(input) ||
              isAreaRangedLineInput(input)
            ? getAreaPerceptionTargetIds(current)
            : isMultiattackInput(input) || isSplitInput(input)
              ? input.targetIds
              : [input.targetId];
      const targets = targetIds.map(
        (targetId) => current.state.participants[targetId],
      );
      if (
        targets.some(
          (target, index) =>
            (!isAreaPerceptionInput(input) &&
              !isAreaPerceptionLineInput(input) &&
              !isAreaRangedInput(input) &&
              !isAreaRangedLineInput(input) &&
              targetIds[index] === actorId) ||
            !target?.characterId,
        )
      ) {
        throw new EncounterDamageHttpError(400, "Alvo do ataque inválido");
      }
      if (
        targetIds.some((targetId) => !current.session.participants[targetId])
      ) {
        throw new EncounterDamageHttpError(
          409,
          "O alvo não possui estado de sessão",
        );
      }

      const actorCharacterReference = db
        .collection("users")
        .doc(ownerId)
        .collection("characters")
        .doc(actor.characterId!);
      const targetCharacterIds =
        isAreaPerceptionInput(input) ||
        isAreaPerceptionLineInput(input) ||
        isAreaRangedInput(input) ||
        isAreaRangedLineInput(input)
          ? targetIds.filter((targetId) => targetId !== actorId)
          : targetIds;
      const targetCharacterReferences = targetCharacterIds.map((targetId) => {
        const target = current.state.participants[targetId]!;
        return db
          .collection("users")
          .doc(getEncounterParticipantUserId(target))
          .collection("characters")
          .doc(target.characterId!);
      });
      const [actorCharacterSnapshot, ...targetCharacterSnapshots] =
        await Promise.all([
          transaction.get(actorCharacterReference),
          ...targetCharacterReferences.map((reference, index) =>
            delegatedGmId
              ? requireScopedTarget(delegatedGmId, targetCharacterIds[index]!)
              : transaction.get(reference),
          ),
        ]);
      if (
        !actorCharacterSnapshot.exists ||
        targetCharacterSnapshots.some((snapshot) => !snapshot.exists)
      ) {
        throw new EncounterDamageHttpError(
          404,
          "Uma das fichas vinculadas ao ataque não foi encontrada",
        );
      }

      const actorCharacter = projectDynamicPowers(
        current.state,
        actorId,
        mapFirestoreToCharacter(
          actorCharacterSnapshot.id,
          actorCharacterSnapshot.data()!,
        ),
      );
      const targetCharacters = targetCharacterSnapshots.map((snapshot) =>
        mapFirestoreToCharacter(snapshot.id, snapshot.data()!),
      );
      if (
        actorCharacter.id !== actor.characterId ||
        actorCharacter.userId !== ownerId
      ) {
        throw new EncounterDamageHttpError(
          409,
          "Uma das fichas vinculadas ao ataque é inválida",
        );
      }
      for (const [index, targetCharacter] of targetCharacters.entries()) {
        const targetId = targetCharacterIds[index]!;
        const target = current.state.participants[targetId]!;
        if (
          targetCharacter.id !== target.characterId ||
          targetCharacter.userId !== getEncounterParticipantUserId(target)
        ) {
          throw new EncounterDamageHttpError(
            409,
            "Uma das fichas vinculadas ao ataque é inválida",
          );
        }
      }

      let result;
      try {
        if (isAreaPerceptionLineInput(input)) {
          result = executeCharacterDamagePerceptionLineArea(
            current.state,
            current.session,
            {
              actorId,
              powerId: input.powerId,
              effectId: input.effectId,
              origin: input.geometry.origin,
              direction: input.geometry.direction,
              perception: input.perception,
              selection: input.selection,
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacterIds.map((targetId, index) => [
                  targetId,
                  targetCharacters[index],
                ]),
              ),
            },
            audit.roll(rollForAttempt()),
          );
        } else if (isAreaPerceptionInput(input)) {
          result = executeCharacterDamagePerceptionArea(
            current.state,
            current.session,
            {
              actorId,
              powerId: input.powerId,
              effectId: input.effectId,
              origin: input.geometry.origin,
              perception: input.perception,
              selection: input.selection,
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacterIds.map((targetId, index) => [
                  targetId,
                  targetCharacters[index],
                ]),
              ),
            },
            audit.roll(rollForAttempt()),
          );
        } else if (isAreaCloseConeInput(input)) {
          result = executeCharacterDamageCloseConeArea(
            current.state,
            current.session,
            {
              actorId,
              powerId: input.powerId,
              effectId: input.effectId,
              direction: input.geometry.direction,
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacterIds.map((targetId, index) => [
                  targetId,
                  targetCharacters[index],
                ]),
              ),
            },
            audit.roll(rollForAttempt()),
          );
        } else if (isAreaCloseLineInput(input)) {
          result = executeCharacterDamageCloseLineArea(
            current.state,
            current.session,
            {
              actorId,
              powerId: input.powerId,
              effectId: input.effectId,
              direction: input.geometry.direction,
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacterIds.map((targetId, index) => [
                  targetId,
                  targetCharacters[index],
                ]),
              ),
            },
            audit.roll(rollForAttempt()),
          );
        } else if (isAreaRangedInput(input)) {
          result = executeCharacterDamageRangedArea(
            current.state,
            current.session,
            {
              actorId,
              powerId: input.powerId,
              effectId: input.effectId,
              origin: input.geometry.origin,
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacterIds.map((targetId, index) => [
                  targetId,
                  targetCharacters[index],
                ]),
              ),
            },
            audit.roll(rollForAttempt()),
          );
        } else if (isAreaRangedLineInput(input)) {
          result = executeCharacterDamageRangedLineArea(
            current.state,
            current.session,
            {
              actorId,
              powerId: input.powerId,
              effectId: input.effectId,
              origin: input.geometry.origin,
              direction: input.geometry.direction,
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacterIds.map((targetId, index) => [
                  targetId,
                  targetCharacters[index],
                ]),
              ),
            },
            audit.roll(rollForAttempt()),
          );
        } else if (isAreaInput(input)) {
          result = executeCharacterDamageArea(
            current.state,
            current.session,
            {
              actorId,
              powerId: input.powerId,
              effectId: input.effectId,
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacterIds.map((targetId, index) => [
                  targetId,
                  targetCharacters[index],
                ]),
              ),
            },
            audit.roll(rollForAttempt()),
          );
        } else if (isSecondaryInput(input)) {
          result = executeCharacterDamageSecondary(
            current.state,
            current.session,
            {
              actorId,
              targetId: input.targetId,
              powerId: input.powerId,
              effectId: input.effectId,
              actorCharacter,
              targetCharacter: targetCharacters[0],
            },
            audit.roll(rollForAttempt()),
          );
        } else if (isSplitInput(input)) {
          result = executeCharacterDamageSplit(
            current.state,
            current.session,
            {
              actorId,
              targetIds,
              targetRanks: input.targetRanks,
              powerId: input.powerId,
              effectId: input.effectId,
              ...(input.powerAttackPenalty === undefined
                ? {}
                : { powerAttackPenalty: input.powerAttackPenalty }),
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacterIds.map((targetId, index) => [
                  targetId,
                  targetCharacters[index],
                ]),
              ),
            },
            audit.roll(rollForAttempt()),
          );
        } else if (isMultiattackInput(input)) {
          result = executeCharacterDamageMultiattack(
            current.state,
            current.session,
            {
              actorId,
              targetIds,
              powerId: input.powerId,
              effectId: input.effectId,
              ...(input.powerAttackPenalty === undefined
                ? {}
                : { powerAttackPenalty: input.powerAttackPenalty }),
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacterIds.map((targetId, index) => [
                  targetId,
                  targetCharacters[index],
                ]),
              ),
            },
            audit.roll(rollForAttempt()),
          );
        } else {
          const eligibleIds = await resolveConfiguredInterposerIds(current.state, input.targetId, async (id) => {
            if (delegatedGmId) {
              const sheet = await loadScopedTarget(delegatedGmId, id);
              return sheet ? mapFirestoreToCharacter(sheet.id, sheet.data() ?? {}) : undefined;
            }
            const member = current.state.participants[id];
            const owner = getEncounterParticipantUserId(member);
            const snapshot = await transaction.get(
              db.collection("users").doc(owner).collection("characters").doc(member.characterId!),
            );
            return snapshot.exists ? mapFirestoreToCharacter(snapshot.id, snapshot.data() ?? {}) : undefined;
          });
          const stance = readAttackTradeoffSubmission({
            attackTradeoff: "attackTradeoff" in input ? input.attackTradeoff : undefined,
            attackTradeoffVersion: "attackTradeoffVersion" in input ? input.attackTradeoffVersion : undefined,
          });
          const sourceRef = { participantId: actorId, powerId: input.powerId, effectId: input.effectId };
          const declaration = declaredId ? requireCounteringDeclaration(current.state, current.session, {
            id: declaredId, incoming: sourceRef, subjectId: input.targetId,
          }) : undefined;
          if (!declaration && current.session.counteringDeclarations?.some((row) =>
                isCounteringDeclarationCurrent(current.state, row) && row.incoming.participantId === actorId &&
                row.subjectId === input.targetId && row.incoming.powerId === input.powerId && row.incoming.effectId === input.effectId
              )) throw new EncounterDamageHttpError(409, "Execute o ataque pelo anúncio aberto ou retire o anúncio primeiro.");
          const approved = declaration && findApprovedCounteringInterrupt(current.state, current.session, sourceRef,
            input.targetId, declaration.id);
          if (declaration && !approved) {
            for (const row of current.session.counteringInterrupts ?? []) {
              if (row.declarationId !== declaration.id || !isPendingCounteringInterruptLive(current.state, row)) continue;
              const binding = await readCounteringInterruptAuthority(db, transaction, encounterReference, encounterSnapshot.data(), current, row);
              if (binding.kind !== "revoked") throw damageFailure(409, "O mestre ainda precisa julgar a contraposição antes do ataque.");
              const rejected = adjudicateCounteringInterrupt({
                encounter: current.state, session: current.session, id: row.id, approve: false, masterId: user.uid,
              });
              current.state = rejected.encounter;
              current.session = rejected.session;
              retiredInterruptAuthorities.push(binding.authority);
            }
          }
          const approvalScope = approved
            ? await readCounteringInterruptAuthority(db, transaction, encounterReference, encounterSnapshot.data(), current, approved)
            : undefined;
          if (approvalScope && approvalScope.kind !== "owner") retiredInterruptAuthorities.push(approvalScope.authority);
          let defenderPower: Power | undefined;
          if (approved && approvalScope?.kind !== "revoked") {
            const member = current.state.participants[approved.counter.participantId];
            if (member?.characterId) {
              const owner = getEncounterParticipantUserId(member);
              const sheetRef = db.collection("users").doc(owner).collection("characters").doc(member.characterId);
              const sheet = await transaction.get(sheetRef);
              if (sheet.exists && owner === approved.counterOwnerId) {
                const character = mapFirestoreToCharacter(sheet.id, sheet.data() ?? {});
                if (character.id === member.characterId && character.userId === owner) {
                  defenderPower = projectDynamicPowers(current.state, member.id, character).powers.find(
                    (power) => power.id === approved.counter.powerId,
                  );
                  if (defenderPower && !isEncounterDevicePowerAvailable(current.state, current.session, member.id, defenderPower.id)) {
                    defenderPower = undefined;
                  }
                }
              }
            }
          }
          const d20 = audit.roll(rollForAttempt());
          const countering: DirectDamageCounteringHook | undefined = declaration ? {
            occurrenceId: declaration.id,
            beforeAttack: ({ encounter, session, incoming }) => {
              if (!sameCounteringDescriptors(declaration.descriptors, incoming.descriptors))
                throw new EncounterDamageHttpError(409, "Os descritores mudaram desde o anúncio. Peça ao mestre para encerrar a resposta e anuncie novamente.");
              if (!approved) return undefined;
              let drew = false;
              if (defenderPower) {
                try {
                  return applyApprovedCounteringInterrupt({ encounter, session, opportunity: incoming,
                    counterPower: defenderPower, roll: () => { drew = true; return d20(); },
                  });
                } catch (cause) {
                  if (drew) throw cause;
                }
              }
              // A stale/unavailable defense may not block the source's legal turn.
              const rejected = adjudicateCounteringInterrupt({
                encounter, session, id: approved.id, approve: false, masterId: user.uid,
              });
              return { encounter: rejected.encounter, session: rejected.session,
                cancelIncoming: false, receipt: rejected.receipt };

            },
          } : undefined;
          result = executeCharacterDamageAttack(
            current.state,
            current.session,
            {
              actorId,
              targetId: input.targetId,
              powerId: input.powerId,
              effectId: input.effectId,
              ...("minionRoutineVersion" in input && input.minionRoutineVersion !== undefined
                ? { minionRoutine: true as const } : {}),
              redirectSourceVersion: current.version,
              ...(ricochet ? { ricochetWaypoints: ricochet.waypoints } : {}),
              attackTradeoff: stance.attackTradeoff,
              ...(input.powerAttackPenalty === undefined
                ? {}
                : { powerAttackPenalty: input.powerAttackPenalty }),
              actorCharacter,
              targetCharacter: targetCharacters[0],
              ...("extraEffortBonusVersion" in input &&
              input.extraEffortBonusVersion !== undefined
                ? { extraEffortBonus: true as const }
                : {}),
              ...("chargeDestination" in input &&
              input.chargeDestination !== undefined
                ? {
                    chargeDestination: input.chargeDestination,
                    ...(input.chargeMode === undefined ? {} : { chargeMode: input.chargeMode }),
                  }
                : {}),
            },
            d20,
            { id: String(current.version + 1), eligibleIds },
            countering,
          );
          if (declaration) {
            result = {
              ...result,
              session: replaceCounteringDeclaration(result.session, { ...declaration, status: "resolved", summary: result.summary }),
            };
          }
        }
      } catch (cause) {
        if (cause instanceof EncounterDamageHttpError) throw cause;
        throw new EncounterDamageHttpError(
          400,
          cause instanceof Error ? cause.message : "Ataque de Dano inválido",
        );
      }

      const objectEffects = reconcileSustainedEncounterEffects(result.encounter, result.session);
      const settled = await settleHostedImmortality(db, transaction, current, objectEffects.encounter, objectEffects.session);
      const updated: EncounterDocument = {
        ...current,
        state: settled.encounter,
        session: settled.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      captureArchive(updated);
      const deferredScope = scoped ?? (announcementAuthority?.kind === "delegated" ? announcementAuthority.scope : null);
      if (deferredScope && updated.state.interposeWindow && !current.state.interposeWindow) {
        transaction.set(encounterReference.collection("actionAuthority").doc("interpose"), {
          windowId: updated.state.interposeWindow.id,
          gmId: scoped ? user.uid : announcementAuthority?.kind === "delegated" ? announcementAuthority.requestedBy : undefined,
          participantId: deferredScope.participantId, ownerId: deferredScope.ownerId, characterId: deferredScope.sheet.id,
        });
      }
      if (announcementAuthority?.kind === "delegated") transaction.delete(announcementAuthority.authority);
      for (const authority of retiredInterruptAuthorities) transaction.delete(authority);
      const persisted = {
        state: updated.state,
        session: updated.session,
        version: updated.version,
        updatedAt: updated.updatedAt,
      };
      audit.record(persisted);
      transaction.update(encounterReference, persisted);
      return { encounter: updated, summary: result.summary,
          presentation: updated.tabletop && "engine" in result ? projectOwnAttackDice(result.engine, actorId) : undefined };
    });

    if ("presentation" in execution && execution.presentation) {
      const { encounter, presentation } = execution;
      try {
        after(async () => {
          try { await publishOwnAttackDice(encounterReference, user, encounter.version, encounter.updatedAt, presentation); }
          catch (error) { console.warn("[TabletopDice] Optional attack publication failed", error); }
        });
      } catch (error) {
        console.warn("[TabletopDice] Optional attack publication was not scheduled", error);
      }
    }
    return NextResponse.json({
      encounter: serializeEncounter(execution.encounter),
      summary: execution.summary,
    });
  } catch (cause) {
    if (cause instanceof InterposePendingError) {
      return NextResponse.json({ message: cause.message }, { status: 409 });
    }
    if (cause instanceof EncounterDamageHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Damage execution failed", cause);
    return NextResponse.json(
      { message: "Não foi possível executar o ataque de Dano" },
      { status: 500 },
    );
  }
}

import { getEffectiveVehicleMovements } from "@/modules/character-assets/domain/vehicle-construction";
import { getEncounterObjectToughness } from "./project-object-toughness";
import { resolveSavingThrow } from "@/modules/combat-resolution";
import type { D20Roller } from "@/modules/check-resolution";
import {
  getEquipmentEffectiveCondition,
  getEquipmentEffectiveDamage,
} from "@/modules/equipment-lifecycle";
import { isValidEncounterPosition } from "@/modules/encounter-state/domain/area-geometry";
import type { EncounterParticipant } from "@/modules/encounter-state";
import {
  parseVehicleCollisionCommand,
  type EncounterVehicleCollisionReceipt,
} from "@/modules/encounter-state/domain/vehicle-collision-types";
import {
  applySessionEvent,
  getEquipmentLifecycleState,
  getInanimateObjectDamageStatus,
  type SessionState,
} from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { getDamageResistancePenalty } from "./execute-character-damage-attack";
import { getFailureDegrees } from "./execute-vehicle-damage-attack";

type Body = {
  participant: EncounterParticipant;
  toughness: number;
  penalty: number;
  assetId?: string;
};

function vehicleBody(
  participant: EncounterParticipant,
  session: SessionState,
): Body {
  const assetId = participant.vehicleAssetId;
  const profile = participant.vehicleProfile;
  const saved = session.participants[participant.id]?.equipmentAssets?.find(
    (item) => item.id === assetId,
  );
  if (!assetId || !profile || saved?.profile?.kind !== "vehicle") {
    throw new Error(
      "O veículo deve estar colocado e constar no equipamento da sessão.",
    );
  }
  if (!Number.isSafeInteger(profile.toughness))
    throw new Error("Resistência do veículo inválida.");
  const lifecycle = getEquipmentLifecycleState(session, participant.id);
  const condition = getEquipmentEffectiveCondition(
    lifecycle,
    participant.id,
    assetId,
  );
  if (condition === "lost" || condition === "destroyed")
    throw new Error("O veículo não está disponível.");
  return {
    participant,
    toughness: profile.toughness,
    penalty: -getEquipmentEffectiveDamage(lifecycle, participant.id, assetId)
      .circumstancePenalty,
    assetId,
  };
}

function getPosition(participant: EncounterParticipant) {
  return participant.kind === "object" ||
    participant.vehicleControlMode !== "remote"
    ? participant.position
    : participant.vehiclePosition;
}

export function resolveEncounterVehicleCollision(
  encounter: EncounterDocument,
  value: unknown,
  rollD20?: D20Roller,
  now = new Date(),
): EncounterDocument {
  const command = parseVehicleCollisionCommand(value);
  const ledger = encounter.vehicleCollisionLedger ?? {};
  const { idempotencyKey, vehicleId, targetId, movementMode, damageRank } =
    command;
  if (
    encounter.status !== "active" ||
    !encounter.session ||
    !encounter.state.started
  )
    throw new Error("Inicie o encontro antes de registrar a colisão.");
  if (Object.hasOwn(ledger, idempotencyKey)) {
    const previous = ledger[idempotencyKey].command;
    if (
      previous.vehicleId !== vehicleId ||
      previous.targetId !== targetId ||
      previous.movementMode !== movementMode ||
      previous.damageRank !== damageRank
    )
      throw new Error("A chave já foi usada para outra colisão.");
    return encounter;
  }
  if (Object.keys(ledger).length >= 64)
    throw new Error("Limite de registros de colisão deste encontro atingido.");
  const state = encounter.state;
  const source = Object.hasOwn(state.participants, vehicleId)
    ? state.participants[vehicleId]
    : undefined;
  const target = Object.hasOwn(state.participants, targetId)
    ? state.participants[targetId]
    : undefined;
  if (!source || !target || vehicleId === targetId || source.kind === "object")
    throw new Error("Selecione um veículo e outro alvo do encontro.");
  const from = getPosition(source);
  const at = getPosition(target);
  if (
    !isValidEncounterPosition(from) ||
    !isValidEncounterPosition(at) ||
    from.x !== at.x ||
    from.y !== at.y
  )
    throw new Error(
      "Registre o contato: os dois pontos devem coincidir no mapa.",
    );
  const sourceBody = vehicleBody(source, encounter.session);
  const movement = getEffectiveVehicleMovements(source.vehicleProfile).find(
    ({ mode }) => mode === movementMode,
  );
  if (!movement || !Number.isSafeInteger(movement.rank) || movement.rank < 0)
    throw new Error(
      "Esse modo de deslocamento não consta no perfil do veículo.",
    );
  const targetSession = encounter.session.participants[targetId];
  let targetBody: Body;
  if (target.kind === "object") {
    if (
      !targetSession?.objectProfile ||
      getInanimateObjectDamageStatus(targetSession) === "destroyed"
    )
      throw new Error("O obstáculo deve estar registrado e disponível.");
    targetBody = {
      participant: target,
      toughness: getEncounterObjectToughness(encounter.state, encounter.session, targetId, targetSession.objectProfile),
      penalty: getDamageResistancePenalty(targetSession),
    };
  } else {
    targetBody = vehicleBody(target, encounter.session);
  }

  // Both resistance checks use the GM's adjudicated rank, not a speed conversion.
  // Preconditions for both sides are resolved before drawing dice or creating writes.
  const dc = damageRank + 15;
  const rolls = [sourceBody, targetBody].map((body, i) =>
    resolveSavingThrow(
      {
        attackerId: i === 0 ? targetId : vehicleId,
        targetId: body.participant.id,
        effectId: "vehicle-collision",
        save: "resistencia",
        modifiers: [
          { label: "Toughness", value: body.toughness },
          { label: "Dano anterior", value: body.penalty },
        ],
        difficulty: { label: "CD de Dano", value: dc, kind: "cd" },
      },
      rollD20,
    ),
  );

  let session = encounter.session;
  const results: EncounterVehicleCollisionReceipt["results"] = [
    sourceBody,
    targetBody,
  ].map((body, i) => {
    const id = body.participant.id;
    const resistance = rolls[i];
    const failed = resistance.outcome === "failed";
    let consequence = "resisted";
    if (failed && body.assetId !== undefined) {
      session = applySessionEvent(session, {
        type: "damage-equipment",
        participantId: id,
        assetId: body.assetId,
        mode: "circumstance-penalty",
        source: "damage-resolution",
      }).state;
      consequence = getEquipmentEffectiveCondition(
        getEquipmentLifecycleState(session, id),
        id,
        body.assetId,
      );
    } else if (failed) {
      session = applySessionEvent(session, {
        type: "adjudicate-object-damage",
        participantId: id,
        intent: "damage",
        failureDegrees: getFailureDegrees(resistance),
        source: "toughness-check",
      }).state;
      consequence = getInanimateObjectDamageStatus(session.participants[id]);
    }
    return {
      participantId: id,
      toughness: body.toughness,
      total: resistance.check.total,
      dc,
      failed,
      consequence,
    };
  });

  const receipt: EncounterVehicleCollisionReceipt = {
    command,
    encounterVersion: encounter.version + 1,
    recordedAt: now.toISOString(),
    recordedBy: encounter.adminId,
    movementRank: movement.rank,
    position: { x: at.x, y: at.y },
    vehicleLabel: source.vehicleLabel ?? source.label,
    targetLabel: target.vehicleLabel ?? target.label,
    results,
  };
  return {
    ...encounter,
    session,
    vehicleCollisionLedger: { ...ledger, [idempotencyKey]: receipt },
    version: encounter.version + 1,
    updatedAt: now,
  };
}

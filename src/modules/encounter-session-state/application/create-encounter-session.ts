import { getAlternateEquipmentCharges } from "@/modules/character-assets/domain/alternate-equipment";
import { calculateEquipmentPointBreakdown } from "@/modules/character-assets/domain/asset-budget";
import { projectDynamicPowers } from "@/modules/power-uses/domain/dynamic-alternate-effects";
import { createMaintainedMovementOptions } from "@/modules/power-uses/domain/maintained-movement";
import { hasPositiveAdvantage } from "@/modules/advantages";
import { createProtectionEffectOptions } from "@/modules/power-uses/domain/maintained-protection";
import type { CharacterDocument } from "@/lib/types/character";
import { createConstructParticipantRegistrationEvent } from "@/modules/constructs";
import {
  applySessionEvent,
  createBaseAbilityRankSnapshot,
  createInanimateObjectParticipantRegistration,
  createSessionState,
  type SessionEvent,
  type SessionState,
} from "@/modules/session-state";
import type { InanimateObjectProfile } from "@/modules/session-state";
import { resolveCharacterRegeneration } from "./resolve-character-regeneration";

export type EncounterSessionRegistration = Extract<
  SessionEvent,
  { type: "register-participant" }
>;

export interface EncounterSessionParticipantInput {
  participantId: string;
  registration?: EncounterSessionRegistration;
}

function assertParticipantId(value: string): string {
  const normalized = value.trim();
  if (!normalized) {
    throw new Error("encounter session participant id must not be empty");
  }
  return normalized;
}

export function createCharacterEncounterSessionRegistration(
  participantId: string,
  character: Pick<CharacterDocument, "attributes" | "constructProfile"> &
    Partial<Pick<CharacterDocument, "powers" | "assets" | "advantages">>,
): EncounterSessionRegistration {
  const normalizedParticipantId = assertParticipantId(participantId);
  const proneFighting = hasPositiveAdvantage(character.advantages ?? [], "lutar_caido");
  const moveByAction = hasPositiveAdvantage(character.advantages ?? [], "mover_por_acao");
  const baseAbilityRanks = createBaseAbilityRankSnapshot(
    character.attributes.map((attribute) => ({
      id: attribute.id,
      value: attribute.value,
    })),
  );
  const { powers } = projectDynamicPowers({}, normalizedParticipantId, {
    ...character, powers: character.powers ?? [],
  });
  const regeneration = resolveCharacterRegeneration({
    // Regeneration in arrays is not registered as unconditional passive recovery.
    powers: (character.powers ?? []).filter((power) => !power.alternatives?.length),
  });
  const protectionEffects = createProtectionEffectOptions(powers);
  const movementEffects = createMaintainedMovementOptions(powers);
  const equipmentAssets = character.assets?.filter(
    (asset) => asset.kind === "equipment",
  );

  // Non-equipment rows still participate in group validation. Funding or
  // activation must not change merely because they are omitted from the Mesa.
  const confirmedCharges = getAlternateEquipmentCharges(character.assets ?? []);
  const verifiedGroupIds = [...new Set(equipmentAssets?.flatMap((asset) =>
    asset.alternateEquipment && confirmedCharges.has(asset.id) ? [asset.alternateEquipment.groupId] : [],
  ) ?? [])];

  const equipment = (() => {
    if (!equipmentAssets?.length || !Array.isArray(character.advantages)) return;
    try {
      // Admission receives ordinary stored assets, not a verified campaign
      // ledger. Use gross stored costs except for ordinary groups re-priced from
      // their verified member profiles. No display-only campaign funding.
      if (equipmentAssets.some(({ pointCost }) => !Number.isSafeInteger(pointCost) || pointCost < 0)) return;
      const ordinaryAssets = equipmentAssets.map(({ id, name, kind, pointCost }) => ({
        id, name, kind, pointCost: confirmedCharges.get(id) ?? pointCost,
      }));
      const budget = calculateEquipmentPointBreakdown(character.advantages, ordinaryAssets);
      if (Number.isSafeInteger(budget.spent) && Number.isSafeInteger(budget.allowance)) return budget;
    } catch {
      // A legacy sheet with unreadable cost metadata can still join. It cannot
      // grant a new equipment capability until its spending can be verified.
      return;
    }
  })();
  const equipmentSnapshot = equipmentAssets === undefined ? {} : {
    equipmentAssets,
    ...(verifiedGroupIds.length ? { verifiedAlternateEquipmentGroupIds: verifiedGroupIds } : {}),
    ...(equipment && Number.isSafeInteger(equipment.remaining) && equipment.remaining >= 0
      ? { equipmentBudgetVerified: true as const } : {}),
  };

  if (character.constructProfile !== undefined) {
    const registration = createConstructParticipantRegistrationEvent({
      participantId: normalizedParticipantId,
      profile: character.constructProfile,
      baseAbilityRanks,
      ...(regeneration === undefined ? {} : { regeneration }),
    });
    return {
      ...registration,
      movementEffects,
      ...equipmentSnapshot,
      ...(protectionEffects.length ? { protectionEffects } : {}),
      ...(proneFighting ? { proneFighting: true } : {}),
      ...(moveByAction ? { moveByAction: true } : {}),
    };
  }

  return {
    type: "register-participant",
    participantId: normalizedParticipantId,
    kind: "character",
    movementEffects,
    baseAbilityRanks,
    ...(regeneration === undefined ? {} : { regeneration }),
    ...equipmentSnapshot,
    ...(protectionEffects.length ? { protectionEffects } : {}),
    ...(proneFighting ? { proneFighting: true } : {}),
    ...(moveByAction ? { moveByAction: true } : {}),
  };
}

export function createInanimateObjectEncounterSessionRegistration(
  participantId: string,
  objectProfile: InanimateObjectProfile,
): EncounterSessionRegistration {
  return createInanimateObjectParticipantRegistration(
    assertParticipantId(participantId),
    objectProfile,
  );
}

export function createEncounterSession(
  participants: readonly EncounterSessionParticipantInput[],
): SessionState {
  if (!Array.isArray(participants) || participants.length === 0) {
    throw new Error("encounter session requires at least one participant");
  }

  const participantIds = new Set<string>();
  let session = createSessionState();

  for (const participant of participants) {
    const participantId = assertParticipantId(participant.participantId);
    if (participantIds.has(participantId)) {
      throw new Error("encounter session participants must be unique");
    }
    participantIds.add(participantId);

    const registration = participant.registration ?? {
      type: "register-participant" as const,
      participantId,
      kind: "character" as const,
    };
    if (registration.participantId !== participantId) {
      throw new Error(
        "encounter session registration participant does not match",
      );
    }

    session = applySessionEvent(session, registration).state;
  }

  return session;
}

import {
  applySessionEvent,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import type { CharacterAsset } from "../../character-assets";
import type {
  EquipmentOnHandDecision,
  EquipmentOnHandRequest,
  EquipmentOnHandResult,
} from "./types";
import { getCharacterAssetAvailability } from "./asset-availability";

function validateDecision(decision: EquipmentOnHandDecision): void {
  if (decision !== "approved" && decision !== "denied") {
    throw new Error("equipment on-hand decision is invalid");
  }
}

export function executeEquipmentOnHand(
  session: SessionState,
  assets: readonly CharacterAsset[],
  request: EquipmentOnHandRequest,
  decision: EquipmentOnHandDecision,
): EquipmentOnHandResult {
  validateDecision(decision);

  const availability = getCharacterAssetAvailability(session, assets, request);
  const asset = availability.asset;
  if (asset.kind !== "equipment") {
    throw new Error("only equipment can be requested on-hand");
  }
  if (availability.status === "available") {
    throw new Error("equipment is already on-hand");
  }

  if (decision === "denied") {
    return { request, decision, asset, session, events: [] };
  }

  const spendEvent: Extract<SessionEvent, { type: "spend-hero-point" }> = {
    type: "spend-hero-point",
    participantId: request.participantId,
    purpose: "equipment-on-hand",
  };
  const spent = applySessionEvent(session, spendEvent);
  const grantEvent: Extract<SessionEvent, { type: "grant-equipment-on-hand" }> =
    {
      type: "grant-equipment-on-hand",
      participantId: request.participantId,
      assetId: asset.id,
    };
  const granted = applySessionEvent(spent.state, grantEvent);

  return {
    request,
    decision,
    asset,
    session: granted.state,
    events: [spendEvent, grantEvent],
  };
}

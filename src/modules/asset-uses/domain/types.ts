import type { CharacterAsset } from "../../character-assets";
import type { SessionEvent, SessionState } from "../../session-state";

export interface EquipmentOnHandRequest {
  participantId: string;
  assetId: string;
}

export type EquipmentOnHandDecision = "approved" | "denied";

export interface EquipmentOnHandResult {
  request: EquipmentOnHandRequest;
  decision: EquipmentOnHandDecision;
  asset: CharacterAsset;
  session: SessionState;
  events:
    | readonly []
    | readonly [
        Extract<SessionEvent, { type: "spend-hero-point" }>,
        Extract<SessionEvent, { type: "grant-equipment-on-hand" }>,
      ];
}

export type CharacterAssetAvailability =
  | {
      status: "available";
      reason: "device" | "equipment-on-hand";
      asset: CharacterAsset;
    }
  | { status: "not-on-hand"; asset: CharacterAsset }
  | {
      status: "device-unavailable";
      condition: "damaged" | "lost" | "destroyed";
      asset: CharacterAsset;
    };

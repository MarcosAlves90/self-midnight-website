import type { CharacterAsset } from "../../character-assets";
import type { SessionState } from "../../session-state";
import type {
  CharacterAssetAvailability,
  EquipmentOnHandRequest,
} from "./types";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateRequest(request: EquipmentOnHandRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("equipment on-hand request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "participantId") ||
    !Object.prototype.hasOwnProperty.call(request, "assetId")
  ) {
    throw new Error("equipment on-hand request fields must be own properties");
  }
  assertNonEmpty(
    request.participantId,
    "equipment on-hand participant id must not be empty",
  );
  assertNonEmpty(
    request.assetId,
    "equipment on-hand asset id must not be empty",
  );
}

function findAsset(
  assets: readonly CharacterAsset[],
  assetId: string,
): CharacterAsset {
  if (!Array.isArray(assets)) {
    throw new Error("character assets must be a list");
  }
  const asset = assets.find((candidate) => candidate.id === assetId);
  if (asset === undefined) {
    throw new Error("asset must exist");
  }
  return asset;
}

function getOnHandAssetIds(session: SessionState, participantId: string) {
  const participant = session.participants[participantId];
  if (participant === undefined) {
    throw new Error("participant must exist");
  }
  if (
    participant.onHandAssetIds !== undefined &&
    !Array.isArray(participant.onHandAssetIds)
  ) {
    throw new Error("on-hand asset ids must be a list");
  }
  return participant.onHandAssetIds ?? [];
}

export function getCharacterAssetAvailability(
  session: SessionState,
  assets: readonly CharacterAsset[],
  request: EquipmentOnHandRequest,
): CharacterAssetAvailability {
  validateRequest(request);
  if (typeof session !== "object" || session === null) {
    throw new Error("session state must be an object");
  }
  if (
    typeof session.participants !== "object" ||
    session.participants === null
  ) {
    throw new Error("session participants must be an object");
  }

  const asset = findAsset(assets, request.assetId);
  const onHandAssetIds = getOnHandAssetIds(session, request.participantId);
  if (asset.kind === "device") {
    return { status: "available", reason: "device", asset };
  }

  return onHandAssetIds.includes(asset.id)
    ? { status: "available", reason: "equipment-on-hand", asset }
    : { status: "not-on-hand", asset };
}

import type { Campaign, CampaignMember } from "./types";
import {
  getCharacterAssetOperationalProfileViolations,
  getHeadquartersSizeEquipmentCost,
  type CharacterAsset,
  type EquipmentHeadquartersSize,
} from "@/modules/character-assets";

export const HQ_MESSAGE_LIMIT = 500;
export const HQ_HISTORY_LIMIT = 25;
export const HQ_ACTIVE_LIMIT = 20;

export interface HeadquartersAccess {
  userId: string;
  memberSince: string;
}

export interface CampaignHeadquarters {
  id: string;
  name: string;
  size: EquipmentHeadquartersSize;
  toughness: number;
  descriptions: string[];
  ownerId: string;
  ownerJoinedAt: string;
  characterId: string;
  assetId: string;
  communicationsFeature: string | null;
  access: HeadquartersAccess[];
  active: boolean;
  generation: number;
}

export interface HeadquartersTransmission {
  id: string;
  type: "communications";
  senderId: string;
  text: string;
  createdAt: string;
}

export interface HeadquartersResponse {
  bases: CampaignHeadquarters[];
  transmissions?: HeadquartersTransmission[];
}

export type HeadquartersCommand =
  | {
      type: "link";
      characterId: string;
      assetId: string;
      communicationsFeature: string | null;
    }
  | { type: "grant" | "revoke"; baseId: string; userId: string }
  | { type: "unlink"; baseId: string }
  | { type: "transmit"; baseId: string; text: string; commandId: string };

export function headquartersDocumentId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 1 &&
    value.length <= 200 &&
    value.trim() === value &&
    !value.includes("/") &&
    value !== "." &&
    value !== ".." &&
    !/^__.*__$/.test(value)
  );
}

function baseId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

export function parseHeadquartersCommand(
  body: Record<string, unknown>,
): HeadquartersCommand | null {
  const exact = (...keys: string[]) =>
    Object.keys(body).length === keys.length &&
    keys.every((key) => Object.hasOwn(body, key));
  if (
    body.type === "link" &&
    exact("type", "characterId", "assetId", "communicationsFeature") &&
    headquartersDocumentId(body.characterId) &&
    headquartersDocumentId(body.assetId) &&
    (body.communicationsFeature === null ||
      (typeof body.communicationsFeature === "string" &&
        body.communicationsFeature.trim() !== "" &&
        body.communicationsFeature.length <= 160))
  ) {
    return {
      type: body.type,
      characterId: body.characterId,
      assetId: body.assetId,
      communicationsFeature: body.communicationsFeature,
    };
  }
  if (!baseId(body.baseId)) return null;
  if (
    (body.type === "grant" || body.type === "revoke") &&
    exact("type", "baseId", "userId") &&
    headquartersDocumentId(body.userId)
  )
    return { type: body.type, baseId: body.baseId, userId: body.userId };
  if (body.type === "unlink" && exact("type", "baseId"))
    return { type: body.type, baseId: body.baseId };
  if (
    body.type === "transmit" &&
    exact("type", "baseId", "text", "commandId") &&
    typeof body.text === "string" &&
    body.text.trim() !== "" &&
    body.text.length <= HQ_MESSAGE_LIMIT &&
    typeof body.commandId === "string" &&
    /^[a-f0-9-]{36}$/.test(body.commandId)
  ) {
    return {
      type: body.type,
      baseId: body.baseId,
      text: body.text.trim(),
      commandId: body.commandId,
    };
  }
  return null;
}

export function liveHeadquartersOwner(
  campaign: Campaign,
  base: CampaignHeadquarters,
): boolean {
  return campaign.members.some(
    (member) =>
      member.userId === base.ownerId &&
      member.joinedAt.toISOString() === base.ownerJoinedAt &&
      member.characterIds.includes(base.characterId),
  );
}

export function canAccessHeadquarters(
  member: CampaignMember,
  base: CampaignHeadquarters,
): boolean {
  return (
    base.active &&
    (member.role === "administrator" ||
      base.access.some(
        (grant) =>
          grant.userId === member.userId &&
          grant.memberSince === member.joinedAt.toISOString(),
      ))
  );
}

export function describeHeadquarters(
  asset: CharacterAsset,
  communicationsFeature: string | null,
) {
  const profile = asset.profile;
  if (
    asset.kind !== "equipment" ||
    profile?.kind !== "headquarters" ||
    getCharacterAssetOperationalProfileViolations(asset, "headquarters")
      .length > 0 ||
    !Number.isSafeInteger(asset.pointCost) ||
    asset.pointCost < 0 ||
    typeof asset.name !== "string" ||
    !asset.name.trim() ||
    asset.name.length > 160
  )
    return null;
  const descriptions = [...(profile.features ?? [])];
  if (
    descriptions.length > 30 ||
    descriptions.some((entry) => entry.length > 160)
  )
    return null;

  // Standard Headquarters Features each cost 1 point (Handbook p. 226).
  // The other entries remain descriptive: their special costs or powers are not inferred.
  const minimum = Math.max(
    0,
    getHeadquartersSizeEquipmentCost(profile.size) +
      (profile.toughness - 6) / 2 +
      descriptions.length,
  );
  if (
    asset.pointCost < minimum ||
    (communicationsFeature !== null &&
      !descriptions.includes(communicationsFeature))
  ) {
    return null;
  }

  return {
    name: asset.name.trim(),
    size: profile.size,
    toughness: profile.toughness,
    descriptions,
    communicationsFeature,
  };
}

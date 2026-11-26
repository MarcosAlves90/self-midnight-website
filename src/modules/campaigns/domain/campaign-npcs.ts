import type { Campaign } from "./types";

/** Only the GM's own campaign-linked sheets can be run as NPCs. */
export function canUseCampaignNpcSheet(
  campaign: Campaign,
  actorId: string,
  ownerId: string,
  characterId: string,
): boolean {
  return (
    actorId === ownerId &&
    campaign.members.some(
      (member) =>
        member.userId === actorId &&
        member.role === "administrator" &&
        member.characterIds.includes(characterId),
    )
  );
}

export function getCampaignNpcOptions(
  campaigns: readonly Campaign[],
  actorId: string,
  ownerId: string,
  characterId: string,
): { id: string; name: string }[] {
  return campaigns
    .filter((campaign) =>
      canUseCampaignNpcSheet(campaign, actorId, ownerId, characterId),
    )
    .map(({ id, name }) => ({ id, name }))
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "pt-BR") || a.id.localeCompare(b.id),
    );
}

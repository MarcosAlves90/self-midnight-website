export const CAMPAIGNS_PATH = "/dashboard/campanhas";

const INVITATION_KEY = "midnight-campaign-invitation-return";
type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function campaignInvitationPath(campaignId: string, invite: string) {
  return `${CAMPAIGNS_PATH}?${new URLSearchParams({ campaignId, invite })}`;
}

export function rememberCampaignInvitation(
  location: Pick<Location, "pathname" | "search">,
  storage: TabStorage,
) {
  if (location.pathname !== CAMPAIGNS_PATH) return;
  const params = new URLSearchParams(location.search);
  const campaignId = params.get("campaignId");
  const invite = params.get("invite");
  if (campaignId && invite) {
    storage.setItem(INVITATION_KEY, JSON.stringify([campaignId, invite]));
  }
}

export function postLoginPath(storage?: TabStorage): string {
  try {
    const stored: unknown = JSON.parse(storage?.getItem(INVITATION_KEY) ?? "null");
    if (
      Array.isArray(stored) &&
      stored.length === 2 &&
      typeof stored[0] === "string" &&
      typeof stored[1] === "string" &&
      stored[0] &&
      stored[1]
    ) {
      return campaignInvitationPath(stored[0], stored[1]);
    }
  } catch {
    // If storage is unavailable, the ordinary dashboard still works.
  }
  return "/dashboard";
}

export function clearCampaignInvitation(storage: TabStorage) {
  storage.removeItem(INVITATION_KEY);
}

export function currentPostLoginPath(): string {
  try {
    return postLoginPath(window.sessionStorage);
  } catch {
    return "/dashboard";
  }
}

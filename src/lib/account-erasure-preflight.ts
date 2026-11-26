export const ACCOUNT_ERASURE_AUTH_MAX_AGE_SECONDS = 5 * 60;

export type AccountErasurePreflightStatus =
  | "blocked-privileged"
  | "blocked-last-game-master"
  | "execution-unavailable";

export type AccountErasurePreflightResult = {
  status: AccountErasurePreflightStatus;
  requestCreated: false;
};

type CampaignFacts = {
  ownerUserId: unknown;
  members: unknown;
};

/** The server passes only campaigns already looked up for the authenticated UID. */
export function getAccountErasureCampaignBlock(
  uid: string,
  campaigns: readonly CampaignFacts[],
): Exclude<AccountErasurePreflightStatus, "execution-unavailable"> | undefined {
  let privileged = false;
  for (const campaign of campaigns) {
    const members = Array.isArray(campaign.members) ? campaign.members : [];
    const administrators = new Set(
      members.flatMap((member: unknown) => {
        if (!member || typeof member !== "object") return [];
        const record = member as Record<string, unknown>;
        return record.role === "administrator" &&
          typeof record.userId === "string" &&
          record.userId.trim() !== ""
          ? [record.userId]
          : [];
      }),
    );
    // Owning a campaign is itself a privilege. A malformed/missing roster
    // never proves that another GM exists.
    if (campaign.ownerUserId === uid || administrators.has(uid)) {
      if (![...administrators].some((id) => id !== uid))
        return "blocked-last-game-master";
      privileged = true;
    }
  }
  return privileged ? "blocked-privileged" : undefined;
}

export function hasRecentAccountAuthentication(
  authTime: unknown,
  nowSeconds: number,
): boolean {
  return (
    typeof authTime === "number" &&
    Number.isSafeInteger(authTime) &&
    authTime > 0 &&
    authTime <= nowSeconds &&
    nowSeconds - authTime <= ACCOUNT_ERASURE_AUTH_MAX_AGE_SECONDS
  );
}

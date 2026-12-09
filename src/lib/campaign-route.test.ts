import { describe, expect, it } from "vitest";
import {
  CAMPAIGNS_PATH,
  campaignInvitationPath,
  clearCampaignInvitation,
  postLoginPath,
  rememberCampaignInvitation,
} from "./campaign-route";
import { TABLES_PATH, legacyTableDestination } from "./table-route";

function tabStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

describe("campaign invitation navigation", () => {
  it("keeps the invitation through login and clears the continuation after arrival", () => {
    const storage = tabStorage();
    const path = campaignInvitationPath("a/b", "token+=&");
    const url = new URL(path, "https://midnight.example");
    expect(url.pathname).toBe(TABLES_PATH);
    expect(url.searchParams.get("recursos")).toBe("1");
    expect(url.searchParams.get("campaignId")).toBe("a/b");
    expect(url.searchParams.get("invite")).toBe("token+=&");
    rememberCampaignInvitation(url, storage);
    expect(postLoginPath(storage)).toBe(path);
    clearCampaignInvitation(storage);
    expect(postLoginPath(storage)).toBe("/dashboard");
  });

  it("does not save incomplete invitations or track other routes", () => {
    const storage = tabStorage();
    rememberCampaignInvitation({ pathname: TABLES_PATH, search: "?invite=token" }, storage);
    rememberCampaignInvitation({ pathname: "/other", search: "?campaignId=a&invite=token" }, storage);
    expect(postLoginPath(storage)).toBe("/dashboard");
  });

  it("redirects legacy entry points without dropping an existing invitation", () => {
    expect(legacyTableDestination({})).toBe(TABLES_PATH);
    expect(legacyTableDestination({ mesa: "mesa/a" })).toBe(TABLES_PATH + "?mesa=mesa%2Fa");
    const old = { campaignId: "a/b", invite: "token+=&", redirect: "//elsewhere" };
    expect(legacyTableDestination(old, true)).toBe(campaignInvitationPath(old.campaignId, old.invite));
    expect(CAMPAIGNS_PATH).toBe(TABLES_PATH + "?recursos=1");
  });
});

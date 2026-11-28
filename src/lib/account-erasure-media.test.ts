import { describe, expect, it } from "vitest";
import { getAccountMediaKey, matchOwnedAccountMedia, reserveAccountMedia } from "./account-erasure-media";

describe("account-owned media manifest", () => {
  it("creates an opaque key and distinguishes private and shared ownership", () => {
    const portrait = reserveAccountMedia("character");
    const cover = reserveAccountMedia("shared-power");
    expect(portrait.assetKey).not.toBe(cover.assetKey);
    expect(getAccountMediaKey(portrait.publicId)).toBe(portrait.assetKey);
    expect(matchOwnedAccountMedia(portrait.publicId, portrait)).toBe("character");
    expect(matchOwnedAccountMedia(cover.publicId, cover)).toBe("shared-power");
  });

  it("does not treat legacy URLs, alternate assets or malformed records as proof", () => {
    const avatar = reserveAccountMedia("avatar");
    const another = reserveAccountMedia("avatar");
    expect(getAccountMediaKey("midnight-blue/avatars/legacy")).toBeUndefined();
    expect(getAccountMediaKey("https://test.invalid/" + avatar.publicId)).toBeUndefined();
    expect(matchOwnedAccountMedia(avatar.publicId, another)).toBeUndefined();
    expect(matchOwnedAccountMedia(avatar.publicId, { ...avatar, scope: "unknown" })).toBeUndefined();
  });
});

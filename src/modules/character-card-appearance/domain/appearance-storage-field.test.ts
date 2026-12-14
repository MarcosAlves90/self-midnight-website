import { describe, expect, it } from "vitest";
import { withoutUntrustedAppearance } from "./appearance-storage-field";

describe("generic character data does not author appearance", () => {
  it("drops appearance writes without stripping unrelated forward-compatible fields", () => {
    const fields = {
      cardAppearance: { frame: "corsair" },
      "cardAppearance.frame": "modern",
      cardAppearancePreviewNotes: "Unrelated metadata",
      packExtensionsJson: "{}",
    };
    expect(withoutUntrustedAppearance(fields)).toEqual({
      cardAppearancePreviewNotes: "Unrelated metadata",
      packExtensionsJson: "{}",
    });
    expect(fields.cardAppearance.frame).toBe("corsair");
  });
});

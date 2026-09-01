import { describe, expect, it } from "vitest";
import { generateNewsItem } from "./news-service";

describe("generateNewsItem", () => {
  it("produces the same item for the same seed", () => {
    expect(generateNewsItem(42)).toEqual(generateNewsItem(42));
  });

  it("accepts negative seeds", () => {
    const item = generateNewsItem(-42);

    expect(item.title).toEqual(expect.any(String));
    expect(item.content).toEqual(expect.any(String));
    expect(item.metadata?.seed).toBe(-42);
  });
});

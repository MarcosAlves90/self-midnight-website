import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getParallaxImageLoading } from "./parallax-background";

const parallaxSource = readFileSync(
  fileURLToPath(new URL("./parallax-background.tsx", import.meta.url)),
  "utf8",
);

describe("parallax background performance", () => {
  it("keeps responsive animated backgrounds out of Next image preload", () => {
    expect(getParallaxImageLoading("hero.gif", true)).toEqual({
      isAnimatedImage: true,
      priority: false,
      loading: "eager",
      fetchPriority: "high",
    });
  });

  it("still preloads a non-animated hero asset when requested", () => {
    expect(getParallaxImageLoading("hero.jpg", true)).toEqual({
      isAnimatedImage: false,
      priority: true,
      loading: "eager",
      fetchPriority: "high",
    });
  });

  it("does not render an expensive full-screen backdrop filter", () => {
    expect(parallaxSource).not.toContain("backdrop-blur");
    expect(parallaxSource).not.toContain("backdropFilter:");
  });
});

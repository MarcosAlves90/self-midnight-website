import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getParallaxImageLoading, getParallaxImageSources } from "./parallax-background";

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

  it.each([
    ["midnight-main-menu_bafpwg.gif", "c_scale,w_960/e_blur:150"],
    ["landing-page_vgw7yx.gif", "c_limit,w_1440/e_blur:180"],
    ["login-page_tkiymv.gif", "c_limit,w_1440/e_blur:180"],
    ["gifprivacypolicy_ncr1rl.gif", "c_limit,w_1440/e_blur:180"],
  ])("has one verified animated and static variant for %s", (name, transform) => {
    const prefix = "https://res.cloudinary.com/dflvo098t/image/upload/";
    expect(getParallaxImageSources(prefix + name)).toEqual({
      original: prefix + name,
      animation: prefix + transform + "/f_webp,fl_awebp,q_75/" + name,
      still: prefix + "f_jpg,q_auto,w_768,pg_1/e_blur:180/" + name,
    });
  });

  it("does not opt unknown GIFs or different Cloudinary accounts into the blur", () => {
    const original = "https://res.cloudinary.com/example/image/upload/login-page_tkiymv.gif";
    const still = "https://res.cloudinary.com/example/image/upload/f_jpg,q_auto,w_768,pg_1/login-page_tkiymv.gif";
    expect(getParallaxImageSources(original)).toEqual({ original, animation: undefined, still });
    const offsite = "https://example.invalid/hero.gif";
    expect(getParallaxImageSources(offsite)).toEqual({ original: offsite, animation: undefined, still: undefined });
  });

  it("does not render an expensive full-screen backdrop filter", () => {
    expect(parallaxSource).not.toContain("backdrop-blur");
    expect(parallaxSource).not.toContain("backdropFilter:");
    expect(parallaxSource).not.toMatch(/(?:^|\W)blur\(/);
  });
});

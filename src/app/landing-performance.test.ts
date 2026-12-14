import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const sourcePath = (relativePath: string) =>
  fileURLToPath(new URL(relativePath, import.meta.url));

const rootLayoutSource = readFileSync(sourcePath("./layout.tsx"), "utf8");
const dashboardLayoutSource = readFileSync(
  sourcePath("./dashboard/layout.tsx"),
  "utf8",
);
const loginPageSource = readFileSync(sourcePath("./login/page.tsx"), "utf8");
const signupPageSource = readFileSync(sourcePath("./signup/page.tsx"), "utf8");
const landingPageSource = readFileSync(sourcePath("./page.tsx"), "utf8");
const enterButtonSource = readFileSync(
  sourcePath("../components/ui/custom/enter-button.tsx"),
  "utf8",
);

describe("landing page performance", () => {
  it("does not include the auth runtime in the public app shell", () => {
    expect(rootLayoutSource).not.toContain("RootProviders");
    expect(rootLayoutSource).not.toContain("AuthProvider");
    expect(enterButtonSource).not.toContain("useAuth");
    expect(enterButtonSource).toContain('href="/login"');
  });

  it("keeps authentication scoped to routes that need it", () => {
    expect(dashboardLayoutSource).toContain("<AuthProviders>");
    expect(loginPageSource).toContain("<AuthProviders>");
    expect(signupPageSource).toContain("<AuthProviders>");
  });

  it("prioritizes the hero and defers the separate below-the-fold background", () => {
    const backgrounds = landingPageSource.match(/<ParallaxBackground\b[\s\S]*?\/>/g);
    expect(backgrounds).toHaveLength(2);
    const [hero, secondary] = backgrounds!;
    expect(hero).toContain("midnight-main-menu_bafpwg.gif");
    expect(hero).toMatch(/\bpriority\b/);
    expect(hero).not.toContain("deferUntilVisible");
    expect(secondary).toContain("landing-page_vgw7yx.gif");
    expect(secondary).toContain("deferUntilVisible");
    expect(secondary).not.toMatch(/\bpriority\b/);
  });

  it("disables landing backdrop filters on mobile", () => {
    expect(landingPageSource).toContain("md:backdrop-blur-sm");
    expect(landingPageSource).not.toContain(" backdrop-blur-sm");
  });
});

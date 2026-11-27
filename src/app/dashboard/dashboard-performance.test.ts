import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dashboardSource = readFileSync(
  fileURLToPath(new URL("./page.tsx", import.meta.url)),
  "utf8",
);
const dashboardHookSource = readFileSync(
  fileURLToPath(
    new URL(
      "../../components/pages/dashboard/use-dashboard-recent-characters.ts",
      import.meta.url,
    ),
  ),
  "utf8",
);
describe("dashboard home performance contract", () => {
  it("uses the lightweight recent-character data path", () => {
    expect(dashboardSource).toContain("useDashboardRecentCharacters");
    expect(dashboardSource).not.toContain("useGallery");
    expect(dashboardHookSource).toContain("listenToRecentCharacters");
    expect(dashboardHookSource).toContain("RECENT_DOSSIERS_LIMIT");
  });

  it("does not show simulated operational metrics or mount decorative timers", () => {
    expect(dashboardSource).not.toContain("Math.random");
    expect(dashboardSource).not.toContain("setInterval");
    expect(dashboardSource).not.toContain("OperationsBulletin");
    expect(dashboardSource).not.toContain("GlitchText");
  });
});

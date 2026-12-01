import { describe, expect, it } from "vitest";
import { getDashboardPageKind } from "./dashboard-runtime-routing";

describe("getDashboardPageKind", () => {
  it("keeps regular dashboard routes in the stable base provider", () => {
    expect(getDashboardPageKind("/dashboard")).toBe("base");
    expect(getDashboardPageKind("/dashboard/galeria")).toBe("base");
    expect(getDashboardPageKind("/dashboard/novo")).toBe("base");
  });

  it("selects the individual provider for individual character pages", () => {
    expect(getDashboardPageKind("/dashboard/individual")).toBe(
      "individual",
    );
    expect(
      getDashboardPageKind("/dashboard/individual/character-1"),
    ).toBe("individual");
  });

  it("selects the status provider for status character pages", () => {
    expect(getDashboardPageKind("/dashboard/status")).toBe("status");
    expect(
      getDashboardPageKind("/dashboard/status/character-1"),
    ).toBe("status");
  });

  it.each([
    "/dashboard/skills",
    "/dashboard/personagem/status/character-1",
    "/dashboard/galeria/status",
    "/campaigns/status",
  ])("does not mount character providers for %s", (path) => {
    expect(getDashboardPageKind(path)).toBe("base");
  });

  it("selects the inventory provider for inventory character pages", () => {
    expect(getDashboardPageKind("/dashboard/inventario")).toBe(
      "inventory",
    );
    expect(
      getDashboardPageKind("/dashboard/inventario/character-1"),
    ).toBe("inventory");
  });

  it("keeps the encounter route on the base runtime without sheet providers", () => {
    expect(getDashboardPageKind("/dashboard/encontro")).toBe(
      "encounter",
    );
  });
});

import { describe, expect, it } from "vitest";
import { getDashboardPageKind } from "./dashboard-runtime-routing";

describe("getDashboardPageKind", () => {
  it("keeps regular dashboard routes in the stable base provider", () => {
    expect(getDashboardPageKind("/dashboard")).toBe("base");
    expect(getDashboardPageKind("/dashboard/galeria")).toBe("base");
    expect(getDashboardPageKind("/dashboard/personagem/novo")).toBe("base");
  });

  it("selects the individual provider for individual character pages", () => {
    expect(getDashboardPageKind("/dashboard/personagem/individual")).toBe(
      "individual",
    );
    expect(
      getDashboardPageKind("/dashboard/personagem/individual/character-1"),
    ).toBe("individual");
  });

  it("selects the status provider for status character pages", () => {
    expect(getDashboardPageKind("/dashboard/personagem/status")).toBe("status");
    expect(
      getDashboardPageKind("/dashboard/personagem/status/character-1"),
    ).toBe("status");
  });

  it("does not mount character providers for the retired skills path", () => {
    expect(getDashboardPageKind("/dashboard/personagem/skills")).toBe("base");
  });

  it("selects the inventory provider for inventory character pages", () => {
    expect(getDashboardPageKind("/dashboard/personagem/inventario")).toBe(
      "inventory",
    );
    expect(
      getDashboardPageKind("/dashboard/personagem/inventario/character-1"),
    ).toBe("inventory");
  });

  it("keeps the encounter route on the base runtime without sheet providers", () => {
    expect(getDashboardPageKind("/dashboard/personagem/encontro")).toBe(
      "encounter",
    );
  });
});

import { describe, expect, it } from "vitest";
import { buildBreadcrumb } from "./use-breadcrumb";

describe("buildBreadcrumb", () => {
  it.each([
    ["individual", "Identidade", "character-aabbccdd-1234"],
    ["status", "Status", "d294c321-6170-405f-99c1-5744855d49cb"],
    ["inventario", "Inventário", "uidFirestore1234"],
  ])(
    "omits internal IDs for %s but retains the real current path",
    (route, label, id) => {
      const path = "/dashboard/personagem/" + route + "/" + id;
      expect(buildBreadcrumb(path)).toEqual([
        { href: "/dashboard", label: "Visão geral", isCurrentPage: false },
        {
          href: "/dashboard/personagem",
          label: "Personagem",
          isCurrentPage: false,
        },
        { href: path, label, isCurrentPage: true },
      ]);
    },
  );

  it("uses the visible section name on standard and root pages", () => {
    expect(buildBreadcrumb("/dashboard").at(-1)?.label).toBe("Visão geral");
    expect(
      buildBreadcrumb("/dashboard/personagem/encontro").at(-1)?.label,
    ).toBe("Encontros");
    expect(
      buildBreadcrumb("/dashboard/personagem/anotacoes").at(-1)?.label,
    ).toBe("Anotações");
  });

  it("preserves the full link when an ancestor is excluded", () => {
    expect(
      buildBreadcrumb("/dashboard/personagem/encontro", {
        excludeSegments: ["personagem"],
      }).at(-1)?.href,
    ).toBe("/dashboard/personagem/encontro");
  });
});

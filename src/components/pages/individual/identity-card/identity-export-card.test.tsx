import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IdentityExportCard } from "./identity-export-card";

describe("IdentityExportCard", () => {
  it("renders the colored frame and names without interactive editor controls", () => {
    const markup = renderToStaticMarkup(
      <IdentityExportCard
        cardRef={null}
        identity={{
          heroName: "Sentinela",
          name: "Ana Costa",
          favoriteColor: "#3465b0",
          imagePosition: 55,
          profileImage: "",
        }}
      />,
    );
    expect(markup).toContain("background-color:#3465b0");
    expect(markup).toContain("Sentinela");
    expect(markup).toContain("Ana Costa");
    expect(markup).toContain("aspect-square");
    expect(markup).not.toMatch(/<(?:button|input)\b|Adicionar retrato/);
  });
});

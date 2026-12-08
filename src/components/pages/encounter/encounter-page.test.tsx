import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-page.tsx", import.meta.url),
  "utf8",
);

describe("EncounterPage map-first composition", () => {
  it("keeps the live map mounted while configuring another map", () => {
    expect(source).toContain("<EncounterLiveConsole");
    expect(source).toContain("<Sheet");
    expect(source).toContain("open={isConfiguring}");
    expect(source).toContain("Configurar novo mapa");
    expect(source).toContain("O mapa atual permanece disponível");
  });

  it("shows a tabletop empty state and opens setup separately", () => {
    expect(source).toContain("if (!activeEncounter)");
    expect(source).toContain('data-encounter-workspace="true"');
    expect(source).toContain("Criar encontro");
    expect(source).toContain("Publicar a mesa não inicia o combate.");
    expect(source).not.toContain(
      "if (isAdmin && (isConfiguring || !activeEncounter))",
    );
  });

  it("connects the persisted complication flow to the live encounter", () => {
    expect(source).toContain("loadComplicationOptions");
    expect(source).toContain("executeComplication");
    expect(source).toContain("repository.listComplicationOptions");
    expect(source).toContain("repository.executeComplication");
    expect(source).toContain(
      "onLoadComplicationOptions={loadComplicationOptions}",
    );
    expect(source).toContain("onExecuteComplication={executeComplication}");
  });

  it("connects explicit narrative Hero Point grants to the repository", () => {
    expect(source).toContain("executeHeroPointGrant");
    expect(source).toContain("repository.executeHeroPointGrant");
    expect(source).toContain("onExecuteHeroPointGrant={executeHeroPointGrant}");
  });

  it("returns server action results to the live console without widening legacy action callbacks", () => {
    expect(source).toContain("Promise<EncounterDocument | undefined>");
    expect(source).toContain("onApplyEventWithResult={applyEvent}");
    expect(source).toContain("await applyEvent(event);");
  });
});

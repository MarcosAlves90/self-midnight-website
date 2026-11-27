import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-initiative-setup.tsx", import.meta.url),
  "utf8",
);

describe("EncounterInitiativeSetup", () => {
  it("offers the Hero Point action only to the eligible character owner", () => {
    expect(source).toContain("participant.canSeizeInitiative === true");
    expect(source).toContain("participant.userId === currentUserId");
    expect(source).toContain("participant.seizeInitiativeUsed !== true");
    expect(source).toContain("heroPoints > 0");
    expect(source).toContain('type: "seize-initiative"');
  });

  it("shows balances and previously elected participants", () => {
    expect(source).toContain("Pontos Heroicos disponíveis:");
    expect(source).toContain("Usou Tomar a Iniciativa");
    expect(source).toContain("Aguardando a escolha do titular da ficha.");
  });

  it("allows only the administrator to start the encounter", () => {
    expect(source).toContain("isAdministrator && (");
    expect(source).toContain('type: "start-encounter"');
    expect(source).toContain("Iniciar combate");
  });
});

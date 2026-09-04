import { describe, expect, it } from "vitest";

import {
  encounterReactionTriggerCatalog,
  getEncounterReactionTriggerDefinition,
  isKnownEncounterReactionTriggerKind,
} from "./reaction-trigger-catalog";
import { validateEncounterReactionTrigger } from "./encounter-state";

describe("catálogo de ocorrências de reação", () => {
  it("expõe os tipos canônicos com metadados humanos", () => {
    expect(Object.keys(encounterReactionTriggerCatalog)).toEqual([
      "attacked",
      "touched",
      "damaged",
    ]);
    expect(encounterReactionTriggerCatalog).toMatchObject({
      attacked: {
        kind: "attacked",
        label: "Ao ser atacado",
        description: expect.any(String),
      },
      touched: {
        kind: "touched",
        label: "Ao ser tocado",
        description: expect.any(String),
      },
      damaged: {
        kind: "damaged",
        label: "Ao sofrer dano",
        description: expect.any(String),
      },
    });
  });

  it("centraliza lookup e reconhece apenas tipos canônicos", () => {
    expect(getEncounterReactionTriggerDefinition("attacked")).toBe(
      encounterReactionTriggerCatalog.attacked,
    );
    expect(isKnownEncounterReactionTriggerKind("touched")).toBe(true);
    expect(isKnownEncounterReactionTriggerKind("custom-event")).toBe(false);
    expect(isKnownEncounterReactionTriggerKind("toString")).toBe(false);
    expect(
      getEncounterReactionTriggerDefinition("custom-event"),
    ).toBeUndefined();
    expect(getEncounterReactionTriggerDefinition("toString")).toBeUndefined();
  });

  it("mantém o catálogo e suas definições imutáveis", () => {
    expect(Object.isFrozen(encounterReactionTriggerCatalog)).toBe(true);
    expect(Object.isFrozen(encounterReactionTriggerCatalog.attacked)).toBe(
      true,
    );
  });

  it("não quebra triggers customizados fora do catálogo", () => {
    expect(() =>
      validateEncounterReactionTrigger({
        id: "custom-1",
        kind: "custom-event",
        participantId: "hero-1",
      }),
    ).not.toThrow();
  });
});

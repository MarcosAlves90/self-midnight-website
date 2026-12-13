import { describe, expect, it } from "vitest";

import { EFFECTS } from "./powers/effects";
import { parseCanonicalPowerSelection, selectInventoryPower } from "./canonical-power-selection";
import type { Power } from "@/modules/powers/domain/types";

const catalog = (id: string) => EFFECTS.find((entry) => entry.id === id)!;
const draft: Power = {
  id: "fixture-device",
  name: "Traje sintético",
  rank: 3,
  effects: [catalog("protecao"), catalog("salto")],
  modifiers: [],
  descriptors: ["Tecnológico"],
  effectDescriptors: { protecao: ["Escudo"] },
  notes: "Protege no cenário fictício.",
  primaryArrangementName: "Configuração base",
  effectOptions: { protecao: { rank: 3, ppCost: 1 }, salto: { rank: 2, description: "Salto curto" } },
};

describe("inventory power selection round-trip", () => {
  it("keeps both effects, authored descriptors, ordinary notes and the supported ranks", () => {
    const selected = selectInventoryPower(draft);
    expect(selected).toMatchObject({ effectIds: ["protecao", "salto"], notes: draft.notes });
    const rebuilt = parseCanonicalPowerSelection(selected);
    expect(rebuilt).toMatchObject({
      id: draft.id, descriptors: draft.descriptors, effectDescriptors: draft.effectDescriptors,
      notes: draft.notes, primaryArrangementName: draft.primaryArrangementName,
      effects: draft.effects, effectOptions: { protecao: { rank: 3 }, salto: { rank: 2, description: "Salto curto" } },
    });
  });

  it("refuses unsupported choices rather than dropping mechanics or overwriting media", () => {
    expect(selectInventoryPower({ ...draft, image: { url: "https://example.com/power.png", publicId: "demo" } })).toBeUndefined();
    expect(selectInventoryPower({ ...draft, effectOptions: { salto: { rank: 2, range: "distancia" } } })).toBeUndefined();
    expect(selectInventoryPower({ ...draft, effectOptions: { salto: { rank: 2, ppCost: 3 } } })).toBeUndefined();
    expect(selectInventoryPower({ ...draft, effectOptions: { salto: { rank: 2, foreignRule: true } } })).toBeUndefined();
  });

  it("preserves a flat alternate and refuses nested alternate arrays", () => {
    const alt: Power = { id: "alternate", name: "Defesa", rank: 1,
      effects: [catalog("protecao")], modifiers: [], descriptors: [] };
    expect(parseCanonicalPowerSelection(selectInventoryPower({ ...draft, alternatives: [alt] })))
      .toMatchObject({ alternatives: [alt] });
    expect(selectInventoryPower({ ...draft, alternatives: [{ ...alt, alternatives: [draft] }] })).toBeUndefined();
  });
});

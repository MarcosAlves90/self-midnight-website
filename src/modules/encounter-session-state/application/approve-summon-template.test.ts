import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import type { Campaign } from "@/modules/campaigns";
import { createNpcTemplate } from "@/modules/gm-prep/prep";
import { approveSummonTemplate } from "./approve-summon-template";
import { disarmCharacter } from "./unarmed-disarm.test-fixture";

function fixture() {
  const sheet = { ...disarmCharacter("clockwork", 2, 0), userId: "gm", status: { powerLevel: 3, extraPoints: 0 } };
  const campaign: Campaign = {
    id: "campaign", name: "Campanha", ownerUserId: "gm",
    members: [{ userId: "gm", role: "administrator", characterIds: [sheet.id], joinedAt: new Date(0) }],
    version: 1, createdAt: new Date(0), updatedAt: new Date(0), invitations: [], vehicleAssetIds: [],
  };
  const template = createNpcTemplate(campaign, "gm", {
    sheetId: sheet.id, role: "minion", animalMinion: false, estimatedPowerLevel: 2, context: "Treino",
  }, sheet);
  return { sheet, campaign, template, gmId: "gm", rank: 3 };
}

it("recomputes the prepared minion sheet instead of trusting the estimated NP or grants", () => {
  const baseline = fixture();
  expect(approveSummonTemplate(baseline)).toEqual({ id: baseline.sheet.id, powerLevel: 3, spentPowerPoints: 4, hasMinions: false });
  expect(() => approveSummonTemplate({ ...baseline, rank: 2 })).toThrow(/NP/);
  const over = { ...baseline.sheet, status: { powerLevel: 3, extraPoints: 100 },
    attributes: baseline.sheet.attributes.map((row) => ({ ...row, value: 4 })) };
  expect(() => approveSummonTemplate({ ...baseline, sheet: over })).toThrow(/custos/);
});

it("requires actual campaign ownership and a current, explicitly classified template", () => {
  const baseline = fixture();
  expect(() => approveSummonTemplate({ ...baseline, sheet: { ...baseline.sheet, version: 2 } })).toThrow(/modelo/);
  expect(() => approveSummonTemplate({ ...baseline, gmId: "other" })).toThrow(/modelo/);
  expect(() => approveSummonTemplate({ ...baseline, template: { ...baseline.template, usesMinionRules: false } })).toThrow(/modelo/);
});

it("does not allow an invoked template to carry its own Minion or Summon", () => {
  const baseline = fixture();
  const minions = { ...baseline.sheet, advantages: [{ id: "comp", advantageId: "capanga", ranks: 1 }] };
  expect(() => approveSummonTemplate({ ...baseline, sheet: minions })).toThrow(/subordinados/);
  const nesting = { ...baseline.sheet, powers: [{ id: "nest", name: "Invocar", rank: 1,
    effects: EFFECTS.filter((row) => row.id === "invocar"), descriptors: [], modifiers: [] }] };
  expect(() => approveSummonTemplate({ ...baseline, sheet: nesting })).toThrow(/subordinados/);
});

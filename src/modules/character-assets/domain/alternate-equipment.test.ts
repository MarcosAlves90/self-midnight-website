import { applySessionEvent, createSessionState } from "../../session-state";
import {
  getEquippedSessionShield,
  listUsableSessionWeapons,
} from "./session-equipment";
import {
  calculateEquipmentPointBreakdown,
  getCharacterAssetValidationViolations,
} from "./asset-budget";
import { expect, it } from "vitest";
import {
  getAlternateEquipmentCharges,
  planAlternateEquipmentChange,
  quoteAlternateEquipmentGroup,
} from "./alternate-equipment";
import type { CharacterAsset } from "./types";

const gear: readonly CharacterAsset[] = [
  {
    id: "guard",
    name: "Escudo sintético",
    kind: "equipment",
    pointCost: 8,
    profile: { kind: "armor", category: "shield", activeDefenseBonus: 4 },
  },
  {
    id: "cast",
    name: "Projétil sintético",
    kind: "equipment",
    pointCost: 6,
    profile: {
      kind: "weapon",
      category: "ranged",
      effect: { effectId: "dano", rank: 3 },
      criticalRange: 20,
    },
  },
  {
    id: "cover",
    name: "Proteção sintética",
    kind: "equipment",
    pointCost: 4,
    profile: { kind: "armor", category: "archaic", protectionRank: 4 },
  },
];

it("quotes the highest canonical full effect price and one PE per alternative", () => {
  expect(
    quoteAlternateEquipmentGroup(gear, {
      groupId: "practice",
      label: "Cinto de teste",
      memberIds: ["cast", "guard", "cover"],
    }),
  ).toEqual({
    status: "quoted",
    groupId: "practice",
    label: "Cinto de teste",
    baseAssetId: "guard",
    total: 10,
    members: [
      { assetId: "cast", fullPoints: 6, points: 1 },
      { assetId: "guard", fullPoints: 8, points: 8 },
      { assetId: "cover", fullPoints: 4, points: 1 },
    ],
  });
});

it("reprices the retired base at its own full cost and does not remove or relink an item", () => {
  const created = planAlternateEquipmentChange(gear, {
    groupId: "practice",
    label: "Cinto de teste",
    memberIds: ["guard", "cast", "cover"],
  });
  expect(created.status).toBe("ready");
  if (created.status !== "ready") return;
  const changed = planAlternateEquipmentChange(created.assets, {
    groupId: "practice",
    label: "Cinto ajustado",
    memberIds: ["cast", "cover"],
  });
  expect(changed).toMatchObject({
    status: "ready",
    previousPoints: 10,
    nextPoints: 15,
  });
  if (changed.status !== "ready") return;
  expect(
    changed.assets.map(({ id, pointCost, alternateEquipment }) => [
      id,
      pointCost,
      alternateEquipment?.baseAssetId,
    ]),
  ).toEqual([
    ["guard", 8, undefined],
    ["cast", 6, "cast"],
    ["cover", 4, "cast"],
  ]);
  expect([...getAlternateEquipmentCharges(changed.assets)]).toEqual([
    ["cast", 6],
    ["cover", 1],
  ]);
  expect(created.assets[0].alternateEquipment?.label).toBe("Cinto de teste");
});

it("charges an internally verified group on the sheet but leaves incomplete records at full price", () => {
  const staged = planAlternateEquipmentChange(gear, {
    groupId: "practice",
    label: "Cinto de teste",
    memberIds: ["guard", "cast", "cover"],
  });
  if (staged.status !== "ready") throw Error("test group not available");
  const advantages = [
    { id: "equipment", advantageId: "equipamento", ranks: 2 },
  ];
  expect(
    calculateEquipmentPointBreakdown(advantages, staged.assets),
  ).toMatchObject({
    spent: 10,
    remaining: 0,
  });
  const incomplete = staged.assets.filter((asset) => asset.id !== "guard");
  expect(
    calculateEquipmentPointBreakdown(advantages, incomplete),
  ).toMatchObject({
    spent: 10,
    remaining: 0,
  });
  expect(getCharacterAssetValidationViolations(incomplete, new Set())).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        code: "asset.alternate-equipment-unconfirmed",
      }),
    ]),
  );
});

it("makes a readied shield and an alternate attack mutually exclusive on the frozen sheet", () => {
  const staged = planAlternateEquipmentChange(gear, {
    groupId: "practice",
    label: "Cinto de teste",
    memberIds: ["guard", "cast"],
  });
  if (staged.status !== "ready") throw Error("test group not available");
  let session = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero",
    kind: "character",
    equipmentBudgetVerified: true,
      verifiedAlternateEquipmentGroupIds: ["practice"],
    equipmentAssets: staged.assets,
  }).state;
  const ready = (assetId: string) => {
    session = applySessionEvent(session, {
      type: "adjudicate-session-equipment",
      participantId: "hero",
      assetId,
      mode: "ready",
    }).state;
  };
  ready("cast");
  expect(listUsableSessionWeapons(session, "hero").map(({ id }) => id)).toEqual(
    ["cast"],
  );
  expect(getEquippedSessionShield(session, "hero")).toBeUndefined();
  ready("guard");
  expect(listUsableSessionWeapons(session, "hero")).toEqual([]);
  expect(getEquippedSessionShield(session, "hero")?.asset.id).toBe("guard");
  const reloaded = JSON.parse(JSON.stringify(session)) as typeof session;
  expect(listUsableSessionWeapons(reloaded, "hero")).toEqual([]);
  ready("cast");
  expect(getEquippedSessionShield(session, "hero")).toBeUndefined();
});

it.each([
  { mode: "item-modes" as const, blocked: true },
  { mode: undefined, blocked: false },
])(
  "shares damage only for modes of one physical item: $blocked",
  ({ mode, blocked }) => {
    const staged = planAlternateEquipmentChange(gear, {
      groupId: "practice",
      label: "Cinto de treino",
      memberIds: ["guard", "cast"],
      kind: mode,
    });
    if (staged.status !== "ready") throw Error("test group not available");
    let session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero",
      kind: "character",
      equipmentBudgetVerified: true,
      verifiedAlternateEquipmentGroupIds: ["practice"],
      equipmentAssets: staged.assets,
    }).state;
    session = applySessionEvent(session, {
      type: "adjudicate-session-equipment",
      participantId: "hero",
      assetId: "cast",
      mode: "ready",
    }).state;
    const damaged = applySessionEvent(session, {
      type: "damage-equipment",
      participantId: "hero",
      assetId: "guard",
      mode: "feature-loss",
      source: "gm-adjudication",
    }).state;
    expect(
      listUsableSessionWeapons(damaged, "hero").map(({ id }) => id),
    ).toEqual(blocked ? [] : ["cast"]);
    expect(damaged.participants.hero.equipmentAssets).toEqual(staged.assets);
  },
);

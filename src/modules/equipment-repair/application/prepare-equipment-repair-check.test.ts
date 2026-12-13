import { describe, expect, it } from "vitest";

import type { CharacterAsset } from "../../character-assets";
import { applySessionEvent, createSessionState } from "../../session-state";
import { resolveCharacterSkillCheck } from "../../skill-resolution";
import {
  prepareEquipmentRepairCheck,
  type PrepareEquipmentRepairCheckInput,
} from "./prepare-equipment-repair-check";

const equipment: CharacterAsset = {
  id: "equipment-1",
  name: "Motor do jipe",
  kind: "equipment",
  pointCost: 3,
};

const device: CharacterAsset = {
  id: "device-1",
  name: "Armadura tecnológica",
  kind: "device",
  pointCost: 5,
  linkedPowerIds: ["power-1"],
};

const character = {
  skills: [
    {
      id: "TECNOLOGIA",
      name: "Tecnologia",
      attribute: "INT",
      value: 5,
      others: 1,
      onlyTrained: true,
    },
  ],
  attributes: [
    {
      id: "INT",
      name: "Intelecto",
      abbreviation: "INT",
      color: "blue",
      value: 3,
      type: "attribute" as const,
    },
  ],
};

const input: PrepareEquipmentRepairCheckInput = {
  participantId: "hero-1",
  assets: [equipment],
  assetId: equipment.id,
  buildDifficulty: 20,
  buildTimeRank: 12,
  mode: "normal",
  ...character,
};

describe("prepareEquipmentRepairCheck", () => {
  it("prepares a normal Technology request for an Equipment asset", () => {
    const prepared = prepareEquipmentRepairCheck(input);

    expect(prepared.assetId).toBe(equipment.id);
    expect(prepared.participantId).toBe("hero-1");
    expect(prepared.plan.target).toEqual({
      label: "reparo de Motor do jipe",
      value: 15,
      kind: "cd",
    });
    expect(prepared.request).toEqual({
      skillId: "TECNOLOGIA",
      skills: input.skills,
      attributes: input.attributes,
      target: prepared.plan.target,
      modifiers: [],
    });
  });

  it("forwards session context as a pair and supports jury-rigged planning", () => {
    const session = createSessionState();
    const prepared = prepareEquipmentRepairCheck({
      ...input,
      mode: "jury-rigged",
      buildDifficulty: 25,
      buildTimeRank: 14,
      juryRigDamageMode: "feature-loss",
      session,
      withoutProperTools: true,
    });

    expect(prepared.request).toMatchObject({
      session,
      participantId: "hero-1",
      target: { value: 15 },
      modifiers: [{ label: "sem ferramentas adequadas", value: -5 }],
    });
    expect(prepared.plan.duration).toEqual({ kind: "standard-action" });
  });

  it("feeds the prepared request into character skill resolution", () => {
    const prepared = prepareEquipmentRepairCheck(input);
    const resolved = resolveCharacterSkillCheck(prepared.request, () => 6);

    expect(resolved.skill.check.request.modifiers).toEqual([
      { label: "Intelecto", value: 3 },
      { label: "Tecnologia", value: 5 },
      { label: "Outros", value: 1 },
    ]);
    expect(resolved.skill.check.total).toBe(15);
    expect(resolved.skill.check.outcome).toBe("success");
  });

  it("rejects absent assets, Devices, and invalid participants", () => {
    expect(() =>
      prepareEquipmentRepairCheck({
        ...input,
        assets: [],
        assetId: equipment.id,
      }),
    ).toThrow("asset must exist");
    expect(() =>
      prepareEquipmentRepairCheck({
        ...input,
        assets: [device],
        assetId: device.id,
      }),
    ).toThrow("only equipment can prepare a repair check");
    expect(() =>
      prepareEquipmentRepairCheck({ ...input, participantId: " " }),
    ).toThrow("equipment repair participant id must not be empty");
  });

  it("does not mutate the source collections or profile", () => {
    const assets = [equipment];
    const skills = [...character.skills];
    const attributes = [...character.attributes];

    prepareEquipmentRepairCheck({
      ...input,
      assets,
      skills,
      attributes,
      withoutProperTools: true,
    });

    expect(assets).toEqual([equipment]);
    expect(skills).toEqual(character.skills);
    expect(attributes).toEqual(character.attributes);
  });
});

it("uses an intact readied tool only for a GM-approved missing-tools Technology repair", () => {
  const tool: CharacterAsset = {
    id: "tool", name: "Multiferramenta", kind: "equipment", pointCost: 1,
    profile: { kind: "tool", feature: "multi-tool" },
  };
  const participantId = input.participantId;
  const registered = applySessionEvent(createSessionState(), {
    type: "register-participant", kind: "character", participantId, equipmentBudgetVerified: true, equipmentAssets: [tool, equipment],
  }).state;
  const ready = applySessionEvent(registered, {
    type: "adjudicate-session-equipment", participantId, assetId: tool.id, mode: "ready",
  }).state;
  const damaged = applySessionEvent(ready, {
    type: "damage-equipment", participantId, assetId: tool.id, mode: "feature-loss", source: "gm-adjudication",
  }).state;
  const modifier = (session: typeof ready, allowed: boolean, withoutProperTools = true) =>
    prepareEquipmentRepairCheck({ ...input, session, gmAllowsMultiTool: allowed, withoutProperTools }).plan.modifiers;
  expect(modifier(ready, true)).toEqual([{ label: "sem ferramentas adequadas (com Multiferramenta)", value: -2 }]);
  expect(modifier(registered, true)).toEqual([{ label: "sem ferramentas adequadas", value: -5 }]);
  expect(modifier(ready, false)).toEqual(modifier(registered, true));
  expect(modifier(damaged, true)).toEqual(modifier(registered, true));
  expect(modifier(ready, true, false)).toEqual([]);
  expect(damaged.participants[participantId].equipmentAssets).toEqual([tool, equipment]);
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterData } from "@/lib/types/character";
import { LocalCharacterRepository } from "./local-character-repo";
import { LocalCampaignRepository } from "./local-campaign-repo";

type GrantCommand = {
  idempotencyKey: string;
  amount: number;
  source: string;
  reason: string;
  recipients: Array<{ userId: string; characterId: string }>;
};

let localStorageValues = new Map<string, string>();

beforeEach(() => {
  localStorageValues = new Map<string, string>();
  vi.stubGlobal("window", {});
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => localStorageValues.get(key) ?? null,
    setItem: (key: string, value: string) => localStorageValues.set(key, value),
    removeItem: (key: string) => localStorageValues.delete(key),
  });
  let lockTail = Promise.resolve();
  vi.stubGlobal("navigator", {
    locks: {
      request: (_name: string, operation: () => Promise<unknown>) => {
        const result = lockTail.then(operation);
        lockTail = result.then(
          () => undefined,
          () => undefined,
        );
        return result;
      },
    },
  });
});

afterEach(() => vi.unstubAllGlobals());

function characterData(userId: string): CharacterData {
  return {
    userId,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    version: 1,
    identity: {
      name: "Herói",
      heroName: "Herói",
      alternateIdentity: "",
      gender: "",
      age: "",
      height: "",
      weight: "",
      eyes: "",
      hair: "",
      groupAffiliation: "",
      baseOfOperations: "",
      powerOrigin: "",
      motivation: "",
      placeOfBirth: "",
      occupation: "",
      favoriteColor: "",
      history: "",
      complications: [],
    },
    attributes: [],
    skills: [],
    powers: [],
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    customDescriptors: [],
  };
}

async function setup() {
  const suffix = crypto.randomUUID();
  const userId = `gm-${suffix}`;
  const characters = new LocalCharacterRepository(userId);
  const firstId = await characters.saveCharacter(characterData(userId));
  const secondId = await characters.saveCharacter(characterData(userId));
  const campaigns = new LocalCampaignRepository(userId);
  const detail = await campaigns.createCampaign(`Test ${suffix}`);
  let version = detail.campaign.version;
  for (const characterId of [firstId, secondId]) {
    const result = await campaigns.runCampaignCommand(detail.campaign.id, {
      type: "link-character",
      characterId,
      expectedVersion: version,
    });
    version = result.detail!.campaign.version;
  }
  const grant = (campaignId: string, command: GrantCommand) =>
    campaigns.runPowerPointGrant(campaignId, command);
  return {
    campaigns,
    characters,
    campaignId: detail.campaign.id,
    firstId,
    secondId,
    grant,
  };
}

const command = (firstId: string, secondId: string): GrantCommand => ({
  idempotencyKey: "award-1",
  amount: 4,
  source: "Fim da aventura",
  reason: "A equipe concluiu o objetivo.",
  recipients: [
    { userId: "", characterId: firstId },
    { userId: "", characterId: secondId },
  ],
});

describe("local campaign Power Point grants", () => {
  it("credits linked characters and records one provenance entry idempotently", async () => {
    const f = await setup();
    const input = command(f.firstId, f.secondId);
    input.recipients.forEach((recipient) => {
      recipient.userId = f.characters.userId;
    });
    const first = await f.grant(f.campaignId, input);
    const retry = await f.grant(f.campaignId, input);

    expect(
      (await f.characters.getCharacter(f.firstId))?.awardedPowerPoints,
    ).toBe(4);
    expect(
      (await f.characters.getCharacter(f.secondId))?.awardedPowerPoints,
    ).toBe(4);
    expect(
      (await f.characters.getCharacter(f.firstId))?.status.extraPoints,
    ).toBe(0);
    await f.characters.updateCharacter(f.firstId, { awardedPowerPoints: 99 });
    expect(
      (await f.characters.getCharacter(f.firstId))?.awardedPowerPoints,
    ).toBe(4);
    expect(first.powerPointGrants).toHaveLength(1);
    expect(retry.powerPointGrants).toEqual(first.powerPointGrants);
    expect(first.powerPointGrants?.[0]).toMatchObject({
      id: input.idempotencyKey,
      amount: 4,
      source: input.source,
      reason: input.reason,
    });
  });

  it("rejects an unlinked recipient without partially crediting valid recipients", async () => {
    const f = await setup();
    const input = command(f.firstId, "not-linked");
    input.recipients.forEach((recipient) => {
      recipient.userId = f.characters.userId;
    });
    await expect(f.grant(f.campaignId, input)).rejects.toThrow();

    expect(
      (await f.characters.getCharacter(f.firstId))?.status.extraPoints,
    ).toBe(0);
    expect(
      (await f.campaigns.getCampaign(f.campaignId))?.powerPointGrants,
    ).toEqual([]);
  });

  it("records cumulative balances for concurrent grants to one character", async () => {
    const f = await setup();
    const input = (idempotencyKey: string, amount: number): GrantCommand => ({
      idempotencyKey,
      amount,
      source: "Aventura",
      reason: "Recompensa do GM.",
      recipients: [{ userId: f.characters.userId, characterId: f.firstId }],
    });

    await Promise.all([
      f.grant(f.campaignId, input("award-concurrent-a", 4)),
      f.grant(f.campaignId, input("award-concurrent-b", 3)),
    ]);

    const detail = await f.campaigns.getCampaign(f.campaignId);
    const balances = (detail?.powerPointGrants ?? [])
      .map((grant) => ({
        amount: grant.amount,
        before: grant.recipients[0].balanceBefore,
        after: grant.recipients[0].balanceAfter,
      }))
      .sort((left, right) => left.before - right.before);
    expect(balances).toHaveLength(2);
    const earlier = balances[0]!;
    const later = balances[1]!;
    expect(earlier.before).toBe(0);
    expect(later.before).toBe(earlier.after);
    expect(later.after).toBe(later.before + later.amount);
    const finalBalance = (await f.characters.getCharacter(f.firstId))
      ?.awardedPowerPoints;
    expect(finalBalance).toBe(7);
    expect(later.after).toBe(finalBalance);
    expect(earlier.after).toBe(earlier.amount);
  });

  it("serializes concurrent browser grants and reloads the latest persisted balance", async () => {
    let lockTail = Promise.resolve();
    const request = vi.fn(
      (_name: string, operation: () => Promise<unknown>) => {
        const result = lockTail.then(operation);
        lockTail = result.then(
          () => undefined,
          () => undefined,
        );
        return result;
      },
    );
    vi.stubGlobal("navigator", { locks: { request } });
    const f = await setup();
    const storageKey = `midnight-local-characters:${encodeURIComponent(f.characters.userId)}`;
    const storedCharacters = JSON.parse(
      localStorageValues.get(storageKey) ?? "[]",
    ) as Array<Record<string, unknown>>;
    const storedCharacter = storedCharacters.find(
      (character) => character.id === f.firstId,
    );
    expect(storedCharacter).toBeDefined();
    storedCharacter!.awardedPowerPoints = 5;
    localStorageValues.set(storageKey, JSON.stringify(storedCharacters));

    const grant = (idempotencyKey: string, amount: number) =>
      f.grant(f.campaignId, {
        idempotencyKey,
        amount,
        source: "Aventura",
        reason: "Recompensa do GM.",
        recipients: [{ userId: f.characters.userId, characterId: f.firstId }],
      });
    await Promise.all([
      grant("award-browser-a", 4),
      grant("award-browser-b", 3),
    ]);

    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenCalledWith(
      "midnight-local-power-point-grants",
      expect.any(Function),
    );
    const detail = await f.campaigns.getCampaign(f.campaignId);
    const balances = (detail.powerPointGrants ?? [])
      .map((entry) => ({
        amount: entry.amount,
        before: entry.recipients[0]!.balanceBefore,
        after: entry.recipients[0]!.balanceAfter,
      }))
      .sort((left, right) => left.before - right.before);
    expect(balances).toEqual([
      { amount: 4, before: 5, after: 9 },
      { amount: 3, before: 9, after: 12 },
    ]);
    expect(
      (await f.characters.getCharacter(f.firstId))?.awardedPowerPoints,
    ).toBe(12);
  });

  it("refuses local grants when cross-tab locking is unavailable", async () => {
    const f = await setup();
    vi.stubGlobal("navigator", {});

    await expect(
      f.grant(f.campaignId, {
        idempotencyKey: "award-without-lock",
        amount: 1,
        source: "Aventura",
        reason: "Recompensa do GM.",
        recipients: [{ userId: f.characters.userId, characterId: f.firstId }],
      }),
    ).rejects.toThrow(
      "Este navegador não oferece suporte a concessões locais seguras.",
    );
    expect(
      (await f.campaigns.getCampaign(f.campaignId))?.powerPointGrants,
    ).toEqual([]);
  });

  it("rejects idempotency keys that contain whitespace", async () => {
    const f = await setup();
    const input = command(f.firstId, f.secondId);
    input.recipients.forEach((recipient) => {
      recipient.userId = f.characters.userId;
    });
    input.idempotencyKey = " award-1 ";

    await expect(f.grant(f.campaignId, input)).rejects.toThrow(
      "A chave da concessão é inválida.",
    );
    expect(
      (await f.characters.getCharacter(f.firstId))?.awardedPowerPoints ?? 0,
    ).toBe(0);
    expect(
      (await f.campaigns.getCampaign(f.campaignId))?.powerPointGrants,
    ).toEqual([]);
  });
});

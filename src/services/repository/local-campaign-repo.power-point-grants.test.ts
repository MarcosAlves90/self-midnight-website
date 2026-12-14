import { calculateEquipmentPointBreakdown } from "@/modules/character-assets";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterData } from "@/lib/types/character";
import type { CharacterAsset } from "@/modules/character-assets";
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
    request.mockClear();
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

  it("commits grant history and recipient balances in one durable local record", async () => {
    const f = await setup();
    const campaignStorageKey = "midnight-local-campaigns-v1";
    const characterStorageKey = `midnight-local-characters:${encodeURIComponent(f.characters.userId)}`;
    const campaignBefore = localStorageValues.get(campaignStorageKey);
    const charactersBefore = localStorageValues.get(characterStorageKey);
    const setItem = vi.spyOn(localStorage, "setItem");
    const input = command(f.firstId, f.secondId);
    input.recipients.forEach((recipient) => {
      recipient.userId = f.characters.userId;
    });

    await f.grant(f.campaignId, input);

    expect(setItem.mock.calls.map(([key]) => key)).toEqual([
      "midnight-local-power-point-state-v1",
    ]);
    expect(localStorageValues.get(campaignStorageKey)).toBe(campaignBefore);
    expect(localStorageValues.get(characterStorageKey)).toBe(charactersBefore);
    const reloadedCampaign = await new LocalCampaignRepository(
      f.characters.userId,
    ).getCampaign(f.campaignId);
    const reloadedCharacters = new LocalCharacterRepository(
      f.characters.userId,
    );
    reloadedCharacters.refreshFromStorage();
    expect(reloadedCampaign.powerPointGrants).toHaveLength(1);
    expect(
      (await reloadedCharacters.getCharacter(f.firstId))?.awardedPowerPoints,
    ).toBe(4);
    expect(
      (await reloadedCharacters.getCharacter(f.secondId))?.awardedPowerPoints,
    ).toBe(4);
  });

  it("leaves grant history and balances unchanged when the atomic storage write fails", async () => {
    const f = await setup();
    const input = command(f.firstId, f.secondId);
    input.recipients.forEach((recipient) => {
      recipient.userId = f.characters.userId;
    });
    const originalSetItem = localStorage.setItem;
    const setItem = vi
      .spyOn(localStorage, "setItem")
      .mockImplementation((key, value) => {
        if (key === "midnight-local-power-point-state-v1") {
          throw new Error("storage quota exceeded");
        }
        return originalSetItem.call(localStorage, key, value);
      });

    await expect(f.grant(f.campaignId, input)).rejects.toThrow(
      "storage quota exceeded",
    );

    setItem.mockRestore();
    expect(
      (await f.campaigns.getCampaign(f.campaignId)).powerPointGrants,
    ).toEqual([]);
    expect(
      (await f.characters.getCharacter(f.firstId))?.awardedPowerPoints ?? 0,
    ).toBe(0);
    expect(
      (await f.characters.getCharacter(f.secondId))?.awardedPowerPoints ?? 0,
    ).toBe(0);
    expect(localStorageValues.has("midnight-local-power-point-state-v1")).toBe(
      false,
    );
  });

  it("migrates legacy grants on campaign writes without replacing authoritative state", async () => {
    const f = await setup();
    const campaignStorageKey = "midnight-local-campaigns-v1";
    const grantStateStorageKey = "midnight-local-power-point-state-v1";
    const campaignRecords = JSON.parse(
      localStorageValues.get(campaignStorageKey) ?? "[]",
    ) as Array<{ campaign: { id: string }; powerPointGrants: unknown[] }>;
    const record = campaignRecords.find(
      (entry) => entry.campaign.id === f.campaignId,
    );
    expect(record).toBeDefined();
    const legacyGrant = (id: string, amount: number, characterId: string) => ({
      id,
      campaignId: f.campaignId,
      amount,
      source: "Registro legado",
      reason: "Motivo legado",
      createdBy: f.characters.userId,
      createdAt: "2026-01-01T00:00:00.000Z",
      recipients: [
        {
          userId: f.characters.userId,
          characterId,
          balanceBefore: 0,
          balanceAfter: amount,
        },
      ],
    });
    const legacyNewest = legacyGrant("award-legacy-newest", 3, f.secondId);
    legacyNewest.recipients[0].balanceBefore = 2;
    legacyNewest.recipients[0].balanceAfter = 5;
    const legacyOlder = legacyGrant("award-legacy-older", 2, f.secondId);
    record!.powerPointGrants = [
      legacyNewest,
      legacyOlder,
      legacyGrant("award-collision", 3, f.firstId),
    ];
    localStorageValues.set(campaignStorageKey, JSON.stringify(campaignRecords));
    const authoritativeGrant = {
      ...legacyGrant("award-collision", 6, f.firstId),
      source: "Registro autoritativo",
      recipients: [
        {
          userId: f.characters.userId,
          characterId: f.firstId,
          balanceBefore: 5,
          balanceAfter: 11,
        },
      ],
    };
    localStorageValues.set(
      grantStateStorageKey,
      JSON.stringify({
        grants: [authoritativeGrant],
        balances: [
          { userId: f.characters.userId, characterId: f.firstId, balance: 11 },
        ],
      }),
    );

    await f.campaigns.createCampaign("Migration trigger");

    const migrated = JSON.parse(
      localStorageValues.get(grantStateStorageKey) ?? "{}",
    ) as {
      grants: Array<{ id: string; amount: number; source: string }>;
      balances: Array<{ characterId: string; balance: number }>;
    };
    expect(migrated.grants).toHaveLength(3);
    expect(
      migrated.grants.find((grant) => grant.id === "award-collision"),
    ).toMatchObject({ amount: 6, source: "Registro autoritativo" });
    expect(
      migrated.grants.some((grant) => grant.id === "award-legacy-newest"),
    ).toBe(true);
    expect(
      migrated.grants.some((grant) => grant.id === "award-legacy-older"),
    ).toBe(true);
    expect(
      migrated.balances.find((balance) => balance.characterId === f.firstId)
        ?.balance,
    ).toBe(11);
    expect(
      migrated.balances.find((balance) => balance.characterId === f.secondId)
        ?.balance,
    ).toBe(5);
  });

  it("uses cumulative legacy snapshots when awarding after out-of-order history", async () => {
    const f = await setup();
    const campaignStorageKey = "midnight-local-campaigns-v1";
    const campaignRecords = JSON.parse(
      localStorageValues.get(campaignStorageKey) ?? "[]",
    ) as Array<{ campaign: { id: string }; powerPointGrants: unknown[] }>;
    const record = campaignRecords.find(
      (entry) => entry.campaign.id === f.campaignId,
    );
    const legacyGrant = (
      id: string,
      amount: number,
      balanceBefore: number,
      balanceAfter: number,
    ) => ({
      id,
      campaignId: f.campaignId,
      amount,
      source: "Registro legado",
      reason: "Motivo legado",
      createdBy: f.characters.userId,
      createdAt: "2026-01-01T00:00:00.000Z",
      recipients: [
        {
          userId: f.characters.userId,
          characterId: f.firstId,
          balanceBefore,
          balanceAfter,
        },
      ],
    });
    record!.powerPointGrants = [
      legacyGrant("award-newer", 3, 2, 5),
      legacyGrant("award-older", 2, 0, 2),
    ];
    localStorageValues.set(campaignStorageKey, JSON.stringify(campaignRecords));

    const result = await f.grant(f.campaignId, {
      idempotencyKey: "award-after-legacy",
      amount: 1,
      source: "Aventura",
      reason: "Recompensa nova",
      recipients: [{ userId: f.characters.userId, characterId: f.firstId }],
    });

    expect(
      result.powerPointGrants?.find(
        (grant) => grant.id === "award-after-legacy",
      )?.recipients[0],
    ).toMatchObject({ balanceBefore: 5, balanceAfter: 6 });
    expect(
      (await f.characters.getCharacter(f.firstId))?.awardedPowerPoints,
    ).toBe(6);
  });

  it("migrates a legacy grant when an idempotent retry is replayed", async () => {
    const f = await setup();
    const campaignStorageKey = "midnight-local-campaigns-v1";
    const grantStateStorageKey = "midnight-local-power-point-state-v1";
    const campaignRecords = JSON.parse(
      localStorageValues.get(campaignStorageKey) ?? "[]",
    ) as Array<{ campaign: { id: string }; powerPointGrants: unknown[] }>;
    const record = campaignRecords.find(
      (entry) => entry.campaign.id === f.campaignId,
    );
    const legacyGrant = {
      id: "award-retry-legacy",
      campaignId: f.campaignId,
      amount: 4,
      source: "Aventura",
      reason: "Recompensa do GM",
      createdBy: f.characters.userId,
      createdAt: "2026-01-01T00:00:00.000Z",
      recipients: [
        {
          userId: f.characters.userId,
          characterId: f.firstId,
          balanceBefore: 0,
          balanceAfter: 4,
        },
      ],
    };
    record!.powerPointGrants = [legacyGrant];
    localStorageValues.set(campaignStorageKey, JSON.stringify(campaignRecords));

    const replay = await f.grant(f.campaignId, {
      idempotencyKey: legacyGrant.id,
      amount: legacyGrant.amount,
      source: legacyGrant.source,
      reason: legacyGrant.reason,
      recipients: [{ userId: f.characters.userId, characterId: f.firstId }],
    });

    expect(
      replay.powerPointGrants?.find((grant) => grant.id === legacyGrant.id),
    ).toMatchObject({
      amount: legacyGrant.amount,
      source: legacyGrant.source,
      reason: legacyGrant.reason,
      recipients: legacyGrant.recipients,
    });
    const migrated = JSON.parse(
      localStorageValues.get(grantStateStorageKey) ?? "{}",
    ) as {
      grants: Array<{ id: string }>;
      balances: Array<{ characterId: string; balance: number }>;
    };
    expect(
      migrated.grants?.some((grant) => grant.id === legacyGrant.id) ?? false,
    ).toBe(true);
    expect(
      migrated.balances?.find((balance) => balance.characterId === f.firstId)
        ?.balance ?? 0,
    ).toBe(4);
  });

  it("returns authoritative-only grant history on an idempotent retry", async () => {
    const f = await setup();
    const campaignStorageKey = "midnight-local-campaigns-v1";
    const grantStateStorageKey = "midnight-local-power-point-state-v1";
    const campaignRecords = JSON.parse(
      localStorageValues.get(campaignStorageKey) ?? "[]",
    ) as Array<{ campaign: { id: string }; powerPointGrants: unknown[] }>;
    const record = campaignRecords.find(
      (entry) => entry.campaign.id === f.campaignId,
    );
    record!.powerPointGrants = [];
    localStorageValues.set(campaignStorageKey, JSON.stringify(campaignRecords));
    const authoritativeGrant = {
      id: "award-authoritative-only",
      campaignId: f.campaignId,
      amount: 4,
      source: "Aventura",
      reason: "Recompensa do GM",
      createdBy: f.characters.userId,
      createdAt: "2026-01-01T00:00:00.000Z",
      recipients: [
        {
          userId: f.characters.userId,
          characterId: f.firstId,
          balanceBefore: 0,
          balanceAfter: 4,
        },
      ],
    };
    localStorageValues.set(
      grantStateStorageKey,
      JSON.stringify({
        grants: [authoritativeGrant],
        balances: [
          { userId: f.characters.userId, characterId: f.firstId, balance: 4 },
        ],
      }),
    );

    const replay = await f.grant(f.campaignId, {
      idempotencyKey: authoritativeGrant.id,
      amount: authoritativeGrant.amount,
      source: authoritativeGrant.source,
      reason: authoritativeGrant.reason,
      recipients: [{ userId: f.characters.userId, characterId: f.firstId }],
    });

    expect(
      replay.powerPointGrants?.find(
        (grant) => grant.id === authoritativeGrant.id,
      ),
    ).toMatchObject({
      amount: authoritativeGrant.amount,
      source: authoritativeGrant.source,
      reason: authoritativeGrant.reason,
      recipients: authoritativeGrant.recipients,
    });
  });

  it("rejects a legacy-grant retry while authoritative state is corrupt", async () => {
    const f = await setup();
    const grantStateStorageKey = "midnight-local-power-point-state-v1";
    const campaignStorageKey = "midnight-local-campaigns-v1";
    const corruptState = "{ malformed json";
    const campaignRecords = JSON.parse(
      localStorageValues.get(campaignStorageKey) ?? "[]",
    ) as Array<{ campaign: { id: string }; powerPointGrants: unknown[] }>;
    const record = campaignRecords.find(
      (entry) => entry.campaign.id === f.campaignId,
    );
    const legacyGrant = {
      id: "award-corrupt-retry",
      campaignId: f.campaignId,
      amount: 4,
      source: "Aventura",
      reason: "Recompensa do GM",
      createdBy: f.characters.userId,
      createdAt: "2026-01-01T00:00:00.000Z",
      recipients: [
        {
          userId: f.characters.userId,
          characterId: f.firstId,
          balanceBefore: 0,
          balanceAfter: 4,
        },
      ],
    };
    record!.powerPointGrants = [legacyGrant];
    localStorageValues.set(campaignStorageKey, JSON.stringify(campaignRecords));
    const campaignBefore = localStorageValues.get(campaignStorageKey);
    localStorageValues.set(grantStateStorageKey, corruptState);

    await expect(
      f.grant(f.campaignId, {
        idempotencyKey: legacyGrant.id,
        amount: legacyGrant.amount,
        source: legacyGrant.source,
        reason: legacyGrant.reason,
        recipients: [{ userId: f.characters.userId, characterId: f.firstId }],
      }),
    ).rejects.toThrow();

    expect(localStorageValues.get(grantStateStorageKey)).toBe(corruptState);
    expect(localStorageValues.get(campaignStorageKey)).toBe(campaignBefore);
  });

  it("uses cumulative snapshots when a stored recipient balance is missing", async () => {
    const f = await setup();
    const grantStateStorageKey = "midnight-local-power-point-state-v1";
    localStorageValues.set(
      grantStateStorageKey,
      JSON.stringify({
        grants: [
          {
            id: "award-fallback-snapshot",
            campaignId: f.campaignId,
            amount: 5,
            source: "Aventura",
            reason: "Recompensa do GM",
            createdBy: f.characters.userId,
            createdAt: "2026-01-01T00:00:00.000Z",
            recipients: [
              {
                userId: f.characters.userId,
                characterId: f.firstId,
                balanceBefore: 10,
                balanceAfter: 15,
              },
            ],
          },
        ],
        balances: [],
      }),
    );

    expect(
      (await f.characters.getCharacter(f.firstId))?.awardedPowerPoints,
    ).toBe(15);
  });

  it("keeps campaign and character reads available when grant state is corrupt and rejects grants", async () => {
    const f = await setup();
    const grantStateStorageKey = "midnight-local-power-point-state-v1";
    const campaignStorageKey = "midnight-local-campaigns-v1";
    const corruptState = "{ malformed json";
    const campaignBefore = localStorageValues.get(campaignStorageKey);
    localStorageValues.set(grantStateStorageKey, corruptState);

    expect(await f.campaigns.getCampaign(f.campaignId)).toBeDefined();
    expect(await f.characters.getCharacter(f.firstId)).not.toBeNull();
    const input = command(f.firstId, f.secondId);
    input.recipients.forEach((recipient) => {
      recipient.userId = f.characters.userId;
    });

    await expect(f.grant(f.campaignId, input)).rejects.toThrow();

    expect(localStorageValues.get(grantStateStorageKey)).toBe(corruptState);
    expect(localStorageValues.get(campaignStorageKey)).toBe(campaignBefore);
  });

  it("serializes invitation creation with grants while hashing is in progress", async () => {
    vi.stubGlobal("window", { location: { origin: "https://midnight.test" } });
    const f = await setup();
    const detail = await f.campaigns.getCampaign(f.campaignId);
    const originalDigest = crypto.subtle.digest.bind(crypto.subtle);
    let announceDigest!: () => void;
    let releaseDigest!: () => void;
    const digestStarted = new Promise<void>((resolve) => {
      announceDigest = resolve;
    });
    const digestGate = new Promise<void>((resolve) => {
      releaseDigest = resolve;
    });
    const digest = vi
      .spyOn(crypto.subtle, "digest")
      .mockImplementation(async (algorithm, data) => {
        announceDigest();
        await digestGate;
        return originalDigest(algorithm, data);
      });
    const invitationPromise = f.campaigns.runCampaignCommand(f.campaignId, {
      type: "create-invitation",
      expectedVersion: detail.campaign.version,
    });
    let grantSettled = false;
    const input = command(f.firstId, f.secondId);
    input.recipients.forEach((recipient) => {
      recipient.userId = f.characters.userId;
    });
    const grantPromise = f.grant(f.campaignId, input).then((result) => {
      grantSettled = true;
      return result;
    });

    await digestStarted;
    await new Promise((resolve) => setTimeout(resolve, 0));
    const grantWasBlocked = !grantSettled;
    releaseDigest();
    try {
      await Promise.all([invitationPromise, grantPromise]);
    } finally {
      releaseDigest();
      digest.mockRestore();
    }

    const current = await f.campaigns.getCampaign(f.campaignId);
    expect(grantWasBlocked).toBe(true);
    expect(current.campaign.invitations).toHaveLength(1);
    expect(current.powerPointGrants).toHaveLength(1);
  });

  it("funds a structured alternate vehicle group once and rejects stale or unauthorized contributions", async () => {
    vi.stubGlobal("window", { location: { origin: "https://midnight.test" } });
    const f = await setup();
    const contributorId = "contributor-" + crypto.randomUUID();
    const contributorRepo = new LocalCharacterRepository(contributorId);
    const contributorSheet = await contributorRepo.saveCharacter(characterData(contributorId));
    const member = new LocalCampaignRepository(contributorId);
    const beforeInvite = await f.campaigns.getCampaign(f.campaignId);
    const invite = await f.campaigns.runCampaignCommand(f.campaignId, {
      type: "create-invitation", expectedVersion: beforeInvite.campaign.version,
    });
    const token = new URL(invite.invitationUrl!).searchParams.get("invite")!;
    const joined = await member.runCampaignCommand(f.campaignId, { type: "accept-invitation", token });
    await member.runCampaignCommand(f.campaignId, {
      type: "link-character", characterId: contributorSheet, expectedVersion: joined.detail!.campaign.version,
    });
    const id = "structured-boat-" + crypto.randomUUID();
    const wingId = id + "-air";
    const base: CharacterAsset = {
      id, name: "Veículo anfíbio sintético", kind: "equipment", pointCost: 7,
      profile: { kind: "vehicle", size: "medium", strength: 0, toughness: 5, defense: 0,
        speed: [{ mode: "ground", effectId: "velocidade", rank: 5 }, { mode: "water", effectId: "natacao", rank: 4 }],
        construction: { version: 1, movementBilling: "alternate", features: [{ id: "remote-control", rank: 1 }] },
      },
    };
    const alternate: CharacterAsset = {
      id: wingId, name: "Alternativo aéreo sintético", kind: "equipment", pointCost: 1,
      profile: { kind: "vehicle", size: "medium", strength: 0, toughness: 5, defense: 0,
        speed: [{ mode: "air", effectId: "voo", rank: 2 }],
        construction: { version: 1, movementBilling: "alternate", features: [] },
      },
      alternateVehicle: { baseVehicleAssetId: id, fullPointCost: 4 },
    };
    const budget = [{ id: "vehicle-allowance", advantageId: "equipamento", ranks: 2 }];
    await f.characters.updateCharacter(f.firstId, { assets: [base, alternate], advantages: budget });
    const reducedBase: CharacterAsset = { ...base, pointCost: 3,
      profile: { kind: "vehicle", size: "medium", toughness: 5, strength: 0, defense: 0,
        speed: [{ mode: "ground", effectId: "velocidade", rank: 3 }],
        construction: { version: 1, movementBilling: "alternate", features: [] } } };
    await expect(f.characters.updateCharacter(f.firstId, { assets: [reducedBase, alternate] }))
      .rejects.toThrow(/não pode superar o custo/);
    await contributorRepo.updateCharacter(contributorSheet, { advantages: budget });
    const registered = await f.campaigns.runVehicleCommand(f.campaignId, { type: "register", characterId: f.firstId, assetId: id });
    const record = registered.vehicles.find(({ record }) => record.assetId === id)!.record;
    expect(record).toMatchObject({ equipmentCost: 8, constructionPricingVersion: 1, groupAssetIds: [id, wingId] });
    const shares = [{ userId: f.characters.userId, characterId: f.firstId, equipmentPoints: 5 },
      { userId: contributorId, characterId: contributorSheet, equipmentPoints: 3 }];
    const input = { type: "cost-shares" as const, assetId: id, expectedVersion: record.version, shares };
    const observer = new LocalCampaignRepository("observer-" + crypto.randomUUID());
    await expect(observer.runVehicleCommand(f.campaignId, input)).rejects.toThrow();
    const concurrent = await Promise.allSettled([f.campaigns.runVehicleCommand(f.campaignId, input),
      f.campaigns.runVehicleCommand(f.campaignId, input)]);
    const [first, stale] = concurrent;
    if (first.status === "rejected") throw first.reason;
    expect(stale.status).toBe("rejected");
    const reload = await new LocalCampaignRepository(f.characters.userId).getCampaign(f.campaignId);
    expect(reload.vehicles.find(({ record }) => record.assetId === id)?.record).toMatchObject({ costShares: shares, version: record.version + 1 });
    const ownerRepository = new LocalCharacterRepository(f.characters.userId);
    const owner = (await ownerRepository.getCharacter(f.firstId))!;
    const newAlternate = { ...alternate, id: "new-" + wingId };
    await expect(ownerRepository.updateCharacter(f.firstId, {
      assets: [...owner.assets ?? [], newAlternate],
    })).rejects.toThrow(/veículo registrado/);
    expect((await ownerRepository.getCharacter(f.firstId))?.assets).toEqual(owner.assets);
    const contributor = (await new LocalCharacterRepository(contributorId).getCharacter(contributorSheet))!;
    expect(calculateEquipmentPointBreakdown(owner.advantages, owner.assets ?? []).spent).toBe(5);
    expect(calculateEquipmentPointBreakdown(contributor.advantages, contributor.assets ?? []).spent).toBe(3);
    expect(owner.assets?.find(({ id }) => id === wingId)?.alternateVehicle).toEqual(alternate.alternateVehicle);
  });

  it("serializes vehicle registration with grants while loading its character", async () => {
    const f = await setup();
    const vehicle: CharacterAsset = {
      id: `vehicle-${crypto.randomUUID()}`,
      name: "Carro de teste",
      kind: "equipment",
      pointCost: 2,
      profile: {
        kind: "vehicle",
        size: "medium",
        strength: 1,
        speed: [{ mode: "ground", effectId: "vehicle-speed", rank: 5 }],
        defense: 0,
        toughness: 5,
      },
    };
    await f.characters.updateCharacter(f.firstId, { assets: [vehicle] });
    const originalGetCharacter =
      LocalCharacterRepository.prototype.getCharacter;
    let announceCharacterRead!: () => void;
    let releaseCharacterRead!: () => void;
    const characterReadStarted = new Promise<void>((resolve) => {
      announceCharacterRead = resolve;
    });
    const characterReadGate = new Promise<void>((resolve) => {
      releaseCharacterRead = resolve;
    });
    let paused = false;
    const getCharacter = vi
      .spyOn(LocalCharacterRepository.prototype, "getCharacter")
      .mockImplementation(async function (
        this: LocalCharacterRepository,
        characterId: string,
      ) {
        const character = await originalGetCharacter.call(this, characterId);
        if (
          !paused &&
          this.userId === f.characters.userId &&
          characterId === f.firstId
        ) {
          paused = true;
          announceCharacterRead();
          await characterReadGate;
        }
        return character;
      });
    const vehiclePromise = f.campaigns.runVehicleCommand(f.campaignId, {
      type: "register",
      characterId: f.firstId,
      assetId: vehicle.id,
    });
    let grantSettled = false;
    const input = command(f.firstId, f.secondId);
    input.recipients.forEach((recipient) => {
      recipient.userId = f.characters.userId;
    });
    const grantPromise = f.grant(f.campaignId, input).then((result) => {
      grantSettled = true;
      return result;
    });

    await characterReadStarted;
    await new Promise((resolve) => setTimeout(resolve, 0));
    const grantWasBlocked = !grantSettled;
    releaseCharacterRead();
    try {
      await Promise.all([vehiclePromise, grantPromise]);
    } finally {
      releaseCharacterRead();
      getCharacter.mockRestore();
    }

    const current = await f.campaigns.getCampaign(f.campaignId);
    expect(grantWasBlocked).toBe(true);
    expect(
      current.vehicles.some((record) => record.record.assetId === vehicle.id),
    ).toBe(true);
    expect(current.powerPointGrants).toHaveLength(1);
  });
});

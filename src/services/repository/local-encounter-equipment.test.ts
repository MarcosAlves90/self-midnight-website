// @vitest-environment jsdom
import { expect, it } from "vitest";
import { LocalEncounterFixtureRepository as LocalEncounterRepository } from "@/test/fixtures/local-encounter-fixture-repository";
import { disarmCharacter } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { CharacterAsset } from "@/modules/character-assets";
import { LocalCharacterRepository } from "./local-character-repo";
import {
  getResolvedEncounterParticipantId,
  type EncounterDocument,
} from "./encounter-repo";

it("cannot overwrite newer readied gear with a stale local command, while allowing the legacy payload", async () => {
  const adminId = "equipment-local-gm";
  const owner = "equipment-local-owner";
  const asset = (id: string, rank: number): CharacterAsset => ({
    id,
    name: id,
    kind: "equipment",
    pointCost: 2 * rank,
    profile: { kind: "armor", category: "shield", activeDefenseBonus: rank },
  });
  const character = {
    ...disarmCharacter(owner, 1, 2),
    assets: [asset("shield-one", 1), asset("shield-two", 2)],
    advantages: [{ id: "gear-funding", advantageId: "equipamento", ranks: 2 }],
  };
  await new LocalCharacterRepository(owner).saveCharacter(
    character,
    character.id,
  );
  const repo = new LocalEncounterRepository(adminId, true);
  const table = await repo.createEncounter({
    title: "Mesa sintética",
    participants: [{ userId: owner, characterId: character.id }],
  });
  const participantId = getResolvedEncounterParticipantId({
    userId: owner,
    characterId: character.id,
  });
  const ready = {
    type: "adjudicate-session-equipment",
    participantId,
    mode: "ready",
  } as const;
  const first = await repo.applyEvent(table.id, {
    ...ready,
    assetId: "shield-one",
  });
  const second = await repo.applyEvent(table.id, {
    ...ready,
    assetId: "shield-two",
    expectedVersion: first.version,
  });
  await expect(
    repo.applyEvent(table.id, {
      ...ready,
      assetId: "shield-one",
      expectedVersion: first.version,
    }),
  ).rejects.toThrow(/mudou/);

  const current = await new Promise<EncounterDocument | undefined>(
    (resolve) => {
      const stop = new LocalEncounterRepository(
        adminId,
        true,
      ).onAvailableEncounters((items) => {
        stop();
        resolve(items.find(({ id }) => id === table.id));
      });
    },
  );
  expect(current?.version).toBe(second.version);
  expect(
    current?.session?.participants[participantId]?.sessionEquipment
      ?.equippedShieldId,
  ).toBe("shield-two");
});

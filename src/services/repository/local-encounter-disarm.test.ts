import { LocalEncounterFixtureRepository as LocalEncounterRepository } from "@/test/fixtures/local-encounter-fixture-repository";
// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { LocalCharacterRepository } from "./local-character-repo";
import {
  getResolvedEncounterParticipantId,
  type EncounterDocument,
} from "./encounter-repo";
import { disarmCharacter } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";

it("persists free catch with local compare-and-swap and reopens the latest result", async () => {
  const actor = disarmCharacter("disarm-local-actor", 5, 8);
  const holder = disarmCharacter("disarm-local-holder", 1, 0);
  await new LocalCharacterRepository(actor.userId).saveCharacter(
    actor,
    actor.id,
  );
  await new LocalCharacterRepository(holder.userId).saveCharacter(
    holder,
    holder.id,
  );
  const actorId = getResolvedEncounterParticipantId({
    userId: actor.userId,
    characterId: actor.id,
  });
  const holderId = getResolvedEncounterParticipantId({
    userId: holder.userId,
    characterId: holder.id,
  });
  const adminId = "disarm-local-gm";
  const repo = new LocalEncounterRepository(adminId, true);
  let doc = await repo.createEncounter({
    title: "Disarm local",
    participants: [
      { userId: actor.userId, characterId: actor.id },
      { userId: holder.userId, characterId: holder.id },
      {
        kind: "object",
        participantId: "disarm-local-object",
        heldByParticipantId: holderId,
        initiative: -50,
        label: "Cajado",
        objectProfile: {
          material: "wood",
          baseToughness: 3,
          thicknessRankAdjustment: 0,
        },
      },
    ],
  });
  for (
    let turn = 0;
    turn < 4 && doc.state.activeParticipantId !== actorId;
    turn++
  ) {
    doc = await repo.applyEvent(doc.id, { type: "advance-turn" });
  }
  expect(doc.state.activeParticipantId).toBe(actorId);
  doc = await repo.applyEvent(doc.id, {
    type: "set-position",
    participantId: actorId,
    position: { x: 0, y: 0 },
  });
  doc = await repo.applyEvent(doc.id, {
    type: "set-position",
    participantId: holderId,
    position: { x: 4, y: 0 },
  });

  const request = {
    type: "disarm-unarmed",
    participantId: actorId,
    objectId: "disarm-local-object",
    expectedVersion: doc.version,
    heldConfirmed: true,
    catchOnSuccess: true,
  } as const;
  const dice = vi
    .spyOn(Math, "random")
    .mockReturnValueOnce(0.7)
    .mockReturnValueOnce(0.8)
    .mockReturnValueOnce(0.1);
  try {
    await expect(
      new LocalEncounterRepository(actor.userId, false).applyEvent(
        doc.id,
        request,
      ),
    ).rejects.toThrow(/mestre/);
    expect(dice).not.toHaveBeenCalled();
    const results = await Promise.allSettled([
      repo.applyEvent(doc.id, request),
      repo.applyEvent(doc.id, request),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(dice).toHaveBeenCalledTimes(3);
    const reopened = await new Promise<EncounterDocument | undefined>(
      (resolve) => {
        const stop = new LocalEncounterRepository(
          adminId,
          true,
        ).onAvailableEncounters((items) => {
          stop();
          resolve(items.find(({ id }) => id === doc.id));
        });
      },
    );
    expect(reopened?.state.lastDisarm).toMatchObject({ outcome: "caught" });
    expect(reopened?.state.participants["disarm-local-object"]).toMatchObject({
      heldByParticipantId: actorId,
      position: { x: 0, y: 0 },
    });
    await expect(repo.applyEvent(doc.id, request)).rejects.toThrow(/versão/);
    expect(dice).toHaveBeenCalledTimes(3);
  } finally {
    dice.mockRestore();
  }
});

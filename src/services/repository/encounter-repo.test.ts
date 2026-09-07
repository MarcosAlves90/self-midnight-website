import { afterEach, describe, expect, it } from "vitest";
import type { EncounterEvent } from "@/modules/encounter-state";
import {
  LocalEncounterRepository,
  resetLocalEncounterRepositoryForTests,
} from "./local-encounter-repo";

const participants = [
  { userId: "user-1", label: "Um", initiative: 10 },
  { userId: "user-2", label: "Dois", initiative: 5 },
];

describe("LocalEncounterRepository", () => {
  afterEach(() => {
    resetLocalEncounterRepositoryForTests();
  });

  it("permite criação apenas ao administrador e publica um estado iniciado", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    const participant = new LocalEncounterRepository("user-1", false);

    await expect(
      participant.createEncounter({ title: "Cena 1", participants }),
    ).rejects.toThrow("administrador");

    const created = await admin.createEncounter({
      title: "Cena 1",
      participants,
    });

    expect(created.status).toBe("active");
    expect(created.state.started).toBe(true);
    expect(created.state.activeParticipantId).toBe("user-1");
    expect(created.participantUserIds).toEqual(["user-1", "user-2"]);
  });

  it("entrega somente encontros do administrador ou dos usuários convidados", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    await admin.createEncounter({ title: "Cena 1", participants });

    const participantUpdates: string[][] = [];
    const outsiderUpdates: string[][] = [];
    const participant = new LocalEncounterRepository("user-2", false);
    const outsider = new LocalEncounterRepository("outsider", false);
    const stopParticipant = participant.onAvailableEncounters((items) =>
      participantUpdates.push(items.map((item) => item.title)),
    );
    const stopOutsider = outsider.onAvailableEncounters((items) =>
      outsiderUpdates.push(items.map((item) => item.title)),
    );

    await Promise.resolve();
    stopParticipant();
    stopOutsider();

    expect(participantUpdates.at(-1)).toEqual(["Cena 1"]);
    expect(outsiderUpdates.at(-1)).toEqual([]);
  });

  it("aplica eventos somente no escopo do administrador ou do próprio turno", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    const participant = new LocalEncounterRepository("user-1", false);
    const outsider = new LocalEncounterRepository("outsider", false);
    const created = await admin.createEncounter({
      title: "Cena 1",
      participants,
    });
    const spend: EncounterEvent = {
      type: "spend-action",
      participantId: "user-1",
      actionType: "standard",
    };

    const updated = await participant.applyEvent(created.id, spend);
    expect(updated.state.actionsByParticipant["user-1"].standard).toBe(0);
    await expect(outsider.applyEvent(created.id, spend)).rejects.toThrow(
      "participante",
    );
  });
});

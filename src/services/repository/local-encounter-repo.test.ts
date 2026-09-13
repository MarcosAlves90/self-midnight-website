import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";

import {
  LocalEncounterRepository,
  resetLocalEncounterRepositoryForTests,
} from "./local-encounter-repo";

const source = readFileSync(
  new URL("./local-encounter-repo.ts", import.meta.url),
  "utf8",
);

describe("local encounter Cloud persistence", () => {
  afterEach(() => {
    resetLocalEncounterRepositoryForTests();
  });

  it("advances the encounter through the same server-owned Cloud schedule path", () => {
    expect(source).toContain(
      "advanceEncounterTurn(current.state, current.session",
    );
    expect(source).toContain("state: nextState");
    expect(source).toContain("session: advanced.session");
  });

  it("persists administrator perception blockers through the local repository", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    const participant = new LocalEncounterRepository("user-1", false);
    const created = await admin.createEncounter({
      title: "Cena sensorial",
      participants: [
        { userId: "user-1", label: "Alvo", initiative: 10 },
        { userId: "user-2", label: "Outro", initiative: 5 },
      ],
    });

    const blocked = await admin.applyEvent(created.id, {
      type: "add-perception-blocker",
      participantId: "user-1",
      sense: "visual",
    });

    expect(blocked.state.perceptionBlockers).toEqual([
      { participantId: "user-1", sense: "visual" },
    ]);
    await expect(
      participant.applyEvent(created.id, {
        type: "remove-perception-blocker",
        participantId: "user-1",
        sense: "visual",
      }),
    ).rejects.toThrow("configurar");

    const cleared = await admin.applyEvent(created.id, {
      type: "remove-perception-blocker",
      participantId: "user-1",
      sense: "visual",
    });
    expect(cleared.state.perceptionBlockers).toBeUndefined();
  });
});

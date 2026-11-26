import { afterEach, describe, expect, it, vi } from "vitest";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { openEncounterArchive } from "./archive";
import {
  captureEncounterArchiveOutcome,
  prepareEncounterArchiveCapture,
  exportCurrentEncounterArchive,
} from "./storage";

const owner = "gm-1";
const secret = "a 32-byte minimum test key for the suite";

function fakeStore() {
  let record: unknown;
  let wrote = false;
  const reference = {
    get: async () => ({ data: () => record }),
  };
  const database = { collection: () => ({ doc: () => reference }) };
  const transaction = {
    get: () => {
      if (wrote) throw new Error("Firestore reads must precede writes");
      return reference.get();
    },
    set: (_reference: unknown, data: unknown) => {
      record = data;
    },
  };
  return {
    db: database as unknown as Parameters<
      typeof exportCurrentEncounterArchive
    >[0],
    markAnotherWrite: () => {
      wrote = true;
    },
    tx: transaction as unknown as Parameters<
      typeof captureEncounterArchiveOutcome
    >[1],
  };
}

function frame(version: number): EncounterDocument {
  return {
    id: "x",
    adminId: owner,
    title: "Encontro",
    participantUserIds: [],
    status: "active",
    state: {
      id: "x",
      started: true,
      round: version,
      participants: {},
      initiativeOrder: [],
      activeParticipantId: null,
      actionsByParticipant: {},
    },
    version,
    createdAt: new Date("2026-11-25T13:00:00.000Z"),
    updatedAt: new Date("2026-11-25T13:00:00.000Z"),
  };
}

afterEach(() => vi.unstubAllEnvs());

describe("encounter archive retention", () => {
  it("exports consecutive recorded revisions and visibly restarts after a gap", async () => {
    vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", secret);
    const { db, tx } = fakeStore();
    await captureEncounterArchiveOutcome(
      db,
      tx,
      frame(1),
      frame(2),
      owner,
      "start-encounter",
    );
    await captureEncounterArchiveOutcome(
      db,
      tx,
      frame(2),
      frame(3),
      owner,
      "advance-turn",
    );
    const recorded = openEncounterArchive(
      await exportCurrentEncounterArchive(db, frame(3), owner, secret),
      owner,
      secret,
    );
    expect(recorded.archive.checkpoint.revision).toBe(1);
    expect(
      recorded.archive.events.map((event) => event.frame.revision),
    ).toEqual([2, 3]);

    const afterGap = openEncounterArchive(
      await exportCurrentEncounterArchive(db, frame(4), owner, secret),
      owner,
      secret,
    );
    expect(afterGap.archive.checkpoint.revision).toBe(4);
    expect(afterGap.archive.events).toEqual([]);

    await captureEncounterArchiveOutcome(
      db,
      tx,
      frame(4),
      frame(5),
      owner,
      "advance-turn",
    );
    const restarted = openEncounterArchive(
      await exportCurrentEncounterArchive(db, frame(5), owner, secret),
      owner,
      secret,
    );
    expect(restarted.archive.checkpoint.revision).toBe(4);
    expect(
      restarted.archive.events.map((event) => event.frame.revision),
    ).toEqual([5]);
  });
  it("preloads history before an action applies its other transaction writes", async () => {
    vi.stubEnv("ENCOUNTER_ARCHIVE_SECRET", secret);
    const { db, tx, markAnotherWrite } = fakeStore();
    const record = await prepareEncounterArchiveCapture(
      db,
      tx,
      frame(1),
      owner,
      "damage",
    );
    markAnotherWrite();
    record(frame(2));
    const result = openEncounterArchive(
      await exportCurrentEncounterArchive(db, frame(2), owner, secret),
      owner,
      secret,
    );
    expect(result.archive.events).toMatchObject([
      { action: "damage", frame: { revision: 2 } },
    ]);
  });
});

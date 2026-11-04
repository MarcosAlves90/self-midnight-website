import { describe, expect, it } from "vitest";

import { createSessionState } from "./session-state";
import {
  appendSessionEventRecord,
  classifySessionEventRecordWrite,
  createSessionEventJournal,
  parseSessionEventJournal,
  replaySessionEventJournal,
  serializeSessionEventJournal,
  type SessionEventRecord,
} from "./session-event-journal";

const registerObjectRecord: SessionEventRecord = {
  eventId: "session-event-1",
  revision: 1,
  recordedAt: 1_000,
  source: "test",
  event: {
    type: "register-participant",
    participantId: "object-1",
    kind: "object",
  },
};

const manualWeakenRecord: SessionEventRecord = {
  eventId: "session-event-2",
  revision: 2,
  recordedAt: 1_001,
  source: "test",
  event: {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "weakened-toughness-1",
      participantId: "object-1",
      traitId: "toughness",
      points: 3,
      maximum: 5,
      source: "power:weaken-1",
      recoveryPolicy: "manual",
    },
  },
};

describe("session event journal", () => {
  it("sorts, serializes and replays a manual recovery policy without losing it", () => {
    const journal = createSessionEventJournal([
      manualWeakenRecord,
      registerObjectRecord,
    ]);
    const parsed = parseSessionEventJournal(
      serializeSessionEventJournal(journal),
    );
    const replayed = replaySessionEventJournal(parsed);

    expect(parsed.records.map(({ revision }) => revision)).toEqual([1, 2]);
    expect(replayed.participants["object-1"]).toMatchObject({
      kind: "object",
      weakenedTraits: [
        expect.objectContaining({
          traitId: "toughness",
          recoveryPolicy: "manual",
        }),
      ],
    });
  });

  it("appends immutably and rejects an existing event id", () => {
    const journal = createSessionEventJournal([registerObjectRecord]);
    const appended = appendSessionEventRecord(journal, manualWeakenRecord);

    expect(journal.records).toHaveLength(1);
    expect(appended.records).toHaveLength(2);
    expect(() =>
      appendSessionEventRecord(appended, structuredClone(manualWeakenRecord)),
    ).toThrow("session event record already exists");
  });

  it("rejects duplicate event ids and revisions before replay", () => {
    expect(() =>
      createSessionEventJournal([
        registerObjectRecord,
        { ...manualWeakenRecord, eventId: registerObjectRecord.eventId },
      ]),
    ).toThrow("session event id is duplicated");
    expect(() =>
      createSessionEventJournal([
        registerObjectRecord,
        { ...manualWeakenRecord, revision: registerObjectRecord.revision },
      ]),
    ).toThrow("session event revision is duplicated");
  });

  it("rejects malformed JSON and unsupported journal versions", () => {
    expect(() => parseSessionEventJournal("not-json")).toThrow(
      "session event journal JSON is invalid",
    );
    expect(() =>
      parseSessionEventJournal(JSON.stringify({ version: 2, records: [] })),
    ).toThrow("session event journal version is unsupported");
    expect(() =>
      parseSessionEventJournal(JSON.stringify({ version: 1, records: {} })),
    ).toThrow("session event journal records must be an array");
  });

  it("does not mutate the initial state while replaying", () => {
    const initialState = createSessionState();
    const before = structuredClone(initialState);

    replaySessionEventJournal(
      createSessionEventJournal([registerObjectRecord, manualWeakenRecord]),
      initialState,
    );

    expect(initialState).toEqual(before);
  });

  it("classifies append, equivalent retry and conflicting retry explicitly", () => {
    expect(
      classifySessionEventRecordWrite(undefined, registerObjectRecord),
    ).toBe("append");
    expect(
      classifySessionEventRecordWrite(
        registerObjectRecord,
        structuredClone(registerObjectRecord),
      ),
    ).toBe("duplicate");
    expect(
      classifySessionEventRecordWrite(registerObjectRecord, {
        ...registerObjectRecord,
        source: "other-adapter",
      }),
    ).toBe("conflict");
    expect(() =>
      classifySessionEventRecordWrite(
        { ...registerObjectRecord, eventId: "different" },
        registerObjectRecord,
      ),
    ).toThrow("session event record ids must match");
  });
});

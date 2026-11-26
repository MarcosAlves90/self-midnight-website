import { describe, expect, it } from "vitest";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import {
  createPrivateEncounterArchive,
  encounterArchiveFrameDigest,
  openEncounterArchive,
  sealEncounterArchive,
} from "./archive";

const owner = "gm-1";
const secret = "a 32-byte minimum test key for the suite";
const t0 = "2026-11-25T13:00:00.000Z";
const t1 = "2026-11-25T14:00:00.000Z";

function source(): EncounterDocument {
  return {
    id: "enc-1",
    adminId: owner,
    title: "Encontro de teste",
    status: "active",
    version: 2,
    participantUserIds: [owner],
    state: {
      id: "enc-1",
      started: true,
      round: 1,
      participants: {
        "seat-1": {
          id: "seat-1",
          userId: owner,
          characterId: "hero-1",
          label: "Heroína",
          initiative: 11,
        },
      },
      initiativeOrder: ["seat-1"],
      activeParticipantId: "seat-1",
      actionsByParticipant: {},
    },
    createdAt: new Date(t0),
    updatedAt: new Date(t0),
  };
}

function archive() {
  return createPrivateEncounterArchive(source(), owner, new Date(t1));
}

describe("private encounter archive", () => {
  it("round-trips a detached checkpoint without inventing legacy events", () => {
    const pack = archive();
    const file = sealEncounterArchive(pack, owner, secret);
    expect(openEncounterArchive(file, owner, secret)).toEqual({
      archive: pack,
      current: pack.checkpoint,
    });
  });

  it("preserves session damage separately from encounter ordering", () => {
    const registered = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "seat-1",
      kind: "character",
    }).state;
    const session = applySessionEvent(registered, {
      type: "record-damage",
      participantId: "seat-1",
      amount: 1,
    }).state;
    const pack = createPrivateEncounterArchive(
      { ...source(), session },
      owner,
      new Date(t1),
    );
    const restored = openEncounterArchive(
      sealEncounterArchive(pack, owner, secret),
      owner,
      secret,
    );
    expect(restored.current.session).toEqual(session);
  });

  it("replays contiguous revisions in order and rejects repeated or disconnected entries", () => {
    const pack = archive();
    const next = {
      ...pack.checkpoint,
      at: t1,
      revision: 3,
      state: { ...pack.checkpoint.state, round: 2 },
    };
    const event = {
      action: "advance-turn",
      frame: next,
      previous: encounterArchiveFrameDigest(pack.checkpoint),
    };
    const history = { ...pack, events: [event] };
    expect(
      openEncounterArchive(
        sealEncounterArchive(history, owner, secret),
        owner,
        secret,
      ).current,
    ).toEqual(next);
    expect(() =>
      sealEncounterArchive({ ...pack, events: [event, event] }, owner, secret),
    ).toThrow(/reproduzido/);
    expect(() =>
      sealEncounterArchive(
        { ...pack, events: [{ ...event, previous: "other" }] },
        owner,
        secret,
      ),
    ).toThrow(/reproduzido/);
  });

  it("rejects tampering, foreign accounts, unknown versions and missing references", () => {
    const pack = archive();
    const text = sealEncounterArchive(pack, owner, secret);
    expect(() =>
      openEncounterArchive(
        text.replace("private-archive", "active-campaign"),
        owner,
        secret,
      ),
    ).toThrow(/Assinatura/);
    expect(() => openEncounterArchive(text, "gm-2", secret)).toThrow(/conta/);
    expect(() =>
      sealEncounterArchive({ ...pack, version: 99 }, owner, secret),
    ).toThrow(/versão/);

    const bad = {
      ...pack,
      checkpoint: {
        ...pack.checkpoint,
        state: { ...pack.checkpoint.state, initiativeOrder: ["ghost"] },
      },
    };
    expect(() => sealEncounterArchive(bad, owner, secret)).toThrow(
      /inexistente/,
    );
  });

  it("refuses external user access and embedded campaign data before sealing", () => {
    expect(() =>
      createPrivateEncounterArchive(
        { ...source(), participantUserIds: ["external"] },
        owner,
        new Date(t1),
      ),
    ).toThrow(/externos/);
    const pack = archive();
    const withCampaign = {
      ...pack,
      checkpoint: {
        ...pack.checkpoint,
        state: { ...pack.checkpoint.state, campaignId: "external" },
      },
    };
    expect(() => sealEncounterArchive(withCampaign, owner, secret)).toThrow(
      /campanha/,
    );
  });
});

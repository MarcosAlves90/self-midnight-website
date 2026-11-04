import { describe, expect, it } from "vitest";

import {
  createAuthorizedEquipmentLifecycleEvent,
  createAuthorizedEquipmentLifecycleEventRecord,
  type EquipmentLifecycleAdjudication,
} from "./equipment-lifecycle-authorization";

const adjudication: EquipmentLifecycleAdjudication = {
  adjudicatorId: "gm-1",
  type: "set-equipment-condition",
  participantId: "hero-1",
  assetId: "equipment-1",
  condition: "damaged",
  source: "gm-complication",
};

const authorization = {
  authorizedAdjudicatorIds: ["gm-1"],
};

describe("equipment lifecycle authorization", () => {
  it("creates a defensive event for an explicitly authorized adjudicator", () => {
    const event = createAuthorizedEquipmentLifecycleEvent(
      adjudication,
      authorization,
    );

    expect(event).toEqual({
      type: "set-equipment-condition",
      participantId: "hero-1",
      assetId: "equipment-1",
      condition: "damaged",
      source: "gm-complication",
    });
    expect(event).not.toBe(adjudication);
  });

  it("creates a journal record without mixing adjudicator identity into the event", () => {
    const record = createAuthorizedEquipmentLifecycleEventRecord(
      adjudication,
      authorization,
      {
        eventId: "lifecycle-event-1",
        revision: 1,
        recordedAt: 1_000,
        source: "gm-session-adapter",
      },
    );

    expect(record).toMatchObject({
      eventId: "lifecycle-event-1",
      revision: 1,
      source: "gm-session-adapter",
      event: {
        type: "set-equipment-condition",
        assetId: "equipment-1",
      },
    });
    expect(record.event).not.toHaveProperty("adjudicatorId");
  });

  it("rejects an adjudicator outside the caller-provided allowlist", () => {
    expect(() =>
      createAuthorizedEquipmentLifecycleEvent(adjudication, {
        authorizedAdjudicatorIds: ["other-gm"],
      }),
    ).toThrow("equipment lifecycle adjudicator is not authorized");
    expect(() =>
      createAuthorizedEquipmentLifecycleEvent(adjudication, {
        authorizedAdjudicatorIds: [],
      }),
    ).toThrow("equipment lifecycle adjudicator is not authorized");
  });

  it("rejects malformed adjudicator and authorization data", () => {
    expect(() =>
      createAuthorizedEquipmentLifecycleEvent(
        { ...adjudication, adjudicatorId: "" },
        authorization,
      ),
    ).toThrow("equipment lifecycle adjudicator id must not be empty");
    expect(() =>
      createAuthorizedEquipmentLifecycleEvent(adjudication, {
        authorizedAdjudicatorIds: [""],
      }),
    ).toThrow(
      "equipment lifecycle authorized adjudicator id must not be empty",
    );
    expect(() =>
      createAuthorizedEquipmentLifecycleEvent(
        {
          ...adjudication,
          source: "invalid" as "gm-complication",
        },
        authorization,
      ),
    ).toThrow("equipment lifecycle source is invalid");
  });

  it("does not validate catalog membership in the authorization boundary", () => {
    const event = createAuthorizedEquipmentLifecycleEvent(
      { ...adjudication, assetId: "device-1" },
      authorization,
    );

    expect(event.assetId).toBe("device-1");
  });
});

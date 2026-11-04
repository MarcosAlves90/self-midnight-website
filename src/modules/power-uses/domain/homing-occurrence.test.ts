import { describe, expect, it } from "vitest";

import { getHomingScheduleOccurrenceId } from "./homing-occurrence";

describe("Homing schedule occurrence identity", () => {
  it("derives a deterministic temporal identity", () => {
    expect(getHomingScheduleOccurrenceId("homing-action", "2:alice")).toBe(
      "homing-action@2:alice",
    );
  });

  it("rejects empty logical ids and invalid turn keys", () => {
    expect(() => getHomingScheduleOccurrenceId(" ", "2:alice")).toThrow(
      "schedule id must not be empty",
    );
    expect(() => getHomingScheduleOccurrenceId("action", "0:alice")).toThrow(
      "due turn key must be round:participant",
    );
    expect(() => getHomingScheduleOccurrenceId("action", "2:")).toThrow(
      "due turn participant must not be empty",
    );
  });
});

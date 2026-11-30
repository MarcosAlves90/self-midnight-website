import { describe, expect, it, vi } from "vitest";
import { canEndMindReadingContact, resolveMindReadingAttempt } from "./mind-reading-contact";

const clear = {
  rank: 8,
  targetWill: 3,
  perception: { state: "pinpointed", acute: true, partialConcealment: false } as const,
  lineOfEffect: true,
  previousRetryRequiresExtraEffort: false,
  retryEffortSpent: false,
};

function rolls(...values: number[]) {
  return () => {
    const value = values.shift();
    if (value === undefined) throw new Error("Unexpected die");
    return value;
  };
}

describe("Mind Reading contact (Handbook p. 169)", () => {
  it.each([
    [2, 6, "surface"],
    [9, 8, "personal"],
    [14, 8, "memory"],
    [19, 8, "subconscious"],
  ])("maps the actual opposed check %d/%d to %s", (power, will, contact) => {
    expect(resolveMindReadingAttempt(clear, rolls(power, will))).toEqual({ kind: "contact", contact });
  });

  it("uses the opposed winner for a tied total", () => {
    expect(resolveMindReadingAttempt(clear, rolls(5, 10))).toEqual({ kind: "contact", contact: "surface" });
    expect(resolveMindReadingAttempt({ ...clear, targetWill: 12 }, rolls(10, 6)))
      .toEqual({ kind: "resisted", retryRequiresExtraEffort: false });
  });

  it("marks a loss by five or more and blocks a new attempt without verified effort", () => {
    expect(resolveMindReadingAttempt(clear, rolls(2, 12))).toEqual({ kind: "resisted", retryRequiresExtraEffort: true });
    const roller = vi.fn(() => 10);
    expect(resolveMindReadingAttempt({ ...clear, previousRetryRequiresExtraEffort: true }, roller))
      .toEqual({ kind: "blocked", reason: "requires-extra-effort" });
    expect(roller).not.toHaveBeenCalled();
    expect(resolveMindReadingAttempt({ ...clear, previousRetryRequiresExtraEffort: true, retryEffortSpent: true }, rolls(9, 8)).kind)
      .toBe("contact");
  });

  it("requires precise detection and an independently clear line of effect before rolling", () => {
    const roller = vi.fn(() => 10);
    expect(resolveMindReadingAttempt({ ...clear, perception: { state: "detected", acute: true } }, roller).kind).toBe("blocked");
    expect(resolveMindReadingAttempt({ ...clear, lineOfEffect: false }, roller).kind).toBe("blocked");
    expect(roller).not.toHaveBeenCalled();
  });

  it("checks target Will at the end of turn against 10 + rank", () => {
    expect(canEndMindReadingContact(8, 3, 14)).toBe(false);
    expect(canEndMindReadingContact(8, 3, 15)).toBe(true);
    expect(() => canEndMindReadingContact(0, 3, 20)).toThrow();
  });
});

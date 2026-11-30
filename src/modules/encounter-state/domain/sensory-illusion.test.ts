import { describe, expect, it, vi } from "vitest";
import { fitsBasicIllusionSize, getBasicIllusionMaintenanceAction, resolveIllusionRecognition } from "./sensory-illusion";

const view = {
  rank: 6, illusionSenses: ["visual"], observerSenses: ["visual"],
  interacting: true, proof: false, countersIllusion: false, informedBySuccessfulObserver: false, insight: 4,
} as const;

describe("Illusion recognition (Handbook pp. 163–164)", () => {
  it("does not roll for unrelated senses or an ordinary observer who has not interacted", () => {
    const roll = vi.fn(() => 12);
    expect(resolveIllusionRecognition({ ...view, observerSenses: ["auditory"] }, roll)).toBe("out-of-scope");
    expect(resolveIllusionRecognition({ ...view, interacting: false }, roll)).toBe("not-examined");
    expect(roll).not.toHaveBeenCalled();
  });

  it("rolls only for the specific observer and uses DC 10 + rank", () => {
    expect(resolveIllusionRecognition(view, () => 11)).toBe("believed");
    expect(resolveIllusionRecognition(view, () => 12)).toBe("recognized");
  });

  it("treats proof and Counters Illusion as automatic for eligible sensory observers", () => {
    const roll = vi.fn(() => 1);
    expect(resolveIllusionRecognition({ ...view, interacting: false, proof: true }, roll)).toBe("recognized");
    expect(resolveIllusionRecognition({ ...view, countersIllusion: true }, roll)).toBe("recognized");
    expect(roll).not.toHaveBeenCalled();
  });

  it("gives the observer a check with +5 when someone who saw through it communicates that fact", () => {
    expect(resolveIllusionRecognition({ ...view, interacting: false, informedBySuccessfulObserver: true }, () => 7))
      .toBe("recognized");
    expect(resolveIllusionRecognition({ ...view, interacting: false, informedBySuccessfulObserver: true }, () => 6))
      .toBe("believed");
  });

  it("limits the base volume by rank and distinguishes static and active maintenance", () => {
    expect(fitsBasicIllusionSize(4, 4)).toBe(true);
    expect(fitsBasicIllusionSize(4, -2)).toBe(true);
    expect(fitsBasicIllusionSize(4, 5)).toBe(false);
    expect(fitsBasicIllusionSize(4, 3.5)).toBe(false);
    expect(getBasicIllusionMaintenanceAction("static")).toBe("free");
    expect(getBasicIllusionMaintenanceAction("active")).toBe("standard");
  });
});

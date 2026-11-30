import { describe, expect, it } from "vitest";
import { checkCommunicationLink, comprehendsLanguage } from "./sensory-communication";

const local = {
  rank: 1,
  senderOrigin: { x: 200, y: 200 },
  recipientOrigin: { x: 260, y: 280 },
  medium: "radio",
  receiverMediums: ["radio"],
  recipientConscious: true,
  recipientAccepts: true,
  sameLanguageOrComprehend: true,
  channel: "clear",
} as const;

describe("Communication p. 151", () => {
  it("allows 100 feet, including diagonal boundaries, and excludes the next square", () => {
    expect(checkCommunicationLink(local)).toBe("eligible");
    expect(checkCommunicationLink({ ...local, recipientOrigin: { x: 261, y: 280 } })).toBe("blocked");
  });

  it("allows a mile at rank 2 and refuses to guess geometry", () => {
    expect(checkCommunicationLink({ ...local, rank: 2, recipientOrigin: { x: 5480, y: 200 } })).toBe("eligible");
    expect(checkCommunicationLink({ ...local, rank: 2, recipientOrigin: { x: 5481, y: 200 } })).toBe("blocked");
    expect(checkCommunicationLink({ ...local, recipientOrigin: undefined })).toBe("unconfirmed");
  });

  it("requires the GM to confirm the qualitative scale of longer range", () => {
    expect(checkCommunicationLink({ ...local, rank: 3 })).toBe("unconfirmed");
    expect(checkCommunicationLink({ ...local, rank: 4, confirmedScope: "planetary" })).toBe("eligible");
    expect(checkCommunicationLink({ ...local, rank: 5, confirmedScope: "regional" })).toBe("unconfirmed");
  });

  it("requires an accepting recipient, an intelligible language and an unblocked channel", () => {
    expect(checkCommunicationLink({ ...local, receiverMediums: ["visual"] })).toBe("blocked");
    expect(checkCommunicationLink({ ...local, recipientAccepts: false })).toBe("blocked");
    expect(checkCommunicationLink({ ...local, sameLanguageOrComprehend: false })).toBe("blocked");
    expect(checkCommunicationLink({ ...local, channel: "blocked" })).toBe("blocked");
    expect(checkCommunicationLink({ ...local, channel: "unknown" })).toBe("unconfirmed");
  });

  it("allows conscious reception of mental Communication without a bought receiver", () => {
    expect(checkCommunicationLink({ ...local, medium: "mental", receiverMediums: [] })).toBe("eligible");
    expect(checkCommunicationLink({ ...local, medium: "mental", receiverMediums: [], recipientConscious: false })).toBe("blocked");
    expect(checkCommunicationLink({ ...local, medium: "mental", receiverMediums: ["mental"], recipientConscious: false })).toBe("blocked");
  });
});

describe("Comprehend p. 152", () => {
  it("applies only the bought direction and never invents a language in the subject", () => {
    const base = { rank: 3, option: "speak-language", direction: "speaking", subjectHasLanguage: true } as const;
    expect(comprehendsLanguage(base)).toBe(true);
    expect(comprehendsLanguage({ ...base, direction: "understanding" })).toBe(false);
    expect(comprehendsLanguage({ ...base, subjectHasLanguage: false })).toBe(false);
    expect(comprehendsLanguage({ ...base, option: "speak-and-understand-languages", rank: 1 })).toBe(false);
    expect(comprehendsLanguage({ ...base, option: "speak-and-understand-languages", rank: 2, direction: "understanding" })).toBe(true);
    expect(comprehendsLanguage({ ...base, option: "read-comprehended-language", rank: 2, direction: "reading" })).toBe(true);
    expect(comprehendsLanguage({ ...base, option: "universal-language-speech", direction: "reading" })).toBe(false);
  });
});

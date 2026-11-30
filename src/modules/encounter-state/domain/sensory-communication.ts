import { isValidEncounterPosition } from "./area-geometry";
import type { EncounterPosition } from "./types";
import type { SenseType } from "./sensory-observation";

type CommunicationRange = 1 | 2 | 3 | 4 | 5;
type ScopeAttestation = "regional" | "planetary" | "same-plane";
type LinkStatus = "eligible" | "blocked" | "unconfirmed";

const RANGE_FEET = { 1: 100, 2: 5280 } as const;
const EXACT_SCOPE = { 3: "regional", 4: "planetary", 5: "same-plane" } as const;

const COMPREHEND_RANKS = {
  "speak-language": 1,
  "understand-language": 1,
  "speak-and-understand-languages": 2,
  "universal-language-speech": 3,
  "read-comprehended-language": 2,
} as const;

export type ComprehendLanguageOption = keyof typeof COMPREHEND_RANKS;

/**
 * Handbook p. 152: these are minima, not entitlements from rank alone.
 * One-rank options are directional; the higher universal option lets
 * someone who can hear the sender understand the sender, not the reverse.
 */
export function comprehendsLanguage(input: {
  rank: number;
  option: ComprehendLanguageOption;
  direction: "speaking" | "understanding" | "reading";
  subjectHasLanguage: boolean;
}): boolean {
  if (!input.subjectHasLanguage || !Object.hasOwn(COMPREHEND_RANKS, input.option) ||
      !Number.isSafeInteger(input.rank) || input.rank < COMPREHEND_RANKS[input.option]) return false;
  switch (input.direction) {
    case "speaking":
      return input.option === "speak-language" ||
        input.option === "speak-and-understand-languages" || input.option === "universal-language-speech";
    case "understanding":
      return input.option !== "speak-language";
    case "reading":
      return input.option === "read-comprehended-language";
  }
}

/** Handbook pp. 151–152. Evaluates one recipient through one bought medium.
 * It accepts no payload; recipient authorization is the separate caller's job.
 */
export function checkCommunicationLink(input: {
  rank: CommunicationRange;
  senderOrigin: EncounterPosition | undefined;
  recipientOrigin: EncounterPosition | undefined;
  confirmedScope?: ScopeAttestation;
  medium: SenseType;
  receiverMediums: readonly SenseType[];
  recipientConscious: boolean;
  recipientAccepts: boolean;
  sameLanguageOrComprehend: boolean;
  channel: "clear" | "blocked" | "unknown";
}): LinkStatus {
  const { rank, senderOrigin, recipientOrigin } = input;
  if (!Number.isSafeInteger(rank) || rank < 1 || rank > 5) throw new Error("Graduação de Comunicação inválida.");
  const canReceive = input.receiverMediums.includes(input.medium) ||
    (input.medium === "mental" && input.recipientConscious);
  if (!canReceive || !input.recipientAccepts || !input.sameLanguageOrComprehend || input.channel === "blocked") {
    return "blocked";
  }
  if (input.channel === "unknown") return "unconfirmed";
  if (rank >= 3) {
    const scope = rank as 3 | 4 | 5;
    return input.confirmedScope === EXACT_SCOPE[scope] ? "eligible" : "unconfirmed";
  }
  if (
    !senderOrigin || !recipientOrigin ||
    !isValidEncounterPosition(senderOrigin) || !isValidEncounterPosition(recipientOrigin)
  ) return "unconfirmed";

  const dx = BigInt(senderOrigin.x) - BigInt(recipientOrigin.x);
  const dy = BigInt(senderOrigin.y) - BigInt(recipientOrigin.y);
  const max = BigInt(RANGE_FEET[rank as 1 | 2]);
  return dx * dx + dy * dy <= max * max ? "eligible" : "blocked";
}

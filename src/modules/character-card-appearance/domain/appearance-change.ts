import { parseCardTemplate, type CardTemplateV1 } from "./card-template";

type AppearanceSnapshot = {
  userId?: unknown;
  version?: unknown;
  cardAppearance?: unknown;
};

type InvalidTemplate = Extract<ReturnType<typeof parseCardTemplate>, { ok: false }>;

type AppearanceDecision =
  | { kind: "unavailable" | "invalidRevision" }
  | { kind: "conflict" | "unchanged"; version: number }
  | { kind: "invalid"; issue: InvalidTemplate["issue"] }
  | { kind: "set"; value: string; nextVersion: number }
  | { kind: "reset"; nextVersion: number };

/** A malformed or future saved structure provides no visual appearance. */
export function readStoredAppearance(stored: unknown): CardTemplateV1 | undefined {
  if (typeof stored !== "string") return undefined;
  const parsed = parseCardTemplate(stored);
  return parsed.ok ? parsed.value : undefined;
}

/** Use a trusted repository snapshot while holding its write/version fence. */
export function decideAppearanceChange(
  snapshot: AppearanceSnapshot | null,
  authenticatedOwner: string,
  expectedVersion: number,
  submission: string | null,
): AppearanceDecision {
  // Do not return any snapshot details to callers who don't own it.
  if (!authenticatedOwner || !snapshot || snapshot.userId !== authenticatedOwner) {
    return { kind: "unavailable" };
  }
  const version = snapshot.version;
  if (typeof version !== "number" || !Number.isSafeInteger(version) || version < 1) {
    return { kind: "unavailable" };
  }
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1) return { kind: "invalidRevision" };
  if (version !== expectedVersion) return { kind: "conflict", version };

  let value: string | null = null;
  if (submission !== null) {
    const parsed = parseCardTemplate(submission);
    if (!parsed.ok) return { kind: "invalid", issue: parsed.issue };
    value = JSON.stringify(parsed.value);
  }
  if (snapshot.cardAppearance === (value === null ? undefined : value)) return { kind: "unchanged", version };
  const nextVersion = version + 1;
  if (!Number.isSafeInteger(nextVersion)) return { kind: "unavailable" };
  return value === null ? { kind: "reset", nextVersion } : { kind: "set", value, nextVersion };
}

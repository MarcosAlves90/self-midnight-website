export const narrativeDecisionKinds = [
  "approved",
  "changes-requested",
  "revoked",
] as const;

export type NarrativeDecisionKind = (typeof narrativeDecisionKinds)[number];

export interface NarrativeDecision {
  kind: NarrativeDecisionKind;
  comment: string;
  actorId: string;
  decidedAt: string;
  revision: string;
  sequence: number;
}

export type NarrativeReviewStatus =
  | NarrativeDecisionKind
  | "unreviewed"
  | "needs-review";

export interface NarrativeReview {
  revision: string;
  characterName: string;
  complications: { name: string; description: string }[];
  status: NarrativeReviewStatus;
  history: NarrativeDecision[];
}

export function narrativeReviewStatus(
  latest: NarrativeDecision | undefined,
  revision: string,
): NarrativeReviewStatus {
  if (!latest) return "unreviewed";
  if (latest.kind !== "revoked" && latest.revision !== revision) {
    return "needs-review";
  }
  return latest.kind;
}

export function canRecordNarrativeDecision(
  actorId: string,
  ownerId: string,
  role: string | undefined,
): boolean {
  return actorId !== ownerId && role === "administrator";
}

export function parseNarrativeCommand(body: Record<string, unknown>) {
  const { kind, comment, revision, sequence } = body;
  if (
    Object.keys(body).length !== 4 ||
    !narrativeDecisionKinds.includes(kind as NarrativeDecisionKind) ||
    typeof comment !== "string" ||
    !comment.trim() ||
    comment.length > 1000 ||
    typeof revision !== "string" ||
    !/^\d{1,16}:\d{1,9}$/.test(revision) ||
    typeof sequence !== "number" ||
    !Number.isSafeInteger(sequence) ||
    sequence < 0
  )
    return null;
  return {
    kind: kind as NarrativeDecisionKind,
    comment: comment.trim(),
    revision,
    sequence,
  };
}

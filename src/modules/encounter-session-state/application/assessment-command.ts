import type {
  AssessmentInput,
  RelativeBonus,
} from "@/modules/advantages/domain/assessment-report";

type Selection = Omit<AssessmentInput, "comparisons" | "outcome" | "degree">;
export type AssessmentCommand =
  | {
      action: "roll";
      actorId: string;
      targetId: string;
      expectedVersion: number;
      accuratelyPerceived: true;
      attacks: AssessmentInput["comparisons"];
    }
  | ({ action: "publish"; actorId: string; assessmentId: string } & Selection)
  | { action: "discard"; actorId: string; assessmentId: string };

export function isAssessmentId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
  );
}

export function isAssessmentParticipantId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 768 &&
    value === value.trim() &&
    value !== "__proto__" &&
    value !== "constructor"
  );
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function fields(value: Record<string, unknown>, ...allowed: string[]) {
  return Object.keys(value).every((key) => allowed.includes(key));
}
function traitId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z][a-z0-9_-]{0,39}$/.test(value);
}
function relative(value: unknown): value is RelativeBonus {
  return value === "lower" || value === "equal" || value === "higher";
}
function bonus(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= -1000 &&
    value <= 1000
  );
}
function invalid(): never {
  throw new Error("Dados de Avaliação inválidos.");
}

export function parseAssessmentCommand(raw: unknown): AssessmentCommand {
  if (!record(raw) || !isAssessmentParticipantId(raw.actorId)) return invalid();
  const { action, actorId } = raw;
  if (action === "roll") {
    const { targetId, expectedVersion, accuratelyPerceived, attacks } = raw;
    if (
      !fields(
        raw,
        "action",
        "actorId",
        "targetId",
        "expectedVersion",
        "accuratelyPerceived",
        "attacks",
      ) ||
      !isAssessmentParticipantId(targetId) ||
      targetId === actorId ||
      typeof expectedVersion !== "number" ||
      !Number.isSafeInteger(expectedVersion) ||
      expectedVersion < 1 ||
      accuratelyPerceived !== true ||
      !Array.isArray(attacks) ||
      attacks.length < 1 ||
      attacks.length > 12
    )
      return invalid();
    const validated = attacks.map((attack: unknown) => {
      if (
        !record(attack) ||
        !fields(attack, "id", "label", "own", "opponent") ||
        !traitId(attack.id) ||
        attack.id.length > 33 ||
        typeof attack.label !== "string" ||
        !attack.label.trim() ||
        attack.label.length > 64 ||
        !bonus(attack.own) ||
        !bonus(attack.opponent)
      )
        return invalid();
      return {
        id: `attack-${attack.id}`,
        label: attack.label.trim(),
        own: attack.own,
        opponent: attack.opponent,
      };
    });
    if (new Set(validated.map(({ id }) => id)).size !== validated.length)
      return invalid();
    return {
      action,
      actorId,
      targetId,
      expectedVersion,
      accuratelyPerceived,
      attacks: validated,
    };
  }
  if (action === "publish") {
    const { assessmentId, exactBonusIds = [], misdirection = [] } = raw;
    if (
      !fields(
        raw,
        "action",
        "actorId",
        "assessmentId",
        "exactBonusIds",
        "misdirection",
      ) ||
      !isAssessmentId(assessmentId) ||
      !Array.isArray(exactBonusIds) ||
      exactBonusIds.length > 24 ||
      !Array.isArray(misdirection) ||
      misdirection.length > 24
    )
      return invalid();
    return {
      action,
      actorId,
      assessmentId,
      exactBonusIds: exactBonusIds.map((id: unknown) =>
        traitId(id) ? id : invalid(),
      ),
      misdirection: misdirection.map((item: unknown) => {
        if (
          !record(item) ||
          !fields(item, "id", "relative") ||
          !traitId(item.id) ||
          !relative(item.relative)
        )
          return invalid();
        return { id: item.id, relative: item.relative };
      }),
    };
  }
  if (
    action === "discard" &&
    fields(raw, "action", "actorId", "assessmentId") &&
    isAssessmentId(raw.assessmentId)
  ) {
    return { action, actorId, assessmentId: raw.assessmentId };
  }
  return invalid();
}

import type { CharacterDocument } from "@/lib/types/character";
import {
  getCompanionPowerPointBudget,
  type CompanionPowerPointBudget,
} from "@/modules/advantages/domain/companion-budget";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import { validateCharacterBuild } from "@/modules/character-build";

type SheetIdentity = Pick<CharacterDocument, "id" | "userId">;

export type CompanionLinkIssue =
  | "invalid-owner"
  | "invalid-advantage"
  | "self-link"
  | "stale-link"
  | "duplicate-link"
  | "unavailable-budget"
  | "minion-has-minion";

export type LinkedCompanionValidation =
  | { status: CompanionLinkIssue }
  | {
      status: "valid" | "over-budget";
      budget: CompanionPowerPointBudget;
      ceiling: number;
      spent: number;
    };

function getCompanionSpent(sheet: CharacterDocument): number | undefined {
  const report = validateCharacterBuild({
    // These affect the normal creation allowance, not the PP spent on traits.
    // Companions do not gain a higher allowance from their own sheet totals.
    powerLevel: sheet.status.powerLevel,
    extraPoints: 0,
    attributes: sheet.attributes,
    constructProfile: sheet.constructProfile,
    defenses: sheet.defenses ?? {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
    skills: sheet.skills,
    advantages: sheet.advantages,
    powers: sheet.powers,
    assets: sheet.assets,
  });
  if (
    !Number.isSafeInteger(report.budget.totalSpent) ||
    report.violations.some(
      ({ code }) =>
        code === "advantage.unknown" ||
        code === "advantage.ranks-invalid" ||
        code === "advantage.definition-invalid" || code.startsWith("construct."),
    )
  )
    return undefined;
  return report.budget.totalSpent;
}

export function validateLinkedCompanion(input: {
  owner: SheetIdentity;
  accountUserId: string;
  ownerPowerPoints?: number;
  advantages: readonly AdvantageInstance[];
  advantageId: string;
  targetId: string;
  target: CharacterDocument | null;
}): LinkedCompanionValidation {
  const {
    owner,
    accountUserId,
    ownerPowerPoints,
    advantages,
    advantageId,
    targetId,
    target,
  } = input;
  if (!accountUserId || !owner.id || owner.userId !== accountUserId) {
    return { status: "invalid-owner" };
  }

  const matches = advantages.filter(({ id }) => id === advantageId);
  const advantage = matches[0];
  const budget =
    advantage &&
    getCompanionPowerPointBudget(advantage.advantageId, advantage.ranks);
  if (
    matches.length !== 1 ||
    !budget ||
    !Number.isSafeInteger(budget.powerPoints)
  ) {
    return { status: "invalid-advantage" };
  }

  if (targetId === owner.id) return { status: "self-link" };
  if (
    !targetId.trim() ||
    !target ||
    target.id !== targetId ||
    target.userId !== accountUserId
  ) {
    return { status: "stale-link" };
  }
  if (
    advantages.some(
      (other) =>
        other.id !== advantageId &&
        (other.advantageId === "capanga" || other.advantageId === "sidekick") &&
        other.companionCharacterId === targetId,
    )
  ) {
    return { status: "duplicate-link" };
  }
  if (!Array.isArray(target.advantages))
    return { status: "unavailable-budget" };
  // Handbook pp. 139–140: a Minion cannot itself take Minion. Sidekicks
  // are a separate category and must have strictly fewer PP than their lead.
  if (
    budget.kind === "minion" &&
    target.advantages.some(
      (entry) => entry.advantageId === "capanga" && entry.ranks > 0,
    )
  ) {
    return { status: "minion-has-minion" };
  }
  if (
    budget.kind === "sidekick" &&
    (ownerPowerPoints === undefined ||
      !Number.isSafeInteger(ownerPowerPoints) ||
      ownerPowerPoints < 1)
  ) {
    return { status: "unavailable-budget" };
  }
  let spent: number | undefined;
  try {
    spent = getCompanionSpent(target);
  } catch {
    return { status: "unavailable-budget" };
  }
  if (spent === undefined) return { status: "unavailable-budget" };

  const ceiling =
    budget.kind === "sidekick" && ownerPowerPoints !== undefined
      ? Math.min(budget.powerPoints, ownerPowerPoints - 1)
      : budget.powerPoints;
  return {
    status: spent <= ceiling ? "valid" : "over-budget",
    budget,
    ceiling,
    spent,
  };
}

export function changeLinkedCompanion(
  advantages: AdvantageInstance[],
  advantageInstanceId: string,
  targetId: string | null,
): AdvantageInstance[] {
  return advantages.map((entry) => {
    if (entry.id !== advantageInstanceId) return entry;
    if (targetId !== null) return { ...entry, companionCharacterId: targetId };
    const next = { ...entry };
    delete next.companionCharacterId;
    return next;
  });
}

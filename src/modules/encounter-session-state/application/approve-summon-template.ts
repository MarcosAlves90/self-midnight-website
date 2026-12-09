import type { CharacterDocument } from "@/lib/types/character";
import { canUseCampaignNpcSheet } from "@/modules/campaigns/domain/campaign-npcs";
import type { Campaign } from "@/modules/campaigns";
import { validateCharacterBuild } from "@/modules/character-build/domain/validation";
import { assertSummonBudget, type ApprovedSummonTemplate } from "@/modules/encounter-state/domain/basic-summon";
import type { NpcTemplate } from "@/modules/gm-prep/prep";
import type { Power } from "@/modules/powers";

function hasSummon(powers: readonly Power[], depth = 0): boolean {
  return depth > 8 || powers.some((power) => power.effects.some(({ id }) => id === "invocar") ||
    (power.alternatives?.length ? hasSummon(power.alternatives, depth + 1) : false));
}

/** Convert a currently valid GM-owned campaign template to a verified
 * budget. Published game sheets and existing membership are never rewritten. */
export function approveSummonTemplate(input: {
  readonly rank: number;
  readonly gmId: string;
  readonly campaign: Campaign;
  readonly template: NpcTemplate;
  readonly sheet: CharacterDocument;
}): ApprovedSummonTemplate {
  const { gmId, campaign, template, sheet, rank } = input;
  if (template.campaignId !== campaign.id || template.ownerId !== gmId || template.sheetId !== sheet.id ||
      template.sheetVersion !== sheet.version || !template.usesMinionRules ||
      !canUseCampaignNpcSheet(campaign, gmId, sheet.userId, sheet.id))
    throw new Error("Use um modelo de capanga atual, com a ficha própria vinculada à campanha do mestre.");

  const powerLevel = sheet.status.powerLevel;
  const hasMinions = hasSummon(sheet.powers) || sheet.advantages.some((advantage) =>
    (advantage.advantageId === "capanga" || advantage.advantageId === "sidekick") && advantage.ranks > 0);
  const preliminary = { id: sheet.id, powerLevel, spentPowerPoints: 0, hasMinions };
  assertSummonBudget(rank, preliminary);
  if (!sheet.defenses) throw new Error("A ficha do capanga não tem defesas cadastradas.");
  const report = validateCharacterBuild({
    powerLevel,
    // The authorized pool comes from the Summon effect; extra or awarded
    // points on the underlying sheet do not expand it.
    extraPoints: (rank - powerLevel) * 15,
    constructProfile: sheet.constructProfile,
    attributes: sheet.attributes, defenses: sheet.defenses, skills: sheet.skills,
    advantages: sheet.advantages, powers: sheet.powers, assets: sheet.assets,
  });
  if (report.violations.some(({ severity }) => severity === "error" || severity === "not-evaluable"))
    throw new Error("A ficha de capanga ainda tem limites ou custos não verificáveis.");
  const verified = { ...preliminary, spentPowerPoints: report.budget.totalSpent };
  assertSummonBudget(rank, verified);
  return verified;
}

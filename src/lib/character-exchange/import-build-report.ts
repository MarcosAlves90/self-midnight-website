import { evaluateCharacterApproval } from "@/modules/character-approval";
import {
  validateCharacterBuild,
  type RuleViolation,
} from "@/modules/character-build";
import type { CharacterImportPlan } from "./types";

export type ImportedRuleNotice = RuleViolation & {
  category: "mechanical" | "gm";
};

/** Only call after migrating and structurally validating the pack. */
export function inspectImportedBuilds(
  plan: CharacterImportPlan,
): ImportedRuleNotice[] {
  return plan.characters.flatMap(({ data }, index) => {
    const path = `characters[${index}]`;
    const report = validateCharacterBuild({
      powerLevel: data.status.powerLevel,
      extraPoints: data.status.extraPoints,
      attributes: data.attributes,
      defenses: data.defenses ?? {
        aparar: 0,
        esquiva: 0,
        fortitude: 0,
        resistencia: 0,
        vontade: 0,
      },
      skills: data.skills,
      advantages: data.advantages,
      powers: data.powers,
      assets: data.assets,
    });
    const composition = evaluateCharacterApproval(data.identity.complications);
    const mechanics: ImportedRuleNotice[] = report.violations.map((issue) => ({
      ...issue,
      path: `${path}.${issue.path}`,
      category: "mechanical",
    }));
    if (composition.missing.length) {
      mechanics.push({
        code: "complications.minimum",
        path: `${path}.identity.complications`,
        severity: "warning",
        message:
          "O manual pede pelo menos duas complicações válidas, incluindo uma Motivação. Revise as que faltam com o mestre.",
        category: "gm",
      });
    }
    return mechanics;
  });
}

import { evaluateCharacterApproval } from "@/modules/character-approval";
import {
  validateCharacterBuild,
  type RuleViolation,
} from "@/modules/character-build";
import type { CharacterImportPlan, CharacterPack } from "./types";

export type ImportedRuleNotice = RuleViolation & {
  category: "mechanical" | "gm";
};

/** Only call after migrating and structurally validating the pack. */
export function inspectImportedBuilds(
  plan: CharacterImportPlan,
  pack?: CharacterPack,
): ImportedRuleNotice[] {
  return plan.characters.flatMap(({ data }, index) => {
    const path = `characters[${index}]`;
    const report = validateCharacterBuild({
      powerLevel: data.status.powerLevel,
      extraPoints: data.status.extraPoints,
      attributes: data.attributes,
      constructProfile: data.constructProfile,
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
    const portableSkills = pack?.characters[index]?.skills;
    const issues = [
      ...report.violations,
      ...report.powerProfileDiagnostics.flatMap(({ findings }, powerIndex): RuleViolation[] =>
        findings.filter(({ configurationProblem }) => configurationProblem).map((finding) => ({
          code: "power.profile-configuration-unverified",
          path: `powers[${powerIndex}]`,
          severity: "not-evaluable",
          message: `${finding.component}: ${finding.message}`,
        })),
      ),
    ];
    const mechanics: ImportedRuleNotice[] = issues.map((issue) => {
      const skillPath = /^skills\[(\d+)\](.*)$/.exec(issue.path);
      const skill = skillPath && data.skills[Number(skillPath[1])];
      const sourceIndex =
        skill && portableSkills
          ? portableSkills.findIndex(({ id }) => id === skill.id)
          : -1;
      const field =
        skillPath && sourceIndex >= 0
          ? `skills[${sourceIndex}]${skillPath[2]}`
          : skillPath && skill && portableSkills
            ? `skills (perícia ${skill.id})${skillPath[2]}`
            : issue.path;
      return { ...issue, path: `${path}.${field}`, category: "mechanical" };
    });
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

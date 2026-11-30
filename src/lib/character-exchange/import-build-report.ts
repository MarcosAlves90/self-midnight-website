import { evaluateCharacterApproval } from "@/modules/character-approval";
import {
  validateCharacterBuild,
  type RuleViolation,
} from "@/modules/character-build";
import { projectCharacterToughness } from "@/modules/character-defense";
import type { CharacterImportPlan, CharacterPack } from "./types";

export type ImportedRuleNotice = RuleViolation & {
  category: "mechanical" | "gm";
};

type ImportedCharacterData = CharacterImportPlan["characters"][number]["data"];

function inspectProjectedDefenseLimits(
  data: ImportedCharacterData,
): RuleViolation[] {
  const limit = data.status.powerLevel * 2;
  try {
    // Handbook p. 25 pairs the actual defenses, including their governing abilities.
    const { defenses, total: toughness } = projectCharacterToughness({
      attributes: data.attributes,
      defenses: data.defenses,
      powers: data.powers,
      advantages: data.advantages,
    });
    const pairs = [
      ["esquiva+resistencia", defenses.esquiva.total + toughness],
      ["aparar+resistencia", defenses.aparar.total + toughness],
      ["fortitude+vontade", defenses.fortitude.total + defenses.vontade.total],
    ] as const;
    return pairs.flatMap(([pair, actual]) =>
      actual <= limit
        ? []
        : [
            {
              code: "defense.pair-limit",
              path: `defenses.${pair}`,
              severity: "error",
              message: "Par de defesa projetado excede o limite de 2x NP.",
              actual,
              limit,
            },
          ],
    );
  } catch {
    // Mechanical uncertainty is a notice, never a structural import failure.
    return [
      {
        code: "defense.projection-not-evaluable",
        path: "defenses",
        severity: "not-evaluable",
        message:
          "Não foi possível projetar todas as defesas a partir das características importadas.",
      },
    ];
  }
}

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
    // Supersede the older check of raw investments only. Keep budget and other notices intact.
    const issues = [
      ...report.violations.filter(({ code }) => code !== "defense.pair-limit"),
      ...report.powerProfileDiagnostics.flatMap(({ findings }, powerIndex): RuleViolation[] =>
        findings.filter(({ configurationProblem }) => configurationProblem).map((finding) => ({
          code: "power.profile-configuration-unverified",
          path: `powers[${powerIndex}]`,
          severity: "not-evaluable",
          message: `${finding.component}: ${finding.message}`,
        })),
      ),
      ...inspectProjectedDefenseLimits(data),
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

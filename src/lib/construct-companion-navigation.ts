import type { CharacterDocument } from "@/lib/types/character";
import { getConstructAbilitySemantics, getConstructProfileViolations } from "@/modules/constructs";
import { resolveCharacterRegeneration } from "@/modules/encounter-session-state/application/resolve-character-regeneration";
import { validateCharacterBuild } from "@/modules/character-build";
import { getPowerEffectProfile } from "@/modules/powers";
import type { Power } from "@/modules/powers/domain/types";

export function isEntitySheetReference(value: unknown): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= 160 &&
    value !== "." && value !== ".." && !/[\/\u0000-\u001f\u007f]/.test(value) && value.trim() === value;
}

export function ownedEntityHref(
  viewerId: string,
  reference: string,
  sheet: Pick<CharacterDocument, "id" | "userId"> | null | undefined,
): string | undefined {
  if (!viewerId || !isEntitySheetReference(reference) ||
      !sheet || sheet.id !== reference || sheet.userId !== viewerId) return;
  return "/dashboard/individual/" + encodeURIComponent(reference);
}

function sizeModifierApplies(power: Power, id: string, modifierId: string) {
  return power.modifiers.some((entry) => {
    const scope = entry.appliesTo ?? entry.modifier.appliesTo;
    return entry.modifierId === modifierId && (!scope?.length || scope.includes(id));
  });
}

export function inspectConstructNavigation(sheet: CharacterDocument) {
  if (sheet.constructProfile === undefined) return undefined;
  const semantics = getConstructAbilitySemantics(sheet.constructProfile);
  if (!semantics) return { status: "invalid" as const, issues: getConstructProfileViolations(sheet.constructProfile) };
  const powers = Array.isArray(sheet.powers) ? sheet.powers : [];
  let regeneration: ReturnType<typeof resolveCharacterRegeneration>;
  try { regeneration = resolveCharacterRegeneration({ powers }); } catch { /* Manual configuration, not certification. */ }
  const sizes = powers.flatMap((power) => {
    if (!power?.effects || !Array.isArray(power.modifiers)) return [];
    return power.effects.flatMap(({ id }) => {
      if (id !== "crescimento" && id !== "encolhimento") return [];
      try {
        const profile = getPowerEffectProfile(power, id);
        return [{ kind: id, rank: profile.rank, permanentInnate: profile.duration === "permanente" &&
          sizeModifierApplies(power, id, "inato") }];
      } catch {
        return [];
      }
    });
  });
  const hasRegeneration = powers.some((power) => power?.effects?.some(({ id }) => id === "regeneracao"));
  let needsBuildReview = false;
  try {
    const report = validateCharacterBuild({
      powerLevel: sheet.status.powerLevel, extraPoints: sheet.status.extraPoints,
      attributes: sheet.attributes, constructProfile: sheet.constructProfile,
      defenses: sheet.defenses ?? { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
      skills: sheet.skills, advantages: sheet.advantages, powers, assets: sheet.assets,
    });
    needsBuildReview = report.violations.some(({ code }) => code.startsWith("construct.") ||
      code === "power.rank-limit" || code === "power.effect-limit-not-evaluable" ||
      code === "power.attack-profile-missing" || code.startsWith("defense."));
  } catch {
    needsBuildReview = true;
  }
  return { status: "registered" as const, semantics, sizes, regeneration, hasRegeneration, needsBuildReview };
}

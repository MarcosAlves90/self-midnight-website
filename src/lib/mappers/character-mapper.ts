import { projectEquipmentCatalogSources } from "@/modules/character-assets/domain/equipment-catalog-lineage";
import { isDefenseManualBonuses } from "@/modules/character-defense/domain/manual-bonuses";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import type {
  Attribute,
  CharacterDocument,
  IdentityData,
  SavedAttribute,
  SavedSkill,
  Skill,
} from "@/lib/types/character";
import type { Power } from "@/modules/powers/domain/types";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import type { CharacterAsset } from "@/modules/character-assets";
import type { CharacterConstructProfile } from "@/modules/constructs";

/**
 * Converte valores do Firestore (que podem ser Timestamps) para objetos Date.
 */
export function toDateSafe(value: unknown): Date {
  const candidate = value as { toDate?: () => Date } | undefined;
  if (candidate && typeof candidate.toDate === "function")
    return candidate.toDate();
  if (value instanceof Date) return value;
  return new Date();
}

/**
 * Normaliza os dados de identidade, garantindo que campos obrigatórios existam.
 */
export function normalizeIdentity(
  raw: Partial<IdentityData> | Record<string, unknown> = {},
): IdentityData {
  const r = raw as Record<string, unknown>;
  const name = (r.name as string) || (r.displayName as string) || "";
  const heroName = (r.heroName as string) || (r.hero as string) || "";
  return { ...(raw as IdentityData), name, heroName } as IdentityData;
}

/**
 * Serializa atributos para salvamento no Firestore.
 */
export function serializeAttributes(
  attributes: Attribute[] = INITIAL_ATTRIBUTES,
): SavedAttribute[] {
  return attributes.map((a) => ({ id: a.id, value: a.value }));
}

/**
 * Serializa perícias para salvamento no Firestore.
 */
export function serializeSkills(
  skills: Skill[] = INITIAL_SKILLS,
): SavedSkill[] {
  return skills.map((s) => {
    const saved: SavedSkill = {
      id: s.id,
      value: s.value ?? 0,
      others: s.others ?? 0,
    };
    if (s.parentId) saved.parentId = s.parentId;
    if (s.specialization) saved.specialization = s.specialization;
    return saved;
  });
}

/**
 * Hidrata atributos salvos com as definições iniciais.
 */
function hydrateAttributes(saved: SavedAttribute[] = []): Attribute[] {
  return INITIAL_ATTRIBUTES.map((base) => ({
    ...base,
    value: saved.find((s) => s.id === base.id)?.value ?? 0,
  }));
}

/**
 * Hidrata perícias salvas com as definições iniciais e trata especializações.
 */
function hydrateSkills(saved: SavedSkill[] = []): Skill[] {
  // 1. Get base skills from INITIAL_SKILLS
  const baseSkills = INITIAL_SKILLS.map((base) => {
    const savedSkill = saved.find((s) => s.id === base.id);
    return {
      ...base,
      value: savedSkill?.value ?? 0,
      others: savedSkill?.others ?? 0,
    };
  });

  // 2. Get specializations (skills that have a parentId)
  const specializations = saved
    .filter((s) => s.parentId)
    .map((s): Skill | null => {
      const template = INITIAL_SKILLS.find((t) => t.id === s.parentId);
      if (!template) return null;
      return {
        ...template,
        id: s.id,
        parentId: s.parentId,
        specialization: s.specialization,
        name: `${template.abbreviation || template.name}: ${s.specialization}`,
        value: s.value ?? 0,
        others: s.others ?? 0,
        isTemplate: false,
      };
    })
    .filter((s): s is Skill => s !== null);

  return [...baseSkills, ...specializations];
}

/**
 * Hidrata objeto de defesas com valores padrão (zeros) para evitar undefined
 */
function hydrateDefenses(
  saved: Record<string, unknown> | undefined,
): NonNullable<CharacterDocument["defenses"]> {
  const base: NonNullable<CharacterDocument["defenses"]> = {
    aparar: 0,
    esquiva: 0,
    fortitude: 0,
    resistencia: 0,
    vontade: 0,
  };
  if (!saved || typeof saved !== "object") return base;
  return {
    ...base,
    aparar: Number((saved.aparar as number) ?? base.aparar),
    esquiva: Number((saved.esquiva as number) ?? base.esquiva),
    fortitude: Number((saved.fortitude as number) ?? base.fortitude),
    resistencia: Number((saved.resistencia as number) ?? base.resistencia),
    vontade: Number((saved.vontade as number) ?? base.vontade),
    ...(isDefenseManualBonuses(saved.manualBonuses) ? { manualBonuses: { ...saved.manualBonuses } } : {}),
  };
}
/**
 * Mapeia um documento bruto do Firestore para o modelo CharacterDocument do domínio.
 */
export function mapFirestoreToCharacter(
  id: string,
  data: Record<string, unknown>,
): CharacterDocument {
  const perfKey = `mapFirestoreToCharacter:${id}`;
  try {
    performance.mark(`${perfKey}-start`);
  } catch {
    // ignore
  }

  const identity = normalizeIdentity(
    (data.identity as Record<string, unknown>) || data,
  );
  const assets = Array.isArray(data.assets)
    ? projectEquipmentCatalogSources(structuredClone(data.assets) as CharacterAsset[], data.catalogAssetOrigins)
    : undefined;
  const constructProfile =
    data.constructProfile && typeof data.constructProfile === "object"
      ? (structuredClone(data.constructProfile) as CharacterConstructProfile)
      : undefined;

  const result: CharacterDocument = {
    id,
    userId: String(data.userId),
    createdAt: toDateSafe(data.createdAt),
    updatedAt: toDateSafe(data.updatedAt),
    version: Number((data.version as number) ?? 0),
    adminHidden: Boolean(data.adminHidden),
    identity,
    attributes: hydrateAttributes(
      (data.attributes as unknown as SavedAttribute[]) || [],
    ),
    skills: hydrateSkills((data.skills as unknown as SavedSkill[]) || []),
    powers: (data.powers as Power[]) || [],
    advantages: (data.advantages as AdvantageInstance[]) || [],
    ...(assets === undefined ? {} : { assets }),
    ...(constructProfile === undefined ? {} : { constructProfile }),
    awardedPowerPoints:
      typeof data.awardedPowerPoints === "number" &&
      Number.isSafeInteger(data.awardedPowerPoints) &&
      data.awardedPowerPoints >= 0
        ? data.awardedPowerPoints
        : 0,
    status: {
      powerLevel: 10,
      extraPoints: 0,
      ...((data.status as Record<string, unknown>) || {}),
    },
    customDescriptors: (data.customDescriptors as string[]) || [],
    defenses: hydrateDefenses(
      data.defenses as Record<string, unknown> | undefined,
    ),
    ...(typeof data.packExtensionsJson === "string" ? { packExtensionsJson: data.packExtensionsJson } : {}),
    folderId: data.folderId ? String(data.folderId) : undefined,
  };

  try {
    performance.mark(`${perfKey}-end`);
    performance.measure(perfKey, `${perfKey}-start`, `${perfKey}-end`);
    performance.clearMarks(`${perfKey}-start`);
    performance.clearMarks(`${perfKey}-end`);
    performance.clearMeasures(perfKey);
  } catch {
    // ignore
  }

  return result;
}

import { SENSE_TYPES, type EncounterSense, type SenseType, type SensoryConcealment } from "../../encounter-state/domain/sensory-observation";
import type { ComprehendLanguageOption } from "../../encounter-state/domain/sensory-communication";
import { getPowerEffectProfile } from "../../powers/domain/power-effect-profile";
import type { Power } from "../../powers/domain/types";

export const SENSORY_EFFECTS = [
  "sentidos", "camuflagem", "sentido-remoto", "comunicacao", "compreender", "leitura-mental", "ilusao",
] as const;
export type SensoryEffectId = (typeof SENSORY_EFFECTS)[number];

export type EncounterSensoryMeaning =
  | { effect: "sentidos"; sense: EncounterSense }
  | { effect: "camuflagem"; concealment: SensoryConcealment }
  | { effect: "sentido-remoto" | "comunicacao" | "ilusao"; senseType: SenseType }
  | { effect: "compreender"; language: ComprehendLanguageOption; languageRank: number }
  | { effect: "leitura-mental" };

export type EncounterSensoryProfile = EncounterSensoryMeaning & { powerId: string; rank: number };

const TIMING = {
  sentidos: ["nenhuma", "pessoal", "permanente"],
  camuflagem: ["livre", "pessoal", "sustentado"],
  "sentido-remoto": ["livre", "graduacao", "sustentado"],
  comunicacao: ["livre", "graduacao", "sustentado"],
  compreender: ["nenhuma", "pessoal", "permanente"],
  "leitura-mental": ["padrao", "percepcao", "sustentado"],
  ilusao: ["padrao", "percepcao", "sustentado"],
} as const;
const LANGUAGE_RANKS = {
  "speak-language": [1], "understand-language": [1], "speak-and-understand-languages": [2],
  "universal-language-speech": [3], "read-comprehended-language": [2, 3, 4],
} as const;

function parseAllocations(value: unknown, rank: number) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const entries = Object.entries(value);
  if (!entries.length || entries.some(([, allocation]) => !Number.isSafeInteger(allocation) || allocation < 1) ||
      entries.reduce((sum, [, allocation]) => sum + allocation, 0) !== rank) return;
  return new Map<string, number>(entries);
}

function isSenseType(value: unknown): value is SenseType {
  return SENSE_TYPES.some((sense) => sense === value);
}

/** Read only an exact base effect already purchased on a linked sheet. Unknown
 * allocations and unsupported paid modifiers are manual, never implicit grants.
 * Source availability (Device, suppression, array slot) is separately checked. */
export function readEncounterSensoryProfile(power: Power): EncounterSensoryProfile | undefined {
  const id = power.effects[0]?.id;
  const effect = SENSORY_EFFECTS.find((candidate) => candidate === id);
  if (!effect || typeof power.id !== "string" || !power.id.trim() ||
      power.effects.length !== 1 || power.modifiers.length || power.alternatives?.length) return;
  let profile;
  try { profile = getPowerEffectProfile(power, effect); } catch { return; }
  const [action, range, duration] = TIMING[effect];
  const rank = profile.rank;
  if (!Number.isSafeInteger(rank) || rank < 1 || rank > Number.MAX_SAFE_INTEGER - 10 ||
      profile.action !== action || profile.range !== range || profile.duration !== duration || profile.reactionTrigger) return;

  const configurations = power.effectOptions;
  const options = configurations && Object.hasOwn(configurations, effect) ? configurations[effect] : undefined;
  const selected = options?.encounterSensoryScope;
  const price = options?.ppCost ?? profile.effect.baseCost;
  const base = { powerId: power.id, rank };
  switch (effect) {
    case "leitura-mental":
      if (price !== 2) return;
      return { ...base, effect };
    case "sentidos": {
      const allocation = parseAllocations(options?.selections, rank);
      if (price !== 1 || !allocation) return;
      // Handbook pp. 176–179: Accurate upgrades the exact ordinary sense;
      // Radio is ranged, radius and acute, but not Accurate.
      const standard = { acute: true, penetratesObstacles: false, countersConcealment: false };
      if (allocation.get("acurado") === 2 && selected === "normal-hearing")
        return { ...base, effect, sense: { ...standard, id: "normal-hearing", type: "auditory", accurate: true } };
      if (allocation.get("contra-ataca-ilusao") === 2 && selected === "counter-illusion-visual")
        return { ...base, effect, sense: { ...standard, id: "normal-sight", type: "visual", accurate: true, countersConcealment: false, countersIllusion: true } };
      if (allocation.get("radio") !== 1 || selected !== undefined) return;
      return { ...base, effect, sense: { ...standard, id: "radio-reception", type: "radio", accurate: false } };
    }
    case "compreender": {
      const allocation = parseAllocations(options?.selections, rank);
      const languageRank = allocation?.get("idiomas");
      const language = Object.keys(LANGUAGE_RANKS).find((key) => key === selected) as ComprehendLanguageOption | undefined;
      if ((price !== 2) || !language || !languageRank ||
          !LANGUAGE_RANKS[language].some((points) => points === languageRank)) return;
      return { ...base, effect, language, languageRank };
    }
    case "camuflagem":
      if (price !== 2) return;
      if ((selected === "normal-sight" && rank === 2) || (selected === "normal-hearing" && rank === 1))
        return { ...base, effect, concealment: { by: "sense", id: selected, level: "total" } };
      if ((selected === "visual" && rank === 4) ||
          (isSenseType(selected) && selected !== "visual" && selected !== "tactile" && rank === 2))
        return { ...base, effect, concealment: { by: "type", type: selected, level: "total" } };
      return;
    case "comunicacao":
      if (!isSenseType(selected) || rank > 5 || (price !== 4)) return;
      return { ...base, effect, senseType: selected };
    case "ilusao":
    case "sentido-remoto":
      if (!isSenseType(selected) || (effect === "sentido-remoto" && rank > 18) ||
          price !== (selected === "visual" ? 2 : 1)) return;
      return { ...base, effect, senseType: selected };
  }
}

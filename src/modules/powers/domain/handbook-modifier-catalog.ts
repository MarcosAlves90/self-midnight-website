import {
  COMMON_EXTRAS, COMMON_FLAWS, EFFECT_SPECIFIC_EXTRAS, EFFECT_SPECIFIC_FLAWS,
} from "@/lib/powers/modifiers";
import type { Modifier } from "./types";

export interface HandbookModifierRecord {
  id: string;
  label: string;
  type: "extra" | "falha";
  editorScope: readonly string[] | "common";
  bookSection: string;
  runtime: readonly { effect: string; surface: string }[];
  modelPrice: { mode: "flat" | "per-rank" | "array-contract" | "discount-contract"; points: number };
}

const arrayModifiers = new Set(["efeito-alternativo", "efeito-alternativo-dinamico"]);
const commonCodes = new Set([...COMMON_EXTRAS, ...COMMON_FLAWS].map(({ id }) => id));
const canonicalGeneral = new Set([
  ...commonCodes,
  "afeta-usuario", "afeta-objetos", "afeta-apenas-objetos", "incuravel", "persistente",
]);
const localAliases = new Map([
  ["independente", "Independent, Illusion (p. 164)"],
  ["sonifero", "Sleep, p. 196 (perfil de Aflição)"],
  ["efeito-alternativo-dinamico", "Dynamic Alternate Effects (p. 190)"],
  ["percepcao-extra", "Increased Range, p. 193, e regras do efeito"],
]);

// Printed page numbers, not PDF page numbers. Multiple editor choices may
// represent one Handbook entry; some effect-specific names have no global rule.
const generalPages: Readonly<Record<string, number>> = {
  acurado: 188, "afeta-corporeo": 188, "afeta-intangivel": 188,
  "afeta-objetos": 188, "afeta-apenas-objetos": 188, "afeta-outros": 188,
  "afeta-usuario": 188, "efeito-alternativo": 188,
  "resistencia-alternativa": 190, area: 190,
  ataque: 192, contagioso: 192, dimensional: 192, "alcance-estendido": 192, caracteristica: 192,
  teleguiado: 193, impenetravel: 193, "duracao-aumentada": 193, "aumentar-massa": 193,
  "distancia-aumentada": 193, incuravel: 193, indireto: 193,
  inato: 194, traicoeiro: 194, ligado: 194,
  multiataque: 195, penetrante: 195, preciso: 195, alcance: 195, reacao: 195,
  reversivel: 196, ricochetear: 196, "efeito-secundario": 196, seletivo: 196,
  sonifero: 196, dividido: 196, sutil: 196, sustentado: 196, condicional: 196,
  "descritor-variavel": 197,
  ativacao: 197, "exige-teste": 198, concentracao: 199, "alcance-diminuido": 199,
  distracao: 199, dissipacao: 199, retroalimentacao: 200, "baseado-em-agarrar": 200,
  impreciso: 200, "acao-aumentada": 200, limitado: 200, perceptivel: 200, permanente: 200,
  peculiaridade: 200, "alcance-reduzido": 201, removivel: 201, resistivel: 202,
  "dependente-de-sentido": 202, "efeito-colateral": 202, cansativo: 202,
  incontrolavel: 203, inconstante: 203,
};

type RuntimePaths = HandbookModifierRecord["runtime"];
const effectsOn = (surface: string, effects: readonly string[]): RuntimePaths =>
  effects.map((effect) => ({ effect, surface }));
const runtimePaths: Readonly<Record<string, RuntimePaths>> = {
  acurado: effectsOn("Bônus no ataque direto", ["dano", "aflicao", "enfraquecer", "nulificar"]),
  alcance: effectsOn("Alcance adicional para ataque de perto", ["dano", "aflicao", "enfraquecer"]),
  penetrante: effectsOn("Resistência Impenetrável no Dano direto", ["dano"]),
  area: effectsOn("Resolvedores de Área por forma e efeito", ["dano", "aflicao", "cura", "nulificar"]),
  dividido: effectsOn("Ataque Dividido com alvos enumerados", ["dano", "aflicao", "enfraquecer"]),
  multiataque: effectsOn("Resolvedores de Multiataque", ["dano", "aflicao", "enfraquecer"]),
  teleguiado: effectsOn("Agendamento de Dano Teleguiado", ["dano"]),
  "efeito-secundario": effectsOn("Agendamento de Efeito Secundário", ["dano", "aflicao"]),
  "recuperacao-instantanea": effectsOn("Agenda de recuperação de Aflição", ["aflicao"]),
  restaurativo: effectsOn("Recuperação restaurativa de traços", ["cura"]),
  persistente: effectsOn("Cura de ferimento incompatível com Cura comum", ["cura"]),
  estabilizar: effectsOn("Fluxo de Cura/Estabilização", ["cura"]),
  empatico: effectsOn("Cura Empática", ["cura"]),
  energizante: effectsOn("Cura Energizante", ["cura"]),
  ressurreicao: effectsOn("Cura com Ressurreição", ["cura"]),
  simultaneo: effectsOn("Nulificar Simultâneo com descritores", ["nulificar"]),
  "efeito-alternativo": effectsOn("Seleção de Dano em Arranjo estático auditado", ["dano"]),
};
export const getHandbookModifierRuntime = (id: string): RuntimePaths =>
  Object.hasOwn(runtimePaths, id) ? runtimePaths[id] : [];

function describeModifier(definition: Modifier): HandbookModifierRecord {
  return {
    id: definition.id,
    label: definition.name,
    type: definition.type,
    editorScope: definition.appliesTo ? [...definition.appliesTo] : "common",
    bookSection: localAliases.get(definition.id) ??
      (Object.hasOwn(generalPages, definition.id)
        ? `${definition.type === "extra" ? "Extras" : "Flaws"}, p. ${generalPages[definition.id]}`
        : canonicalGeneral.has(definition.id)
          ? "Combinação ou opção do editor, ver regra na seção do efeito"
          : "Extras/Flaws do próprio efeito, cap. 6, pp. 149–187"),
    runtime: getHandbookModifierRuntime(definition.id),
    modelPrice: {
      mode: arrayModifiers.has(definition.id) ? "array-contract" :
        definition.id === "removivel" ? "discount-contract" :
          definition.isFlat ? "flat" : "per-rank",
      points: definition.costPerRank,
    },
  };
}

const definitions = [...COMMON_EXTRAS, ...COMMON_FLAWS, ...EFFECT_SPECIFIC_EXTRAS, ...EFFECT_SPECIFIC_FLAWS];
const BY_ID = new Map(definitions.map((definition) => [definition.id, definition]));

export const HANDBOOK_MODIFIER_INDEX: readonly HandbookModifierRecord[] =
  [...BY_ID.values()].map(describeModifier);

export function getHandbookModifierDefinition(id: string): Modifier | undefined {
  return BY_ID.get(id);
}

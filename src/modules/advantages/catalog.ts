import type { AdvantageDefinition } from "./domain/types";

type DefinitionSeed = [string, string, AdvantageDefinition["category"], boolean, string];

const definitions: DefinitionSeed[] = [
  ["ataque_aprimorado", "Ataque Aprimorado", "combate", false, "Aprimora uma forma específica de ataque."],
  ["ataque_poderoso", "Ataque Poderoso", "combate", true, "Aumenta o impacto dos ataques corpo a corpo."],
  ["defesa_aprimorada", "Defesa Aprimorada", "combate", true, "Concede melhoria à defesa escolhida."],
  ["iniciativa_aprimorada", "Iniciativa Aprimorada", "combate", true, "Melhora a iniciativa do personagem."],
  ["especializacao", "Especialização", "pericia", true, "Aprofunda o treinamento em uma perícia."],
  ["ferramentas_aprimoradas", "Ferramentas Aprimoradas", "pericia", false, "Fornece ferramentas adequadas para uma perícia."],
  ["maestria_em_pericia", "Maestria em Perícia", "pericia", true, "Permite tratar resultados limitados como melhores em uma perícia."],
  ["sorte", "Sorte", "sorte", true, "Oferece uma reserva limitada para influenciar rolagens."],
  ["sorte_do_aventureiro", "Sorte do Aventureiro", "sorte", false, "Favorece a recuperação de recursos de sorte."],
  ["beneficio", "Benefício", "geral", true, "Representa uma vantagem social, material ou institucional."],
  ["capanga", "Capanga", "geral", true, "Adiciona um aliado subordinado à ficha."],
  ["equipamento", "Equipamento", "geral", true, "Concede acesso a equipamento compatível com a campanha."],
  ["inspiracao", "Inspiração", "geral", false, "Registra uma fonte especial de motivação ou apoio."],
];

export const advantageCatalog = Object.fromEntries(
  definitions.map(([id, name, category, ranked, summary]) => [
    id,
    { id, name, category, ranked, ...(ranked && id === "ataque_poderoso" ? { maxRanks: 4 } : {}), costPerRank: 1, summary },
  ]),
) as Record<string, AdvantageDefinition>;

export function getAdvantageDefinition(id: string): AdvantageDefinition | undefined {
  return advantageCatalog[id];
}

export type AdvantageDefinitionValidation = { valid: true } | { valid: false; reason: string };

export function validateAdvantageDefinition(definition: AdvantageDefinition): AdvantageDefinitionValidation {
  if (!definition.id || !definition.name || !definition.summary) return { valid: false, reason: "definição incompleta" };
  if (definition.costPerRank !== 1) return { valid: false, reason: "costPerRank deve ser 1" };
  if (!definition.ranked && definition.maxRanks !== undefined) return { valid: false, reason: "vantagem não ranqueada não pode ter maxRanks" };
  if (definition.maxRanks !== undefined && (!Number.isInteger(definition.maxRanks) || definition.maxRanks < 1)) return { valid: false, reason: "maxRanks inválido" };
  return { valid: true };
}

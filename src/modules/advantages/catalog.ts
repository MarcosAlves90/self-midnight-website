import type { AdvantageCategory, AdvantageDefinition } from "./domain/types";

type Seed = Omit<AdvantageDefinition, "costPerRank">;

const seeds = [
  {
    id: "ataque_acurado",
    name: "Ataque Acurado",
    category: "combate",
    ranked: false,
    summary:
      "Ao fazer um ataque acurado, troca até –5 no modificador de efeito por igual bônus no ataque.",
  },
  {
    id: "ataque_tudo_ou_nada",
    name: "Ataque Tudo ou Nada",
    category: "combate",
    ranked: false,
    summary:
      "Ao fazer um ataque tudo ou nada, troca até –5 nas defesas ativas por igual bônus no ataque.",
  },
  {
    id: "estrangulamento",
    name: "Estrangulamento",
    category: "combate",
    ranked: false,
    summary:
      "Depois de agarrar e imobilizar um alvo, faz o alvo começar a sufocar enquanto o mantém imobilizado.",
  },
  {
    id: "ataque_corpo_a_corpo",
    name: "Ataque Corpo a Corpo",
    category: "combate",
    ranked: true,
    summary:
      "+1 nas rolagens de ataque corpo a corpo por graduação, ainda limitado pelo nível de poder.",
  },
  {
    id: "ataque_defensivo",
    name: "Ataque Defensivo",
    category: "combate",
    ranked: false,
    summary:
      "Ao fazer um ataque defensivo, troca até –5 no ataque por igual bônus nas duas defesas ativas.",
  },
  {
    id: "rolamento_defensivo",
    name: "Rolamento Defensivo",
    category: "combate",
    ranked: true,
    summary:
      "Adiciona a graduação à Resistência como defesa ativa; o bônus some quando você está vulnerável ou indefeso.",
  },
  {
    id: "esquiva_aprimorada",
    name: "Evasão",
    category: "combate",
    ranked: true,
    maxRanks: 2,
    summary:
      "Concede +2 circunstancial aos testes de Resistência de Esquiva contra área; na 2ª graduação, o bônus é +5.",
  },
  {
    id: "agarrar_rapido",
    name: "Agarrar Rápido",
    category: "combate",
    ranked: false,
    summary:
      "Depois de acertar um ataque desarmado, permite fazer o teste de agarrar como ação livre.",
  },
  {
    id: "ambiente_favorito",
    name: "Ambiente Favorito",
    category: "combate",
    ranked: false,
    summary:
      "Em um ambiente escolhido, concede +2 circunstancial a ataques ou defesas ativas, escolhido no início da rodada.",
  },
  {
    id: "finesse_de_agarrar",
    name: "Finesse de Agarrar",
    category: "combate",
    ranked: false,
    summary:
      "Usa o bônus de Destreza em vez de Força para ataques de agarrar e não fica vulnerável enquanto agarra.",
  },
  {
    id: "mira_aprimorada",
    name: "Mira Aprimorada",
    category: "combate",
    ranked: false,
    summary: "Ao mirar, dobra o bônus circunstancial normal da ação de mirar.",
  },
  {
    id: "critico_aprimorado",
    name: "Crítico Aprimorado",
    category: "combate",
    ranked: true,
    maxRanks: 4,
    summary:
      "Aumenta em 1 a margem de ameaça crítica de um ataque escolhido por graduação, até 16–20 com 4 graduações.",
  },
  {
    id: "defesa_aprimorada",
    name: "Defesa Aprimorada",
    category: "combate",
    ranked: false,
    summary:
      "Ao usar a ação de defender, concede +2 circunstancial aos testes de defesa ativa na rodada.",
  },
  {
    id: "desarme_aprimorado",
    name: "Desarme Aprimorado",
    category: "combate",
    ranked: false,
    summary:
      "Remove a penalidade do ataque para desarmar e impede que o oponente tente desarmá-lo nessa ação.",
  },
  {
    id: "agarrar_aprimorado",
    name: "Agarrar Aprimorado",
    category: "combate",
    ranked: false,
    summary:
      "Permite agarrar com um braço, deixando o outro livre, manter a manobra e não ficar vulnerável enquanto agarra.",
  },
  {
    id: "imobilizacao_aprimorada",
    name: "Imobilização Aprimorada",
    category: "combate",
    ranked: false,
    summary:
      "Alvos agarrados sofrem –5 circunstancial nos testes para escapar da sua imobilização.",
  },
  {
    id: "iniciativa_aprimorada",
    name: "Iniciativa Aprimorada",
    category: "combate",
    ranked: true,
    summary: "+4 nos testes de iniciativa por graduação.",
  },
  {
    id: "quebrar_aprimorado",
    name: "Quebrar Aprimorado",
    category: "combate",
    ranked: false,
    summary:
      "Remove a penalidade do ataque para atingir um objeto segurado por outro personagem.",
  },
  {
    id: "derrubar_aprimorado",
    name: "Derrubar Aprimorado",
    category: "combate",
    ranked: false,
    summary:
      "Remove a penalidade para derrubar, impede a tentativa de derrubá-lo e usa Acrobacia ou Atletismo escolhido por você.",
  },
  {
    id: "arma_improvisada",
    name: "Arma Improvisada",
    category: "combate",
    ranked: true,
    summary:
      "Usa Close Combat: Desarmado com armas improvisadas; graduações adicionais dão +1 no dano por graduação.",
  },
  {
    id: "mover_por_acao",
    name: "Mover por Ação",
    category: "combate",
    ranked: false,
    summary:
      "Permite mover-se antes e depois da ação padrão, sem exceder a distância normal de movimento.",
  },
  {
    id: "ataque_poderoso",
    name: "Ataque Poderoso",
    category: "combate",
    ranked: false,
    summary:
      "Ao fazer um ataque poderoso, troca até –5 no ataque por igual bônus no modificador de efeito.",
  },
  {
    id: "ataque_preciso",
    name: "Ataque Preciso",
    category: "combate",
    ranked: true,
    maxRanks: 4,
    summary:
      "Ignora penalidades de ataque por cobertura ou ocultação; cada graduação escolhe uma opção diferente.",
  },
  {
    id: "lutar_caido",
    name: "Lutar Caído",
    category: "combate",
    ranked: false,
    summary:
      "Não sofre a penalidade circunstancial por atacar caído e oponentes adjacentes não recebem o bônus usual.",
  },
  {
    id: "sacar_rapido",
    name: "Sacar Rápido",
    category: "combate",
    ranked: false,
    summary: "Saca uma arma do coldre ou bainha como ação livre.",
  },
  {
    id: "ataque_a_distancia",
    name: "Ataque à Distância",
    category: "combate",
    ranked: true,
    summary:
      "+1 nas rolagens de ataque à distância por graduação, ainda limitado pelo nível de poder.",
  },
  {
    id: "redirecionar",
    name: "Redirecionar",
    category: "combate",
    ranked: false,
    summary:
      "Depois de enganar um oponente, pode redirecionar como reação um ataque perdido dele para outro alvo adjacente.",
  },
  {
    id: "preparar_aliado",
    name: "Preparar Aliado",
    category: "combate",
    ranked: true,
    summary:
      "Transfere a aliados o benefício de uma interação de combate bem-sucedida; cada graduação afeta um aliado.",
  },
  {
    id: "derrubada",
    name: "Derrubada",
    category: "combate",
    ranked: true,
    maxRanks: 2,
    summary:
      "Ao incapacitar um capanga, faz um ataque extra livre contra outro; a 2ª graduação permite alvos não adjacentes.",
  },
  {
    id: "maestria_em_arremesso",
    name: "Maestria em Arremesso",
    category: "combate",
    ranked: true,
    summary:
      "Concede +1 no dano com armas arremessadas por graduação e permite usar objetos inofensivos como armas.",
  },
  {
    id: "esquiva_sobrenatural",
    name: "Esquiva Sobrenatural",
    category: "combate",
    ranked: false,
    summary:
      "Não fica vulnerável quando surpreso ou desprevenido, salvo por efeitos que limitem sua mobilidade.",
  },
  {
    id: "travar_arma",
    name: "Travar Arma",
    category: "combate",
    ranked: false,
    summary:
      "Ao defender-se com sucesso de um ataque corpo a corpo com arma, faz imediatamente uma tentativa de desarme.",
  },
  {
    id: "quebrar_arma",
    name: "Quebrar Arma",
    category: "combate",
    ranked: false,
    summary:
      "Ao defender-se com sucesso de um ataque corpo a corpo com arma, pode atacar a arma como reação.",
  },
  {
    id: "sortudo_iniciante",
    name: "Sorte de Principiante",
    category: "sorte",
    ranked: false,
    summary:
      "Gasta um ponto heroico para obter 5 graduações temporárias em uma perícia que tenha até 4 graduações.",
  },
  {
    id: "inspiracao",
    name: "Inspiração",
    category: "sorte",
    ranked: true,
    maxRanks: 5,
    summary:
      "Uma vez por cena, gasta um ponto heroico para dar a aliados +1 circunstancial por graduação em todos os testes.",
  },
  {
    id: "lideranca",
    name: "Liderança",
    category: "sorte",
    ranked: false,
    summary:
      "Como ação padrão, gasta um ponto heroico para remover Tonto, Fatigado ou Atordoado de um aliado com quem interaja.",
  },
  {
    id: "sorte",
    name: "Sorte",
    category: "sorte",
    ranked: true,
    rankLimit: { kind: "half_power_level" },
    summary:
      "Uma vez por rodada, permite repetir uma rolagem como um ponto heroico; o uso por sessão é igual às graduações.",
  },
  {
    id: "tomar_iniciativa",
    name: "Tomar a Iniciativa",
    category: "sorte",
    ranked: false,
    summary:
      "Gasta um ponto heroico no início do combate para agir automaticamente primeiro na ordem de iniciativa.",
  },
  {
    id: "esforco_supremo",
    name: "Esforço Supremo",
    category: "sorte",
    ranked: true,
    summary:
      "Escolhe um teste distinto por grau, aprovado pelo mestre. Gasta um ponto heroico antes de rolar para obter 20 efetivo, não natural.",
  },
  {
    id: "avaliacao",
    name: "Avaliação",
    category: "geral",
    ranked: false,
    summary:
      "Permite usar Insight para descobrir os bônus de ataque e defesa de um oponente percebido.",
  },
  {
    id: "beneficio",
    name: "Benefício",
    category: "geral",
    ranked: true,
    summary:
      "Representa uma prerrogativa ou benefício significativo, definido com o mestre e equivalente a pelo menos 1 PP.",
  },
  {
    id: "duro_de_matar",
    name: "Duro de Matar",
    category: "geral",
    ranked: false,
    summary:
      "Estabiliza automaticamente no turno seguinte quando fica moribundo, salvo dano adicional que ainda possa matá-lo.",
  },
  {
    id: "memoria_eidetica",
    name: "Memória Eidética",
    category: "geral",
    ranked: false,
    summary:
      "Recorda o que viveu; recebe +5 circunstancial para lembrar ou resistir à alteração de memória e responde perguntas de Especialidade como treinado.",
  },
  {
    id: "equipamento",
    name: "Equipamento",
    category: "geral",
    ranked: true,
    summary:
      "Recebe 5 pontos de equipamento por graduação, incluindo veículos e quartéis-generais.",
  },
  {
    id: "esforco_extraordinario",
    name: "Esforço Extraordinário",
    category: "geral",
    ranked: false,
    summary:
      "Ao usar esforço extra, recebe dois benefícios, inclusive repetindo o mesmo; dobra o custo da fadiga.",
  },
  {
    id: "impassivel",
    name: "Impassível",
    category: "geral",
    ranked: false,
    summary: "É imune a efeitos de medo.",
  },
  {
    id: "grande_resistencia",
    name: "Grande Resistência",
    category: "geral",
    ranked: false,
    summary:
      "+5 em testes para evitar fadiga, prender a respiração, resistir a fome, sede, calor, frio, sufocamento e afogamento.",
  },
  {
    id: "levantar_instantaneamente",
    name: "Levantar Instantaneamente",
    category: "geral",
    ranked: false,
    summary:
      "Fica de pé a partir de caído como ação livre, sem teste de Acrobacia.",
  },
  {
    id: "interpor",
    name: "Interpor",
    category: "geral",
    ranked: false,
    summary:
      "Uma vez por rodada, pode tornar-se alvo de um ataque que acertaria um aliado dentro do seu movimento normal.",
  },
  {
    id: "capanga",
    name: "Capanga",
    category: "geral",
    ranked: true,
    summary:
      "Concede um capanga independente com 15 pontos de poder por graduação, sem pontos heroicos e sujeito às regras de capangas.",
  },
  {
    id: "segunda_chance",
    name: "Segunda Chance",
    category: "geral",
    ranked: true,
    summary:
      "Escolhe um perigo específico e, ao falhar contra ele, faz imediatamente outro teste e usa o melhor resultado.",
  },
  {
    id: "sidekick",
    name: "Sidekick",
    category: "geral",
    ranked: true,
    summary:
      "Concede um parceiro independente com 5 pontos de poder por graduação, sujeito ao nível de poder e com o mestre como autoridade final.",
  },
  {
    id: "trabalho_em_equipe",
    name: "Trabalho em Equipe",
    category: "geral",
    ranked: false,
    summary:
      "Concede +5 circunstancial quando apoia um teste de equipe, usa Aid ou participa de um ataque em equipe.",
  },
  {
    id: "transe",
    name: "Transe",
    category: "geral",
    ranked: false,
    summary:
      "Permite entrar em transe para desacelerar funções corporais e resistir a sufocamento, veneno e doença.",
  },
  {
    id: "finta_agil",
    name: "Finta Ágil",
    category: "pericia",
    ranked: false,
    summary:
      "Usa Acrobacia ou o rank de movimento em vez de Enganação para fintar em combate.",
  },
  {
    id: "empatia_animal",
    name: "Empatia Animal",
    category: "pericia",
    ranked: false,
    summary:
      "Usa perícias de interação normalmente com animais e comunica intenção por gestos, sem precisar falar a língua deles.",
  },
  {
    id: "artifice",
    name: "Artífice",
    category: "pericia",
    ranked: false,
    summary:
      "Usa Expertise: Magia para criar dispositivos mágicos temporários.",
  },
  {
    id: "atrativo",
    name: "Atrativo",
    category: "pericia",
    ranked: true,
    maxRanks: 2,
    summary:
      "Dá +2 (ou +5 na 2ª graduação) em Enganação e Persuasão para enganar, seduzir ou mudar a atitude de quem se deixa influenciar pela aparência, a critério do mestre.",
  },
  {
    id: "conectado",
    name: "Conectado",
    category: "pericia",
    ranked: false,
    summary:
      "Com tempo e meio de contato, pede um favor por Persuasão. O mestre define a dificuldade e pode permitir obtê-lo por um ponto heroico.",
  },
  {
    id: "contatos",
    name: "Contatos",
    category: "pericia",
    ranked: false,
    summary:
      "Com um meio de contatar a rede, obtém o teste inicial de Investigação de um assunto em um minuto; novas tentativas nesse assunto levam o tempo normal.",
  },
  {
    id: "atordoar",
    name: "Atordoar",
    category: "pericia",
    ranked: true,
    maxRanks: 2,
    summary:
      "Escolhe Enganação ou Intimidação por graduação. Ação padrão contra o melhor bônus da mesma perícia, Intuição ou Vontade; se vencer, o alvo fica Tonto até o fim do seu próximo turno.",
  },
  {
    id: "fascinar",
    name: "Fascinar",
    category: "pericia",
    ranked: true,
    summary:
      "Escolhe uma perícia de interação por conjunto de graduações e pode prender a atenção de um alvo com uma ação padrão.",
  },
  {
    id: "inimigo_favorito",
    name: "Inimigo Favorito",
    category: "pericia",
    ranked: false,
    summary:
      "Escolhe um tipo de oponente e recebe +2 circunstancial em Enganação, Intimidação, Insight e Percepção contra ele.",
  },
  {
    id: "ocultar_se_a_plena_vista",
    name: "Ocultar-se à Plena Vista",
    category: "pericia",
    ranked: false,
    summary:
      "Pode esconder-se mesmo observado, sem distração nem penalidade, desde que haja cobertura ou ocultação ao alcance.",
  },
  {
    id: "ferramentas_improvisadas",
    name: "Ferramentas Improvisadas",
    category: "pericia",
    ranked: false,
    summary:
      "Ignora a penalidade circunstancial por trabalhar sem ferramentas adequadas e sofre apenas –2 sem ferramenta alguma.",
  },
  {
    id: "inventor",
    name: "Inventor",
    category: "pericia",
    ranked: false,
    summary: "Usa Tecnologia para criar invenções temporárias.",
  },
  {
    id: "faz_tudo",
    name: "Faz-Tudo",
    category: "pericia",
    ranked: false,
    summary:
      "Pode usar qualquer perícia sem treinamento, desde que tenha as ferramentas necessárias.",
  },
  {
    id: "linguista",
    name: "Idiomas",
    category: "pericia",
    ranked: true,
    summary:
      "Conhece um idioma adicional na 1ª graduação e dobra a quantidade de idiomas adicionais a cada graduação seguinte.",
  },
  {
    id: "ritualista",
    name: "Ritualista",
    category: "pericia",
    ranked: false,
    summary: "Usa Expertise: Magia para criar e realizar rituais mágicos.",
  },
  {
    id: "maestria_em_pericia",
    name: "Maestria em Perícia",
    category: "pericia",
    ranked: true,
    summary:
      "Escolhe uma perícia e pode fazer testes de rotina com ela mesmo sob pressão, quando a perícia normalmente permitir.",
  },
  {
    id: "sobressaltar",
    name: "Sobressaltar",
    category: "pericia",
    ranked: false,
    summary:
      "Pode usar Intimidação em vez de Enganação para fintar em combate.",
  },
  {
    id: "provocar",
    name: "Provocar",
    category: "pericia",
    ranked: false,
    summary:
      "Pode usar Enganação em vez de Intimidação para desmoralizar um oponente.",
  },
  {
    id: "rastreamento",
    name: "Rastreamento",
    category: "pericia",
    ranked: false,
    summary: "Pode usar Percepção visual para seguir rastros.",
  },
  {
    id: "bem_informado",
    name: "Bem Informado",
    category: "pericia",
    ranked: false,
    summary:
      "Ao encontrar um indivíduo, grupo ou organização pela primeira vez, faz um teste imediato de Investigação ou Persuasão.",
  },
] satisfies readonly Seed[];

function makeDefinition(seed: Seed): AdvantageDefinition {
  return { ...seed, costPerRank: 1 };
}

export type AdvantageCatalog = Record<string, AdvantageDefinition | undefined>;

export const advantageCatalog: AdvantageCatalog = Object.fromEntries(
  seeds.map((seed) => [seed.id, makeDefinition(seed)]),
);

const catalogById: AdvantageCatalog = advantageCatalog;

export function getAdvantageDefinition(
  id: string,
): AdvantageDefinition | undefined {
  return catalogById[id];
}

export function getAdvantageRankLimit(
  definition: AdvantageDefinition,
  powerLevel?: number,
): number | undefined {
  if (definition.maxRanks !== undefined) return definition.maxRanks;
  if (
    definition.rankLimit?.kind === "half_power_level" &&
    typeof powerLevel === "number" &&
    Number.isFinite(powerLevel)
  ) {
    return Math.max(0, Math.floor(powerLevel / 2));
  }
  return undefined;
}

export type AdvantageDefinitionValidation =
  | { valid: true }
  | { valid: false; reason: string };

const categories = new Set<AdvantageCategory>([
  "combate",
  "pericia",
  "sorte",
  "geral",
]);

export function validateAdvantageDefinition(
  definition: AdvantageDefinition,
): AdvantageDefinitionValidation {
  const candidate = definition as unknown as Record<string, unknown>;
  if (
    typeof candidate.id !== "string" ||
    candidate.id.length === 0 ||
    typeof candidate.name !== "string" ||
    candidate.name.length === 0 ||
    typeof candidate.summary !== "string" ||
    candidate.summary.length === 0
  ) {
    return { valid: false, reason: "definição incompleta" };
  }
  if (!categories.has(candidate.category as AdvantageCategory)) {
    return { valid: false, reason: "category inválida" };
  }
  if (typeof candidate.ranked !== "boolean") {
    return { valid: false, reason: "ranked deve ser booleano" };
  }
  if (candidate.costPerRank !== 1) {
    return { valid: false, reason: "costPerRank deve ser 1" };
  }
  if (
    candidate.rankLimit !== undefined &&
    (typeof candidate.rankLimit !== "object" ||
      candidate.rankLimit === null ||
      (candidate.rankLimit as { kind?: unknown }).kind !== "half_power_level")
  ) {
    return { valid: false, reason: "rankLimit inválido" };
  }
  if (!candidate.ranked && candidate.maxRanks !== undefined) {
    return {
      valid: false,
      reason: "vantagem não graduada não pode ter maxRanks",
    };
  }
  if (!candidate.ranked && candidate.rankLimit !== undefined) {
    return {
      valid: false,
      reason: "vantagem não graduada não pode ter rankLimit",
    };
  }
  if (
    candidate.maxRanks !== undefined &&
    (!Number.isInteger(candidate.maxRanks) ||
      (candidate.maxRanks as number) < 1)
  ) {
    return { valid: false, reason: "maxRanks inválido" };
  }
  if (candidate.maxRanks !== undefined && candidate.rankLimit !== undefined) {
    return {
      valid: false,
      reason: "vantagem não pode ter maxRanks e rankLimit ao mesmo tempo",
    };
  }
  return { valid: true };
}

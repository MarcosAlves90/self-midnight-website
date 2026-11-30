import { hasPositiveAdvantage, type AdvantageInstance } from "../../advantages";
import { getToolCircumstanceModifiers, type ToolAvailability } from "./tool-circumstance";
import {
  buildTechnologyDifficulty,
  defaultTechnologyOptions,
  type TechnologyOptions,
} from "./technology-context";
import {
  buildTraversalDifficulty,
  defaultTraversalOptions,
  type TraversalOptions,
} from "./athletics-context";
import {
  buildPerceptionDifficulty,
  describePerceptionResult,
  type PerceptionOptions,
} from "./perception-context";
import {
  buildBalanceDifficulty,
  describeBalanceResult,
  type BalanceOptions,
} from "./balance-context";
import type { CheckModifier, CheckTarget } from "../../check-resolution";
import {
  resolveEvidenceAnalysis,
  type EvidenceAnalysisOptions,
} from "./analyze-evidence";

import { resolveSceneSearch, type SceneSearchOptions } from "./search-scene";

export const contextualSkillUses = [
  {
    id: "balance-surface",
    skillId: "ACRO",
    label: "Equilibrar-se em uma superfície",
    dc: 10,
    page: 115,
    guidance:
      "Escolha a largura e as condições da superfície. O teste não move a ficha nem aplica condições por conta própria.",
  },
  {
    id: "tumble-fall",
    skillId: "ACRO",
    label: "Amortecer uma queda",
    dc: 5,
    page: 116,
    guidance:
      "Cada grau de sucesso reduz em 1 a graduação do Dano de queda. Não altera a sessão automaticamente.",
  },
  {
    id: "run-faster",
    skillId: "ATLETISMO",
    label: "Correr mais rápido",
    dc: 15,
    page: 117,
    guidance:
      "Ação livre. Se conseguir, aumente a velocidade terrestre em uma graduação por uma rodada.",
  },
  {
    id: "climb-surface",
    skillId: "ATLETISMO",
    label: "Escalar uma superfície",
    dc: 10,
    page: 116,
    guidance:
      "Uma parede vertical totalmente lisa exige o efeito Andar em Paredes. O mestre confirma a superfície, as ferramentas e as consequências.",
  },
  {
    id: "swim-water",
    skillId: "ATLETISMO",
    label: "Nadar ou socorrer na água",
    dc: 10,
    page: 117,
    guidance:
      "Ação de movimento. O mestre decide as consequências de afundar e as condições da água.",
  },
  {
    id: "ordinary-jump",
    skillId: "ATLETISMO",
    label: "Saltar sem poder",
    dc: 10,
    page: 117,
    guidance:
      "A distância máxima em pés é o resultado do teste, dividido conforme o tipo de salto. O efeito Salto continua em seu fluxo próprio.",
  },
  {
    id: "hear-stimulus",
    skillId: "PERCEPCAO",
    label: "Ouvir um estímulo",
    dc: 10,
    page: 124,
    guidance:
      "Para alguém tentando ficar em silêncio, use oposição por Furtividade. O mestre pode rolar em segredo.",
  },
  {
    id: "see-stimulus",
    skillId: "PERCEPCAO",
    label: "Ver um estímulo",
    dc: 5,
    page: 124,
    guidance:
      "Se alguém se esconde, está disfarçado ou ocultou o objeto, use a oposição apropriada. O mestre pode rolar em segredo.",
  },
  {
    id: "follow-visual-trail",
    skillId: "PERCEPCAO",
    label: "Seguir rastros visuais",
    dc: 10,
    page: 140,
    guidance:
      "CD base 10; o mestre ajusta conforme os rastros reais. Você segue à velocidade reduzida em uma graduação (Sentidos, p. 179). A rolagem não detecta trilhas sem visão nem move a ficha.",
  },
  {
    id: "evaluate-mood",
    skillId: "INTUICAO",
    label: "Avaliar o clima social",
    dc: 20,
    page: 121,
    guidance:
      "O mestre interpreta o clima da situação; com dois ou mais graus de falha ele pode descrever uma impressão equivocada. Avaliar uma pessoa específica é oposição por Enganação.",
  },
  {
    id: "influence-attitude",
    skillId: "PERSUASAO",
    label: "Influenciar a atitude de um NPC",
    dc: 15,
    page: 125,
    guidance:
      "O mestre escolhe a atitude inicial e decide como o NPC reage. A rolagem não garante cooperação, aceitação ou mudança automática de atitude.",
  },
  {
    id: "gather-local-rumors",
    skillId: "INVESTIGACAO",
    label: "Colher notícias e rumores locais",
    dc: 10,
    page: 123,
    guidance:
      "Reserve pelo menos uma hora e confirme acesso à comunidade. O mestre escolhe o conteúdo; informações específicas, restritas ou protegidas podem exigir outra CD.",
  },
  {
    id: "gather-evidence",
    skillId: "INVESTIGACAO",
    label: "Coletar uma evidência para análise",
    dc: 15,
    page: 123,
    guidance:
      "O mestre identifica a evidência. A qualidade da coleta determina se a análise posterior é possível e se terá algum bônus ou penalidade.",
  },
  {
    id: "analyze-evidence",
    skillId: "INVESTIGACAO",
    label: "Analisar uma evidência",
    dc: 15,
    page: 123,
    guidance:
      "Use uma evidência que ainda pode ser analisada. O mestre determina quais informações a pista permite obter.",
  },
  {
    id: "search-scene",
    skillId: "INVESTIGACAO",
    label: "Vasculhar um local",
    dc: 10,
    page: 123,
    guidance:
      "Escolha a dificuldade conforme a pista e estime o tempo pela área. Se alguém escondeu o objeto, prefira a oposição por Furtividade ou Prestidigitação. O mestre define o que existe para encontrar.",
  },
  {
    id: "sleight-trick",
    skillId: "PRESTIDIGITACAO",
    label: "Fazer um truque simples",
    dc: 10,
    page: 126,
    guidance:
      "Se alguém estiver atento ao truque, use oposição por Percepção em vez desta CD. O mestre decide como a cena reage.",
  },
  {
    id: "contort-tight-space",
    skillId: "PRESTIDIGITACAO",
    label: "Passar por um espaço estreito",
    dc: 30,
    page: 125,
    guidance:
      "O mestre confirma se o espaço admite a manobra e registra a posição. Isso não move o personagem nem substitui o poder apropriado.",
  },
  {
    id: "operate-device",
    skillId: "TECNOLOGIA",
    label: "Operar um dispositivo desconhecido",
    dc: 10,
    page: 127,
    guidance:
      "Operações rotineiras não exigem teste nem treinamento. Use este teste para um dispositivo desconhecido; o mestre pode definir CD acima de 25 para tecnologia excepcional.",
  },
  {
    id: "build-item",
    skillId: "TECNOLOGIA",
    label: "Construir um item comum",
    dc: 15,
    page: 127,
    guidance:
      "Confirme materiais, ferramentas e tempo com o mestre. Não substitui a vantagem Inventor nem adiciona um item automaticamente.",
  },
  {
    id: "repair-item",
    skillId: "TECNOLOGIA",
    label: "Consertar um item comum",
    dc: 10,
    page: 127,
    guidance:
      "Use para estimar o conserto comum. Para registrar alteração em um item ou reparo improvisado em cena, use o fluxo de equipamento existente.",
  },
  {
    id: "diagnose",
    skillId: "TRATAMENTO",
    label: "Diagnosticar ferimento ou doença",
    dc: 10,
    page: 129,
    guidance:
      "Exige treinamento e ao menos um minuto. O mestre determina o diagnóstico e, se a investigação justificar, pode conceder +2 em Tratamento posterior. Este teste não cura o alvo.",
  },
  {
    id: "long-term-care",
    skillId: "TRATAMENTO",
    label: "Prestar cuidados prolongados",
    dc: 15,
    page: 129,
    guidance:
      "Acompanhe o paciente por um dia ou mais. Cada graduação em Tratamento permite cuidar de um paciente; o mestre decide o ritmo e aplica a mudança de recuperação.",
  },
] as const;

const adjudicatedSkillUses = [
  {
    id: "bluff-opposed",
    skillId: "ENGANACAO",
    label: "Blefar em uma conversa",
    page: 118,
    guidance: "Use a oposição apropriada por Enganação ou Intuição. O mestre considera a credibilidade e o que foi pedido; registre apenas a resposta que couber à cena.",
  },
  {
    id: "coerce-opposed",
    skillId: "INTIMIDACAO",
    label: "Coagir um NPC",
    page: 122,
    guidance: "Use o maior bônus entre Intuição e Vontade do alvo como oposição. Um sucesso pode obter ajuda limitada na presença do personagem, sem mudar a atitude real do NPC ou garantir obediência.",
  },
  {
    id: "innuendo",
    skillId: "ENGANACAO",
    label: "Transmitir uma mensagem velada",
    page: 119,
    guidance: "O mestre escolhe CD 10 para mensagem básica, CD 15 para mensagem complexa ou CD 20 para informação nova. Quem recebe usa Intuição contra a mesma CD. Registre quem entendeu sem exibir a mensagem a todos.",
  },
  {
    id: "feint-opposed",
    skillId: "ENGANACAO",
    label: "Fintar em combate",
    page: 119,
    guidance: "Ação padrão contra o melhor bônus entre Enganação e Intuição do alvo. Se vencer, ele fica Vulnerável apenas contra seu próximo ataque, até o fim da sua próxima rodada. Registre a decisão sem aplicar Vulnerável a todos os ataques.",
  },
  {
    id: "read-person",
    skillId: "INTUICAO",
    label: "Avaliar uma pessoa",
    page: 121,
    guidance: "Use oposição por Enganação. O mestre descreve a impressão apropriada, sem revelar o pensamento exato do alvo.",
  },
  {
    id: "hide-opposed",
    skillId: "FURTIVIDADE",
    label: "Esconder-se de um observador",
    page: 127,
    guidance: "Use oposição por Percepção. Confirme cobertura ou ocultação. Para se esconder após uma distração bem-sucedida, alcance abrigo rapidamente e aplique −5. Em movimento normal, use −5 se ultrapassar a velocidade reduzida em uma graduação; não some a mesma penalidade duas vezes.",
  },
  {
    id: "tail-opposed",
    skillId: "FURTIVIDADE",
    label: "Seguir uma pessoa discretamente",
    page: 127,
    guidance: "Use oposição por Percepção e confirme cobertura ou ocultação. A pessoa desprevenida tem um teste na cena; a desconfiada pode testar quando muda de trajeto. O mestre registra a detecção.",
  },
  {
    id: "observed-trick",
    skillId: "PRESTIDIGITACAO",
    label: "Fazer truque sob observação",
    page: 126,
    guidance: "Use oposição por Percepção quando o observador estiver atento. O mestre decide o que o observador nota.",
  },
] as const;

type FixedSkillUse = (typeof contextualSkillUses)[number];
export type ContextualSkillUse = FixedSkillUse | (typeof adjudicatedSkillUses)[number];
export type ContextualSkillUseId = ContextualSkillUse["id"];

export function findContextualSkillUse(
  skillId: string,
  useId: string,
): ContextualSkillUse | undefined {
  return [...contextualSkillUses, ...adjudicatedSkillUses].find(
    (use) => use.skillId === skillId && use.id === useId,
  );
}

export function listContextualSkillUses(
  skillId: string,
  advantages: readonly AdvantageInstance[] = [],
): readonly FixedSkillUse[] {
  return contextualSkillUses.filter((use) =>
    use.skillId === skillId &&
    (use.id !== "follow-visual-trail" || hasPositiveAdvantage(advantages, "rastreamento")),
  );
}

export function listAdjudicationSkillUses(skillId: string): readonly ContextualSkillUse[] {
  return [...contextualSkillUses, ...adjudicatedSkillUses].filter((use) => use.skillId === skillId);
}

export function findFixedContextualSkillUse(skillId: string, useId: string): FixedSkillUse | undefined {
  return contextualSkillUses.find((use) => use.skillId === skillId && use.id === useId);
}

export function buildContextualSkillTarget(
  skillId: string,
  useId: string,
  options: {
    withoutSupplies?: boolean;
    tools?: ToolAvailability;
    trailDc?: number;
    advantages?: readonly AdvantageInstance[];
    selfTreatment?: boolean;
    evidenceAnalysis?: EvidenceAnalysisOptions;
    sceneSearch?: SceneSearchOptions;
    balance?: BalanceOptions;
    perception?: PerceptionOptions;
    traversal?: TraversalOptions;
    technology?: TechnologyOptions;
  } = {},
): { target: CheckTarget; modifiers: CheckModifier[] } {
  const use = findFixedContextualSkillUse(skillId, useId);
  if (!use) throw new Error("Este uso não pertence à perícia escolhida.");

  if (use.id === "follow-visual-trail") {
    if (!hasPositiveAdvantage(options.advantages ?? [], "rastreamento"))
      throw new Error("Seguir rastros visuais exige a vantagem Rastreamento.");
    const dc = options.trailDc ?? use.dc;
    if (!Number.isSafeInteger(dc) || dc < 0)
      throw new Error("Informe uma CD válida para os rastros.");
    return { target: { label: use.label, value: dc, kind: "cd" }, modifiers: [] };
  }

  if (use.id === "analyze-evidence") {
    const { dc, modifiers } = resolveEvidenceAnalysis(options.evidenceAnalysis);
    return { target: { label: use.label, value: dc, kind: "cd" }, modifiers };
  }

  if (use.id === "search-scene")
    return {
      target: {
        label: use.label,
        value: resolveSceneSearch(options.sceneSearch).dc,
        kind: "cd",
      },
      modifiers: [],
    };

  if (use.id === "balance-surface")
    return {
      target: {
        label: use.label,
        value: buildBalanceDifficulty(options.balance).dc,
        kind: "cd",
      },
      modifiers: [],
    };
  if (use.id === "hear-stimulus" || use.id === "see-stimulus") {
    const result = buildPerceptionDifficulty(
      use.id === "hear-stimulus" ? "hearing" : "sight",
      options.perception,
    );
    return {
      target: { label: use.label, value: result.dc, kind: "cd" },
      modifiers: result.modifiers,
    };
  }
  if (
    use.id === "climb-surface" ||
    use.id === "swim-water" ||
    use.id === "ordinary-jump"
  ) {
    const result = buildTraversalDifficulty(
      use.id === "climb-surface"
        ? "climb"
        : use.id === "swim-water"
          ? "swim"
          : "jump",
      options.tools === undefined ? options.traversal : {
        ...(options.traversal ?? defaultTraversalOptions),
        withoutTools: false,
      },
    );
    return {
      target: { label: use.label, value: result.dc, kind: "cd" },
      modifiers: [
        ...result.modifiers,
        ...(use.id === "climb-surface" && options.tools !== undefined
          ? getToolCircumstanceModifiers(options.tools, options.advantages, "Sem ferramentas exigidas")
          : []),
      ],
    };
  }
  if (use.id === "operate-device" || use.id === "build-item" || use.id === "repair-item") {
    const { dc, modifiers } = buildTechnologyDifficulty(
      use.id,
      options.tools === undefined ? options.technology : {
        ...(options.technology ?? defaultTechnologyOptions),
        noTools: false,
      },
    );
    if (options.tools !== undefined) modifiers.push(...getToolCircumstanceModifiers(options.tools, options.advantages));
    return { target: { label: use.label, value: dc, kind: "cd" }, modifiers };
  }
  const modifiers: CheckModifier[] = [];
  if (use.id === "diagnose" || use.id === "long-term-care") {
    if (options.tools !== undefined || options.withoutSupplies)
      modifiers.push(...getToolCircumstanceModifiers(
        options.tools ?? "none", options.advantages, "Sem suprimentos médicos",
      ));
    if (options.selfTreatment)
      modifiers.push({ value: -5, label: "Tratamento em si mesmo" });
  }
  return { target: { label: use.label, value: use.dc, kind: "cd" }, modifiers };
}

export function describeContextualSkillResult(
  useId: ContextualSkillUseId,
  outcome: "success" | "failure",
  degree: number,
): string | undefined {
  if (useId === "follow-visual-trail")
    return outcome === "success"
      ? "Você segue os rastros visíveis à velocidade reduzida em uma graduação. O mestre descreve o trajeto."
      : "Você não conseguiu seguir os rastros nas condições atuais.";
  if (useId === "hear-stimulus" || useId === "see-stimulus")
    return describePerceptionResult(outcome, degree);
  if (useId === "build-item" || useId === "repair-item") {
    if (outcome === "success")
      return useId === "build-item" ? "O mestre confirma o item após o tempo necessário." : "O mestre confirma o conserto após o tempo necessário.";
    if (degree <= -2)
      return "O trabalho falha. O mestre pode aplicar um acidente ou dano adicional se couber.";
    return useId === "build-item" ? "O item não funciona; tempo e materiais foram gastos." : "O tempo foi gasto sem progresso no conserto.";
  }
  if (useId === "tumble-fall")
    return outcome === "success"
      ? `Reduza o Dano de queda em ${degree} graduação(ões). Se chegar a zero, você não sofre Dano e termina de pé; caso contrário, termina Caído.`
      : "O teste não reduz o Dano de queda; termine Caído.";
  if (useId === "ordinary-jump")
    return outcome === "success"
      ? "Você pode alcançar a distância informada. O mestre aplica a posição."
      : "O resultado não cobre toda a distância informada.";
  if (useId === "climb-surface")
    return outcome === "success"
      ? "Você progride na escalada à velocidade escolhida."
      : degree <= -2
        ? "Você cai, salvo proteção apropriada; o mestre adjudica a consequência."
        : "Você não ganha altura nesta ação de movimento.";
  if (useId === "swim-water")
    return outcome === "success"
      ? "Você pode avançar na água à velocidade escolhida."
      : degree <= -2
        ? "Você afunda; o mestre aplica as regras de fôlego ou afogamento se necessário."
        : "Você não avança na água nesta ação de movimento.";
  if (useId === "run-faster")
    return outcome === "success"
      ? "Aumente a velocidade terrestre em uma graduação por uma rodada, independentemente dos graus adicionais."
      : "O teste não aumenta a velocidade.";
  if (useId === "balance-surface")
    return describeBalanceResult(outcome, degree);
  if (useId === "analyze-evidence") {
    if (outcome === "success")
      return "O mestre decide o que a análise revela com base na pista.";
    return degree <= -2
      ? "A análise não revela informação confiável. A critério do mestre, pode levar a uma conclusão enganosa."
      : "A análise não produz informação útil.";
  }
  if (useId === "influence-attitude") {
    if (outcome === "success") {
      const steps = 1 + Math.floor((degree - 1) / 2);
      return `A regra sugere melhorar ${steps} passo(s), sujeito ao julgamento do mestre.`;
    }
    return degree <= -2
      ? "A regra sugere piorar um passo; o mestre adjudica a reação."
      : "A regra não indica mudança de atitude.";
  }
  if (useId === "evaluate-mood" && outcome === "failure" && degree <= -2)
    return "O personagem pode interpretar mal a situação; o mestre descreve o que ele percebeu.";
  if (useId === "gather-evidence") {
    if (outcome === "success")
      return degree >= 2
        ? "A evidência pode ser analisada com bônus circunstancial de +2."
        : "A evidência pode ser analisada sem modificador da coleta.";
    return degree <= -2
      ? "A evidência foi arruinada e não pode ser analisada."
      : "A evidência ainda pode ser analisada, com penalidade circunstancial de −5.";
  }
  if (useId === "diagnose" && outcome === "success")
    return "O mestre define o diagnóstico e pode conceder +2 em um teste posterior de Tratamento.";
  if (useId === "long-term-care")
    return outcome === "success"
      ? "Se o acompanhamento se confirmar, o mestre pode reduzir o tempo de recuperação em uma graduação."
      : "O teste não acelera a recuperação.";
  if (useId === "search-scene")
    return outcome === "success"
      ? "O mestre revela o que foi encontrado; o teste não cria pistas."
      : "A busca não revela a pista ou objeto procurado.";
  if (useId === "gather-local-rumors" && outcome === "success") {
    const kind =
      degree >= 4
        ? "protegidas"
        : degree === 3
          ? "restritas"
          : degree === 2
            ? "específicas"
            : "gerais";
    return `A busca pode revelar informações ${kind}; o mestre decide o conteúdo, o acesso e o nível de detalhe.`;
  }
  if (useId === "gather-local-rumors" && outcome === "failure")
    return degree <= -2
      ? "Você não encontra nada útil e alerta alguém que pode se interessar pelas suas perguntas. O mestre decide quem."
      : "Você gasta o tempo da investigação sem encontrar nada útil.";
  return undefined;
}

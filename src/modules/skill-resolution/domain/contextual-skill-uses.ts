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

export type ContextualSkillUse = (typeof contextualSkillUses)[number];
export type ContextualSkillUseId = ContextualSkillUse["id"];

export function findContextualSkillUse(
  skillId: string,
  useId: string,
): ContextualSkillUse | undefined {
  return contextualSkillUses.find(
    (use) => use.skillId === skillId && use.id === useId,
  );
}

export function listContextualSkillUses(
  skillId: string,
): readonly ContextualSkillUse[] {
  return contextualSkillUses.filter((use) => use.skillId === skillId);
}

export function buildContextualSkillTarget(
  skillId: string,
  useId: string,
  options: {
    withoutSupplies?: boolean;
    selfTreatment?: boolean;
    evidenceAnalysis?: EvidenceAnalysisOptions;
    sceneSearch?: SceneSearchOptions;
    balance?: BalanceOptions;
  } = {},
): { target: CheckTarget; modifiers: CheckModifier[] } {
  const use = findContextualSkillUse(skillId, useId);
  if (!use) throw new Error("Este uso não pertence à perícia escolhida.");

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
  const modifiers: CheckModifier[] = [];
  if (use.id === "diagnose" || use.id === "long-term-care") {
    if (options.withoutSupplies)
      modifiers.push({ value: -5, label: "Sem suprimentos médicos" });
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

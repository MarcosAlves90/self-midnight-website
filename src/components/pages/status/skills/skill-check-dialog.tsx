"use client";

import { Checkbox } from "@/components/ui/checkbox";
import type { Power } from "@/modules/powers";
import { isQuicknessMovementContext } from "@/modules/power-uses/domain/quickness-task-duration";
import { listSheetQuicknessOptions } from "@/modules/power-uses/domain/quickness-sheet-profile";
import { QuicknessTaskFields } from "./quickness-task-fields";
import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { hasSecondChanceFocus } from "@/modules/advantages/domain/second-chance";
import { hasPositiveAdvantage, type AdvantageInstance } from "@/modules/advantages";
import { getConstructAbilitySemantics, type CharacterConstructProfile } from "@/modules/constructs";
import type { Attribute, Skill } from "@/lib/types/character";
import { resolveRoutineOpposedSide } from "@/modules/check-resolution";
import {
  getCharacterSkillCheckModifiers,
  resolveCharacterRoutineSkillCheckOutcome,
  resolveCharacterSkillMasteryCheckOutcome,
  resolveCharacterSkillCheckOutcome,
  type CharacterFixedSkillCheckOutcome,
  type CharacterSkillMasteryCheckOutcome,
  type CharacterSkillCheckOutcome,
} from "@/modules/skill-resolution";
import {
  buildContextualSkillTarget,
  describeContextualSkillResult,
  findFixedContextualSkillUse,
  listContextualSkillUses,
} from "@/modules/skill-resolution/domain/contextual-skill-uses";
import { checkedAdd, PrecisionOverflowError } from "@/lib/checked-arithmetic";
import { rollDice } from "@/lib/dice-system";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defaultTraversalOptions } from "@/modules/skill-resolution/domain/athletics-context";
import { AthleticTraversalFields } from "./athletic-traversal-fields";
import { defaultTechnologyOptions } from "@/modules/skill-resolution/domain/technology-context";
import { TechnologyFields } from "./technology-fields";
import { defaultPerceptionOptions } from "@/modules/skill-resolution/domain/perception-context";
import { PerceptionFields } from "./perception-fields";
import { defaultBalanceOptions } from "@/modules/skill-resolution/domain/balance-context";
import { BalanceFields } from "./balance-fields";
import { defaultSceneSearchOptions } from "@/modules/skill-resolution/domain/search-scene";
import { SceneSearchFields } from "./scene-search-fields";
import { defaultEvidenceAnalysisOptions } from "@/modules/skill-resolution/domain/analyze-evidence";
import { EvidenceAnalysisFields } from "./evidence-analysis-fields";

import { ToolAvailabilityField } from "@/components/shared/tool-availability-field";
import type { ToolAvailability } from "@/modules/skill-resolution/domain/tool-circumstance";

import { resolveEideticSkillUse, type EideticSkillUse } from "@/modules/skill-resolution/domain/eidetic-memory";

export interface SkillCheckDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  skill: Skill | null;
  attributes: readonly Attribute[];
  constructProfile?: CharacterConstructProfile;
  advantages?: readonly AdvantageInstance[];
  masteredSkillIds?: readonly string[];
  powers?: readonly Power[];
  initialUnderPressure?: boolean;
}

export interface SkillCheckResultViewModel {
  status: "success" | "failure" | "automatic-failure";
  title: string;
  methodLabel?: string;
  taskContext?: string;
  d20?: number;
  modifierTotal?: number;
  total?: number;
  margin?: number;
  degree?: number;
  explanation: string;
}

export function parseSkillCheckDifficulty(value: string): number | null {
  if (value.trim() === "") return null;

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) return null;

  return parsed;
}

export function parseSkillCheckOppositionModifier(
  value: string,
): number | null {
  const normalized = value.trim();
  if (!/^[+-]?\d+$/.test(normalized)) return null;

  const parsed = Number(normalized);
  if (!Number.isSafeInteger(parsed) || !Number.isSafeInteger(10 + parsed)) {
    return null;
  }

  return parsed;
}

export function buildSkillCheckPassiveTarget(
  opponentLabel: string,
  modifier: number,
) {
  const label = opponentLabel.trim() || "Oposição passiva";
  return resolveRoutineOpposedSide({
    label,
    kind: "pericia",
    modifiers: [{ label: "Modificador passivo", value: modifier }],
  });
}

export function presentSkillCheckOutcome(
  outcome:
    | CharacterSkillCheckOutcome
    | CharacterFixedSkillCheckOutcome
    | CharacterSkillMasteryCheckOutcome,
): SkillCheckResultViewModel {
  const request =
    outcome.kind === "automatic-failure"
      ? outcome.request
      : outcome.result.request;
  const skillRequest = "skill" in request ? request.skill : request;
  const taskContext = skillRequest.expertiseUntrainedAdjudication?.taskContext;

  if (outcome.kind === "automatic-failure") {
    return {
      status: "automatic-failure",
      title: "Falha automática",
      ...(taskContext === undefined ? {} : { taskContext }),
      ...("mode" in outcome && outcome.mode === "skill-mastery"
        ? {
            methodLabel: "Falha automática (Maestria em Perícia sob pressão)",
          }
        : "mode" in outcome && outcome.mode === "routine"
          ? { methodLabel: "Falha automática (teste de rotina)" }
          : {}),
      explanation: outcome.explanation,
    };
  }

  const check = outcome.result.skill.check;
  const isSkillMastery =
    "mode" in outcome.result.skill &&
    outcome.result.skill.mode === "skill-mastery";
  const isRoutine =
    "mode" in outcome.result.skill && outcome.result.skill.mode === "routine";

  return {
    status: check.outcome,
    title: check.outcome === "success" ? "Sucesso" : "Falha",
    ...(taskContext === undefined ? {} : { taskContext }),
    ...(isSkillMastery
      ? {
          methodLabel:
            "Teste de rotina sob pressão (Maestria em Perícia; d20 = 10)",
        }
      : isRoutine
        ? { methodLabel: "Teste de rotina (d20 = 10)" }
        : "secondChance" in outcome.result && outcome.result.secondChance
          ? { methodLabel: `Segunda Chance: ${outcome.result.secondChance.first} e ${outcome.result.secondChance.second}; vale o melhor resultado` }
          : {}),
    d20: check.request.d20,
    modifierTotal: check.modifierTotal,
    total: check.total,
    margin: check.margin,
    degree: check.degree,
    explanation: check.explanation,
  };
}

type SkillRoutineRequest = Parameters<
  typeof resolveCharacterRoutineSkillCheckOutcome
>[0];

interface SkillRoutineEligibilityInput {
  skillId: string;
  canAttemptCheck: boolean;
  untrainedExpertise?: boolean;
  underPressure: boolean;
  taskNormallyAllowsRoutine: boolean;
  masteredSkillIds: readonly string[];
}

export function canUseSkillRoutine({
  skillId,
  canAttemptCheck,
  untrainedExpertise = false,
  underPressure,
  taskNormallyAllowsRoutine,
  masteredSkillIds,
}: SkillRoutineEligibilityInput): boolean {
  return (
    !untrainedExpertise &&
    canAttemptCheck &&
    (!underPressure ||
      (taskNormallyAllowsRoutine && masteredSkillIds.includes(skillId)))
  );
}

export function resolveSkillRoutineCheck({
  request,
  ...eligibility
}: SkillRoutineEligibilityInput & { request: SkillRoutineRequest }):
  | CharacterSkillCheckOutcome
  | CharacterFixedSkillCheckOutcome
  | CharacterSkillMasteryCheckOutcome
  | null {
  if (!canUseSkillRoutine(eligibility)) return null;
  return eligibility.underPressure
    ? resolveCharacterSkillMasteryCheckOutcome({
        skill: request,
        masteredSkillIds: eligibility.masteredSkillIds,
      })
    : resolveCharacterRoutineSkillCheckOutcome(request);
}

function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

export function SkillCheckDialog({
  open,
  onOpenChange,
  skill,
  attributes,
  constructProfile,
  advantages = [],
  masteredSkillIds = [],
  powers = [],
  initialUnderPressure = false,
}: SkillCheckDialogProps) {
  const targetModeId = useId();
  const contextualUseId = useId();
  const [contextId, setContextId] = useState("");
  const [secondChanceSkillId, setSecondChanceSkillId] = useState<string>();
  const trailDifficultyId = useId();
  const [trailDifficulty, setTrailDifficulty] = useState("10");
  const eideticInputId = useId();
  const [eideticChoice, setEideticChoice] = useState<{ skillId: string; use: EideticSkillUse }>();
  const [tools, setTools] = useState<ToolAvailability>("adequate");
  const [selfTreatment, setSelfTreatment] = useState(false);
  const [sceneSearch, setSceneSearch] = useState(defaultSceneSearchOptions);
  const [balance, setBalance] = useState(defaultBalanceOptions);
  const [perception, setPerception] = useState(defaultPerceptionOptions);
  const [traversal, setTraversal] = useState(defaultTraversalOptions);
  const [technology, setTechnology] = useState(defaultTechnologyOptions);
  const [evidenceAnalysis, setEvidenceAnalysis] = useState(
    defaultEvidenceAnalysisOptions,
  );
  const expertiseTaskContextId = useId();
  const expertiseGmApprovalId = useId();
  const opponentLabelId = useId();
  const oppositionModifierId = useId();
  const underPressureId = useId();
  const taskRoutineId = useId();
  const taskRoutineHelpId = useId();
  const [difficulty, setDifficulty] = useState("15");
  const [targetMode, setTargetMode] = useState<
    "difficulty" | "passive-opposition"
  >("difficulty");
  const [opponentLabel, setOpponentLabel] = useState("");
  const [oppositionModifier, setOppositionModifier] = useState("0");
  const [underPressure, setUnderPressure] = useState(initialUnderPressure);
  const [taskNormallyAllowsRoutine, setTaskNormallyAllowsRoutine] =
    useState(false);
  const [expertiseTaskContext, setExpertiseTaskContext] = useState("");
  const [expertiseGmApproved, setExpertiseGmApproved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<
    | CharacterSkillCheckOutcome
    | CharacterFixedSkillCheckOutcome
    | CharacterSkillMasteryCheckOutcome
    | undefined
  >();

  if (!skill) return null;

  const abilityAbsent = getConstructAbilitySemantics(constructProfile)
    ?.absentAbilityIds.some((id) => id === skill.attribute);
  const contexts = listContextualSkillUses(skill.id, advantages);
  const selectedContext = contexts.some(({ id }) => id === contextId)
    ? findFixedContextualSkillUse(skill.id, contextId)
    : undefined;
  const trailDc = parseSkillCheckDifficulty(trailDifficulty);
  const trailDifficultyValid = trailDc !== null && Number.isSafeInteger(trailDc);
  const validContext = selectedContext?.id !== "follow-visual-trail" || trailDifficultyValid;
  const contextTarget = selectedContext && validContext
    ? buildContextualSkillTarget(skill.id, selectedContext.id, {
      tools,
      advantages,
      trailDc: trailDc ?? undefined,
      selfTreatment,
      evidenceAnalysis,
      sceneSearch,
      balance,
      perception,
      traversal,
      technology,
    })
    : undefined;
  function clearResult() {
    setError(null);
    setOutcome(undefined);
  }

  const isExpertise =
    skill.id === "ESPECIALIDADE" || skill.parentId === "ESPECIALIDADE";
  const offersEidetic = isExpertise && !!skill.specialization?.trim()
    && hasPositiveAdvantage(advantages, "memoria_eidetica");
  const eideticUse = offersEidetic && eideticChoice?.skillId === skill.id ? eideticChoice.use : undefined;
  const eidetic = resolveEideticSkillUse(eideticUse, skill, advantages);
  const usesDifficultyOnly = eideticUse !== undefined;
  const canUseUntrained = hasPositiveAdvantage(advantages, "faz_tudo") || eidetic.untrainedExpertise;
  const isUntrainedExpertise =
    !canUseUntrained && isExpertise &&
    skill.onlyTrained === true &&
    (skill.value ?? 0) <= 0 &&
    typeof skill.specialization === "string" &&
    skill.specialization.trim() !== "";
  const result = !abilityAbsent && outcome ? presentSkillCheckOutcome(outcome) : undefined;
  const [projectedBonus, hasPrecisionOverflow] = (() => {
    if (abilityAbsent) return [null, false] as const;
    try {
      const projectedSkill = isUntrainedExpertise || canUseUntrained
        ? { ...skill, onlyTrained: false }
        : skill;
      const modifiers = getCharacterSkillCheckModifiers({
        skill: projectedSkill,
        attributes,
      });
      const total = [...modifiers, ...eidetic.modifiers, ...(contextTarget?.modifiers ?? [])].reduce(
        (acc, m) => checkedAdd(acc, m.value),
        0,
      );
      return [total, false] as const;
    } catch (e) {
      if (e instanceof PrecisionOverflowError) {
        return [null, true] as const;
      }
      // Skill requires training or other validation error -> bonus not available
      return [null, false] as const;
    }
  })();

  const canAttemptCheck =
    !abilityAbsent &&
    (!skill.onlyTrained || (skill.value ?? 0) > 0 || isUntrainedExpertise || canUseUntrained);
  const expertiseDifficulty = parseSkillCheckDifficulty(difficulty);
  const canRollCheck =
    canAttemptCheck &&
    validContext &&
    !hasPrecisionOverflow &&
    (!isUntrainedExpertise ||
      (expertiseTaskContext.trim() !== "" &&
        expertiseGmApproved &&
        expertiseDifficulty !== null &&
        expertiseDifficulty >= 10 &&
        expertiseDifficulty <= 15));
  const canUseRoutine = canUseSkillRoutine({
    skillId: skill.id,
    canAttemptCheck,
    untrainedExpertise: isUntrainedExpertise,
    underPressure,
    taskNormallyAllowsRoutine,
    masteredSkillIds,
  });
  const isMastered = masteredSkillIds.includes(skill.id);
  const hasSecondChance = hasSecondChanceFocus(advantages, { kind: "skill", skillId: skill.id });
  const useSecondChance = hasSecondChance && secondChanceSkillId === skill.id;
  const parsedOppositionModifier =
    parseSkillCheckOppositionModifier(oppositionModifier);
  const passiveTarget =
    parsedOppositionModifier === null
      ? null
      : buildSkillCheckPassiveTarget(opponentLabel, parsedOppositionModifier);

  const buildRequest = () => {
    if (!canAttemptCheck || !validContext) return null;
    if (contextTarget) {
      return {
        skillId: skill.id,
        skills: [skill],
        attributes,
        advantages,
        ...contextTarget,
        targetMode: "difficulty" as const,
      };
    }
    let targetValue: number;
    let targetLabel: string;
    const activeTargetMode = isUntrainedExpertise || usesDifficultyOnly ? "difficulty" : targetMode;
    if (isUntrainedExpertise && expertiseTaskContext.trim() === "") {
      setError("Informe o contexto da tarefa de Especialidade.");
      setOutcome(undefined);
      return null;
    }
    if (isUntrainedExpertise && !expertiseGmApproved) {
      setError("A tentativa sem treinamento exige aprovação do mestre.");
      setOutcome(undefined);
      return null;
    }
    if (activeTargetMode === "difficulty") {
      const difficultyValue = parseSkillCheckDifficulty(difficulty);
      if (
        difficultyValue === null ||
        (isUntrainedExpertise && (difficultyValue < 10 || difficultyValue > 15))
      ) {
        setError(
          isUntrainedExpertise
            ? "Informe uma CD inteira entre 10 e 15 para Expertise sem treinamento."
            : "Informe uma CD inteira maior ou igual a 0.",
        );
        setOutcome(undefined);
        return null;
      }
      targetValue = difficultyValue;
      targetLabel = `CD ${difficultyValue}`;
    } else {
      if (passiveTarget === null) {
        setError(
          "Informe um modificador inteiro válido para a oposição passiva.",
        );
        setOutcome(undefined);
        return null;
      }
      targetValue = passiveTarget.total;
      targetLabel = passiveTarget.label;
    }

    return {
      skillId: skill.id,
      skills: [skill],
      attributes,
      advantages,
      ...(eideticUse === undefined ? {} : { eideticUse }),
      target: {
        label: targetLabel,
        value: targetValue,
        kind: "cd" as const,
      },
      targetMode: activeTargetMode,
      ...(isUntrainedExpertise
        ? {
            expertiseUntrainedAdjudication: {
              taskContext: expertiseTaskContext.trim(),
              gmApproved: expertiseGmApproved,
            },
          }
        : {}),
    };
  };

  const handleRoll = () => {
    if (!canRollCheck) return;

    const request = buildRequest();
    if (request === null) return;

    try {
      const nextOutcome = resolveCharacterSkillCheckOutcome(
        useSecondChance ? { ...request, useSecondChance: true } : request,
        () => rollDice({ count: 1, faces: 20 }).selected,
      );

      setSecondChanceSkillId(undefined);
      setError(null);
      setOutcome(nextOutcome);
    } catch (cause) {
      setOutcome(undefined);
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível resolver o teste de perícia.",
      );
    }
  };

  const handleRoutine = () => {
    const request = buildRequest();
    if (request === null) return;

    try {
      const nextOutcome = resolveSkillRoutineCheck({
        request,
        skillId: skill.id,
        canAttemptCheck,
        underPressure,
        taskNormallyAllowsRoutine,
        masteredSkillIds,
      });
      if (nextOutcome === null) return;
      setError(null);
      setOutcome(nextOutcome);
    } catch (cause) {
      setOutcome(undefined);
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível resolver o teste de rotina.",
      );
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setError(null);
      setOutcome(undefined);
      setUnderPressure(false);
      setTaskNormallyAllowsRoutine(false);
      setTargetMode("difficulty");
      setOpponentLabel("");
      setOppositionModifier("0");
      setExpertiseTaskContext("");
      setExpertiseGmApproved(false);
      setContextId("");
      setSecondChanceSkillId(undefined);
      setTools("adequate");
      setTrailDifficulty("10");
      setEideticChoice(undefined);
      setEvidenceAnalysis(defaultEvidenceAnalysisOptions);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={
          isUntrainedExpertise || offersEidetic || hasSecondChance || contexts.length > 0
            ? "max-h-[90vh] max-w-md overflow-y-auto"
            : "max-w-md"
        }
      >
        <DialogHeader>
          <DialogTitle>Teste de {skill.name}</DialogTitle>
          <DialogDescription>
            {isUntrainedExpertise
              ? "Descreva a tarefa básica e obtenha aprovação explícita do mestre para uma tentativa normal com CD 10–15."
              : "A CD é definida pelo mestre. Em oposição passiva, quando o oponente não rolar, use 10 + o modificador passivo dele. Quando permitidos e sem pressão, testes de rotina usam 10 no d20; se o resultado for insuficiente, você ainda pode fazer uma rolagem normal. O bônus e o resultado vêm do motor de regras da ficha. Sob pressão, Maestria em Perícia só permite rotina quando a tarefa normalmente admite essa opção, conforme o mestre."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          {hasSecondChance && (
            <label className="flex items-start gap-2 text-xs">
              <Checkbox className="mt-0.5" checked={useSecondChance}
                onCheckedChange={(state) => { setSecondChanceSkillId((state === true) ? skill.id : undefined); clearResult(); }} />
              Usar Segunda Chance se esta rolagem falhar e houver consequência (confirme com o mestre)
            </label>
          )}
          {hasPrecisionOverflow && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-md border border-destructive/60 bg-destructive/10 p-3 text-sm text-destructive"
            >
              Valor indisponível: soma de modificadores excede precisão segura.
            </div>
          )}
          <div className="rounded-md border border-border/60 bg-muted/20 p-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Bônus projetado</span>
              <strong className="font-mono">
                {projectedBonus === null ? "—" : formatSigned(projectedBonus)}
              </strong>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Atributo e modificadores são calculados pelo motor no momento da
              rolagem.
            </p>
          </div>

          {offersEidetic && (
            <div className="grid gap-2">
              <Label htmlFor={eideticInputId}>Memória Eidética</Label>
              <NativeSelect id={eideticInputId}
                className="border-input bg-background min-h-11 w-full rounded-md border px-2 text-sm"
                value={eideticUse ?? ""}
                onChange={(event) => {
                  const use = event.target.value;
                  setEideticChoice(use === "recall" || use === "answer-from-knowledge" ? { skillId: skill.id, use } : undefined);
                  clearResult();
                }}>
                <option value="">Não se aplica</option>
                <option value="recall">Recordar algo vivido (+5)</option>
                <option value="answer-from-knowledge">Responder sobre a especialização</option>
              </NativeSelect>
              {eideticUse && <p className="text-xs text-muted-foreground">
                Use apenas quando o mestre confirmar que a memória ou o conhecimento se aplica.
              </p>}
            </div>
          )}

          {isUntrainedExpertise && (
            <div className="grid gap-3 rounded-md border border-border/60 bg-muted/20 p-3 text-sm">
              <p>
                Algumas tarefas básicas de Especialidade podem ser feitas sem
                treinamento, conforme decisão do mestre.
              </p>
              <div className="grid gap-2">
                <Label htmlFor={expertiseTaskContextId}>
                  Contexto da tarefa
                </Label>
                <Input
                  id={expertiseTaskContextId}
                  name="skill-check-expertise-task-context"
                  type="text"
                  value={expertiseTaskContext}
                  aria-describedby="skill-check-expertise-help"
                  onChange={(event) => {
                    setExpertiseTaskContext(event.target.value);
                    setError(null);
                    setOutcome(undefined);
                  }}
                />
              </div>
              <label
                htmlFor={expertiseGmApprovalId}
                className="flex cursor-pointer items-center gap-2"
              >
                <Checkbox
                  id={expertiseGmApprovalId}
                  name="skill-check-expertise-gm-approved"
                  checked={expertiseGmApproved}
                  onCheckedChange={(state) => {
                    setExpertiseGmApproved((state === true));
                    setError(null);
                    setOutcome(undefined);
                  }}
                />
                O mestre autoriza tentar esta tarefa sem treinamento
              </label>
              <p
                id="skill-check-expertise-help"
                className="text-xs text-muted-foreground"
              >
                Exige uma CD 10–15 para uma tentativa normal. Rotina e Maestria
                em Perícia não se aplicam.
              </p>
            </div>
          )}

          {!eideticUse && canUseUntrained && skill.onlyTrained && (skill.value ?? 0) <= 0 && (
            <p className="text-sm text-muted-foreground">
              Faz-Tudo permite este teste sem graduação. Ainda é preciso ter as ferramentas exigidas pela tarefa.
            </p>
          )}

          {!canAttemptCheck && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-md border border-border/60 bg-muted/20 p-3 text-sm"
            >
              <p>
                {abilityAbsent
                  ? "Não é possível testar esta perícia: o atributo necessário está ausente."
                  : "Esta perícia exige pelo menos uma graduação."}
              </p>
            </div>
          )}

          {contexts.length > 0 && (
            <div className="grid gap-2 rounded-md border border-border/60 p-3">
              <Label htmlFor={contextualUseId}>Uso contextual</Label>
              <NativeSelect
                id={contextualUseId}
                className="border-input bg-transparent h-9 w-full rounded-md border px-3 text-sm"
                value={selectedContext?.id ?? ""}
                onChange={(event) => {
                  setContextId(event.target.value);
                  setTools("adequate");
                  setTrailDifficulty("10");
                  setSelfTreatment(false);
                  setEvidenceAnalysis(defaultEvidenceAnalysisOptions);
                  setSceneSearch(defaultSceneSearchOptions);
                  setBalance(defaultBalanceOptions);
                  setPerception(defaultPerceptionOptions);
                  setTraversal(defaultTraversalOptions);
                  setTechnology(defaultTechnologyOptions);
                  clearResult();
                }}
              >
                <option value="">Teste genérico</option>
                {contexts.map((context) => (
                  <option key={context.id} value={context.id}>
                    {context.label}
                  </option>
                ))}
              </NativeSelect>
              {selectedContext && (
                <p className="text-xs text-muted-foreground">
                  CD {contextTarget ? contextTarget.target.value : "—"} · Handbook, p.{" "}
                  {selectedContext.page}. {selectedContext.guidance}
                </p>
              )}
              {selectedContext?.id === "follow-visual-trail" && (
                <div className="grid gap-1">
                  <Label htmlFor={trailDifficultyId}>CD dos rastros (definida pelo mestre)</Label>
                  <Input id={trailDifficultyId} type="number" min={0} step={1} inputMode="numeric"
                    value={trailDifficulty} aria-invalid={!trailDifficultyValid}
                    onChange={(event) => { setTrailDifficulty(event.target.value); clearResult(); }} />
                </div>
              )}
              {selectedContext?.id === "analyze-evidence" && (
                <EvidenceAnalysisFields
                  value={evidenceAnalysis}
                  onChange={(value) => {
                    setEvidenceAnalysis(value);
                    clearResult();
                  }}
                />
              )}
              {(selectedContext?.id === "climb-surface" || selectedContext?.id === "swim-water" || selectedContext?.id === "ordinary-jump") && (
                <AthleticTraversalFields
                  key={selectedContext.id}
                  mode={selectedContext.id === "climb-surface" ? "climb" : selectedContext.id === "swim-water" ? "swim" : "jump"}
                  value={traversal} onChange={(value) => { setTraversal(value); clearResult(); }} />
              )}
              {(selectedContext?.id === "hear-stimulus" || selectedContext?.id === "see-stimulus") && (
                <PerceptionFields key={selectedContext.id}
                  context={selectedContext.id === "hear-stimulus" ? "hearing" : "sight"}
                  value={perception} onChange={(value) => { setPerception(value); clearResult(); }} />
              )}
              {(selectedContext?.id === "operate-device" || selectedContext?.id === "build-item" || selectedContext?.id === "repair-item") && (
                <TechnologyFields
                  key={selectedContext.id}
                  mode={selectedContext.id}
                  value={technology}
                  onChange={(value) => { setTechnology(value); clearResult(); }}
                />
              )}
              {selectedContext?.id === "balance-surface" && (
                <BalanceFields value={balance} onChange={(value) => { setBalance(value); clearResult(); }} />
              )}
              {selectedContext?.id === "search-scene" && (
                <SceneSearchFields value={sceneSearch} onChange={(value) => { setSceneSearch(value); clearResult(); }} />
              )}
              {selectedContext && ["climb-surface", "operate-device", "build-item", "repair-item", "diagnose", "long-term-care"].includes(selectedContext.id) && (
                <ToolAvailabilityField
                  value={tools}
                  medical={selectedContext.id === "diagnose" || selectedContext.id === "long-term-care"}
                  onChange={(value) => { setTools(value); clearResult(); }}
                />
              )}
              {(selectedContext?.id === "diagnose" || selectedContext?.id === "long-term-care") && (
                <div className="grid gap-2 text-xs">
                  <label className="flex gap-2">
                    <Checkbox checked={selfTreatment} onCheckedChange={(state) => {
                      setSelfTreatment((state === true)); clearResult();
                    }} />
                    Tratar a si mesmo (-5)
                  </label>
                </div>
              )}
            </div>
          )}

          <div
            className="grid gap-2"
            hidden={isUntrainedExpertise || usesDifficultyOnly || selectedContext !== undefined}
          >
            <Label htmlFor={targetModeId}>Tipo de alvo</Label>
            <NativeSelect
              id={targetModeId}
              name="skill-check-target-mode"
              value={targetMode}
              onChange={(event) => {
                setTargetMode(
                  event.target.value === "passive-opposition"
                    ? "passive-opposition"
                    : "difficulty",
                );
                setError(null);
                setOutcome(undefined);
              }}
              className="border-input bg-transparent text-foreground focus-visible:ring-ring h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
            >
              <option value="difficulty">Classe de Dificuldade</option>
              <option value="passive-opposition">Oposição passiva</option>
            </NativeSelect>
          </div>

          <div
            className={
              selectedContext === undefined &&
              (isUntrainedExpertise || usesDifficultyOnly || targetMode === "difficulty")
                ? "grid gap-2"
                : "hidden"
            }
            hidden={
              selectedContext !== undefined ||
              (!isUntrainedExpertise && !usesDifficultyOnly && targetMode !== "difficulty")
            }
          >
            <Label htmlFor="skill-check-difficulty">
              Classe de Dificuldade
            </Label>
            <Input
              id="skill-check-difficulty"
              name="skill-check-difficulty"
              type="number"
              min={isUntrainedExpertise ? 10 : 0}
              max={isUntrainedExpertise ? 15 : undefined}
              step={1}
              inputMode="numeric"
              value={difficulty}
              onChange={(event) => {
                setDifficulty(event.target.value);
                setError(null);
                setOutcome(undefined);
              }}
              aria-describedby="skill-check-difficulty-help"
            />
            <p
              id="skill-check-difficulty-help"
              className="text-xs text-muted-foreground"
            >
              {isUntrainedExpertise
                ? "Use uma CD 10–15, conforme a decisão do mestre."
                : "Use a CD da tarefa, conforme a decisão do mestre."}
            </p>
          </div>

          <div
            className={
              selectedContext === undefined &&
              targetMode === "passive-opposition"
                ? "grid gap-2"
                : "hidden"
            }
            hidden={
              selectedContext !== undefined ||
              isUntrainedExpertise ||
              usesDifficultyOnly ||
              targetMode !== "passive-opposition"
            }
          >
            <Label htmlFor={opponentLabelId}>Oponente passivo (opcional)</Label>
            <Input
              id={opponentLabelId}
              name="skill-check-opponent-label"
              type="text"
              value={opponentLabel}
              onChange={(event) => {
                setOpponentLabel(event.target.value);
                setError(null);
                setOutcome(undefined);
              }}
            />
            <Label htmlFor={oppositionModifierId}>
              Modificador passivo do oponente
            </Label>
            <Input
              id={oppositionModifierId}
              name="skill-check-opposition-modifier"
              type="text"
              inputMode="numeric"
              value={oppositionModifier}
              onChange={(event) => {
                setOppositionModifier(event.target.value);
                setError(null);
                setOutcome(undefined);
              }}
            />
            <p
              role="status"
              aria-live="polite"
              className="text-xs text-muted-foreground"
            >
              {passiveTarget
                ? `Alvo passivo: ${passiveTarget.label} ${passiveTarget.total} (10 + modificador).`
                : "Informe um modificador inteiro válido."}
            </p>
            <p className="text-xs text-muted-foreground">
              Use oposição passiva somente quando o oponente não fizer uma
              rolagem.
            </p>
          </div>

          <div
            className="rounded-md border border-border/60 bg-muted/20 p-3"
            hidden={isUntrainedExpertise}
          >
            <label
              htmlFor={underPressureId}
              className="flex cursor-pointer items-center gap-2 text-sm"
            >
              <Checkbox
                id={underPressureId}
                checked={underPressure}
                onCheckedChange={(state) => {
                  setUnderPressure((state === true));
                  if (!(state === true))
                    setTaskNormallyAllowsRoutine(false);
                  setError(null);
                  setOutcome(undefined);
                }}
              />
              Teste sob pressão
            </label>
            {underPressure && (
              <div className="mt-3 border-t border-border/60 pt-3">
                <label
                  htmlFor={taskRoutineId}
                  className="flex cursor-pointer items-center gap-2 text-sm"
                >
                  <Checkbox
                    id={taskRoutineId}
                    checked={taskNormallyAllowsRoutine}
                    aria-describedby={taskRoutineHelpId}
                    onCheckedChange={(state) => {
                      setTaskNormallyAllowsRoutine((state === true));
                      setError(null);
                      setOutcome(undefined);
                    }}
                  />
                  A tarefa normalmente permite teste de rotina
                </label>
                <p
                  id={taskRoutineHelpId}
                  className="mt-2 text-xs text-muted-foreground"
                >
                  Marque somente se o mestre permitir rotina para esta tarefa.
                </p>
              </div>
            )}
            {underPressure && canAttemptCheck && !isMastered && (
              <p role="status" className="mt-2 text-xs text-muted-foreground">
                Rotina sob pressão exige Maestria em Perícia para esta perícia e
                que a tarefa normalmente admita rotina.
              </p>
            )}
            {underPressure &&
              canAttemptCheck &&
              isMastered &&
              !taskNormallyAllowsRoutine && (
                <p role="status" className="mt-2 text-xs text-muted-foreground">
                  Maestria em Perícia não torna rotineira uma tarefa que não
                  admite teste de rotina; confirme com o mestre.
                </p>
              )}
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          {open && <QuicknessTaskFields
            key={JSON.stringify([skill.id, selectedContext?.id, underPressure, taskNormallyAllowsRoutine, targetMode])}
            options={listSheetQuicknessOptions(powers)}
            routineEligible={canUseRoutine && validContext && selectedContext?.id !== "operate-device"}
            movement={isQuicknessMovementContext(selectedContext?.id)} />}

          {result && (
            <div
              role="status"
              aria-live="polite"
              data-skill-check-result={result.status}
              className="rounded-md border border-border/60 bg-background/60 p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <strong>{result.title}</strong>
                {result.total !== undefined && (
                  <span className="font-mono text-lg font-bold">
                    {result.total}
                  </span>
                )}
              </div>
              {result.methodLabel && (
                <p className="mt-2 text-xs font-medium text-muted-foreground">
                  {result.methodLabel}
                </p>
              )}
              {result.taskContext && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Contexto aprovado pelo mestre: {result.taskContext}
                </p>
              )}
              {result.d20 !== undefined ? (
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-muted-foreground">
                  <div>
                    <dt>d20</dt>
                    <dd className="font-mono text-foreground">{result.d20}</dd>
                  </div>
                  <div>
                    <dt>Modificadores</dt>
                    <dd className="font-mono text-foreground">
                      {formatSigned(result.modifierTotal ?? 0)}
                    </dd>
                  </div>
                  <div>
                    <dt>Margem</dt>
                    <dd className="font-mono text-foreground">
                      {formatSigned(result.margin ?? 0)}
                    </dd>
                  </div>
                  <div>
                    <dt>Graus</dt>
                    <dd className="font-mono text-foreground">
                      {formatSigned(result.degree ?? 0)}
                    </dd>
                  </div>
                </dl>
              ) : null}
              <p className="mt-3 text-xs text-muted-foreground">
                {result.explanation}
              </p>
              {selectedContext &&
                result.status !== "automatic-failure" &&
                result.degree !== undefined && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {describeContextualSkillResult(
                      selectedContext.id,
                      result.status,
                      result.degree,
                    )}{" "}
                    O mestre pode registrar a decisão nas adjudicações de
                    perícia do encontro.
                  </p>
                )}
            </div>
          )}
        </div>

        <DialogFooter>
          {canUseRoutine && (
            <Button type="button" variant="outline" onClick={handleRoutine} disabled={!validContext}>
              {underPressure
                ? "Usar Maestria em Perícia"
                : "Testar como rotina"}
            </Button>
          )}
          {canAttemptCheck && (
            <Button type="button" onClick={handleRoll} disabled={!canRollCheck}>
              Rolar perícia
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

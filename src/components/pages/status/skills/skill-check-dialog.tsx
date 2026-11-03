"use client";

import { useId, useState } from "react";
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

export interface SkillCheckDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  skill: Skill | null;
  attributes: readonly Attribute[];
  masteredSkillIds?: readonly string[];
  initialUnderPressure?: boolean;
}

export interface SkillCheckResultViewModel {
  status: "success" | "failure" | "automatic-failure";
  title: string;
  methodLabel?: string;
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
  if (outcome.kind === "automatic-failure") {
    return {
      status: "automatic-failure",
      title: "Falha automática",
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
    ...(isSkillMastery
      ? {
          methodLabel:
            "Teste de rotina sob pressão (Maestria em Perícia; d20 = 10)",
        }
      : isRoutine
        ? { methodLabel: "Teste de rotina (d20 = 10)" }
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
  underPressure: boolean;
  taskNormallyAllowsRoutine: boolean;
  masteredSkillIds: readonly string[];
}

export function canUseSkillRoutine({
  skillId,
  canAttemptCheck,
  underPressure,
  taskNormallyAllowsRoutine,
  masteredSkillIds,
}: SkillRoutineEligibilityInput): boolean {
  return (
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
  masteredSkillIds = [],
  initialUnderPressure = false,
}: SkillCheckDialogProps) {
  const targetModeId = useId();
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
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<
    | CharacterSkillCheckOutcome
    | CharacterFixedSkillCheckOutcome
    | CharacterSkillMasteryCheckOutcome
    | undefined
  >();

  if (!skill) return null;

  const result = outcome ? presentSkillCheckOutcome(outcome) : undefined;
  const projectedBonus = (() => {
    try {
      return getCharacterSkillCheckModifiers({ skill, attributes }).reduce(
        (total, modifier) => total + modifier.value,
        0,
      );
    } catch {
      return null;
    }
  })();

  const canAttemptCheck = !skill.onlyTrained || (skill.value ?? 0) > 0;
  const canUseRoutine = canUseSkillRoutine({
    skillId: skill.id,
    canAttemptCheck,
    underPressure,
    taskNormallyAllowsRoutine,
    masteredSkillIds,
  });
  const isMastered = masteredSkillIds.includes(skill.id);
  const isExpertise =
    skill.id === "ESPECIALIDADE" || skill.parentId === "ESPECIALIDADE";
  const parsedOppositionModifier =
    parseSkillCheckOppositionModifier(oppositionModifier);
  const passiveTarget =
    parsedOppositionModifier === null
      ? null
      : buildSkillCheckPassiveTarget(opponentLabel, parsedOppositionModifier);

  const buildRequest = () => {
    let targetValue: number;
    let targetLabel: string;
    if (targetMode === "difficulty") {
      const difficultyValue = parseSkillCheckDifficulty(difficulty);
      if (difficultyValue === null) {
        setError("Informe uma CD inteira maior ou igual a 0.");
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
      target: {
        label: targetLabel,
        value: targetValue,
        kind: "cd" as const,
      },
    };
  };

  const handleRoll = () => {
    if (!canAttemptCheck) return;

    const request = buildRequest();
    if (request === null) return;

    try {
      const nextOutcome = resolveCharacterSkillCheckOutcome(
        request,
        () => rollDice({ count: 1, faces: 20 }).selected,
      );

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
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Teste de {skill.name}</DialogTitle>
          <DialogDescription>
            A CD é definida pelo mestre. Em oposição passiva, quando o oponente
            não rolar, use 10 + o modificador passivo dele. Quando permitidos e
            sem pressão, testes de rotina usam 10 no d20; se o resultado for
            insuficiente, você ainda pode fazer uma rolagem normal. O bônus e o
            resultado vêm do motor de regras da ficha. Sob pressão, Maestria em
            Perícia só permite rotina quando a tarefa normalmente admite essa
            opção, conforme o mestre.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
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

          {!canAttemptCheck && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-md border border-border/60 bg-muted/20 p-3 text-sm"
            >
              <p>Esta perícia exige pelo menos uma graduação.</p>
              {isExpertise && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Algumas tarefas básicas de Especialidade podem ser feitas sem
                  treinamento (CD 10–15), conforme decisão do mestre. Este
                  diálogo não tem contexto de tarefa para aplicar essa exceção.
                </p>
              )}
            </div>
          )}

          <div className="grid gap-2">
            <Label htmlFor={targetModeId}>Tipo de alvo</Label>
            <select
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
            </select>
          </div>

          <div
            className={targetMode === "difficulty" ? "grid gap-2" : "hidden"}
            hidden={targetMode !== "difficulty"}
          >
            <Label htmlFor="skill-check-difficulty">
              Classe de Dificuldade
            </Label>
            <Input
              id="skill-check-difficulty"
              name="skill-check-difficulty"
              type="number"
              min={0}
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
              Use a CD da tarefa, conforme a decisão do mestre.
            </p>
          </div>

          <div
            className={
              targetMode === "passive-opposition" ? "grid gap-2" : "hidden"
            }
            hidden={targetMode !== "passive-opposition"}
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

          <div className="rounded-md border border-border/60 bg-muted/20 p-3">
            <label
              htmlFor={underPressureId}
              className="flex cursor-pointer items-center gap-2 text-sm"
            >
              <input
                id={underPressureId}
                type="checkbox"
                checked={underPressure}
                onChange={(event) => {
                  setUnderPressure(event.target.checked);
                  if (!event.target.checked)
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
                  <input
                    id={taskRoutineId}
                    type="checkbox"
                    checked={taskNormallyAllowsRoutine}
                    aria-describedby={taskRoutineHelpId}
                    onChange={(event) => {
                      setTaskNormallyAllowsRoutine(event.target.checked);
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
            </div>
          )}
        </div>

        <DialogFooter>
          {canUseRoutine && (
            <Button type="button" variant="outline" onClick={handleRoutine}>
              {underPressure
                ? "Usar Maestria em Perícia"
                : "Testar como rotina"}
            </Button>
          )}
          {canAttemptCheck && (
            <Button type="button" onClick={handleRoll}>
              Rolar perícia
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

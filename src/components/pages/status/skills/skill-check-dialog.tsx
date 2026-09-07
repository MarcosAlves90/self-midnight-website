"use client";

import { useState } from "react";
import type { Attribute, Skill } from "@/lib/types/character";
import {
  getCharacterSkillCheckModifiers,
  resolveCharacterSkillCheckOutcome,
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
}

export interface SkillCheckResultViewModel {
  status: "success" | "failure" | "automatic-failure";
  title: string;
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

export function presentSkillCheckOutcome(
  outcome: CharacterSkillCheckOutcome,
): SkillCheckResultViewModel {
  if (outcome.kind === "automatic-failure") {
    return {
      status: "automatic-failure",
      title: "Falha automática",
      explanation: outcome.explanation,
    };
  }

  const check = outcome.result.skill.check;

  return {
    status: check.outcome,
    title: check.outcome === "success" ? "Sucesso" : "Falha",
    d20: check.request.d20,
    modifierTotal: check.modifierTotal,
    total: check.total,
    margin: check.margin,
    degree: check.degree,
    explanation: check.explanation,
  };
}

function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

export function SkillCheckDialog({
  open,
  onOpenChange,
  skill,
  attributes,
}: SkillCheckDialogProps) {
  const [difficulty, setDifficulty] = useState("15");
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<
    CharacterSkillCheckOutcome | undefined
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

  const handleRoll = () => {
    const targetValue = parseSkillCheckDifficulty(difficulty);
    if (targetValue === null) {
      setError("Informe uma CD inteira maior ou igual a 0.");
      setOutcome(undefined);
      return;
    }

    try {
      const nextOutcome = resolveCharacterSkillCheckOutcome(
        {
          skillId: skill.id,
          skills: [skill],
          attributes,
          target: {
            label: `CD ${targetValue}`,
            value: targetValue,
            kind: "cd",
          },
        },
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

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setError(null);
      setOutcome(undefined);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Teste de {skill.name}</DialogTitle>
          <DialogDescription>
            A CD é definida pelo mestre. O bônus e o resultado vêm do motor de
            regras da ficha.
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

          <div className="grid gap-2">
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
          <Button type="button" onClick={handleRoll}>
            Rolar perícia
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

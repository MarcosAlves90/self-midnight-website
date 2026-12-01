"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useState } from "react";
import type {
  EncounterDocument,
  EncounterNaturalDamageRecoveryOptions,
  EncounterNaturalDamageRecoverySummary,
  ExecuteEncounterNaturalDamageRecoveryInput,
} from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export interface EncounterNaturalDamageRecoveryActionProps {
  encounter: EncounterDocument;
  isExecuting?: boolean;
  onLoadOptions: () => Promise<EncounterNaturalDamageRecoveryOptions>;
  onExecute: (
    input: ExecuteEncounterNaturalDamageRecoveryInput,
  ) => Promise<EncounterNaturalDamageRecoverySummary>;
}

type LoadState = "idle" | "loading" | "ready" | "error";

let fallbackIdempotencySequence = 0;

function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível carregar a recuperação natural de Dano.";
}

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `natural-damage-recovery:${crypto.randomUUID()}`;
  }
  fallbackIdempotencySequence += 1;
  return `natural-damage-recovery:${Date.now()}:${fallbackIdempotencySequence}`;
}

function stepLabel(
  target: EncounterNaturalDamageRecoveryOptions["targets"][number],
): string {
  switch (target.step.kind) {
    case "condition":
      return `recupera ${target.step.label}`;
    case "penalty":
      return `remove ${target.step.label}`;
    case "ineligible":
      return target.step.reason === "object"
        ? "objeto: exige reparo"
        : target.step.reason === "construct"
          ? "Construct: exige reparo"
          : target.step.reason === "moribundo"
            ? "Moribundo: fora desta recuperação"
            : "Morto: fora desta recuperação";
    case "none":
      return "nenhuma etapa disponível";
  }
}

function outcomeLabel(summary: EncounterNaturalDamageRecoverySummary): string {
  if (summary.step.kind === "condition") {
    return `${summary.label}: ${summary.step.label} recuperado naturalmente.`;
  }
  if (summary.step.kind === "penalty") {
    return `${summary.label}: ${summary.step.label} removida naturalmente.`;
  }
  return `${summary.label}: nenhuma etapa de recuperação estava disponível.`;
}

export function EncounterNaturalDamageRecoveryAction({
  encounter,
  isExecuting = false,
  onLoadOptions,
  onExecute,
}: EncounterNaturalDamageRecoveryActionProps) {
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [options, setOptions] =
    useState<EncounterNaturalDamageRecoveryOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedTargetId, setSelectedTargetId] = useState("");
  const [lastSummary, setLastSummary] =
    useState<EncounterNaturalDamageRecoverySummary | null>(null);

  const load = async () => {
    setLoadState("loading");
    setLoadError(null);
    setActionError(null);
    try {
      const next = await onLoadOptions();
      setOptions(next);
      setSelectedTargetId((current) => {
        if (
          current &&
          next.targets.some((target) => target.participantId === current)
        ) {
          return current;
        }
        return next.targets[0]?.participantId ?? "";
      });
      setLoadState("ready");
    } catch (cause) {
      setOptions(null);
      setLoadError(errorMessage(cause));
      setLoadState("error");
    }
  };

  useEffect(() => {
    void load();
    // The repository boundary is invalidated by encounter identity/version.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encounter.id, encounter.version]);

  const selectedTarget = options?.targets.find(
    (target) => target.participantId === selectedTargetId,
  );
  const canExecute =
    selectedTarget?.step.kind === "condition" ||
    selectedTarget?.step.kind === "penalty";

  const submit = async () => {
    if (!selectedTarget || !canExecute || isExecuting) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        targetId: selectedTarget.participantId,
        idempotencyKey: createIdempotencyKey(),
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(errorMessage(cause));
    }
  };

  return (
    <Card aria-labelledby="encounter-natural-damage-recovery-title">
      <CardHeader className="space-y-1">
        <CardTitle
          id="encounter-natural-damage-recovery-title"
          className="text-base"
        >
          Recuperação natural de Dano
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          O administrador aplica um minuto de descanso a um personagem por vez.
          A ordem canônica é Incapacitado, Abatido, Tonto e, por fim, uma
          penalidade de −1 em Resistência por minuto.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {loadState === "loading" && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Consultando personagens recuperáveis…
          </p>
        )}

        {loadState === "error" && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {loadError}
            </p>
            <Button type="button" variant="outline" onClick={() => void load()}>
              Tentar novamente
            </Button>
          </div>
        )}

        {loadState === "ready" && options && options.targets.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhum personagem com ficha vinculada está disponível neste
            encontro.
          </p>
        )}

        {loadState === "ready" && options && options.targets.length > 0 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="encounter-natural-damage-recovery-target">
                Personagem
              </Label>
              <NativeSelect
                id="encounter-natural-damage-recovery-target"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={selectedTargetId}
                disabled={isExecuting}
                onChange={(event) => {
                  setSelectedTargetId(event.target.value);
                  setLastSummary(null);
                  setActionError(null);
                }}
              >
                {options.targets.map((target) => (
                  <option
                    key={target.participantId}
                    value={target.participantId}
                  >
                    {target.label} — {stepLabel(target)}
                  </option>
                ))}
              </NativeSelect>
            </div>

            {selectedTarget && (
              <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-3 text-sm">
                <p>
                  Dano registrado: {selectedTarget.damage} · penalidade de
                  Resistência: {selectedTarget.damageResistancePenalty}
                </p>
                <p className="text-muted-foreground">
                  Condições atuais:{" "}
                  {selectedTarget.conditions.join(", ") || "nenhuma"}
                </p>
                <p className="mt-1 text-muted-foreground">
                  Próxima etapa: {stepLabel(selectedTarget)}.
                </p>
              </div>
            )}

            <Button
              type="button"
              disabled={!canExecute || isExecuting}
              onClick={() => void submit()}
            >
              {isExecuting ? "Aplicando…" : "Aplicar 1 minuto de descanso"}
            </Button>
          </div>
        )}

        {actionError && (
          <p role="alert" className="text-sm text-destructive">
            {actionError}
          </p>
        )}

        {lastSummary && (
          <div
            role="status"
            className="space-y-1 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">{outcomeLabel(lastSummary)}</p>
            <p className="text-muted-foreground">
              Resistência: {lastSummary.damageResistancePenalty} · condições:{" "}
              {lastSummary.conditions.join(", ") || "nenhuma"}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

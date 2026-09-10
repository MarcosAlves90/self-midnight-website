"use client";

import { useEffect, useState } from "react";
import type {
  EncounterDocument,
  EncounterWeakenAttackOptions,
  ExecuteEncounterWeakenAttackInput,
} from "@/services/repository/encounter-repo";
import type {
  EncounterWeakenAttackSummary,
  EncounterWeakenAttackRange,
} from "@/modules/encounter-session-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export interface EncounterWeakenActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  isExecuting?: boolean;
  onLoadOptions: () => Promise<EncounterWeakenAttackOptions>;
  onExecute: (
    input: ExecuteEncounterWeakenAttackInput,
  ) => Promise<EncounterWeakenAttackSummary>;
}

type LoadState = "idle" | "loading" | "ready" | "error";

function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível carregar os ataques de Enfraquecer.";
}

function attackRangeLabel(range: EncounterWeakenAttackRange): string {
  return range === "close" ? "Corpo a corpo" : "À distância";
}

function resistanceLabel(resistance: string): string {
  const labels: Record<string, string> = {
    fortitude: "Fortitude",
    will: "Vontade",
    toughness: "Resistência",
  };
  return labels[resistance] ?? resistance;
}

function outcomeLabel(summary: EncounterWeakenAttackSummary): string {
  if (summary.outcome === "miss")
    return "O ataque de Enfraquecer errou o alvo.";
  if (summary.automaticFailure) {
    return "A resistência usa uma habilidade ausente; nenhuma perda foi aplicada.";
  }
  if (!summary.resistance) return "O ataque acertou sem exigir resistência.";
  return summary.resistance.outcome === "resisted"
    ? "O alvo resistiu ao Enfraquecer."
    : "O alvo sofreu a perda causada pelo Enfraquecer.";
}

export function EncounterWeakenAction({
  encounter,
  currentUserId,
  isExecuting = false,
  onLoadOptions,
  onExecute,
}: EncounterWeakenActionProps) {
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [options, setOptions] = useState<EncounterWeakenAttackOptions | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedAttackKey, setSelectedAttackKey] = useState("");
  const [selectedTargetId, setSelectedTargetId] = useState("");
  const [lastSummary, setLastSummary] =
    useState<EncounterWeakenAttackSummary | null>(null);

  const isActiveUser =
    encounter.state.activeParticipantId === currentUserId &&
    encounter.status === "active";
  const standardActions =
    encounter.state.actionsByParticipant[currentUserId]?.standard ?? 0;
  const canAttack =
    encounter.session !== undefined && isActiveUser && standardActions > 0;

  const load = async () => {
    setLoadState("loading");
    setLoadError(null);
    setActionError(null);
    try {
      const next = await onLoadOptions();
      setOptions(next);
      setSelectedAttackKey((current) => {
        if (
          current &&
          next.attacks.some(
            (attack) => `${attack.powerId}:${attack.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.attacks[0]
          ? `${next.attacks[0].powerId}:${next.attacks[0].effectId}`
          : "";
      });
      setSelectedTargetId((current) =>
        current &&
        next.targets.some((target) => target.participantId === current)
          ? current
          : (next.targets[0]?.participantId ?? ""),
      );
      setLoadState("ready");
    } catch (cause) {
      setLoadState("error");
      setLoadError(errorMessage(cause));
    }
  };

  useEffect(() => {
    if (!canAttack) {
      setLoadState("idle");
      setOptions(null);
      setSelectedAttackKey("");
      setSelectedTargetId("");
      return;
    }
    void load();
    // `onLoadOptions` is a repository boundary supplied by the page. Encounter
    // identity/version is the observable invalidation contract for this view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAttack, encounter.id, encounter.version, currentUserId]);

  const selectedAttack = options?.attacks.find(
    (attack) => `${attack.powerId}:${attack.effectId}` === selectedAttackKey,
  );
  const canSubmit =
    canAttack &&
    loadState === "ready" &&
    selectedAttack !== undefined &&
    selectedTargetId !== "" &&
    !isExecuting;

  const execute = async () => {
    if (!canSubmit || !selectedAttack) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedAttack.powerId,
        effectId: selectedAttack.effectId,
        targetId: selectedTargetId,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o ataque de Enfraquecer.",
      );
    }
  };

  return (
    <Card aria-labelledby="encounter-weaken-title">
      <CardHeader className="space-y-1">
        <CardTitle id="encounter-weaken-title" className="text-base">
          Enfraquecer
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          O ataque, a defesa, a resistência e a perda temporária são resolvidos
          a partir das fichas vinculadas e do estado persistido do encontro.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {!encounter.session && (
          <p className="text-sm text-muted-foreground">
            O estado de sessão ainda não está disponível para Enfraquecer.
          </p>
        )}

        {encounter.session && !isActiveUser && (
          <p className="text-sm text-muted-foreground">
            Aguarde seu turno para usar Enfraquecer.
          </p>
        )}

        {encounter.session && isActiveUser && standardActions <= 0 && (
          <p className="text-sm text-muted-foreground">
            Ação padrão já utilizada neste turno.
          </p>
        )}

        {canAttack && loadState === "loading" && (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando ataques de Enfraquecer
          </p>
        )}

        {canAttack && loadState === "error" && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {loadError}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={load}>
              Tentar novamente
            </Button>
          </div>
        )}

        {canAttack &&
          loadState === "ready" &&
          options?.attacks.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum ataque de Enfraquecer compatível
            </p>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.attacks.length > 0 &&
          options.targets.length > 0 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-weaken-attack">Ataque</Label>
                  <select
                    id="encounter-weaken-attack"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedAttackKey}
                    disabled={isExecuting}
                    onChange={(event) =>
                      setSelectedAttackKey(event.target.value)
                    }
                  >
                    {options.attacks.map((attack) => (
                      <option
                        key={`${attack.powerId}:${attack.effectId}`}
                        value={`${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · Enfraquecer {attack.targetTrait}{" "}
                        {attack.rank} · {attackRangeLabel(attack.range)} ·{" "}
                        {resistanceLabel(attack.resistance)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-weaken-target">Alvo</Label>
                  <select
                    id="encounter-weaken-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedTargetId}
                    disabled={isExecuting}
                    onChange={(event) =>
                      setSelectedTargetId(event.target.value)
                    }
                  >
                    {options.targets.map((target) => (
                      <option
                        key={target.participantId}
                        value={target.participantId}
                      >
                        {target.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <Button type="button" onClick={execute} disabled={!canSubmit}>
                {isExecuting ? "Resolvendo Enfraquecer…" : "Usar Enfraquecer"}
              </Button>
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.attacks.length > 0 &&
          options.targets.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum alvo válido para Enfraquecer.
            </p>
          )}

        {actionError && (
          <p role="alert" className="text-sm text-destructive">
            {actionError}
          </p>
        )}

        {lastSummary && (
          <div className="space-y-1 rounded-md border border-primary/20 bg-primary/5 p-3 text-sm">
            <p>{outcomeLabel(lastSummary)}</p>
            <p>
              Perda aplicada: {lastSummary.lostPoints} ponto(s) em{" "}
              {lastSummary.target.traitId}.
            </p>
            {lastSummary.resistance && (
              <p>
                Resistência: {lastSummary.resistance.total} contra CD{" "}
                {lastSummary.resistance.difficultyClass}.
              </p>
            )}
            {lastSummary.automaticFailure && (
              <p>
                Habilidade ausente:{" "}
                {lastSummary.automaticFailure.absentAbilities.join(", ")}.
              </p>
            )}
            <p>
              Estado enfraquecido persistido:{" "}
              {lastSummary.target.weakenedPoints} ponto(s).
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

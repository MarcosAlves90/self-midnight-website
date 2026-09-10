"use client";

import { useEffect, useState } from "react";
import type {
  EncounterCureOptions,
  EncounterDocument,
  ExecuteEncounterCureInput,
} from "@/services/repository/encounter-repo";
import type { EncounterCureSummary } from "@/modules/encounter-session-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export interface EncounterCureActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  isExecuting?: boolean;
  onLoadOptions: () => Promise<EncounterCureOptions>;
  onExecute: (
    input: ExecuteEncounterCureInput,
  ) => Promise<EncounterCureSummary>;
}

type LoadState = "idle" | "loading" | "ready" | "error";

function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível carregar as ações de Cura.";
}

function outcomeLabel(summary: EncounterCureSummary): string {
  return summary.outcome === "success"
    ? `Cura bem-sucedida: ${summary.healed} condição(ões) recuperada(s).`
    : "A checagem de Cura falhou; nenhuma condição foi recuperada.";
}

export function EncounterCureAction({
  encounter,
  currentUserId,
  isExecuting = false,
  onLoadOptions,
  onExecute,
}: EncounterCureActionProps) {
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [options, setOptions] = useState<EncounterCureOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedCureKey, setSelectedCureKey] = useState("");
  const [selectedTargetId, setSelectedTargetId] = useState("");
  const [lastSummary, setLastSummary] = useState<EncounterCureSummary | null>(
    null,
  );

  const isActiveUser =
    encounter.state.activeParticipantId === currentUserId &&
    encounter.status === "active";
  const standardActions =
    encounter.state.actionsByParticipant[currentUserId]?.standard ?? 0;
  const canCure =
    encounter.session !== undefined && isActiveUser && standardActions > 0;

  const load = async () => {
    setLoadState("loading");
    setLoadError(null);
    setActionError(null);
    try {
      const next = await onLoadOptions();
      setOptions(next);
      setSelectedCureKey((current) => {
        if (
          current &&
          next.cures.some(
            (cure) => `${cure.powerId}:${cure.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.cures.length === 1
          ? `${next.cures[0].powerId}:${next.cures[0].effectId}`
          : "";
      });
      setSelectedTargetId((current) => {
        if (
          current &&
          next.targets.some((target) => target.participantId === current)
        ) {
          return current;
        }
        return next.targets.length === 1 ? next.targets[0].participantId : "";
      });
      setLoadState("ready");
    } catch (cause) {
      setOptions(null);
      setLoadError(errorMessage(cause));
      setLoadState("error");
    }
  };

  useEffect(() => {
    if (!canCure) {
      setLoadState("idle");
      setOptions(null);
      setSelectedCureKey("");
      setSelectedTargetId("");
      return;
    }
    void load();
    // `onLoadOptions` is the repository boundary supplied by the page. Encounter
    // identity/version is the observable invalidation contract for this view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canCure, encounter.id, encounter.version, currentUserId]);

  const selectedCure = options?.cures.find(
    (cure) => `${cure.powerId}:${cure.effectId}` === selectedCureKey,
  );
  const selectedTarget = options?.targets.find(
    (target) => target.participantId === selectedTargetId,
  );
  const canSubmit =
    canCure &&
    loadState === "ready" &&
    selectedCure !== undefined &&
    selectedTarget !== undefined &&
    !isExecuting;

  const execute = async () => {
    if (!canSubmit || !selectedCure || !selectedTarget) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedCure.powerId,
        effectId: selectedCure.effectId,
        targetId: selectedTarget.participantId,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Cura.",
      );
    }
  };

  return (
    <Card aria-labelledby="encounter-cure-title">
      <CardHeader className="space-y-1">
        <CardTitle id="encounter-cure-title" className="text-base">
          Cura
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Escolha uma Cura ordinária e um participante com dano recuperável. A
          perícia Tratamento, a CD, a ação e as condições são resolvidas no
          encontro.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {encounter.session && !isActiveUser && (
          <p className="text-sm text-muted-foreground">
            Aguardando seu turno para usar Cura.
          </p>
        )}

        {encounter.session && isActiveUser && standardActions <= 0 && (
          <p className="text-sm text-muted-foreground">
            Ação padrão já utilizada neste turno.
          </p>
        )}

        {canCure && loadState === "loading" && (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando ações de Cura
          </p>
        )}

        {canCure && loadState === "error" && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {loadError}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={load}>
              Tentar novamente
            </Button>
          </div>
        )}

        {canCure && loadState === "ready" && options?.cures.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhuma ação de Cura compatível
          </p>
        )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.cures.length > 0 &&
          options.targets.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum alvo com ficha disponível.
            </p>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.cures.length > 0 &&
          options.targets.length > 0 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-power">Poder</Label>
                  <select
                    id="encounter-cure-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedCureKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedCureKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.cures.map((cure) => (
                      <option
                        key={`${cure.powerId}:${cure.effectId}`}
                        value={`${cure.powerId}:${cure.effectId}`}
                      >
                        {cure.label} · Cura {cure.rank} · perto
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-target">Alvo</Label>
                  <select
                    id="encounter-cure-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedTargetId}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedTargetId(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um alvo</option>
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

              <Button type="button" disabled={!canSubmit} onClick={execute}>
                {isExecuting ? "Resolvendo Cura…" : "Usar Cura"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Cura padrão, de perto e
                instantânea, sem modificadores aplicados ao efeito.
              </p>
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
              Total {lastSummary.checkTotal} contra CD{" "}
              {lastSummary.difficultyClass}· grau {lastSummary.degree}.
            </p>
            <p className="text-muted-foreground">
              Condições do alvo:{" "}
              {lastSummary.target.conditions.length > 0
                ? lastSummary.target.conditions.join(", ")
                : "nenhuma"}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

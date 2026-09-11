"use client";

import { useEffect, useState } from "react";
import type {
  EncounterAfflictionAttackSummary,
  EncounterAfflictionMultiattackSummary,
} from "@/modules/encounter-session-state";
import type {
  EncounterAfflictionAttackOptions,
  EncounterDocument,
  ExecuteEncounterAfflictionInput,
} from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export interface EncounterAfflictionActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  isExecuting?: boolean;
  onLoadOptions: () => Promise<EncounterAfflictionAttackOptions>;
  onExecute: (
    input: ExecuteEncounterAfflictionInput,
  ) => Promise<EncounterAfflictionAttackSummary | EncounterAfflictionMultiattackSummary>;
}

type EncounterAfflictionSummary =
  | EncounterAfflictionAttackSummary
  | EncounterAfflictionMultiattackSummary;

function isMultiattackSummary(
  summary: EncounterAfflictionSummary,
): summary is EncounterAfflictionMultiattackSummary {
  return "mode" in summary && summary.mode === "multiattack";
}

type LoadState = "idle" | "loading" | "ready" | "error";

function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível carregar as Aflições.";
}

function attackRangeLabel(range: "close" | "ranged"): string {
  return range === "close" ? "Corpo a corpo" : "À distância";
}

function resistanceLabel(resistance: "fortitude" | "vontade"): string {
  return resistance === "fortitude" ? "Fortitude" : "Vontade";
}

function outcomeLabel(summary: EncounterAfflictionSummary): string {
  if (isMultiattackSummary(summary)) {
    const hits = summary.attacks.filter(
      (attack) => attack.outcome === "hit",
    ).length;
    const automaticFailures = summary.attacks.filter(
      (attack) => attack.outcome === "automatic-failure",
    ).length;
    return `${summary.attacks.length} alvos resolvidos: ${hits} acerto(s), ${automaticFailures} falha(s) automática(s).`;
  }
  if (summary.outcome === "miss") return "A Aflição errou o alvo.";
  if (!summary.resistance) return "A Aflição acertou sem resistência registrada.";
  return summary.resistance.outcome === "resisted"
    ? "O alvo resistiu à Aflição."
    : "A Aflição impôs uma condição ao alvo.";
}

export function EncounterAfflictionAction({
  encounter,
  currentUserId,
  isExecuting = false,
  onLoadOptions,
  onExecute,
}: EncounterAfflictionActionProps) {
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [options, setOptions] = useState<EncounterAfflictionAttackOptions | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedAttackKey, setSelectedAttackKey] = useState("");
  const [selectedTargetId, setSelectedTargetId] = useState("");
  const [selectedTargetIds, setSelectedTargetIds] = useState<string[]>([]);
  const [lastSummary, setLastSummary] =
    useState<EncounterAfflictionSummary | null>(null);

  const isActiveUser =
    encounter.state.activeParticipantId === currentUserId &&
    encounter.status === "active";
  const standardActions =
    encounter.state.actionsByParticipant[currentUserId]?.standard ?? 0;
  const canAfflict =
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
          [...next.attacks, ...next.multiattacks].some(
            (attack) =>
              `${current.startsWith("multi:") ? "multi" : "single"}:${attack.powerId}:${attack.effectId}` ===
              current,
          )
        ) {
          return current;
        }
        if (next.attacks.length === 1 && next.multiattacks.length === 0) {
          return `single:${next.attacks[0].powerId}:${next.attacks[0].effectId}`;
        }
        if (next.attacks.length === 0 && next.multiattacks.length === 1) {
          return `multi:${next.multiattacks[0].powerId}:${next.multiattacks[0].effectId}`;
        }
        return "";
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
      setSelectedTargetIds((current) => {
        const available = new Set(
          next.targets.map((target) => target.participantId),
        );
        const preserved = current.filter((targetId) => available.has(targetId));
        if (preserved.length >= 2) return preserved;
        return next.targets.slice(0, 2).map((target) => target.participantId);
      });
      setLoadState("ready");
    } catch (cause) {
      setOptions(null);
      setLoadError(errorMessage(cause));
      setLoadState("error");
    }
  };

  useEffect(() => {
    if (!canAfflict) {
      setLoadState("idle");
      setOptions(null);
      setSelectedAttackKey("");
      setSelectedTargetId("");
      setSelectedTargetIds([]);
      return;
    }
    void load();
    // The page provides a repository boundary. Encounter identity/version is
    // the observable invalidation contract for attack options.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAfflict, encounter.id, encounter.version, currentUserId]);

  const selectedAttack = options?.attacks.find(
    (attack) =>
      `single:${attack.powerId}:${attack.effectId}` === selectedAttackKey,
  );
  const selectedMultiattack = options?.multiattacks.find(
    (attack) =>
      `multi:${attack.powerId}:${attack.effectId}` === selectedAttackKey,
  );
  const canSubmit =
    canAfflict &&
    loadState === "ready" &&
    ((selectedAttack !== undefined && selectedTargetId !== "") ||
      (selectedMultiattack !== undefined && selectedTargetIds.length >= 2)) &&
    !isExecuting;

  const execute = async () => {
    if (!canSubmit || (!selectedAttack && !selectedMultiattack)) return;
    setActionError(null);
    try {
      const summary = selectedMultiattack
        ? await onExecute({
            mode: "multiattack",
            powerId: selectedMultiattack.powerId,
            effectId: selectedMultiattack.effectId,
            targetIds: selectedTargetIds,
          })
        : await onExecute({
            powerId: selectedAttack!.powerId,
            effectId: selectedAttack!.effectId,
            targetId: selectedTargetId,
          });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar a Aflição.",
      );
    }
  };

  return (
    <Card aria-labelledby="encounter-affliction-title">
      <CardHeader className="space-y-1">
        <CardTitle id="encounter-affliction-title" className="text-base">
          Aflição
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Ataque, defesa, resistência e condição são resolvidos pelo motor a
          partir das fichas vinculadas.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {encounter.session && (
          <div className="grid gap-2 sm:grid-cols-2">
            {encounter.state.initiativeOrder.map((participantId) => {
              const participant = encounter.state.participants[participantId];
              const sessionParticipant =
                encounter.session?.participants[participantId];
              if (!participant || !sessionParticipant) return null;
              return (
                <div
                  key={participantId}
                  className="rounded-lg border bg-muted/20 px-3 py-2"
                >
                  <p className="font-medium">{participant.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {sessionParticipant.conditions.length > 0
                      ? `Condições: ${sessionParticipant.conditions
                          .map((condition) => condition.label)
                          .join(", ")}`
                      : "Sem condições"}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {encounter.session && !isActiveUser && (
          <p className="text-sm text-muted-foreground">
            Aguardando seu turno para usar Aflição.
          </p>
        )}

        {encounter.session && isActiveUser && standardActions <= 0 && (
          <p className="text-sm text-muted-foreground">
            Ação padrão já utilizada neste turno.
          </p>
        )}

        {canAfflict && loadState === "loading" && (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando Aflições
          </p>
        )}

        {canAfflict && loadState === "error" && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {loadError}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={load}>
              Tentar novamente
            </Button>
          </div>
        )}

        {canAfflict &&
          loadState === "ready" &&
          options &&
          options.attacks.length === 0 &&
          options.multiattacks.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhuma Aflição compatível
          </p>
        )}

        {canAfflict &&
          loadState === "ready" &&
          options &&
          (options.attacks.length > 0 || options.multiattacks.length > 0) &&
          options.targets.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum alvo com ficha disponível.
            </p>
          )}

        {canAfflict &&
          loadState === "ready" &&
          options &&
          (options.attacks.length > 0 || options.multiattacks.length > 0) &&
          options.targets.length > 0 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-affliction-attack">Aflição</Label>
                  <select
                    id="encounter-affliction-attack"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedAttackKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedAttackKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Aflição</option>
                    {options.attacks.map((attack) => (
                      <option
                        key={`single:${attack.powerId}:${attack.effectId}`}
                        value={`single:${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · rank {attack.rank} · {attackRangeLabel(attack.range)} · {resistanceLabel(attack.resistance)}
                      </option>
                    ))}
                    {options.multiattacks.map((attack) => (
                      <option
                        key={`multi:${attack.powerId}:${attack.effectId}`}
                        value={`multi:${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · rank {attack.rank} · Multiataque · {attackRangeLabel(attack.range)} · {resistanceLabel(attack.resistance)}
                      </option>
                    ))}
                  </select>
                </div>
                {selectedMultiattack ? (
                  <div className="space-y-2">
                    <Label htmlFor="encounter-affliction-multi-target">
                      Alvos (selecione 2 ou mais)
                    </Label>
                    <select
                      id="encounter-affliction-multi-target"
                      multiple
                      size={Math.min(Math.max(options.targets.length, 2), 6)}
                      className="flex min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={selectedTargetIds}
                      disabled={isExecuting}
                      onChange={(event) => {
                        setSelectedTargetIds(
                          Array.from(
                            event.target.selectedOptions,
                            (option) => option.value,
                          ),
                        );
                        setActionError(null);
                      }}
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
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="encounter-affliction-target">Alvo</Label>
                    <select
                      id="encounter-affliction-target"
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
                )}
              </div>

              <Button type="button" disabled={!canSubmit} onClick={execute}>
                {isExecuting
                  ? "Resolvendo Aflição…"
                  : selectedMultiattack
                    ? "Usar Aflição Multiataque"
                    : "Usar Aflição"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta fatia cobre Aflição standard, corpo a corpo ou à distância.
                Condições de primeiro e segundo grau tentam recuperação
                automaticamente ao fim do turno do alvo. Variantes com Área,
                Homing, Secondary Effect, Área, Progressiva ou Concentração
                permanecem indisponíveis nesta fatia; Multiataque com Aflição
                usa seleção explícita de múltiplos alvos.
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
            {isMultiattackSummary(lastSummary) ? (
              <div className="space-y-2">
                {lastSummary.attacks.map((attack) => (
                  <div key={attack.targetId} className="border-t pt-2">
                    <p className="font-medium">Alvo: {attack.targetId}</p>
                    <p className="text-muted-foreground">
                      {attack.outcome === "automatic-failure"
                        ? `Falha automática (${attack.automaticFailure?.absentAbilities.join(", ") ?? "habilidade ausente"}).`
                        : `Ataque ${attack.attackTotal} contra defesa ${attack.defenseClass}${attack.criticalHit ? " · crítico" : ""}.`}
                    </p>
                    {attack.resistance && (
                      <p className="text-muted-foreground">
                        {resistanceLabel(attack.resistance.save)} {attack.resistance.total} contra CD {attack.resistance.difficultyClass}.
                      </p>
                    )}
                    <p className="text-muted-foreground">
                      {attack.appliedStage === null
                        ? "Nenhum grau de Aflição foi aplicado."
                        : `Grau aplicado: ${attack.appliedStage}.`}{" "}
                      {attack.recoveryScheduled
                        ? "Recuperação agendada."
                        : "Sem recuperação agendada."}{" "}
                      {attack.target.conditions.length > 0
                        ? `Condições: ${attack.target.conditions.join(", ")}.`
                        : "Sem condições persistidas."}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <p className="text-muted-foreground">
                  Ataque {lastSummary.attackTotal} contra defesa {lastSummary.defenseClass}
                  {lastSummary.criticalHit ? " · crítico" : ""}.
                </p>
                {lastSummary.resistance && (
                  <p className="text-muted-foreground">
                    {resistanceLabel(lastSummary.resistance.save)} {lastSummary.resistance.total} contra CD {lastSummary.resistance.difficultyClass}.
                  </p>
                )}
                <p className="text-muted-foreground">
                  {lastSummary.appliedStage === null
                    ? "Nenhum grau de Aflição foi aplicado."
                    : `Grau aplicado: ${lastSummary.appliedStage}.`}{" "}
                  {lastSummary.target.conditions.length > 0
                    ? `Condições persistidas: ${lastSummary.target.conditions.join(", ")}.`
                    : "Sem condições persistidas."}
                </p>
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { getEncounterActorParticipantId } from "./encounter-ui";
import { useEffect, useMemo, useState } from "react";
import type {
  EncounterDocument,
  EncounterNullifySimultaneousOptions,
  ExecuteEncounterNullifySimultaneousInput,
} from "@/services/repository/encounter-repo";
import type { EncounterNullifySimultaneousSummary } from "@/modules/encounter-session-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export interface EncounterNullifySimultaneousActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  scopedParticipantId?: string;
  isExecuting?: boolean;
  onLoadOptions: () => Promise<EncounterNullifySimultaneousOptions>;
  onExecute: (
    input: ExecuteEncounterNullifySimultaneousInput,
  ) => Promise<EncounterNullifySimultaneousSummary>;
}

type LoadState = "idle" | "loading" | "ready" | "error";

function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível carregar as ações de Nulificar Simultâneo.";
}

function outcomeLabel(summary: EncounterNullifySimultaneousSummary): string {
  if (summary.outcome === "miss") {
    return "Nulificar Simultâneo errou o alvo.";
  }
  return "Nulificar Simultâneo resolvido.";
}

function attackKey(powerId: string, effectId: string): string {
  return `${powerId}:${effectId}`;
}

function compatibleEffects(
  options: EncounterNullifySimultaneousOptions | null,
  targetId: string,
  powerId: string,
) {
  const target = options?.targets.find(
    (candidate) => candidate.participantId === targetId,
  );
  if (!target || !powerId) return [];
  return target.effects.filter((effect) =>
    effect.compatiblePowerIds.includes(powerId),
  );
}

export function EncounterNullifySimultaneousAction({
  encounter,
  currentUserId,
  scopedParticipantId,
  isExecuting = false,
  onLoadOptions,
  onExecute,
}: EncounterNullifySimultaneousActionProps) {
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [options, setOptions] =
    useState<EncounterNullifySimultaneousOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedAttackKey, setSelectedAttackKey] = useState("");
  const [selectedTargetId, setSelectedTargetId] = useState("");
  const [selectedTargetEffectIds, setSelectedTargetEffectIds] = useState<
    string[]
  >([]);
  const [lastSummary, setLastSummary] =
    useState<EncounterNullifySimultaneousSummary | null>(null);

  const actorParticipantId = scopedParticipantId ?? getEncounterActorParticipantId(
    encounter.state,
    currentUserId,
  );
  const isActiveUser =
    actorParticipantId !== null && encounter.status === "active";
  const standardActions =
    actorParticipantId === null
      ? 0
      : (encounter.state.actionsByParticipant[actorParticipantId]?.standard ??
        0);
  const canNullifySimultaneous =
    encounter.session !== undefined && isActiveUser && standardActions > 0;

  const load = async () => {
    setLoadState("loading");
    setLoadError(null);
    setActionError(null);
    try {
      const next = await onLoadOptions();
      if (scopedParticipantId && next.actorId !== scopedParticipantId) {
        throw new Error("As ações desta ficha não estão disponíveis.");
      }
      setOptions(next);
      setSelectedAttackKey((current) =>
        current &&
        next.attacks.some(
          (attack) => attackKey(attack.powerId, attack.effectId) === current,
        )
          ? current
          : next.attacks.length === 1
            ? attackKey(next.attacks[0].powerId, next.attacks[0].effectId)
            : "",
      );
      setSelectedTargetId((current) =>
        current &&
        next.targets.some((target) => target.participantId === current)
          ? current
          : next.targets.length === 1
            ? next.targets[0].participantId
            : "",
      );
      setLoadState("ready");
    } catch (cause) {
      setOptions(null);
      setLoadError(errorMessage(cause));
      setLoadState("error");
    }
  };

  useEffect(() => {
    if (!canNullifySimultaneous) {
      setLoadState("idle");
      setOptions(null);
      setSelectedAttackKey("");
      setSelectedTargetId("");
      setSelectedTargetEffectIds([]);
      return;
    }
    void load();
    // `onLoadOptions` is the repository boundary supplied by the page. Encounter
    // identity/version is the observable invalidation contract for this view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canNullifySimultaneous, encounter.id, encounter.version, currentUserId, scopedParticipantId]);

  const selectedAttack = options?.attacks.find(
    (attack) =>
      attackKey(attack.powerId, attack.effectId) === selectedAttackKey,
  );
  const selectedTarget = options?.targets.find(
    (target) => target.participantId === selectedTargetId,
  );
  const targetEffects = useMemo(
    () =>
      compatibleEffects(
        options,
        selectedTargetId,
        selectedAttack?.powerId ?? "",
      ),
    [options, selectedTargetId, selectedAttack?.powerId],
  );
  useEffect(() => {
    if (!selectedAttack?.precise) {
      setSelectedTargetEffectIds([]);
      return;
    }
    setSelectedTargetEffectIds(
      targetEffects.map((effect) => effect.targetEffectId),
    );
  }, [
    selectedAttackKey,
    selectedTargetId,
    selectedAttack?.precise,
    targetEffects,
  ]);
  const selectedEffectIds = targetEffects
    .filter((effect) => selectedTargetEffectIds.includes(effect.targetEffectId))
    .map((effect) => effect.targetEffectId);
  const canSubmit =
    canNullifySimultaneous &&
    loadState === "ready" &&
    selectedAttack !== undefined &&
    selectedTarget !== undefined &&
    targetEffects.length > 0 &&
    (!selectedAttack.precise || selectedEffectIds.length > 0) &&
    !isExecuting;

  const execute = async () => {
    if (!canSubmit || !selectedAttack || !selectedTarget) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedAttack.powerId,
        effectId: selectedAttack.effectId,
        targetId: selectedTarget.participantId,
        ...(selectedAttack.precise
          ? { targetEffectIds: selectedEffectIds }
          : {}),
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Nulificar Simultâneo.",
      );
    }
  };

  return (
    <Card aria-labelledby="encounter-nullify-simultaneous-title">
      <CardHeader className="space-y-1">
        <CardTitle
          id="encounter-nullify-simultaneous-title"
          className="text-base"
        >
          Nulificar Simultâneo
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Selecione uma Nulificar com o extra Simultâneo e um alvo. Todos os
          efeitos não Inatos compatíveis serão resolvidos em um único ataque;
          com Preciso, você escolhe quais efeitos entram na resolução.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {encounter.session && !isActiveUser && (
          <p className="text-sm text-muted-foreground">
            Aguardando seu turno para usar Nulificar Simultâneo.
          </p>
        )}

        {encounter.session && isActiveUser && standardActions <= 0 && (
          <p className="text-sm text-muted-foreground">
            Ação padrão já utilizada neste turno.
          </p>
        )}

        {canNullifySimultaneous && loadState === "loading" && (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando ações de Nulificar Simultâneo
          </p>
        )}

        {canNullifySimultaneous && loadState === "error" && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {loadError}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={load}>
              Tentar novamente
            </Button>
          </div>
        )}

        {canNullifySimultaneous &&
          loadState === "ready" &&
          options?.attacks.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhuma ação de Nulificar Simultâneo compatível
            </p>
          )}

        {canNullifySimultaneous &&
          loadState === "ready" &&
          options &&
          options.attacks.length > 0 &&
          options.targets.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum alvo com efeito compatível disponível.
            </p>
          )}

        {canNullifySimultaneous &&
          loadState === "ready" &&
          options &&
          options.attacks.length > 0 &&
          options.targets.length > 0 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-nullify-simultaneous-attack">
                    Nulificar Simultâneo
                  </Label>
                  <NativeSelect
                    id="encounter-nullify-simultaneous-attack"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedAttackKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedAttackKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma ação</option>
                    {options.attacks.map((attack) => (
                      <option
                        key={attackKey(attack.powerId, attack.effectId)}
                        value={attackKey(attack.powerId, attack.effectId)}
                      >
                        {attack.label} · graduação {attack.rank} ·{" "}
                        {attack.resistance === "fortitude"
                          ? "Fortitude"
                          : "Vontade"}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-nullify-simultaneous-target">
                    Alvo
                  </Label>
                  <NativeSelect
                    id="encounter-nullify-simultaneous-target"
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
                        {target.label} · {target.effects.length} efeito(s)
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>

              {selectedTarget && (
                <div className="rounded-lg border border-border/60 px-3 py-3 text-sm">
                  <p className="font-medium">
                    Efeitos compatíveis ({targetEffects.length})
                  </p>
                  {targetEffects.length > 0 ? (
                    selectedAttack?.precise ? (
                      <div className="mt-2 space-y-2">
                        <p className="text-xs text-muted-foreground">
                          Preciso: selecione ao menos um efeito (
                          {selectedEffectIds.length}/{targetEffects.length}).
                        </p>
                        <ul className="space-y-2 text-muted-foreground">
                          {targetEffects.map((effect) => (
                            <li key={effect.targetEffectId}>
                              <label className="flex items-start gap-2">
                                <Checkbox
                                  className="mt-1"
                                  checked={selectedTargetEffectIds.includes(
                                    effect.targetEffectId,
                                  )}
                                  disabled={isExecuting}
                                  onCheckedChange={(state) => {
                                    setSelectedTargetEffectIds((current) =>
                                      (state === true)
                                        ? current.includes(
                                            effect.targetEffectId,
                                          )
                                          ? current
                                          : [...current, effect.targetEffectId]
                                        : current.filter(
                                            (id) =>
                                              id !== effect.targetEffectId,
                                          ),
                                    );
                                    setActionError(null);
                                  }}
                                />
                                <span>
                                  {effect.label} · graduação {effect.rank}
                                </span>
                              </label>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <ul className="mt-1 space-y-1 text-muted-foreground">
                        {targetEffects.map((effect) => (
                          <li key={effect.targetEffectId}>
                            {effect.label} · graduação {effect.rank}
                          </li>
                        ))}
                      </ul>
                    )
                  ) : (
                    <p className="mt-1 text-muted-foreground">
                      Nenhum efeito deste alvo corresponde ao descritor da ação
                      selecionada.
                    </p>
                  )}
                </div>
              )}

              <Button type="button" disabled={!canSubmit} onClick={execute}>
                {isExecuting
                  ? "Resolvendo Nulificar Simultâneo…"
                  : "Usar Nulificar Simultâneo"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Nulificar padrão, à distância e
                instantânea, com Simultâneo e descritor declarado. Preciso
                controla apenas a seleção de IDs; defesa, oposições e dados dos
                efeitos são derivados no servidor.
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
              Ataque {lastSummary.attackTotal} contra defesa{" "}
              {lastSummary.defenseClass}
              {lastSummary.criticalHit ? " · crítico" : ""}.
            </p>
            {lastSummary.targets.length > 0 ? (
              <ul className="space-y-1 text-muted-foreground">
                {lastSummary.targets.map((target) => (
                  <li key={`${target.powerId}:${target.effectId}`}>
                    {target.label}: {target.outcome} · resistência{" "}
                    {target.targetResistance}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">
                Nenhum efeito foi oposto porque o ataque não atingiu a defesa.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

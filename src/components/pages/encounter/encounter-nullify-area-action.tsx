"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  EncounterDocument,
  EncounterNullifyAreaOptions,
  ExecuteEncounterNullifyAreaInput,
} from "@/services/repository/encounter-repo";
import type { EncounterNullifyAreaSummary } from "@/modules/encounter-session-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export interface EncounterNullifyAreaActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  isExecuting?: boolean;
  onLoadOptions: () => Promise<EncounterNullifyAreaOptions>;
  onExecute: (
    input: ExecuteEncounterNullifyAreaInput,
  ) => Promise<EncounterNullifyAreaSummary>;
}

type LoadState = "idle" | "loading" | "ready" | "error";

interface SelectedTargetEffect {
  powerId: string;
  effectId: string;
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível carregar as ações de Nulificar em Área.";
}

function attackKey(powerId: string, effectId: string): string {
  return `${powerId}:${effectId}`;
}

function effectKey(powerId: string, effectId: string): string {
  return `${powerId}:${effectId}`;
}

function safeInteger(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function outcomeLabel(summary: EncounterNullifyAreaSummary): string {
  const nullified = summary.targets.filter(
    (target) => target.outcome === "nullified",
  ).length;
  return `Nulificar em Área resolveu ${nullified} de ${summary.targets.length} alvo(s).`;
}

export function EncounterNullifyAreaAction({
  encounter,
  currentUserId,
  isExecuting = false,
  onLoadOptions,
  onExecute,
}: EncounterNullifyAreaActionProps) {
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [options, setOptions] = useState<EncounterNullifyAreaOptions | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedAttackKey, setSelectedAttackKey] = useState("");
  const [areaMode, setAreaMode] = useState<"manual" | "burst">("manual");
  const [selectedTargetIds, setSelectedTargetIds] = useState<string[]>([]);
  const [originX, setOriginX] = useState("");
  const [originY, setOriginY] = useState("");
  const [selectedEffects, setSelectedEffects] = useState<
    Record<string, SelectedTargetEffect>
  >({});
  const [lastSummary, setLastSummary] =
    useState<EncounterNullifyAreaSummary | null>(null);

  const isActiveUser =
    encounter.state.activeParticipantId === currentUserId &&
    encounter.status === "active";
  const standardActions =
    encounter.state.actionsByParticipant[currentUserId]?.standard ?? 0;
  const canNullifyArea =
    encounter.session !== undefined && isActiveUser && standardActions > 0;
  const actorPosition = encounter.state.participants[currentUserId]?.position;

  const load = async () => {
    setLoadState("loading");
    setLoadError(null);
    setActionError(null);
    try {
      const next = await onLoadOptions();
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
      setSelectedTargetIds((current) => {
        const available = current.filter((id) =>
          next.targets.some((target) => target.participantId === id),
        );
        return available.length > 0
          ? available
          : next.targets.length === 1
            ? [next.targets[0].participantId]
            : [];
      });
      setSelectedEffects({});
      setAreaMode("manual");
      setOriginX(actorPosition === undefined ? "" : String(actorPosition.x));
      setOriginY(actorPosition === undefined ? "" : String(actorPosition.y));
      setLastSummary(null);
      setLoadState("ready");
    } catch (cause) {
      setOptions(null);
      setLoadError(errorMessage(cause));
      setLoadState("error");
    }
  };

  useEffect(() => {
    if (!canNullifyArea) {
      setLoadState("idle");
      setOptions(null);
      setSelectedAttackKey("");
      setSelectedTargetIds([]);
      setSelectedEffects({});
      setLastSummary(null);
      return;
    }
    void load();
    // `onLoadOptions` is the repository boundary supplied by the page. Encounter
    // identity/version is the observable invalidation contract for this view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canNullifyArea, encounter.id, encounter.version, currentUserId]);

  const selectedAttack = options?.attacks.find(
    (attack) =>
      attackKey(attack.powerId, attack.effectId) === selectedAttackKey,
  );

  const burstTargetIds = useMemo(
    () =>
      options?.targets
        .filter((target) =>
          target.effects.some((effect) =>
            effect.compatiblePowerIds.includes(selectedAttack?.powerId ?? ""),
          ),
        )
        .map((target) => target.participantId) ?? [],
    [options, selectedAttack],
  );
  const burstAvailable =
    selectedAttack?.areaShape === "burst" &&
    actorPosition !== undefined &&
    burstTargetIds.every(
      (participantId) =>
        encounter.state.participants[participantId]?.position !== undefined,
    );
  const burstOrigin = {
    x: safeInteger(originX),
    y: safeInteger(originY),
  };

  useEffect(() => {
    if (actorPosition === undefined) return;
    setOriginX((current) => (current ? current : String(actorPosition.x)));
    setOriginY((current) => (current ? current : String(actorPosition.y)));
  }, [actorPosition?.x, actorPosition?.y]);

  useEffect(() => {
    if (areaMode === "burst" && !burstAvailable) {
      setAreaMode("manual");
    }
  }, [areaMode, burstAvailable]);

  const resolvedTargetIds = useMemo(
    () =>
      areaMode === "burst" && burstAvailable
        ? burstTargetIds
        : selectedTargetIds,
    [areaMode, burstAvailable, burstTargetIds, selectedTargetIds],
  );
  const selectedTargets = useMemo(
    () =>
      resolvedTargetIds.flatMap((participantId) => {
        const target = options?.targets.find(
          (candidate) => candidate.participantId === participantId,
        );
        return target === undefined ? [] : [target];
      }),
    [options, resolvedTargetIds],
  );

  const effectsForTarget = (participantId: string) => {
    const target = options?.targets.find(
      (candidate) => candidate.participantId === participantId,
    );
    if (!target || !selectedAttack) return [];
    return target.effects.filter((effect) =>
      effect.compatiblePowerIds.includes(selectedAttack.powerId),
    );
  };

  useEffect(() => {
    setSelectedEffects((current) => {
      const next: Record<string, SelectedTargetEffect> = {};
      for (const target of selectedTargets) {
        const effects = effectsForTarget(target.participantId);
        const selected = current[target.participantId];
        if (
          selected &&
          effects.some(
            (effect) =>
              effect.powerId === selected.powerId &&
              effect.effectId === selected.effectId,
          )
        ) {
          next[target.participantId] = selected;
        }
      }
      return next;
    });
    // The derived target list and selected attack are the invalidation contract.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAttackKey, selectedTargets, options]);

  const selectedEffectsReady = selectedTargets.every((target) => {
    const selected = selectedEffects[target.participantId];
    return (
      selected !== undefined &&
      effectsForTarget(target.participantId).some(
        (effect) =>
          effect.powerId === selected.powerId &&
          effect.effectId === selected.effectId,
      )
    );
  });
  const canSubmit =
    canNullifyArea &&
    loadState === "ready" &&
    selectedAttack !== undefined &&
    selectedTargets.length > 0 &&
    selectedEffectsReady &&
    (areaMode === "manual" ||
      (burstAvailable && burstOrigin.x !== null && burstOrigin.y !== null)) &&
    !isExecuting;

  const execute = async () => {
    if (!canSubmit || !selectedAttack) return;
    setActionError(null);
    try {
      const targets = selectedTargets.map((target) => ({
        targetId: target.participantId,
        targetPowerId: selectedEffects[target.participantId]!.powerId,
        targetEffectId: selectedEffects[target.participantId]!.effectId,
      }));
      const summary = await onExecute({
        powerId: selectedAttack.powerId,
        effectId: selectedAttack.effectId,
        targets,
        ...(areaMode === "burst"
          ? {
              geometry: {
                shape: "burst" as const,
                origin: {
                  x: burstOrigin.x!,
                  y: burstOrigin.y!,
                },
              },
            }
          : {}),
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Nulificar em Área.",
      );
    }
  };

  return (
    <Card aria-labelledby="encounter-nullify-area-title">
      <CardHeader className="space-y-1">
        <CardTitle id="encounter-nullify-area-title" className="text-base">
          Nulificar em Área
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Selecione uma Nulificar com o extra Área, use Burst quando as posições
          estiverem disponíveis ou mantenha a seleção manual. O servidor
          compartilha o teste de poder e resolve a oposição individualmente.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {encounter.session && !isActiveUser && (
          <p className="text-sm text-muted-foreground">
            Aguardando seu turno para usar Nulificar em Área.
          </p>
        )}

        {encounter.session && isActiveUser && standardActions <= 0 && (
          <p className="text-sm text-muted-foreground">
            Ação padrão já utilizada neste turno.
          </p>
        )}

        {canNullifyArea && loadState === "loading" && (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando ações de Nulificar em Área
          </p>
        )}

        {canNullifyArea && loadState === "error" && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {loadError}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={load}>
              Tentar novamente
            </Button>
          </div>
        )}

        {canNullifyArea &&
          loadState === "ready" &&
          options?.attacks.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhuma ação de Nulificar em Área compatível
            </p>
          )}

        {canNullifyArea &&
          loadState === "ready" &&
          options &&
          options.attacks.length > 0 &&
          options.targets.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum alvo com efeito compatível disponível.
            </p>
          )}

        {canNullifyArea &&
          loadState === "ready" &&
          options &&
          options.attacks.length > 0 &&
          options.targets.length > 0 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="encounter-nullify-area-attack">
                  Nulificar em Área
                </Label>
                <select
                  id="encounter-nullify-area-attack"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedAttackKey}
                  disabled={isExecuting}
                  onChange={(event) => {
                    setSelectedAttackKey(event.target.value);
                    setSelectedEffects({});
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
                </select>
                {selectedAttack && (
                  <p className="text-xs text-muted-foreground">
                    Burst: raio {selectedAttack.areaRadiusFeet} pés; distância
                    da Área rank {selectedAttack.areaDistanceRank} ({" "}
                    {selectedAttack.areaDistanceFeet} pés); alcance curto do
                    efeito {selectedAttack.rangeFeet} pés.
                  </p>
                )}
              </div>

              <div className="space-y-3 rounded-lg border border-border/60 px-3 py-3 text-sm">
                <p className="font-medium">Modo de área</p>
                <div
                  role="group"
                  aria-label="Modo de seleção de área"
                  className="flex flex-wrap gap-2"
                >
                  <Button
                    type="button"
                    size="sm"
                    variant={areaMode === "burst" ? "default" : "outline"}
                    disabled={isExecuting || !burstAvailable}
                    onClick={() => {
                      setAreaMode("burst");
                      setActionError(null);
                    }}
                  >
                    Burst
                    {selectedAttack
                      ? ` (${selectedAttack.areaRadiusFeet} pés)`
                      : ""}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={areaMode === "manual" ? "default" : "outline"}
                    disabled={isExecuting}
                    onClick={() => {
                      setAreaMode("manual");
                      setActionError(null);
                    }}
                  >
                    Seleção manual
                  </Button>
                </div>
                {areaMode === "burst" && (
                  <div className="space-y-3">
                    <p className="text-muted-foreground">
                      Burst usa uma esfera cujo raio é derivado da ficha{" "}
                      {selectedAttack
                        ? `(${selectedAttack.areaRadiusFeet} pés)`
                        : "(selecione um poder)"}
                      . O servidor valida se a origem está no alcance curto do
                      efeito; os alvos são calculados pela posição persistida.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="encounter-nullify-area-origin-x">
                          Origem X (pés)
                        </Label>
                        <input
                          id="encounter-nullify-area-origin-x"
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          inputMode="numeric"
                          type="number"
                          step="1"
                          value={originX}
                          disabled={isExecuting}
                          onChange={(event) => setOriginX(event.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="encounter-nullify-area-origin-y">
                          Origem Y (pés)
                        </Label>
                        <input
                          id="encounter-nullify-area-origin-y"
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          inputMode="numeric"
                          type="number"
                          step="1"
                          value={originY}
                          disabled={isExecuting}
                          onChange={(event) => setOriginY(event.target.value)}
                        />
                      </div>
                    </div>
                    {!burstAvailable && (
                      <p className="text-muted-foreground">
                        Burst exige a posição do ator e de todos os alvos
                        compatíveis. Defina as posições ou use a seleção manual.
                      </p>
                    )}
                    {burstAvailable && (
                      <p className="text-muted-foreground">
                        {burstTargetIds.length} alvo(s) compatível(is) serão
                        enviados; a inclusão no raio é calculada pelo servidor.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {areaMode === "manual" && (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Alvos</legend>
                  <div className="space-y-2 rounded-lg border border-border/60 px-3 py-3">
                    {options.targets.map((target) => {
                      const checked = selectedTargetIds.includes(
                        target.participantId,
                      );
                      return (
                        <label
                          key={target.participantId}
                          className="flex items-start gap-2 text-sm"
                        >
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={checked}
                            disabled={isExecuting}
                            onChange={(event) => {
                              setSelectedTargetIds((current) =>
                                event.target.checked
                                  ? current.includes(target.participantId)
                                    ? current
                                    : [...current, target.participantId]
                                  : current.filter(
                                      (id) => id !== target.participantId,
                                    ),
                              );
                              setActionError(null);
                            }}
                          />
                          <span>
                            {target.label} · {target.effects.length} efeito(s)
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              {selectedTargets.length > 0 && (
                <div className="space-y-3 rounded-lg border border-border/60 px-3 py-3 text-sm">
                  <p className="font-medium">
                    Efeito alvo de cada participante
                  </p>
                  {selectedTargets.map((target) => {
                    const effects = effectsForTarget(target.participantId);
                    const selected = selectedEffects[target.participantId];
                    const selectedKey = selected
                      ? effectKey(selected.powerId, selected.effectId)
                      : "";
                    return (
                      <div key={target.participantId} className="space-y-1">
                        <Label
                          htmlFor={`encounter-nullify-area-effect-${target.participantId}`}
                        >
                          {target.label}
                        </Label>
                        <select
                          id={`encounter-nullify-area-effect-${target.participantId}`}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          value={selectedKey}
                          disabled={isExecuting || effects.length === 0}
                          onChange={(event) => {
                            const next = effects.find(
                              (effect) =>
                                effectKey(effect.powerId, effect.effectId) ===
                                event.target.value,
                            );
                            setSelectedEffects((current) => {
                              if (!next) {
                                const { [target.participantId]: _, ...rest } =
                                  current;
                                return rest;
                              }
                              return {
                                ...current,
                                [target.participantId]: {
                                  powerId: next.powerId,
                                  effectId: next.effectId,
                                },
                              };
                            });
                            setActionError(null);
                          }}
                        >
                          <option value="">Selecione um efeito</option>
                          {effects.map((effect) => (
                            <option
                              key={effectKey(effect.powerId, effect.effectId)}
                              value={effectKey(effect.powerId, effect.effectId)}
                            >
                              {effect.label} · graduação {effect.rank}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              )}

              <Button type="button" disabled={!canSubmit} onClick={execute}>
                {isExecuting
                  ? "Resolvendo Nulificar em Área…"
                  : "Usar Nulificar em Área"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Nulificar padrão, à distância e
                instantânea com Área isolada; resistências, oposição, rolagens e
                dados das fichas são derivados no servidor.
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
            className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">{outcomeLabel(lastSummary)}</p>
            <p className="text-muted-foreground">
              Teste compartilhado: {lastSummary.powerCheck.total} (d20{" "}
              {lastSummary.powerCheck.d20}).
            </p>
            {lastSummary.geometry && (
              <p className="text-muted-foreground">
                Burst: origem ({lastSummary.geometry.origin.x},{" "}
                {lastSummary.geometry.origin.y}) · raio{" "}
                {lastSummary.geometry.radiusFeet} pés · distância da Área rank{" "}
                {lastSummary.geometry.areaDistanceRank} ({" "}
                {lastSummary.geometry.areaDistanceFeet} pés) · alcance curto{" "}
                {lastSummary.geometry.rangeFeet} pés.
              </p>
            )}
            <ul className="space-y-1 text-muted-foreground">
              {lastSummary.targets.map((target) => (
                <li key={target.targetId}>
                  {target.label}: {target.outcome} · resistência{" "}
                  {target.targetResistance ?? "—"}
                  {target.dodge && (
                    <>
                      {" "}
                      · Esquiva {target.dodge.outcome} (total{" "}
                      {target.dodge.total} / CD {target.dodge.dc}) · rank
                      efetivo {target.dodge.effectiveEffectRank}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

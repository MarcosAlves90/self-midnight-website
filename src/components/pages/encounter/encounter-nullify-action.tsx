"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { getEncounterActorParticipantId } from "./encounter-ui";
import { useEffect, useState } from "react";
import type {
  EncounterDocument,
  EncounterNullifyAttackOptions,
  ExecuteEncounterNullifyInput,
} from "@/services/repository/encounter-repo";
import type {
  EncounterNullifySummary,
  EncounterNullifyTargetEffectOption,
} from "@/modules/encounter-session-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export interface EncounterNullifyActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  scopedParticipantId?: string;
  isExecuting?: boolean;
  onLoadOptions: () => Promise<EncounterNullifyAttackOptions>;
  onExecute: (
    input: ExecuteEncounterNullifyInput,
  ) => Promise<EncounterNullifySummary>;
}

type LoadState = "idle" | "loading" | "ready" | "error";

function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível carregar as ações de Nulificar.";
}

function outcomeLabel(summary: EncounterNullifySummary): string {
  if (summary.outcome === "miss") return "Nulificar errou o alvo.";
  if (summary.outcome === "nullified") {
    return "O efeito alvo foi nulificado.";
  }
  if (summary.outcome === "not-nullified") {
    return "O efeito alvo resistiu à Nulificar.";
  }
  return "O efeito alvo foi randomizado.";
}

function effectKey(effect: EncounterNullifyTargetEffectOption): string {
  return `${effect.powerId}:${effect.effectId}`;
}

function compatibleEffects(
  options: EncounterNullifyAttackOptions | null,
  targetId: string,
  powerId: string,
): EncounterNullifyTargetEffectOption[] {
  const target = options?.targets.find(
    (candidate) => candidate.participantId === targetId,
  );
  if (!target || !powerId) return [];
  return target.effects.filter(
    (effect) =>
      effect.compatiblePowerIds.includes(powerId) ||
      effect.broadCompatiblePowerIds.includes(powerId),
  );
}

function requiresBroad(
  effect: EncounterNullifyTargetEffectOption,
  powerId: string,
): boolean {
  return (
    !effect.compatiblePowerIds.includes(powerId) &&
    effect.broadCompatiblePowerIds.includes(powerId)
  );
}

export function EncounterNullifyAction({
  encounter,
  currentUserId,
  scopedParticipantId,
  isExecuting = false,
  onLoadOptions,
  onExecute,
}: EncounterNullifyActionProps) {
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [options, setOptions] = useState<EncounterNullifyAttackOptions | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedAttackKey, setSelectedAttackKey] = useState("");
  const [selectedTargetId, setSelectedTargetId] = useState("");
  const [selectedTargetEffectKey, setSelectedTargetEffectKey] = useState("");
  const [lastSummary, setLastSummary] =
    useState<EncounterNullifySummary | null>(null);

  const actorParticipantId = scopedParticipantId && scopedParticipantId === encounter.state.activeParticipantId
    ? scopedParticipantId : getEncounterActorParticipantId(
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
  const canNullify =
    encounter.session !== undefined && isActiveUser && standardActions > 0;

  const load = async () => {
    setLoadState("loading");
    setLoadError(null);
    setActionError(null);
    try {
      const next = await onLoadOptions();
      setOptions(next);
      const nextAttackKey =
        next.attacks.length === 1
          ? `${next.attacks[0].powerId}:${next.attacks[0].effectId}`
          : "";
      const nextTargetId =
        next.targets.length === 1 ? next.targets[0].participantId : "";
      const nextEffects = compatibleEffects(
        next,
        nextTargetId,
        next.attacks.length === 1 ? next.attacks[0].powerId : "",
      );
      setSelectedAttackKey((current) =>
        current &&
        next.attacks.some(
          (attack) => `${attack.powerId}:${attack.effectId}` === current,
        )
          ? current
          : nextAttackKey,
      );
      setSelectedTargetId((current) =>
        current &&
        next.targets.some((target) => target.participantId === current)
          ? current
          : nextTargetId,
      );
      setSelectedTargetEffectKey((current) =>
        current && nextEffects.some((effect) => effectKey(effect) === current)
          ? current
          : nextEffects.length === 1
            ? effectKey(nextEffects[0])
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
    if (!canNullify) {
      setLoadState("idle");
      setOptions(null);
      setSelectedAttackKey("");
      setSelectedTargetId("");
      setSelectedTargetEffectKey("");
      return;
    }
    void load();
    // `onLoadOptions` is the repository boundary supplied by the page. Encounter
    // identity/version is the observable invalidation contract for this view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canNullify, encounter.id, encounter.version, currentUserId, scopedParticipantId]);

  const selectedAttack = options?.attacks.find(
    (attack) => `${attack.powerId}:${attack.effectId}` === selectedAttackKey,
  );
  const selectedTarget = options?.targets.find(
    (target) => target.participantId === selectedTargetId,
  );
  const targetEffects = compatibleEffects(
    options,
    selectedTargetId,
    selectedAttack?.powerId ?? "",
  );
  const selectedTargetEffect = targetEffects.find(
    (effect) => effectKey(effect) === selectedTargetEffectKey,
  );
  const canSubmit =
    canNullify &&
    loadState === "ready" &&
    selectedAttack !== undefined &&
    selectedTarget !== undefined &&
    selectedTargetEffect !== undefined &&
    !isExecuting;

  const execute = async () => {
    if (
      !canSubmit ||
      !selectedAttack ||
      !selectedTarget ||
      !selectedTargetEffect
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedAttack.powerId,
        effectId: selectedAttack.effectId,
        targetId: selectedTarget.participantId,
        targetPowerId: selectedTargetEffect.powerId,
        targetEffectId: selectedTargetEffect.effectId,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Nulificar.",
      );
    }
  };

  return (
    <Card aria-labelledby="encounter-nullify-title">
      <CardHeader className="space-y-1">
        <CardTitle id="encounter-nullify-title" className="text-base">
          Nulificar
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Selecione uma Nulificar ordinária e um efeito compatível da ficha do
          alvo. A defesa, a oposição e a ação padrão são resolvidas no encontro.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {encounter.session && !isActiveUser && (
          <p className="text-sm text-muted-foreground">
            Aguardando seu turno para usar Nulificar.
          </p>
        )}

        {encounter.session && isActiveUser && standardActions <= 0 && (
          <p className="text-sm text-muted-foreground">
            Ação padrão já utilizada neste turno.
          </p>
        )}

        {canNullify && loadState === "loading" && (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando ações de Nulificar
          </p>
        )}

        {canNullify && loadState === "error" && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {loadError}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={load}>
              Tentar novamente
            </Button>
          </div>
        )}

        {canNullify &&
          loadState === "ready" &&
          options?.attacks.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhuma ação de Nulificar compatível
            </p>
          )}

        {canNullify &&
          loadState === "ready" &&
          options &&
          options.attacks.length > 0 &&
          options.targets.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum alvo com efeito compatível disponível.
            </p>
          )}

        {canNullify &&
          loadState === "ready" &&
          options &&
          options.attacks.length > 0 &&
          options.targets.length > 0 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="encounter-nullify-attack">Nulificar</Label>
                  <NativeSelect
                    id="encounter-nullify-attack"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedAttackKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      const nextKey = event.target.value;
                      const nextAttack = options.attacks.find(
                        (attack) =>
                          `${attack.powerId}:${attack.effectId}` === nextKey,
                      );
                      const nextEffects = compatibleEffects(
                        options,
                        selectedTargetId,
                        nextAttack?.powerId ?? "",
                      );
                      setSelectedAttackKey(nextKey);
                      setSelectedTargetEffectKey(
                        nextEffects.length === 1
                          ? effectKey(nextEffects[0])
                          : "",
                      );
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma ação</option>
                    {options.attacks.map((attack) => (
                      <option
                        key={`${attack.powerId}:${attack.effectId}`}
                        value={`${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · Nulificar {attack.rank} ·{" "}
                        {attack.resistance === "fortitude"
                          ? "Fortitude"
                          : "Vontade"}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-nullify-target">Alvo</Label>
                  <NativeSelect
                    id="encounter-nullify-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedTargetId}
                    disabled={isExecuting}
                    onChange={(event) => {
                      const nextTargetId = event.target.value;
                      const nextEffects = compatibleEffects(
                        options,
                        nextTargetId,
                        selectedAttack?.powerId ?? "",
                      );
                      setSelectedTargetId(nextTargetId);
                      setSelectedTargetEffectKey(
                        nextEffects.length === 1
                          ? effectKey(nextEffects[0])
                          : "",
                      );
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
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-nullify-target-effect">
                    Efeito alvo
                  </Label>
                  <NativeSelect
                    id="encounter-nullify-target-effect"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedTargetEffectKey}
                    disabled={isExecuting || targetEffects.length === 0}
                    onChange={(event) => {
                      setSelectedTargetEffectKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um efeito</option>
                    {targetEffects.map((effect) => (
                      <option key={effectKey(effect)} value={effectKey(effect)}>
                        {effect.label} · graduação {effect.rank}
                        {requiresBroad(effect, selectedAttack?.powerId ?? "")
                          ? " · Amplo"
                          : ""}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>

              <Button type="button" disabled={!canSubmit} onClick={execute}>
                {isExecuting ? "Resolvendo Nulificar…" : "Usar Nulificar"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Nulificar padrão, à distância e
                instantânea, com descritor declarado e um efeito não Inato da
                ficha do alvo. Amplo depende da autorização do mestre do
                encontro.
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
            <p className="text-muted-foreground">
              Efeito alvo: {lastSummary.targetEffect.label} · graduação{" "}
              {lastSummary.targetEffect.rank} · resistência{" "}
              {lastSummary.targetResistance}.
            </p>
            {lastSummary.counter && (
              <p className="text-muted-foreground">
                Oposição {lastSummary.counter.firstTotal} contra{" "}
                {lastSummary.counter.secondTotal}.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

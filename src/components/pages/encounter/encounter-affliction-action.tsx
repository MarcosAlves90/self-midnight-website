"use client";

import { canUseEncounterMinionRoutine } from "@/modules/encounter-state/domain/takedown";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { SpatialAssessmentNote, areaTargetStatus } from "./spatial-result-label";
import type { AttackTradeoffChoice } from "@/modules/advantages/domain/attack-tradeoff";
import { ATTACK_TRADEOFF_UNSUPPORTED_PROFILE, getAttackTradeoffStance } from "@/modules/session-state/domain/attack-tradeoff-stance";
import { EncounterAttackTradeoffControls } from "./encounter-attack-tradeoff-controls";
import { getEncounterActorParticipantId } from "./encounter-ui";
import { useEffect, useState } from "react";
import type {
  EncounterAfflictionAttackSummary,
  EncounterAfflictionAreaSummary,
  EncounterAfflictionMultiattackSummary,
  EncounterAfflictionSecondarySummary,
  EncounterAfflictionSplitSummary,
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
  ) => Promise<
    | EncounterAfflictionAttackSummary
    | EncounterAfflictionAreaSummary
    | EncounterAfflictionMultiattackSummary
    | EncounterAfflictionSecondarySummary
    | EncounterAfflictionSplitSummary
  >;
}

type EncounterAfflictionSummary =
  | EncounterAfflictionAttackSummary
  | EncounterAfflictionAreaSummary
  | EncounterAfflictionMultiattackSummary
  | EncounterAfflictionSecondarySummary
  | EncounterAfflictionSplitSummary;

function isMultiattackSummary(
  summary: EncounterAfflictionSummary,
): summary is EncounterAfflictionMultiattackSummary {
  return "mode" in summary && summary.mode === "multiattack";
}

function isAreaSummary(
  summary: EncounterAfflictionSummary,
): summary is EncounterAfflictionAreaSummary {
  return "mode" in summary && summary.mode === "area-perception";
}

function isSplitSummary(
  summary: EncounterAfflictionSummary,
): summary is EncounterAfflictionSplitSummary {
  return "mode" in summary && summary.mode === "split";
}

function isSecondarySummary(
  summary: EncounterAfflictionSummary,
): summary is EncounterAfflictionSecondarySummary {
  return "mode" in summary && summary.mode === "secondary";
}

function splitRankForTarget(
  summary: EncounterAfflictionSummary,
  targetId: string,
): number | undefined {
  if (!isSplitSummary(summary)) return undefined;
  return summary.attacks.find((attack) => attack.targetId === targetId)?.rank;
}

function splitRanksFor(rank: number, targetCount: number): number[] {
  if (targetCount < 1) return [];
  const base = Math.floor(rank / targetCount);
  const remainder = rank % targetCount;
  return Array.from(
    { length: targetCount },
    (_, index) => base + (index < remainder ? 1 : 0),
  );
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
  if (isAreaSummary(summary)) {
    const selected = summary.targets.filter((target) => target.selected);
    const resisted = selected.filter((target) => target.outcome === "resisted");
    const failed = selected.filter((target) => target.outcome === "failed");
    const immune = selected.filter((target) => target.outcome === "immune").length;
    return `Área resolvida em ${selected.length} alvo(s): ${resisted.length} resistiu(iram), ${failed.length} condição(ões) aplicada(s).${immune ? ` ${immune} imune(s) ao medo.` : ""}`;
  }
  if (isMultiattackSummary(summary) || isSplitSummary(summary)) {
    const hits = summary.attacks.filter(
      (attack) => attack.outcome === "hit",
    ).length;
    const automaticFailures = summary.attacks.filter(
      (attack) => attack.outcome === "automatic-failure",
    ).length;
    return `${summary.attacks.length} alvos resolvidos: ${hits} acerto(s), ${automaticFailures} falha(s) automática(s).`;
  }
  if (summary.outcome === "miss") return "A Aflição errou o alvo.";
  if ("immuneBy" in summary && summary.immuneBy === "fearless")
    return "Impassível: o alvo é imune a esta Aflição de medo.";
  if ("immuneBy" in summary && summary.immuneBy === "immunity") return "O alvo é imune a esta Aflição.";
  if (!summary.resistance)
    return "A Aflição acertou sem resistência registrada.";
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
  const [options, setOptions] =
    useState<EncounterAfflictionAttackOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedAttackKey, setSelectedAttackKey] = useState("");
  const [attackTradeoff, setAttackTradeoff] = useState<AttackTradeoffChoice>();
  const activeTradeoff = getAttackTradeoffStance(encounter.session, encounter.state.activeParticipantId ?? undefined);
  const [selectedPowerAttackPenalty, setSelectedPowerAttackPenalty] =
    useState(0);
  const [selectedTargetId, setSelectedTargetId] = useState("");
  const [selectedTargetIds, setSelectedTargetIds] = useState<string[]>([]);
  const [selectedTargetRanks, setSelectedTargetRanks] = useState<number[]>([]);
  const [originX, setOriginX] = useState(0);
  const [originY, setOriginY] = useState(0);
  const [lastSummary, setLastSummary] =
    useState<EncounterAfflictionSummary | null>(null);

  const actorParticipantId = getEncounterActorParticipantId(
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
  const canAfflict =
    encounter.session !== undefined && isActiveUser && standardActions > 0;

  const load = async () => {
    setLoadState("loading");
    setLoadError(null);
    setActionError(null);
    try {
      const next = await onLoadOptions();
      setOptions(next);
      setSelectedPowerAttackPenalty(next.activePowerAttackPenalty ?? 0);
      setSelectedAttackKey((current) => {
        const availableKeys = [
          ...next.attacks.map(
            (attack) =>
              `single:${attack.powerId}:${attack.effectId}${attack.mountedVehicleAssetId ? ":mounted" : ""}`,
          ),
          ...next.multiattacks.map(
            (attack) => `multi:${attack.powerId}:${attack.effectId}`,
          ),
          ...next.splits.map(
            (attack) => `split:${attack.powerId}:${attack.effectId}`,
          ),
          ...next.secondaries.map(
            (attack) => `secondary:${attack.powerId}:${attack.effectId}`,
          ),
          ...next.areaPerceptions.map(
            (attack) => `area:${attack.powerId}:${attack.effectId}`,
          ),
        ];
        if (current && availableKeys.includes(current)) {
          return current;
        }
        return availableKeys.length === 1 ? availableKeys[0] : "";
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
      setSelectedTargetRanks([]);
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
      setSelectedPowerAttackPenalty(0);
      setSelectedTargetId("");
      setSelectedTargetIds([]);
      setSelectedTargetRanks([]);
      return;
    }
    void load();
    // The page provides a repository boundary. Encounter identity/version is
    // the observable invalidation contract for attack options.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAfflict, encounter.id, encounter.version, currentUserId]);

  const selectedAttack = options?.attacks.find(
    (attack) =>
      `single:${attack.powerId}:${attack.effectId}${attack.mountedVehicleAssetId ? ":mounted" : ""}` ===
      selectedAttackKey,
  );
  const selectedMultiattack = options?.multiattacks.find(
    (attack) =>
      `multi:${attack.powerId}:${attack.effectId}` === selectedAttackKey,
  );
  const selectedSplit = options?.splits.find(
    (attack) =>
      `split:${attack.powerId}:${attack.effectId}` === selectedAttackKey,
  );
  const selectedSecondary = options?.secondaries.find(
    (attack) =>
      `secondary:${attack.powerId}:${attack.effectId}` === selectedAttackKey,
  );
  const selectedArea = options?.areaPerceptions.find(
    (attack) =>
      `area:${attack.powerId}:${attack.effectId}` === selectedAttackKey,
  );
  const activePowerAttackPenalty = options?.activePowerAttackPenalty;
  const hasActivePowerAttack = activePowerAttackPenalty !== undefined;
  const selectedPowerRank =
    selectedAttack?.rank ??
    selectedMultiattack?.rank ??
    selectedSplit?.rank ??
    0;
  const effectiveAfflictionRank =
    selectedPowerRank +
    (activePowerAttackPenalty ?? selectedPowerAttackPenalty);
  const maxSelectablePowerAttackPenalty = Math.min(
    options?.maxPowerAttackPenalty ?? 2,
    selectedPowerRank,
  );
  const visiblePowerAttackMaximum = Math.max(
    maxSelectablePowerAttackPenalty,
    activePowerAttackPenalty ?? 0,
  );
  const split = selectedSplit;
  const maxSplitTargets = split
    ? Math.min(split.maxTargets, effectiveAfflictionRank)
    : 0;
  const selectedSplitRanks = selectedSplit
    ? selectedTargetIds.map(
        (_, index) =>
          selectedTargetRanks[index] ??
          splitRanksFor(effectiveAfflictionRank, selectedTargetIds.length)[
            index
          ],
      )
    : [];
  const selectedSplitRanksValid =
    selectedSplit !== undefined &&
    selectedSplitRanks.length >= 2 &&
    selectedTargetIds.length <= maxSplitTargets &&
    selectedSplitRanks.every((rank) => Number.isInteger(rank) && rank >= 1) &&
    selectedSplitRanks.reduce((total, rank) => total + rank, 0) ===
      effectiveAfflictionRank;
  const blockedTradeoffProfile = Boolean(activeTradeoff) && Boolean(selectedMultiattack || selectedSplit || selectedSecondary || selectedAttack?.mountedVehicleAssetId);
  const canSubmit =
    !blockedTradeoffProfile &&
    canAfflict &&
    loadState === "ready" &&
    ((selectedAttack !== undefined && selectedTargetId !== "") ||
      (selectedSecondary !== undefined && selectedTargetId !== "") ||
      (selectedMultiattack !== undefined && selectedTargetIds.length >= 2) ||
      (selectedSplit !== undefined && selectedSplitRanksValid) ||
      (selectedArea !== undefined &&
        options !== null &&
        options.areaTargets.length > 0 &&
        Number.isSafeInteger(originX) &&
        Number.isSafeInteger(originY))) &&
    !isExecuting;

  const routineAvailable = canSubmit && !!actorParticipantId && selectedAttack !== undefined && selectedAttack.mountedVehicleAssetId === undefined &&
    !attackTradeoff && !activeTradeoff && selectedPowerAttackPenalty === 0 &&
    canUseEncounterMinionRoutine(encounter.state, actorParticipantId, selectedTargetId);

  const execute = async (minionRoutine = false) => {
    if (
      !canSubmit || (minionRoutine && !routineAvailable) ||
      (!selectedAttack &&
        !selectedSecondary &&
        !selectedMultiattack &&
        !selectedSplit &&
        !selectedArea)
    )
      return;
    setActionError(null);
    try {
      const summary = selectedArea
        ? await onExecute({
            mode: "area-perception",
            powerId: selectedArea.powerId,
            effectId: selectedArea.effectId,
            geometry: {
              shape: "burst",
              origin: { x: originX, y: originY },
            },
            perception: {
              sense: selectedArea.perceptionSense,
              originPerceived: true,
              targetEvidence: (options?.areaTargets ?? []).map((target) => ({
                targetId: target.participantId,
                sense: selectedArea.perceptionSense,
                targetPointPerceived: true as const,
              })),
            },
          })
        : selectedSecondary
          ? await onExecute({
              mode: "secondary",
              powerId: selectedSecondary.powerId,
              effectId: selectedSecondary.effectId,
              targetId: selectedTargetId,
            })
          : selectedMultiattack
            ? await onExecute({
                mode: "multiattack",
                powerId: selectedMultiattack.powerId,
                effectId: selectedMultiattack.effectId,
                targetIds: selectedTargetIds,
                powerAttackPenalty: selectedPowerAttackPenalty,
              })
            : selectedSplit
              ? await onExecute({
                  mode: "split",
                  powerId: selectedSplit.powerId,
                  effectId: selectedSplit.effectId,
                  targetIds: selectedTargetIds,
                  targetRanks: selectedSplitRanks,
                  powerAttackPenalty: selectedPowerAttackPenalty,
                })
              : await onExecute({
                  powerId: selectedAttack!.powerId,
                  effectId: selectedAttack!.effectId,
                  ...(selectedAttack!.mountedVehicleAssetId === undefined
                    ? {}
                    : {
                        mountedVehicleAssetId:
                          selectedAttack!.mountedVehicleAssetId,
                      }),
                  targetId: selectedTargetId,
                  ...(minionRoutine ? { minionRoutineVersion: encounter.version } : {}),
                  powerAttackPenalty: selectedPowerAttackPenalty,
              ...(attackTradeoff && !activeTradeoff && selectedAttack!.mountedVehicleAssetId === undefined ? { attackTradeoff, attackTradeoffVersion: encounter.version } : {}),
                });
      setLastSummary(summary);
      await load();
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
          options.secondaries.length === 0 &&
          options.multiattacks.length === 0 &&
          options.splits.length === 0 &&
          options.areaPerceptions.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhuma Aflição compatível
            </p>
          )}

        {canAfflict &&
          loadState === "ready" &&
          options &&
          (options.attacks.length > 0 ||
            options.secondaries.length > 0 ||
            options.multiattacks.length > 0 ||
            options.splits.length > 0 ||
            options.areaPerceptions.length > 0) &&
          options.targets.length === 0 &&
          options.areaTargets.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum alvo com ficha disponível.
            </p>
          )}

        {canAfflict &&
          loadState === "ready" &&
          options &&
          (options.attacks.length > 0 ||
            options.secondaries.length > 0 ||
            options.multiattacks.length > 0 ||
            options.splits.length > 0 ||
            options.areaPerceptions.length > 0) &&
          (options.targets.length > 0 || options.areaTargets.length > 0) && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-affliction-attack">Aflição</Label>
                  <NativeSelect
                    id="encounter-affliction-attack"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedAttackKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      const nextKey = event.target.value;
                      setSelectedAttackKey(nextKey);
                      setSelectedPowerAttackPenalty(
                        options.activePowerAttackPenalty ?? 0,
                      );
                      const nextSplit = options.splits.find(
                        (attack) =>
                          `split:${attack.powerId}:${attack.effectId}` ===
                          nextKey,
                      );
                      if (nextSplit) {
                        const nextEffectiveRank =
                          nextSplit.rank +
                          (options.activePowerAttackPenalty ?? 0);
                        const maxTargets = Math.min(
                          nextSplit.maxTargets,
                          nextEffectiveRank,
                        );
                        const nextTargetIds =
                          selectedTargetIds.length >= 2
                            ? selectedTargetIds.slice(0, maxTargets)
                            : options.targets
                                .slice(0, maxTargets)
                                .map((target) => target.participantId);
                        setSelectedTargetIds(nextTargetIds);
                        setSelectedTargetRanks(
                          nextTargetIds.length >= 2
                            ? splitRanksFor(
                                nextEffectiveRank,
                                nextTargetIds.length,
                              )
                            : [],
                        );
                      } else {
                        setSelectedTargetRanks([]);
                      }
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Aflição</option>
                    {options.attacks.map((attack) => (
                      <option
                        key={`single:${attack.powerId}:${attack.effectId}${attack.mountedVehicleAssetId ? ":mounted" : ""}`}
                        value={`single:${attack.powerId}:${attack.effectId}${attack.mountedVehicleAssetId ? ":mounted" : ""}`}
                      >
                        {attack.label} · rank {attack.rank} ·{" "}
                        {attackRangeLabel(attack.range)} ·{" "}
                        {resistanceLabel(attack.resistance)}
                      </option>
                    ))}
                    {options.secondaries.map((attack) => (
                      <option
                        key={`secondary:${attack.powerId}:${attack.effectId}`}
                        value={`secondary:${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · rank {attack.rank} · Efeito Secundário
                        · {attackRangeLabel(attack.range)} ·{" "}
                        {resistanceLabel(attack.resistance)}
                      </option>
                    ))}
                    {options.multiattacks.map((attack) => (
                      <option
                        key={`multi:${attack.powerId}:${attack.effectId}`}
                        value={`multi:${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · rank {attack.rank} · Multiataque ·{" "}
                        {attackRangeLabel(attack.range)} ·{" "}
                        {resistanceLabel(attack.resistance)}
                      </option>
                    ))}
                    {options.splits.map((attack) => (
                      <option
                        key={`split:${attack.powerId}:${attack.effectId}`}
                        value={`split:${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · rank {attack.rank} · Dividido (
                        {attack.splitRank}) · {attackRangeLabel(attack.range)} ·{" "}
                        {resistanceLabel(attack.resistance)}
                      </option>
                    ))}
                    {options.areaPerceptions.map((attack) => (
                      <option
                        key={`area:${attack.powerId}:${attack.effectId}`}
                        value={`area:${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · rank {attack.rank} · Área Burst · Range
                        Perception · {resistanceLabel(attack.resistance)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                {selectedArea ? (
                  <div className="space-y-3 rounded-md border border-dashed p-3">
                    <p className="text-sm font-medium">
                      Área Burst por Range Perception
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Sentido: {selectedArea.perceptionSense}.{" "}
                      {selectedArea.perceptionBlockMode === "cover"
                        ? "Cobertura total"
                        : "Ocultação"}{" "}
                      é avaliada pelo servidor; sem teste de ataque ou Dodge.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="encounter-affliction-area-origin-x">
                          Origem X
                        </Label>
                        <Input
                          id="encounter-affliction-area-origin-x"
                          type="number"
                          step={1}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          value={originX}
                          disabled={isExecuting}
                          onChange={(event) =>
                            setOriginX(Number(event.target.value))
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="encounter-affliction-area-origin-y">
                          Origem Y
                        </Label>
                        <Input
                          id="encounter-affliction-area-origin-y"
                          type="number"
                          step={1}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          value={originY}
                          disabled={isExecuting}
                          onChange={(event) =>
                            setOriginY(Number(event.target.value))
                          }
                        />
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      O servidor deriva os participantes na explosão de 30 pés e
                      executa um salvamento normal por alvo selecionado.
                    </p>
                  </div>
                ) : selectedMultiattack || selectedSplit ? (
                  <div className="space-y-2">
                    <Label htmlFor="encounter-affliction-multi-target">
                      Alvos (selecione 2 ou mais)
                    </Label>
                    <select
                      id="encounter-affliction-multi-target"
                      multiple
                      size={Math.min(
                        Math.max(
                          selectedSplit
                            ? maxSplitTargets
                            : options.targets.length,
                          2,
                        ),
                        6,
                      )}
                      className="flex min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={selectedTargetIds}
                      disabled={isExecuting}
                      onChange={(event) => {
                        const selectedIds = Array.from(
                          event.target.selectedOptions,
                          (option) => option.value,
                        );
                        const maxTargets = selectedSplit
                          ? maxSplitTargets
                          : selectedIds.length;
                        setSelectedTargetIds(selectedIds.slice(0, maxTargets));
                        setSelectedTargetRanks(
                          selectedSplit
                            ? splitRanksFor(
                                effectiveAfflictionRank,
                                Math.min(selectedIds.length, maxTargets),
                              )
                            : [],
                        );
                        if (selectedIds.length > maxTargets) {
                          setActionError(
                            `Este poder pode atingir no máximo ${maxTargets} alvos com Dividido.`,
                          );
                        } else {
                          setActionError(null);
                        }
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
                    {selectedSplit && (
                      <div className="space-y-2 rounded-md border border-dashed p-3">
                        <p className="text-xs text-muted-foreground">
                          Distribua as {effectiveAfflictionRank} graduações
                          entre os alvos. Cada alvo precisa receber pelo menos
                          1.
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {selectedTargetIds.map((targetId, index) => (
                            <div key={targetId} className="space-y-1">
                              <Label
                                htmlFor={`encounter-affliction-split-rank-${targetId}`}
                              >
                                {options.targets.find(
                                  (target) => target.participantId === targetId,
                                )?.label ?? targetId}
                              </Label>
                              <Input
                                id={`encounter-affliction-split-rank-${targetId}`}
                                type="number"
                                min={1}
                                max={effectiveAfflictionRank}
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                value={selectedSplitRanks[index] ?? ""}
                                disabled={isExecuting}
                                onChange={(event) => {
                                  const nextRanks = [...selectedSplitRanks];
                                  nextRanks[index] = Number(event.target.value);
                                  setSelectedTargetRanks(nextRanks);
                                  setActionError(null);
                                }}
                              />
                            </div>
                          ))}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Total distribuído:{" "}
                          {selectedSplitRanks.reduce(
                            (total, rank) =>
                              total + (Number.isFinite(rank) ? rank : 0),
                            0,
                          )}{" "}
                          / {effectiveAfflictionRank}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="encounter-affliction-target">Alvo</Label>
                    <NativeSelect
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
                    </NativeSelect>
                  </div>
                )}
                {blockedTradeoffProfile && (
                  <p role="status" className="text-xs text-muted-foreground sm:col-span-2">
                    {ATTACK_TRADEOFF_UNSUPPORTED_PROFILE}
                  </p>
                )}
                {(selectedAttack || selectedMultiattack || selectedSplit) && (
                  <div className="space-y-2 sm:col-span-2">
                    {selectedAttack && selectedAttack.mountedVehicleAssetId === undefined && (
                      <EncounterAttackTradeoffControls
                        value={attackTradeoff}
                        active={activeTradeoff}
                  caps={options.attackTradeoffCaps}
                        onChange={setAttackTradeoff}
                        disabled={isExecuting || activePowerAttackPenalty !== undefined || selectedPowerAttackPenalty > 0}
                      />
                    )}
                    <Label htmlFor="encounter-affliction-power-attack">
                      Ataque Poderoso
                    </Label>
                    <NativeSelect
                      id="encounter-affliction-power-attack"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={
                        activePowerAttackPenalty ?? selectedPowerAttackPenalty
                      }
                      disabled={(Boolean(selectedAttack) && Boolean(attackTradeoff || activeTradeoff)) || blockedTradeoffProfile || isExecuting || hasActivePowerAttack}
                      onChange={(event) => {
                        const nextPenalty = Number(event.target.value);
                        setSelectedPowerAttackPenalty(nextPenalty);
                        if (selectedSplit) {
                          const nextEffectiveRank =
                            selectedSplit.rank + nextPenalty;
                          const nextMaxTargets = Math.min(
                            selectedSplit.maxTargets,
                            nextEffectiveRank,
                          );
                          const nextTargetIds = selectedTargetIds.slice(
                            0,
                            nextMaxTargets,
                          );
                          setSelectedTargetIds(nextTargetIds);
                          setSelectedTargetRanks(
                            nextTargetIds.length >= 2
                              ? splitRanksFor(
                                  nextEffectiveRank,
                                  nextTargetIds.length,
                                )
                              : [],
                          );
                        }
                        setActionError(null);
                      }}
                    >
                      {Array.from(
                        { length: visiblePowerAttackMaximum + 1 },
                        (_, penalty) => (
                          <option key={penalty} value={penalty}>
                            {penalty === 0
                              ? "Sem Ataque Poderoso"
                              : `−${penalty} no ataque / +${penalty} na graduação`}
                          </option>
                        ),
                      )}
                    </NativeSelect>
                    <p className="text-xs text-muted-foreground">
                      {hasActivePowerAttack
                        ? `Postura travada: −${activePowerAttackPenalty} no ataque e +${activePowerAttackPenalty} na graduação até o início do seu próximo turno.`
                        : selectedPowerAttackPenalty > 0
                          ? "A postura será declarada antes da rolagem e não poderá ser alterada até o próximo turno."
                          : "A graduação adicional da Aflição eleva também a CD de resistência."}
                    </p>
                  </div>
                )}
              </div>

              <Button type="button" disabled={!canSubmit} onClick={() => void execute()}>
                {isExecuting
                  ? "Resolvendo Aflição…"
                  : selectedArea
                    ? "Usar Aflição em Área"
                    : selectedSecondary
                      ? "Usar Aflição com Efeito Secundário"
                      : selectedMultiattack
                        ? "Usar Aflição Multiataque"
                        : selectedSplit
                          ? "Usar Aflição Dividida"
                          : "Usar Aflição"}
              </Button>
              {routineAvailable && <Button type="button" variant="outline" className="ml-2" onClick={() => void execute(true)}>
                Ataque de rotina (10 + bônus)
              </Button>}
              <p className="text-xs text-muted-foreground">
                Esta fatia cobre Aflição standard, corpo a corpo ou à distância,
                incluindo Efeito Secundário e Área Burst por Range Perception
                quando o poder atende ao contrato. Condições de primeiro e
                segundo grau tentam recuperação automaticamente ao fim do turno
                do alvo. Variantes de Área diferentes de Burst por Range
                Perception, Homing, Progressiva ou Concentração permanecem
                indisponíveis; Multiataque e Dividido usam seleção explícita de
                múltiplos alvos.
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
            {"spatialAssessment" in lastSummary && <SpatialAssessmentNote assessment={lastSummary.spatialAssessment} />}
            {isAreaSummary(lastSummary) ? (
              <div className="space-y-2">
                <p className="text-muted-foreground">
                  Origem ({lastSummary.origin.x}, {lastSummary.origin.y}) ·{" "}
                  explosão de {lastSummary.radiusFeet} pés ·{" "}
                  {lastSummary.perceptionBlockMode === "cover"
                    ? "Cobertura total"
                    : "Ocultação"}
                  .
                </p>
                {lastSummary.targets.map((target) => (
                  <div key={target.targetId} className="border-t pt-2">
                    <p className="font-medium">Alvo: {target.target.label}</p>
                    <p className="text-muted-foreground">
                      {target.outcome === "not-selected"
                        ? areaTargetStatus(target)
                        : target.outcome === "automatic-failure"
                          ? "Falha automática"
                          : target.outcome === "immune"
                            ? "Impassível: imune a esta Aflição de medo."
                            : target.outcome === "resisted"
                              ? "Resistiu à Aflição."
                            : "Condição aplicada."}{" "}
                      {target.outcome === "automatic-failure" && (
                        <>
                          (
                          {target.automaticFailure?.absentAbilities.join(
                            ", ",
                          ) ?? "habilidade ausente"}
                          ).
                        </>
                      )}{" "}
                      {target.resistance && (
                        <>
                          {resistanceLabel(target.resistance.save)}{" "}
                          {target.resistance.total} contra CD{" "}
                          {target.resistance.difficultyClass}.
                        </>
                      )}{" "}
                      {target.appliedStage === null ? (
                        "Nenhum grau aplicado."
                      ) : (
                        <>Grau aplicado: {target.appliedStage}.</>
                      )}{" "}
                      {target.target.conditions.length > 0 ? (
                        <>Condições: {target.target.conditions.join(", ")}.</>
                      ) : (
                        "Sem condições persistidas."
                      )}
                    </p>
                  </div>
                ))}
              </div>
            ) : isSecondarySummary(lastSummary) ? (
              <>
                <p className="text-muted-foreground">
                  Ataque {lastSummary.attackTotal} contra defesa{" "}
                  {lastSummary.defenseClass}
                  {lastSummary.criticalHit ? " · crítico" : ""}.
                </p>
                {lastSummary.resistance && (
                  <p className="text-muted-foreground">
                    {resistanceLabel(lastSummary.resistance.save)}{" "}
                    {lastSummary.resistance.total} contra CD{" "}
                    {lastSummary.resistance.difficultyClass}.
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
                <p className="text-muted-foreground">
                  {lastSummary.secondaryEffect
                    ? `Efeito Secundário agendado para ${lastSummary.secondaryEffect.dueTurnKey}.`
                    : "Nenhum Efeito Secundário agendado."}
                </p>
              </>
            ) : isMultiattackSummary(lastSummary) ||
              isSplitSummary(lastSummary) ? (
              <div className="space-y-2">
                {lastSummary.powerAttackPenalty !== undefined &&
                  lastSummary.effectiveAfflictionRank !== undefined && (
                    <p className="text-muted-foreground">
                      Ataque Poderoso −{lastSummary.powerAttackPenalty} / +
                      {lastSummary.powerAttackPenalty}; graduação efetiva{" "}
                      {lastSummary.effectiveAfflictionRank}.
                    </p>
                  )}
                {lastSummary.attacks.map((attack) => (
                  <div key={attack.targetId} className="border-t pt-2">
                    <p className="font-medium">Alvo: {attack.targetId}</p>
                    {splitRankForTarget(lastSummary, attack.targetId) !==
                      undefined && (
                      <p className="text-muted-foreground">
                        Graduações aplicadas:{" "}
                        {splitRankForTarget(lastSummary, attack.targetId)}
                      </p>
                    )}
                    <p className="text-muted-foreground">
                      {attack.outcome === "automatic-failure"
                        ? `Falha automática (${attack.automaticFailure?.absentAbilities.join(", ") ?? "habilidade ausente"}).`
                        : `Ataque ${attack.attackTotal} contra defesa ${attack.defenseClass}${attack.criticalHit ? " · crítico" : ""}.`}
                    </p>
                    {attack.resistance && (
                      <p className="text-muted-foreground">
                        {resistanceLabel(attack.resistance.save)}{" "}
                        {attack.resistance.total} contra CD{" "}
                        {attack.resistance.difficultyClass}.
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
                  Ataque {lastSummary.attackTotal} contra defesa{" "}
                  {lastSummary.defenseClass}
                  {lastSummary.criticalHit ? " · crítico" : ""}.
                </p>
                {lastSummary.powerAttackPenalty !== undefined &&
                  lastSummary.powerAttackPenalty > 0 && (
                    <p className="text-muted-foreground">
                      Ataque Poderoso −{lastSummary.powerAttackPenalty} / +
                      {lastSummary.powerAttackPenalty}; graduação efetiva{" "}
                      {lastSummary.effectiveAfflictionRank}.
                    </p>
                  )}
                {lastSummary.resistance && (
                  <p className="text-muted-foreground">
                    {resistanceLabel(lastSummary.resistance.save)}{" "}
                    {lastSummary.resistance.total} contra CD{" "}
                    {lastSummary.resistance.difficultyClass}.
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

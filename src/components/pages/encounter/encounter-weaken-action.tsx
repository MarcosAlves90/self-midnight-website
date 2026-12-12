"use client";

import { canUseEncounterMinionRoutine } from "@/modules/encounter-state/domain/takedown";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { SpatialAssessmentNote } from "./spatial-result-label";
import type { AttackTradeoffChoice } from "@/modules/advantages/domain/attack-tradeoff";
import { ATTACK_TRADEOFF_UNSUPPORTED_PROFILE, getAttackTradeoffStance } from "@/modules/session-state/domain/attack-tradeoff-stance";
import { EncounterAttackTradeoffControls } from "./encounter-attack-tradeoff-controls";
import { getEncounterActorParticipantId } from "./encounter-ui";
import { useEffect, useState } from "react";
import type {
  EncounterDocument,
  EncounterWeakenAttackOptions,
  ExecuteEncounterWeakenInput,
} from "@/services/repository/encounter-repo";
import type {
  EncounterWeakenAttackSummary,
  EncounterWeakenAttackRange,
  EncounterWeakenMultiattackSummary,
  EncounterWeakenSplitSummary,
} from "@/modules/encounter-session-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export interface EncounterWeakenActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  scopedParticipantId?: string;
  isExecuting?: boolean;
  onLoadOptions: () => Promise<EncounterWeakenAttackOptions>;
  onExecute: (
    input: ExecuteEncounterWeakenInput,
  ) => Promise<
    | EncounterWeakenAttackSummary
    | EncounterWeakenMultiattackSummary
    | EncounterWeakenSplitSummary
  >;
}

type LoadState = "idle" | "loading" | "ready" | "error";
type EncounterWeakenSummary =
  | EncounterWeakenAttackSummary
  | EncounterWeakenMultiattackSummary
  | EncounterWeakenSplitSummary;

function isMultiattackSummary(
  summary: EncounterWeakenSummary,
): summary is EncounterWeakenMultiattackSummary {
  return "mode" in summary && summary.mode === "multiattack";
}

function isSplitSummary(
  summary: EncounterWeakenSummary,
): summary is EncounterWeakenSplitSummary {
  return "mode" in summary && summary.mode === "split";
}

function splitRankForTarget(
  summary: EncounterWeakenSummary,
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

function outcomeLabel(summary: EncounterWeakenSummary): string {
  if (isMultiattackSummary(summary) || isSplitSummary(summary)) {
    const hits = summary.attacks.filter(
      (attack) => attack.outcome === "hit",
    ).length;
    const automaticFailures = summary.attacks.filter(
      (attack) => attack.outcome === "automatic-failure",
    ).length;
    return `${summary.attacks.length} alvos resolvidos: ${hits} acerto(s), ${automaticFailures} falha(s) automática(s).`;
  }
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
  scopedParticipantId,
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
  const [selectedTargetIds, setSelectedTargetIds] = useState<string[]>([]);
  const [selectedTargetRanks, setSelectedTargetRanks] = useState<number[]>([]);
  const [attackTradeoff, setAttackTradeoff] = useState<AttackTradeoffChoice>();
  const activeTradeoff = getAttackTradeoffStance(encounter.session, encounter.state.activeParticipantId ?? undefined);
  const [selectedPowerAttackPenalty, setSelectedPowerAttackPenalty] =
    useState(0);
  const [lastSummary, setLastSummary] = useState<EncounterWeakenSummary | null>(
    null,
  );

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
        const availableKeys = [
          ...next.attacks.map(
            (attack) => `single:${attack.powerId}:${attack.effectId}`,
          ),
          ...next.multiattacks.map(
            (attack) => `multi:${attack.powerId}:${attack.effectId}`,
          ),
          ...next.splits.map(
            (attack) => `split:${attack.powerId}:${attack.effectId}`,
          ),
        ];
        if (current && availableKeys.includes(current)) {
          return current;
        }
        return availableKeys.length === 1 ? availableKeys[0] : "";
      });
      setSelectedTargetId((current) =>
        current &&
        next.targets.some((target) => target.participantId === current)
          ? current
          : (next.targets[0]?.participantId ?? ""),
      );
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
      setSelectedTargetIds([]);
      setSelectedTargetRanks([]);
      return;
    }
    void load();
    // `onLoadOptions` is a repository boundary supplied by the page. Encounter
    // identity/version is the observable invalidation contract for this view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAttack, encounter.id, encounter.version, currentUserId, scopedParticipantId]);

  const selectedAttack = options?.attacks.find(
    (attack) =>
      `single:${attack.powerId}:${attack.effectId}` === selectedAttackKey,
  );
  const selectedMultiattack = options?.multiattacks.find(
    (attack) =>
      `multi:${attack.powerId}:${attack.effectId}` === selectedAttackKey,
  );
  const selectedSplit = options?.splits.find(
    (attack) =>
      `split:${attack.powerId}:${attack.effectId}` === selectedAttackKey,
  );
  const selectedSplitEffectiveRank = selectedSplit
    ? selectedSplit.rank + selectedPowerAttackPenalty
    : 0;
  const selectedSplitMaxTargets = selectedSplit
    ? Math.min(selectedSplit.maxTargets, selectedSplitEffectiveRank)
    : 0;
  const selectedSplitRanks = selectedSplit
    ? selectedTargetIds.map(
        (_, index) =>
          selectedTargetRanks[index] ??
          splitRanksFor(selectedSplitEffectiveRank, selectedTargetIds.length)[
            index
          ],
      )
    : [];
  const selectedSplitRanksValid =
    selectedSplit !== undefined &&
    selectedSplitRanks.length >= 2 &&
    selectedSplitRanks.every((rank) => Number.isInteger(rank) && rank >= 1) &&
    selectedSplitRanks.reduce((total, rank) => total + rank, 0) ===
      selectedSplitEffectiveRank;
  const activePowerAttackPenalty = options?.activePowerAttackPenalty;
  const selectedPowerRank =
    selectedAttack?.rank ??
    selectedMultiattack?.rank ??
    selectedSplit?.rank ??
    0;
  const maxPowerAttackPenalty = Math.max(
    0,
    Math.min(options?.maxPowerAttackPenalty ?? 2, selectedPowerRank),
  );
  useEffect(() => {
    setSelectedPowerAttackPenalty(
      (current) =>
        activePowerAttackPenalty ??
        Math.min(Math.max(current, 0), maxPowerAttackPenalty),
    );
  }, [activePowerAttackPenalty, maxPowerAttackPenalty, selectedAttackKey]);
  const powerAttackSelectionValid =
    Number.isInteger(selectedPowerAttackPenalty) &&
    selectedPowerAttackPenalty >= 0 &&
    selectedPowerAttackPenalty <= maxPowerAttackPenalty;
  const blockedTradeoffProfile = Boolean(activeTradeoff) && Boolean(selectedMultiattack || selectedSplit);
  const canSubmit =
    !blockedTradeoffProfile &&
    canAttack &&
    loadState === "ready" &&
    powerAttackSelectionValid &&
    ((selectedAttack !== undefined && selectedTargetId !== "") ||
      (selectedMultiattack !== undefined && selectedTargetIds.length >= 2) ||
      (selectedSplit !== undefined && selectedSplitRanksValid)) &&
    !isExecuting;

  const routineAvailable = canSubmit && !!actorParticipantId && selectedAttack !== undefined &&
    !attackTradeoff && !activeTradeoff && selectedPowerAttackPenalty === 0 &&
    canUseEncounterMinionRoutine(encounter.state, actorParticipantId, selectedTargetId);

  const execute = async (minionRoutine = false) => {
    if (
      !canSubmit || (minionRoutine && !routineAvailable) ||
      (!selectedAttack && !selectedMultiattack && !selectedSplit)
    )
      return;
    setActionError(null);
    try {
      const summary = selectedMultiattack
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
              targetId: selectedTargetId,
              ...(minionRoutine ? { minionRoutineVersion: encounter.version } : {}),
              powerAttackPenalty: selectedPowerAttackPenalty,
              ...(attackTradeoff && !activeTradeoff ? { attackTradeoff, attackTradeoffVersion: encounter.version } : {}),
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
          options &&
          options.attacks.length === 0 &&
          options.multiattacks.length === 0 &&
          options.splits.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum ataque de Enfraquecer compatível
            </p>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          (options.attacks.length > 0 ||
            options.multiattacks.length > 0 ||
            options.splits.length > 0) &&
          options.targets.length > 0 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-weaken-attack">Ataque</Label>
                  <NativeSelect
                    id="encounter-weaken-attack"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedAttackKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      const nextKey = event.target.value;
                      setSelectedAttackKey(nextKey);
                      const nextSplit = options.splits.find(
                        (attack) =>
                          `split:${attack.powerId}:${attack.effectId}` ===
                          nextKey,
                      );
                      if (nextSplit) {
                        const nextPowerAttackPenalty =
                          activePowerAttackPenalty ??
                          Math.min(
                            selectedPowerAttackPenalty,
                            Math.min(
                              options.maxPowerAttackPenalty ?? 2,
                              nextSplit.rank,
                            ),
                          );
                        const nextEffectiveRank =
                          nextSplit.rank + nextPowerAttackPenalty;
                        const maxTargets = Math.min(
                          nextSplit.maxTargets,
                          nextEffectiveRank,
                        );
                        setSelectedPowerAttackPenalty(nextPowerAttackPenalty);
                        const nextTargetIds =
                          selectedTargetIds.length >= 2
                            ? selectedTargetIds.slice(0, maxTargets)
                            : options.targets
                                .slice(0, maxTargets)
                                .map((target) => target.participantId);
                        setSelectedTargetIds(nextTargetIds);
                        setSelectedTargetRanks(
                          splitRanksFor(
                            nextEffectiveRank,
                            nextTargetIds.length,
                          ),
                        );
                      } else {
                        setSelectedTargetRanks([]);
                      }
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um ataque</option>
                    {options.attacks.map((attack) => (
                      <option
                        key={`single:${attack.powerId}:${attack.effectId}`}
                        value={`single:${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · Enfraquecer {attack.targetTrait}{" "}
                        {attack.rank} · {attackRangeLabel(attack.range)} ·{" "}
                        {resistanceLabel(attack.resistance)}
                      </option>
                    ))}
                    {options.multiattacks.map((attack) => (
                      <option
                        key={`multi:${attack.powerId}:${attack.effectId}`}
                        value={`multi:${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · Enfraquecer {attack.targetTrait}{" "}
                        {attack.rank} · Multiataque ·{" "}
                        {attackRangeLabel(attack.range)} ·{" "}
                        {resistanceLabel(attack.resistance)}
                      </option>
                    ))}
                    {options.splits.map((attack) => (
                      <option
                        key={`split:${attack.powerId}:${attack.effectId}`}
                        value={`split:${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · Enfraquecer {attack.targetTrait}{" "}
                        {attack.rank} · Dividido ({attack.splitRank}) ·{" "}
                        {attackRangeLabel(attack.range)} ·{" "}
                        {resistanceLabel(attack.resistance)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                {selectedMultiattack || selectedSplit ? (
                  <div className="space-y-2">
                    <Label htmlFor="encounter-weaken-multi-target">
                      Alvos (selecione 2 ou mais)
                    </Label>
                    <select
                      id="encounter-weaken-multi-target"
                      multiple
                      size={Math.min(
                        Math.max(
                          selectedSplit
                            ? selectedSplitMaxTargets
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
                          ? selectedSplitMaxTargets
                          : selectedIds.length;
                        setSelectedTargetIds(selectedIds.slice(0, maxTargets));
                        setSelectedTargetRanks(
                          selectedSplit
                            ? splitRanksFor(
                                selectedSplit.rank + selectedPowerAttackPenalty,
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
                          Distribua as {selectedSplitEffectiveRank} graduações
                          entre os alvos. Cada alvo precisa receber pelo menos
                          1.
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {selectedTargetIds.map((targetId, index) => (
                            <div key={targetId} className="space-y-1">
                              <Label
                                htmlFor={`encounter-weaken-split-rank-${targetId}`}
                              >
                                {options.targets.find(
                                  (target) => target.participantId === targetId,
                                )?.label ?? targetId}
                              </Label>
                              <Input
                                id={`encounter-weaken-split-rank-${targetId}`}
                                type="number"
                                min={1}
                                max={selectedSplitEffectiveRank}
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
                          / {selectedSplitEffectiveRank}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="encounter-weaken-target">Alvo</Label>
                    <NativeSelect
                      id="encounter-weaken-target"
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
              </div>
              {(selectedAttack || selectedMultiattack || selectedSplit) && (
                <div className="space-y-2">
                  {selectedAttack && (
                    <EncounterAttackTradeoffControls
                      value={attackTradeoff}
                      active={activeTradeoff}
                  caps={options.attackTradeoffCaps}
                      onChange={setAttackTradeoff}
                      disabled={isExecuting || activePowerAttackPenalty !== undefined || selectedPowerAttackPenalty > 0}
                    />
                  )}
                  {blockedTradeoffProfile && (
                    <p role="status" className="text-xs text-muted-foreground">
                      {ATTACK_TRADEOFF_UNSUPPORTED_PROFILE}
                    </p>
                  )}
                  <Label htmlFor="encounter-weaken-power-attack">
                    Ataque Poderoso
                  </Label>
                  <NativeSelect
                    id="encounter-weaken-power-attack"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedPowerAttackPenalty}
                    disabled={
                      (Boolean(selectedAttack) && Boolean(attackTradeoff || activeTradeoff)) || blockedTradeoffProfile || isExecuting || activePowerAttackPenalty !== undefined
                    }
                    onChange={(event) => {
                      const nextPenalty = Number(event.target.value);
                      setSelectedPowerAttackPenalty(nextPenalty);
                      if (selectedSplit) {
                        const effectiveRank = selectedSplit.rank + nextPenalty;
                        const maxTargets = Math.min(
                          selectedSplit.maxTargets,
                          effectiveRank,
                        );
                        const nextTargetIds = selectedTargetIds.slice(
                          0,
                          maxTargets,
                        );
                        setSelectedTargetIds(nextTargetIds);
                        setSelectedTargetRanks(
                          splitRanksFor(effectiveRank, nextTargetIds.length),
                        );
                      }
                    }}
                  >
                    {Array.from(
                      { length: maxPowerAttackPenalty + 1 },
                      (_, penalty) => (
                        <option key={penalty} value={penalty}>
                          {penalty === 0
                            ? "Sem Ataque Poderoso"
                            : `−${penalty} no ataque / +${penalty} na graduação`}
                        </option>
                      ),
                    )}
                    {activePowerAttackPenalty !== undefined &&
                      activePowerAttackPenalty > maxPowerAttackPenalty && (
                        <option value={activePowerAttackPenalty}>
                          Postura ativa: −{activePowerAttackPenalty} / +
                          {activePowerAttackPenalty}
                        </option>
                      )}
                  </NativeSelect>
                  <p className="text-xs text-muted-foreground">
                    {activePowerAttackPenalty !== undefined
                      ? "Postura mantida até o início do próximo turno; a seleção não pode ser alterada."
                      : "O servidor valida o bônus disponível e a graduação antes de rolar. Esta seleção vale para o ataque escolhido."}
                  </p>
                  {!powerAttackSelectionValid && (
                    <p role="alert" className="text-sm text-destructive">
                      A seleção ou postura ativa excede o limite deste ataque.
                      Escolha outro poder compatível ou aguarde o próximo turno.
                    </p>
                  )}
                </div>
              )}
              <Button type="button" onClick={() => void execute()} disabled={!canSubmit}>
                {isExecuting
                  ? "Resolvendo Enfraquecer…"
                  : selectedMultiattack
                    ? "Usar Enfraquecer Multiataque"
                    : selectedSplit
                      ? "Usar Enfraquecer Dividido"
                      : "Usar Enfraquecer"}
              </Button>
              {routineAvailable && <Button type="button" variant="outline" className="ml-2" onClick={() => void execute(true)}>
                Ataque de rotina (10 + bônus)
              </Button>}
              {selectedMultiattack && (
                <p className="text-xs text-muted-foreground">
                  Cada alvo recebe uma rolagem independente com a penalidade
                  canônica pelo total de alvos; a resistência só é rolada após
                  um acerto.
                </p>
              )}
              {selectedSplit && (
                <p className="text-xs text-muted-foreground">
                  Cada alvo recebe uma rolagem independente com a graduação
                  distribuída; a resistência só é rolada após um acerto.
                </p>
              )}
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          (options.attacks.length > 0 ||
            options.multiattacks.length > 0 ||
            options.splits.length > 0) &&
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
            <p className="font-medium">{outcomeLabel(lastSummary)}</p>
            {"spatialAssessment" in lastSummary && <SpatialAssessmentNote assessment={lastSummary.spatialAssessment} />}
            {isMultiattackSummary(lastSummary) ||
            isSplitSummary(lastSummary) ? (
              <div className="space-y-2">
                {lastSummary.powerAttackPenalty !== undefined && (
                  <p>
                    Ataque Poderoso: −{lastSummary.powerAttackPenalty} no ataque
                    / +{lastSummary.powerAttackPenalty} na graduação; graduação
                    efetiva de Enfraquecer: {lastSummary.effectiveWeakenRank}.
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
                      Perda aplicada: {attack.lostPoints} ponto(s) em{" "}
                      {attack.target.traitId}; estado enfraquecido:{" "}
                      {attack.target.weakenedPoints} ponto(s).
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <p>
                  Perda aplicada: {lastSummary.lostPoints} ponto(s) em{" "}
                  {lastSummary.target.traitId}.
                </p>
                {lastSummary.powerAttackPenalty !== undefined &&
                  lastSummary.powerAttackPenalty > 0 && (
                    <p>
                      Ataque Poderoso: −{lastSummary.powerAttackPenalty} no
                      ataque / +{lastSummary.powerAttackPenalty} na graduação;
                      graduação efetiva de Enfraquecer:{" "}
                      {lastSummary.effectiveWeakenRank}.
                    </p>
                  )}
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
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

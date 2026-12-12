"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { getEncounterActorParticipantId } from "./encounter-ui";
import { useEffect, useMemo, useState } from "react";
import type { TeamAttackMemberRole } from "@/modules/combat-resolution";
import type { EncounterTeamWeakenSummary } from "@/modules/encounter-session-state";
import type {
  EncounterDocument,
  EncounterTeamWeakenAttackOptions,
  ExecuteEncounterTeamWeakenInput,
} from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export interface EncounterTeamWeakenActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  scopedParticipantId?: string;
  isExecuting?: boolean;
  onLoadOptions: () => Promise<EncounterTeamWeakenAttackOptions>;
  onExecute: (
    input: ExecuteEncounterTeamWeakenInput,
  ) => Promise<EncounterTeamWeakenSummary>;
}

type LoadState = "idle" | "loading" | "ready" | "error";

interface MemberSelection {
  attackKey: string;
  role: TeamAttackMemberRole;
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível carregar o Team Attack com Enfraquecer.";
}

function attackRangeLabel(range: "close" | "ranged"): string {
  return range === "close" ? "Corpo a corpo" : "À distância";
}

function outcomeLabel(summary: EncounterTeamWeakenSummary): string {
  if (summary.outcome === "miss") return "O Team Attack não acertou o alvo.";
  if (summary.automaticFailure) {
    return "O alvo não possui a habilidade de resistência; o efeito não foi aplicado.";
  }
  if (!summary.resistance)
    return "O Team Attack acertou sem exigir resistência.";
  return summary.resistance.outcome === "resisted"
    ? "O alvo resistiu ao Enfraquecer combinado."
    : `O alvo perdeu ${summary.lostPoints} ponto(s) no traço selecionado.`;
}

export function EncounterTeamWeakenAction({
  encounter,
  currentUserId,
  scopedParticipantId,
  isExecuting = false,
  onLoadOptions,
  onExecute,
}: EncounterTeamWeakenActionProps) {
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [options, setOptions] =
    useState<EncounterTeamWeakenAttackOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedTargetId, setSelectedTargetId] = useState("");
  const [selections, setSelections] = useState<Record<string, MemberSelection>>(
    {},
  );
  const [lastSummary, setLastSummary] =
    useState<EncounterTeamWeakenSummary | null>(null);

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
  const canAttack =
    encounter.session !== undefined && isActiveUser && standardActions > 0;

  const load = async () => {
    setLoadState("loading");
    setLoadError(null);
    setActionError(null);
    try {
      const next = await onLoadOptions();
      if (scopedParticipantId && next.actorId !== scopedParticipantId) throw new Error("As ações desta ficha não estão disponíveis.");
      setOptions(next);
      setSelectedTargetId((current) =>
        current &&
        next.targets.some((target) => target.participantId === current)
          ? current
          : next.targets.length === 1
            ? next.targets[0].participantId
            : "",
      );
      setSelections((current) => {
        const nextSelections: Record<string, MemberSelection> = {};
        for (const participant of next.participants) {
          const existing = current[participant.participantId];
          const attack = participant.attacks.find(
            (candidate) =>
              `${candidate.powerId}:${candidate.effectId}` ===
              existing?.attackKey,
          );
          if (attack) {
            nextSelections[participant.participantId] = {
              attackKey: existing!.attackKey,
              role: existing!.role,
            };
          }
        }
        if (Object.keys(nextSelections).length < 2) {
          const [main, support] = next.participants.filter(
            (participant) => participant.attacks.length > 0,
          );
          if (main) {
            nextSelections[main.participantId] = {
              attackKey: `${main.attacks[0].powerId}:${main.attacks[0].effectId}`,
              role: "main",
            };
          }
          if (support) {
            nextSelections[support.participantId] = {
              attackKey: `${support.attacks[0].powerId}:${support.attacks[0].effectId}`,
              role: "support",
            };
          }
        }
        return nextSelections;
      });
      setLoadState("ready");
    } catch (cause) {
      setOptions(null);
      setLoadError(errorMessage(cause));
      setLoadState("error");
    }
  };

  useEffect(() => {
    if (!canAttack) {
      setLoadState("idle");
      setOptions(null);
      setSelectedTargetId("");
      setSelections({});
      return;
    }
    void load();
    // Encounter identity/version is the observable invalidation contract.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAttack, encounter.id, encounter.version, currentUserId, scopedParticipantId]);

  const selectedMembers = useMemo(() => {
    if (!options) return [];
    return options.participants.flatMap((participant) => {
      if (participant.participantId === selectedTargetId) return [];
      const selection = selections[participant.participantId];
      if (!selection) return [];
      const attack = participant.attacks.find(
        (candidate) =>
          `${candidate.powerId}:${candidate.effectId}` === selection.attackKey,
      );
      if (!attack) return [];
      return [
        {
          participantId: participant.participantId,
          powerId: attack.powerId,
          effectId: attack.effectId,
          role: selection.role,
        },
      ];
    });
  }, [options, selectedTargetId, selections]);

  const mainCount = selectedMembers.filter(
    (member) => member.role === "main",
  ).length;
  const canSubmit =
    canAttack &&
    loadState === "ready" &&
    selectedTargetId !== "" &&
    selectedMembers.length >= 2 &&
    mainCount === 1 &&
    !isExecuting;

  const updateSelection = (
    participantId: string,
    patch: Partial<MemberSelection>,
  ) => {
    setSelections((current) => ({
      ...current,
      [participantId]: {
        attackKey: current[participantId]?.attackKey ?? "",
        role: current[participantId]?.role ?? "support",
        ...patch,
      },
    }));
    setActionError(null);
  };

  const execute = async () => {
    if (!canSubmit) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        targetId: selectedTargetId,
        members: selectedMembers,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o Team Attack com Enfraquecer.",
      );
    }
  };

  return (
    <Card aria-labelledby="encounter-team-weaken-title">
      <CardHeader className="space-y-1">
        <CardTitle id="encounter-team-weaken-title" className="text-base">
          Team Attack · Enfraquecer
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Escolha participantes que Adiaram, um ataque de Enfraquecer por ficha
          e um único membro principal. O motor calcula o bônus e a resistência.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {encounter.session && !isActiveUser && (
          <p className="text-sm text-muted-foreground">
            Aguardando o participante ativo iniciar o Team Attack.
          </p>
        )}
        {encounter.session && isActiveUser && standardActions <= 0 && (
          <p className="text-sm text-muted-foreground">
            Ação padrão já utilizada neste turno.
          </p>
        )}
        {canAttack && loadState === "loading" && (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando participantes e ataques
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
          options.participants.filter(
            (participant) => participant.attacks.length > 0,
          ).length < 2 && (
            <p className="text-sm text-muted-foreground">
              São necessárias duas fichas com ataques de Enfraquecer
              compatíveis.
            </p>
          )}

        {canAttack && loadState === "ready" && options && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="encounter-team-weaken-target">Alvo</Label>
              <NativeSelect
                id="encounter-team-weaken-target"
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

            <div className="space-y-3">
              {options.participants.map((participant) => {
                const selection = selections[participant.participantId] ?? {
                  attackKey: "",
                  role: "support" as const,
                };
                return (
                  <div
                    key={participant.participantId}
                    className="grid gap-3 rounded-lg border bg-muted/20 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                  >
                    <div className="space-y-2">
                      <Label
                        htmlFor={`team-weaken-attack-${participant.participantId}`}
                      >
                        {participant.label}
                      </Label>
                      <NativeSelect
                        id={`team-weaken-attack-${participant.participantId}`}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={selection.attackKey}
                        disabled={
                          isExecuting ||
                          participant.participantId === selectedTargetId
                        }
                        onChange={(event) =>
                          updateSelection(participant.participantId, {
                            attackKey: event.target.value,
                          })
                        }
                      >
                        <option value="">Não participa</option>
                        {participant.attacks.map((attack) => (
                          <option
                            key={`${attack.powerId}:${attack.effectId}`}
                            value={`${attack.powerId}:${attack.effectId}`}
                          >
                            {attack.label} · Enfraquecer {attack.rank} ·{" "}
                            {attack.targetTrait} ·{" "}
                            {attackRangeLabel(attack.range)}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                    <div className="space-y-2">
                      <Label
                        htmlFor={`team-weaken-role-${participant.participantId}`}
                      >
                        Papel
                      </Label>
                      <NativeSelect
                        id={`team-weaken-role-${participant.participantId}`}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={selection.role}
                        disabled={
                          isExecuting ||
                          participant.participantId === selectedTargetId
                        }
                        onChange={(event) =>
                          updateSelection(participant.participantId, {
                            role: event.target.value as TeamAttackMemberRole,
                          })
                        }
                      >
                        <option value="main">Principal</option>
                        <option value="support">Apoio</option>
                      </NativeSelect>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {participant.isActive
                        ? "Turno atual"
                        : participant.isDelayed
                          ? "Adiado nesta rodada"
                          : "Disponível"}
                    </p>
                  </div>
                );
              })}
            </div>

            <Button type="button" disabled={!canSubmit} onClick={execute}>
              {isExecuting ? "Resolvendo Team Attack…" : "Executar Team Attack"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Esta fatia aceita apenas Enfraquecer instantâneo padrão, corpo a
              corpo ou à distância. Variantes avançadas permanecem
              indisponíveis.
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
              Bônus de Team Attack: +{lastSummary.bonus}.{" "}
              {lastSummary.members
                .map((member) => `${member.participantId}: ${member.outcome}`)
                .join(" · ")}
              {lastSummary.criticalHit ? " · crítico principal" : ""}.
            </p>
            {lastSummary.resistance && (
              <p className="text-muted-foreground">
                Resistência {lastSummary.resistance.total} contra CD{" "}
                {lastSummary.resistance.difficultyClass}.
              </p>
            )}
            <p className="text-muted-foreground">
              Traço {lastSummary.target.traitId}:{" "}
              {lastSummary.target.weakenedPoints}/
              {lastSummary.target.weakenedMaximum} ponto(s) enfraquecido(s).
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

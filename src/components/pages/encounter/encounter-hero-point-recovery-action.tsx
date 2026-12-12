"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useId, useState } from "react";
import { isLocalMode } from "@/lib/runtime-mode";
import { resolveTabletopGmHeroRecoverySheet } from "@/lib/tabletop-account-client";
import { canOfferTabletopHeroRecovery } from "@/modules/encounter-state/application/tabletop-hero-recovery";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  getEncounterParticipantUserId,
  type EncounterEventCommand,
} from "@/modules/encounter-state";
import { isHeroPointRecoverableConditionId } from "@/modules/hero-point-uses";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export interface EncounterHeroPointRecoveryActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  participantId: string;
  scoped?: boolean;
  isExecuting?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
}

function messageFor(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : "";
  if (message.includes("hero points balance is empty")) {
    return "Esta ficha não tem Hero Points disponíveis.";
  }
  if (message.includes("condition instance must exist")) {
    return "A condição selecionada não está mais ativa. Atualize o encontro e tente novamente.";
  }
  return message || "Não foi possível recuperar a condição com Hero Point.";
}

function outcomeFor(conditionId: string, label: string): string {
  if (conditionId === "exausto" || conditionId === "exhausted") {
    return `${label} reduzido a Fatigado.`;
  }
  if (conditionId === "abatido" || conditionId === "staggered") {
    return `${label} reduzido a Impedido.`;
  }
  return `${label} removida.`;
}

export function EncounterHeroPointRecoveryAction({
  encounter,
  currentUserId,
  participantId,
  scoped = false,
  isExecuting = false,
  onApplyEvent,
}: EncounterHeroPointRecoveryActionProps) {
  const cardTitle = useId();
  const [selectedConditionId, setSelectedConditionId] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastOutcome, setLastOutcome] = useState<string | null>(null);
  const scope = scoped && !isLocalMode && canOfferTabletopHeroRecovery(encounter, participantId)
    ? JSON.stringify([encounter.id, encounter.version, currentUserId, participantId]) : null;
  const [approved, setApproved] = useState<string>();
  useEffect(() => {
    if (!scope) return;
    const controller = new AbortController();
    void resolveTabletopGmHeroRecoverySheet(encounter.id, participantId, encounter.version, controller.signal)
      .then((id) => { if (!controller.signal.aborted) setApproved(id === participantId ? scope : undefined); },
        () => { if (!controller.signal.aborted) setApproved(undefined); });
    return () => controller.abort();
  }, [scope, encounter.id, encounter.version, participantId]);
  const participant = encounter.state.participants[participantId];
  const sessionParticipant = encounter.session?.participants[participantId];
  const isOwner =
    participant !== undefined &&
    participant.kind !== "object" &&
    (getEncounterParticipantUserId(participant) === currentUserId || (scoped && !!scope && approved === scope));
  const recoverableConditions = (sessionParticipant?.conditions ?? []).filter(
    (condition) => isHeroPointRecoverableConditionId(condition.conditionId),
  );
  const selectedCondition =
    recoverableConditions.find(
      (condition) => condition.id === selectedConditionId,
    ) ?? recoverableConditions[0];
  const heroPoints = sessionParticipant?.heroPoints ?? 1;
  const canExecute =
    isOwner &&
    sessionParticipant !== undefined &&
    sessionParticipant.kind !== "object" &&
    heroPoints > 0 &&
    selectedCondition !== undefined &&
    !isExecuting;

  const submit = async () => {
    if (!canExecute || !selectedCondition) return;
    setActionError(null);
    setLastOutcome(null);
    try {
      await onApplyEvent({
        type: "recover-hero-point",
        participantId,
        conditionInstanceId: selectedCondition.id,
        ...(scoped ? { expectedVersion: encounter.version } : {}),
      });
      setLastOutcome(
        `${outcomeFor(selectedCondition.conditionId, selectedCondition.label)} 1 Hero Point gasto.`,
      );
    } catch (cause) {
      setActionError(messageFor(cause));
    }
  };

  if (scoped && (!scope || !isOwner)) return null;
  return (
    <Card aria-labelledby={cardTitle}>
      <CardHeader className="space-y-1">
        <CardTitle
          id={cardTitle}
          className="text-base"
        >
          Recuperação com Hero Point
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Como reação, gaste 1 Hero Point sem gastar uma ação: remova Tonto,
          Fatigado ou Atordoado; Exausto passa a Fatigado; Abatido passa a
          Impedido.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {!isOwner && (
          <p role="alert" className="text-sm text-destructive">
            Só a pessoa dona desta ficha pode gastar seus Hero Points.
          </p>
        )}
        {isOwner && !sessionParticipant && (
          <p role="alert" className="text-sm text-destructive">
            Este encontro não possui estado de combate persistido.
          </p>
        )}
        {isOwner && sessionParticipant && (
          <>
            <p className="text-sm" aria-live="polite">
              Hero Points disponíveis: {heroPoints}
            </p>
            {recoverableConditions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Esta ficha não tem uma condição recuperável por Hero Point.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="encounter-hero-point-recovery-condition">
                    Condição
                  </Label>
                  <NativeSelect
                    id="encounter-hero-point-recovery-condition"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedCondition?.id ?? ""}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedConditionId(event.target.value);
                      setLastOutcome(null);
                      setActionError(null);
                    }}
                  >
                    {recoverableConditions.map((condition) => (
                      <option key={condition.id} value={condition.id}>
                        {condition.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <Button
                  type="button"
                  disabled={!canExecute}
                  onClick={() => void submit()}
                >
                  {isExecuting
                    ? "Aplicando…"
                    : "Gastar 1 Hero Point e recuperar"}
                </Button>
                {heroPoints === 0 && (
                  <p className="text-sm text-muted-foreground">
                    Não há Hero Points disponíveis para esta recuperação.
                  </p>
                )}
              </div>
            )}
          </>
        )}
        {actionError && (
          <p role="alert" className="text-sm text-destructive">
            {actionError}
          </p>
        )}
        {lastOutcome && (
          <p role="status" className="text-sm text-primary">
            {lastOutcome}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

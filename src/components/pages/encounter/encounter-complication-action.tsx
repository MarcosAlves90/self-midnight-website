"use client";

import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type {
  EncounterComplicationExecution,
  EncounterComplicationOptions,
  EncounterDocument,
  EncounterHeroPointGrantExecution,
  EncounterHeroPointGrantSource,
  ExecuteEncounterHeroPointGrantInput,
  ExecuteEncounterComplicationInput,
} from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export interface EncounterComplicationActionProps {
  targetParticipantId?: string;
  encounter: {
    id: string;
    version: number;
  };
  isExecuting?: boolean;
  onLoadOptions: () => Promise<EncounterComplicationOptions>;
  onExecute: (
    input: ExecuteEncounterComplicationInput,
  ) => Promise<EncounterComplicationExecution>;
}

type LoadState = "idle" | "loading" | "ready" | "error";

let fallbackOccurrenceSequence = 0;

function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível carregar as complicações do encontro.";
}

function createOccurrenceId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `complication:${crypto.randomUUID()}`;
  }
  fallbackOccurrenceSequence += 1;
  return `complication:${Date.now()}:${fallbackOccurrenceSequence}`;
}

export function EncounterComplicationAction({
  encounter,
  targetParticipantId,
  isExecuting = false,
  onLoadOptions,
  onExecute,
}: EncounterComplicationActionProps) {
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [options, setOptions] = useState<EncounterComplicationOptions | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedParticipantId, setSelectedParticipantId] = useState("");
  const [selectedComplicationId, setSelectedComplicationId] = useState("");
  const [description, setDescription] = useState("");
  const [lastExecution, setLastExecution] =
    useState<EncounterComplicationExecution | null>(null);
  const pendingOccurrenceId = useRef<string | null>(null);

  const load = async () => {
    setLoadState("loading");
    setLoadError(null);
    setActionError(null);
    try {
      const loaded = await onLoadOptions();
      const next = targetParticipantId ? { ...loaded, targets: loaded.targets.filter((target) => target.participantId === targetParticipantId) } : loaded;
      setOptions(next);
      const nextTargetId = next.targets.some(
        (target) => target.participantId === selectedParticipantId,
      )
        ? selectedParticipantId
        : (next.targets[0]?.participantId ?? "");
      const nextTarget = next.targets.find(
        (target) => target.participantId === nextTargetId,
      );
      const nextComplicationId = nextTarget?.complications.some(
        (complication) => complication.id === selectedComplicationId,
      )
        ? selectedComplicationId
        : (nextTarget?.complications[0]?.id ?? "");
      setSelectedParticipantId(nextTargetId);
      setSelectedComplicationId(nextComplicationId);
      setLoadState("ready");
    } catch (cause) {
      setOptions(null);
      setLoadError(errorMessage(cause));
      setLoadState("error");
    }
  };

  useEffect(() => {
    void load();
    // The repository boundary is invalidated by encounter identity/version.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encounter.id, encounter.version]);

  const selectedTarget = options?.targets.find(
    (target) => target.participantId === selectedParticipantId,
  );
  const selectedComplication = selectedTarget?.complications.find(
    (complication) => complication.id === selectedComplicationId,
  );
  const canExecute =
    selectedTarget !== undefined &&
    selectedComplication !== undefined &&
    description.trim() !== "" &&
    !isExecuting;

  const submit = async () => {
    if (!selectedTarget || !selectedComplication || !canExecute) return;
    setActionError(null);
    pendingOccurrenceId.current ??= createOccurrenceId();
    try {
      const execution = await onExecute({
        occurrenceId: pendingOccurrenceId.current,
        participantId: selectedTarget.participantId,
        complicationId: selectedComplication.id,
        description: description.trim(),
      });
      pendingOccurrenceId.current = null;
      setDescription("");
      setLastExecution(execution);
    } catch (cause) {
      setActionError(errorMessage(cause));
    }
  };

  return (
    <Card aria-labelledby="encounter-complication-title">
      <CardHeader className="space-y-1">
        <CardTitle id="encounter-complication-title" className="text-base">
          Complicação / lesão duradoura
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          O GM registra quando uma lesão significativa entra em jogo como
          complicação. A ocorrência concede 1 Hero Point ao personagem; não há
          trilha automática de lesão nem alteração permanente da ficha.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {loadState === "loading" && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Consultando complicações das fichas vinculadas…
          </p>
        )}

        {loadState === "error" && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {loadError}
            </p>
            <Button type="button" variant="outline" onClick={() => void load()}>
              Tentar novamente
            </Button>
          </div>
        )}

        {loadState === "ready" && options && options.targets.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhum personagem com complicação válida está disponível neste
            encontro.
          </p>
        )}

        {loadState === "ready" && options && options.targets.length > 0 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="encounter-complication-target">Personagem</Label>
              <NativeSelect
                id="encounter-complication-target"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={selectedParticipantId}
                disabled={isExecuting}
                onChange={(event) => {
                  const nextParticipantId = event.target.value;
                  const nextTarget = options.targets.find(
                    (target) => target.participantId === nextParticipantId,
                  );
                  setSelectedParticipantId(nextParticipantId);
                  setSelectedComplicationId(
                    nextTarget?.complications[0]?.id ?? "",
                  );
                  setLastExecution(null);
                  setActionError(null);
                  pendingOccurrenceId.current = null;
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
              </NativeSelect>
            </div>

            <div className="space-y-2">
              <Label htmlFor="encounter-complication-definition">
                Complicação permanente
              </Label>
              <NativeSelect
                id="encounter-complication-definition"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={selectedComplicationId}
                disabled={isExecuting || !selectedTarget}
                onChange={(event) => {
                  setSelectedComplicationId(event.target.value);
                  setLastExecution(null);
                  setActionError(null);
                  pendingOccurrenceId.current = null;
                }}
              >
                {selectedTarget?.complications.map((complication) => (
                  <option key={complication.id} value={complication.id}>
                    {complication.name}
                  </option>
                ))}
              </NativeSelect>
            </div>

            {selectedComplication && (
              <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-3 text-sm">
                <p className="font-medium">{selectedComplication.name}</p>
                <p className="mt-1 text-muted-foreground">
                  {selectedComplication.description}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="encounter-complication-description">
                O que entrou em jogo?
              </Label>
              <Textarea
                id="encounter-complication-description"
                className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={description}
                disabled={isExecuting}
                placeholder="Descreva a consequência narrativa da cena."
                onChange={(event) => {
                  setDescription(event.target.value);
                  setLastExecution(null);
                  setActionError(null);
                  pendingOccurrenceId.current = null;
                }}
              />
            </div>

            <Button
              type="button"
              disabled={!canExecute}
              onClick={() => void submit()}
            >
              {isExecuting
                ? "Registrando…"
                : "Registrar complicação e conceder 1 Hero Point"}
            </Button>
          </div>
        )}

        {actionError && (
          <p role="alert" className="text-sm text-destructive">
            {actionError}
          </p>
        )}

        {lastExecution && (
          <div
            role="status"
            className="space-y-1 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">
              {lastExecution.duplicate
                ? "Ocorrência já registrada; nenhum Hero Point adicional foi concedido."
                : "Complicação registrada; 1 Hero Point concedido."}
            </p>
            <p className="text-muted-foreground">
              {lastExecution.occurrence.complicationName}:{" "}
              {lastExecution.occurrence.description}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export interface EncounterHeroPointGrantActionProps {
  targetParticipantId?: string;
  encounter: EncounterDocument;
  isExecuting?: boolean;
  onExecute: (
    input: ExecuteEncounterHeroPointGrantInput,
  ) => Promise<EncounterHeroPointGrantExecution>;
}

let fallbackHeroPointGrantSequence = 0;

function createHeroPointGrantOccurrenceId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `hero-point-grant:${crypto.randomUUID()}`;
  }
  fallbackHeroPointGrantSequence += 1;
  return `hero-point-grant:${Date.now()}:${fallbackHeroPointGrantSequence}`;
}

function heroPointGrantErrorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível conceder o Hero Point.";
}

export function EncounterHeroPointGrantAction({
  encounter,
  targetParticipantId,
  isExecuting = false,
  onExecute,
}: EncounterHeroPointGrantActionProps) {
  const targets = useMemo(
    () =>
      Object.values(encounter.state.participants).flatMap((participant) => {
        const sessionParticipant =
          encounter.session?.participants[participant.id];
        if (
          (targetParticipantId && participant.id !== targetParticipantId) ||
          participant.kind === "object" ||
          !sessionParticipant ||
          sessionParticipant.kind === "object"
        ) {
          return [];
        }
        return [
          {
            participantId: participant.id,
            label: participant.label,
          },
        ];
      }),
    [encounter, targetParticipantId],
  );
  const [selectedParticipantId, setSelectedParticipantId] = useState("");
  const [source, setSource] =
    useState<EncounterHeroPointGrantSource>("act-of-heroism");
  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastExecution, setLastExecution] = useState<{
    execution: EncounterHeroPointGrantExecution;
    participantLabel: string;
    sourceLabel: string;
  } | null>(null);
  const pendingOccurrenceId = useRef<string | null>(null);

  useEffect(() => {
    if (
      !targets.some((target) => target.participantId === selectedParticipantId)
    ) {
      setSelectedParticipantId(targets[0]?.participantId ?? "");
    }
  }, [encounter.id, encounter.version, selectedParticipantId, targets]);

  const selectedTarget = targets.find(
    (target) => target.participantId === selectedParticipantId,
  );
  const canExecute =
    selectedTarget !== undefined && reason.trim() !== "" && !isExecuting;
  const sourceLabel =
    source === "act-of-heroism" ? "Ato de heroísmo" : "Interpretação";

  const resetPendingGrant = () => {
    pendingOccurrenceId.current = null;
    setActionError(null);
    setLastExecution(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTarget || !canExecute) return;
    setActionError(null);
    pendingOccurrenceId.current ??= createHeroPointGrantOccurrenceId();
    try {
      const execution = await onExecute({
        occurrenceId: pendingOccurrenceId.current,
        participantId: selectedTarget.participantId,
        source,
        reason: reason.trim(),
      });
      pendingOccurrenceId.current = null;
      setReason("");
      setLastExecution({
        execution,
        participantLabel: selectedTarget.label,
        sourceLabel,
      });
    } catch (cause) {
      setActionError(heroPointGrantErrorMessage(cause));
    }
  };

  return (
    <Card aria-labelledby="encounter-hero-point-grant-title">
      <CardHeader className="space-y-1">
        <CardTitle id="encounter-hero-point-grant-title" className="text-base">
          Concessão de Hero Point
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          O GM decide quando um ato de heroísmo ou uma interpretação merece 1
          Hero Point. A concessão é sempre manual; não ocorre automaticamente ao
          fim da cena.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {targets.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum personagem com estado de Hero Point está disponível neste
            encontro.
          </p>
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            <div className="space-y-2">
              <Label htmlFor="encounter-hero-point-grant-target">
                Personagem
              </Label>
              <NativeSelect
                id="encounter-hero-point-grant-target"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={selectedParticipantId}
                disabled={isExecuting || Boolean(targetParticipantId)}
                onChange={(event) => {
                  setSelectedParticipantId(event.target.value);
                  resetPendingGrant();
                }}
              >
                {targets.map((target) => (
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
              <Label htmlFor="encounter-hero-point-grant-source">Fonte</Label>
              <NativeSelect
                id="encounter-hero-point-grant-source"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={source}
                disabled={isExecuting}
                onChange={(event) => {
                  setSource(
                    event.target.value as EncounterHeroPointGrantSource,
                  );
                  resetPendingGrant();
                }}
              >
                <option value="act-of-heroism">Ato de heroísmo</option>
                <option value="roleplaying">Interpretação</option>
              </NativeSelect>
            </div>

            <div className="space-y-2">
              <Label htmlFor="encounter-hero-point-grant-reason">
                Motivo da concessão
              </Label>
              <Textarea
                id="encounter-hero-point-grant-reason"
                className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={reason}
                disabled={isExecuting}
                placeholder="Descreva o feito ou a interpretação que justificou o ponto."
                onChange={(event) => {
                  setReason(event.target.value);
                  resetPendingGrant();
                }}
              />
            </div>

            <Button type="submit" disabled={!canExecute}>
              {isExecuting ? "Concedendo…" : "Conceder 1 Hero Point"}
            </Button>
          </form>
        )}

        {actionError && (
          <p role="alert" className="text-sm text-destructive">
            {actionError}
          </p>
        )}

        {lastExecution && (
          <div
            role="status"
            className="space-y-1 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">
              {lastExecution.execution.duplicate
                ? "Concessão já registrada; nenhum Hero Point adicional foi concedido."
                : "1 Hero Point concedido."}
            </p>
            <p className="text-muted-foreground">
              {lastExecution.sourceLabel} para {lastExecution.participantLabel}:{" "}
              {lastExecution.execution.grant.reason}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import type {
  EncounterEvent,
  EncounterLineOfEffectBlocker,
  EncounterPosition,
} from "@/modules/encounter-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EncounterSpatialPositionProps {
  encounter: EncounterDocument;
  isAdministrator: boolean;
  isApplying?: boolean;
  onApplyEvent: (event: EncounterEvent) => Promise<void>;
}

interface PositionDraft {
  x: string;
  y: string;
}

interface LineOfEffectBlockerDraft {
  id: string;
  startX: string;
  startY: string;
  endX: string;
  endY: string;
}

interface PerceptionBlockerDraft {
  participantId: string;
  sense: string;
}

const EMPTY_BLOCKER_DRAFT: LineOfEffectBlockerDraft = {
  id: "",
  startX: "",
  startY: "",
  endX: "",
  endY: "",
};

const EMPTY_PERCEPTION_BLOCKER_DRAFT: PerceptionBlockerDraft = {
  participantId: "",
  sense: "",
};

function draftsFromEncounter(
  encounter: EncounterDocument,
): Record<string, PositionDraft> {
  return Object.fromEntries(
    encounter.state.initiativeOrder.map((participantId) => {
      const position = encounter.state.participants[participantId]?.position;
      return [
        participantId,
        position === undefined
          ? { x: "", y: "" }
          : { x: String(position.x), y: String(position.y) },
      ];
    }),
  );
}

function formatPosition(position: EncounterPosition | undefined): string {
  return position === undefined
    ? "posição não definida"
    : "x: " + position.x + " pés · y: " + position.y + " pés";
}

function isSafeCoordinate(value: number): boolean {
  return Number.isSafeInteger(value);
}

function parseSafeCoordinate(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return isSafeCoordinate(parsed) ? parsed : null;
}

function formatBlocker(blocker: EncounterLineOfEffectBlocker): string {
  return (
    "(" +
    blocker.start.x +
    ", " +
    blocker.start.y +
    ") → (" +
    blocker.end.x +
    ", " +
    blocker.end.y +
    ")"
  );
}

export function EncounterSpatialPosition({
  encounter,
  isAdministrator,
  isApplying = false,
  onApplyEvent,
}: EncounterSpatialPositionProps) {
  const [drafts, setDrafts] = useState(() => draftsFromEncounter(encounter));
  const [validationError, setValidationError] = useState<string | null>(null);
  const [blockerDraft, setBlockerDraft] =
    useState<LineOfEffectBlockerDraft>(EMPTY_BLOCKER_DRAFT);
  const [perceptionBlockerDraft, setPerceptionBlockerDraft] =
    useState<PerceptionBlockerDraft>(EMPTY_PERCEPTION_BLOCKER_DRAFT);
  const lineOfEffectBlockers = encounter.state.lineOfEffectBlockers ?? [];
  const perceptionBlockers = encounter.state.perceptionBlockers ?? [];

  const participantIds =
    encounter.state.initiativeOrder.length > 0
      ? encounter.state.initiativeOrder
      : Object.keys(encounter.state.participants);

  const updateDraft = (
    participantId: string,
    field: keyof PositionDraft,
    value: string,
  ) => {
    setDrafts((current) => ({
      ...current,
      [participantId]: {
        ...(current[participantId] ?? { x: "", y: "" }),
        [field]: value,
      },
    }));
  };

  const savePosition = (
    event: FormEvent<HTMLFormElement>,
    participantId: string,
  ) => {
    event.preventDefault();
    const draft = drafts[participantId] ?? { x: "", y: "" };
    const x = Number(draft.x);
    const y = Number(draft.y);
    if (!isSafeCoordinate(x) || !isSafeCoordinate(y)) {
      setValidationError(
        "Informe coordenadas inteiras e seguras para salvar a posição.",
      );
      return;
    }
    setValidationError(null);
    void onApplyEvent({
      type: "set-position",
      participantId,
      position: { x, y },
    });
  };

  const clearPosition = (participantId: string) => {
    setValidationError(null);
    void onApplyEvent({
      type: "set-position",
      participantId,
      position: null,
    });
  };

  const updateBlockerDraft = (
    field: keyof LineOfEffectBlockerDraft,
    value: string,
  ) => {
    setBlockerDraft((current) => ({ ...current, [field]: value }));
  };

  const saveBlocker = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const id = blockerDraft.id.trim();
    const startX = parseSafeCoordinate(blockerDraft.startX);
    const startY = parseSafeCoordinate(blockerDraft.startY);
    const endX = parseSafeCoordinate(blockerDraft.endX);
    const endY = parseSafeCoordinate(blockerDraft.endY);
    if (
      !id ||
      startX === null ||
      startY === null ||
      endX === null ||
      endY === null
    ) {
      setValidationError(
        "Informe um identificador e quatro coordenadas inteiras e seguras para salvar a barreira.",
      );
      return;
    }
    if (startX === endX && startY === endY) {
      setValidationError(
        "Os pontos inicial e final da barreira precisam ser diferentes.",
      );
      return;
    }
    setValidationError(null);
    void onApplyEvent({
      type: "add-line-of-effect-blocker",
      blocker: {
        id,
        start: { x: startX, y: startY },
        end: { x: endX, y: endY },
      },
    });
    setBlockerDraft(EMPTY_BLOCKER_DRAFT);
  };

  const clearBlocker = (blockerId: string) => {
    setValidationError(null);
    void onApplyEvent({
      type: "remove-line-of-effect-blocker",
      blockerId,
    });
  };

  const updatePerceptionBlockerDraft = (
    field: keyof PerceptionBlockerDraft,
    value: string,
  ) => {
    setPerceptionBlockerDraft((current) => ({ ...current, [field]: value }));
  };

  const savePerceptionBlocker = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const participantId = perceptionBlockerDraft.participantId.trim();
    const sense = perceptionBlockerDraft.sense.trim();
    if (!participantId || !sense) {
      setValidationError(
        "Selecione um participante e informe um sentido não vazio para bloquear a percepção.",
      );
      return;
    }
    setValidationError(null);
    void onApplyEvent({
      type: "add-perception-blocker",
      participantId,
      sense,
    });
    setPerceptionBlockerDraft(EMPTY_PERCEPTION_BLOCKER_DRAFT);
  };

  const clearPerceptionBlocker = (participantId: string, sense: string) => {
    setValidationError(null);
    void onApplyEvent({
      type: "remove-perception-blocker",
      participantId,
      sense,
    });
  };

  return (
    <Card aria-labelledby="encounter-spatial-position-title">
      <CardHeader>
        <CardTitle id="encounter-spatial-position-title">
          Coordenadas espaciais
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Posições persistidas em coordenadas em pés para cada participante.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {validationError && (
          <p role="alert" className="text-sm text-destructive">
            {validationError}
          </p>
        )}
        {participantIds.map((participantId) => {
          const participant = encounter.state.participants[participantId];
          if (!participant) return null;
          const draft = drafts[participantId] ?? { x: "", y: "" };
          return (
            <div
              key={participant.id}
              className="rounded-lg border border-border/60 p-3"
            >
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <p className="font-medium">{participant.label}</p>
                <p className="text-sm text-muted-foreground">
                  {formatPosition(participant.position)}
                </p>
              </div>
              {isAdministrator && (
                <form
                  className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"
                  onSubmit={(event) => savePosition(event, participant.id)}
                >
                  <div className="space-y-1">
                    <Label htmlFor={"position-x-" + participant.id}>
                      X (pés)
                    </Label>
                    <Input
                      id={"position-x-" + participant.id}
                      type="number"
                      step="1"
                      value={draft.x}
                      onChange={(event) =>
                        updateDraft(participant.id, "x", event.target.value)
                      }
                      disabled={isApplying}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={"position-y-" + participant.id}>
                      Y (pés)
                    </Label>
                    <Input
                      id={"position-y-" + participant.id}
                      type="number"
                      step="1"
                      value={draft.y}
                      onChange={(event) =>
                        updateDraft(participant.id, "y", event.target.value)
                      }
                      disabled={isApplying}
                    />
                  </div>
                  <Button type="submit" disabled={isApplying}>
                    Salvar posição
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isApplying || participant.position === undefined}
                    onClick={() => clearPosition(participant.id)}
                  >
                    Limpar posição
                  </Button>
                </form>
              )}
            </div>
          );
        })}
        <div
          className="space-y-3 border-t border-border/60 pt-3"
          aria-labelledby="encounter-line-of-effect-title"
        >
          <div>
            <p id="encounter-line-of-effect-title" className="font-medium">
              Barreiras de linha de efeito
            </p>
            <p className="text-sm text-muted-foreground">
              Segmentos sólidos persistidos. Um Burst não alcança um alvo quando
              a linha entre a origem e a posição dele cruza uma barreira.
            </p>
          </div>
          {lineOfEffectBlockers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma barreira configurada.
            </p>
          ) : (
            <div className="space-y-2">
              {lineOfEffectBlockers.map((blocker) => (
                <div
                  key={blocker.id}
                  className="flex flex-col gap-2 rounded-lg border border-border/60 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-medium">{blocker.id}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatBlocker(blocker)}
                    </p>
                  </div>
                  {isAdministrator && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isApplying}
                      onClick={() => clearBlocker(blocker.id)}
                    >
                      Remover barreira
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
          {isAdministrator && (
            <form
              className="grid gap-3 rounded-lg border border-border/60 p-3 sm:grid-cols-2 lg:grid-cols-5"
              onSubmit={saveBlocker}
            >
              <div className="space-y-1 lg:col-span-1">
                <Label htmlFor="line-of-effect-blocker-id">Identificador</Label>
                <Input
                  id="line-of-effect-blocker-id"
                  value={blockerDraft.id}
                  onChange={(event) =>
                    updateBlockerDraft("id", event.target.value)
                  }
                  disabled={isApplying}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="line-of-effect-blocker-start-x">
                  Ponto inicial X (pés)
                </Label>
                <Input
                  id="line-of-effect-blocker-start-x"
                  type="number"
                  step="1"
                  value={blockerDraft.startX}
                  onChange={(event) =>
                    updateBlockerDraft("startX", event.target.value)
                  }
                  disabled={isApplying}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="line-of-effect-blocker-start-y">
                  Ponto inicial Y (pés)
                </Label>
                <Input
                  id="line-of-effect-blocker-start-y"
                  type="number"
                  step="1"
                  value={blockerDraft.startY}
                  onChange={(event) =>
                    updateBlockerDraft("startY", event.target.value)
                  }
                  disabled={isApplying}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="line-of-effect-blocker-end-x">
                  Ponto final X (pés)
                </Label>
                <Input
                  id="line-of-effect-blocker-end-x"
                  type="number"
                  step="1"
                  value={blockerDraft.endX}
                  onChange={(event) =>
                    updateBlockerDraft("endX", event.target.value)
                  }
                  disabled={isApplying}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="line-of-effect-blocker-end-y">
                  Ponto final Y (pés)
                </Label>
                <Input
                  id="line-of-effect-blocker-end-y"
                  type="number"
                  step="1"
                  value={blockerDraft.endY}
                  onChange={(event) =>
                    updateBlockerDraft("endY", event.target.value)
                  }
                  disabled={isApplying}
                />
              </div>
              <Button
                type="submit"
                disabled={isApplying}
                className="sm:col-span-2 lg:col-span-5 lg:justify-self-start"
              >
                Adicionar barreira
              </Button>
            </form>
          )}
        </div>
        <div
          className="space-y-3 border-t border-border/60 pt-3"
          aria-labelledby="encounter-perception-blocker-title"
        >
          <div>
            <p id="encounter-perception-blocker-title" className="font-medium">
              Ocultação por sentido
            </p>
            <p className="text-sm text-muted-foreground">
              Estado manual do encontro: um participante bloqueado para o
              sentido configurado não é selecionado pela Shape Perception.
            </p>
          </div>
          {perceptionBlockers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum bloqueio de percepção configurado.
            </p>
          ) : (
            <div className="space-y-2">
              {perceptionBlockers.map((blocker) => (
                <div
                  key={blocker.participantId + ":" + blocker.sense}
                  className="flex flex-col gap-2 rounded-lg border border-border/60 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-medium">
                      {encounter.state.participants[blocker.participantId]
                        ?.label ?? blocker.participantId}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Sentido bloqueado: {blocker.sense}
                    </p>
                  </div>
                  {isAdministrator && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isApplying}
                      onClick={() =>
                        clearPerceptionBlocker(
                          blocker.participantId,
                          blocker.sense,
                        )
                      }
                    >
                      Remover bloqueio
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
          {isAdministrator && (
            <form
              className="grid gap-3 rounded-lg border border-border/60 p-3 sm:grid-cols-2 lg:grid-cols-3"
              onSubmit={savePerceptionBlocker}
            >
              <div className="space-y-1">
                <Label htmlFor="perception-blocker-participant">
                  Participante
                </Label>
                <select
                  id="perception-blocker-participant"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={perceptionBlockerDraft.participantId}
                  onChange={(event) =>
                    updatePerceptionBlockerDraft(
                      "participantId",
                      event.target.value,
                    )
                  }
                  disabled={isApplying}
                >
                  <option value="">Selecione um participante</option>
                  {participantIds.map((participantId) => (
                    <option key={participantId} value={participantId}>
                      {encounter.state.participants[participantId]?.label ??
                        participantId}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="perception-blocker-sense">Sentido</Label>
                <Input
                  id="perception-blocker-sense"
                  value={perceptionBlockerDraft.sense}
                  onChange={(event) =>
                    updatePerceptionBlockerDraft("sense", event.target.value)
                  }
                  disabled={isApplying}
                />
              </div>
              <Button
                type="submit"
                disabled={isApplying}
                className="lg:self-end"
              >
                Bloquear percepção
              </Button>
            </form>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import type {
  EncounterEvent,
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

export function EncounterSpatialPosition({
  encounter,
  isAdministrator,
  isApplying = false,
  onApplyEvent,
}: EncounterSpatialPositionProps) {
  const [drafts, setDrafts] = useState(() => draftsFromEncounter(encounter));
  const [validationError, setValidationError] = useState<string | null>(null);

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
      </CardContent>
    </Card>
  );
}

"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import type { TripSkill } from "@/modules/encounter-session-state/application/execute-trip-maneuver";
import type { EncounterEventCommand, EncounterPosition } from "@/modules/encounter-state";
import { getTripLandingOptions, sameTripPosition } from "@/modules/encounter-state/domain/trip-placement";
import { isProneCondition } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const choiceClass = "min-h-10 w-full min-w-0 rounded-md border bg-background px-2 text-sm";
const outcomes = {
  miss: "O ataque de Derrubar errou.",
  resisted: "O alvo resistiu a Derrubar.",
  tripped: "O alvo ficou Caído.",
  "counter-tripped": "O defensor reagiu. O atacante ficou Caído.",
} as const;

function positionKey(position: EncounterPosition): string {
  return `${position.x}:${position.y}`;
}

function landingLabel(position: EncounterPosition, current?: EncounterPosition): string {
  return current && sameTripPosition(position, current)
    ? "Manter posição atual"
    : `X ${position.x}, Y ${position.y}`;
}

export function EncounterTripAction({
  encounter,
  isApplying,
  onApply,
  refereeOptions = true,
}: {
  encounter: EncounterDocument;
  isApplying: boolean;
  refereeOptions?: boolean;
  onApply: (event: EncounterEventCommand) => Promise<void>;
}) {
  const { state, session } = encounter;
  const [targetId, setTargetId] = useState("");
  const [landingKey, setLandingKey] = useState("");
  const [counterLandingKey, setCounterLandingKey] = useState("");
  const [defenderSkill, setDefenderSkill] = useState<TripSkill | "">("");
  const actorId = state.activeParticipantId;
  if (!actorId || !state.started || !session || encounter.status !== "active") return null;
  const actor = state.participants[actorId];
  if (!actor?.characterId || actor.kind === "object" || actor.ridingVehicleParticipantId || actor.vehicleAssetId)
    return null;

  const candidates = Object.values(state.participants).filter((row) =>
    row.id !== actorId && !!row.characterId && row.kind !== "object" &&
    !row.ridingVehicleParticipantId && !row.vehicleAssetId &&
    session.participants[row.id]?.kind === "character" &&
    !session.participants[row.id].conditions.some(({ conditionId }) => isProneCondition(conditionId)) &&
    getTripLandingOptions(state, actorId, row.id).length > 0,
  );
  const target = candidates.find((row) => row.id === targetId);
  const landings = target ? getTripLandingOptions(state, actorId, target.id) : [];
  const counters = target ? getTripLandingOptions(state, target.id, actorId) : [];
  const landing = landings.find((position) => positionKey(position) === landingKey) ??
    (landingKey === "" ? landings[0] : undefined);
  const counter = counters.find((position) => positionKey(position) === counterLandingKey);
  const hasStandard = (state.actionsByParticipant[actorId]?.standard ?? 0) > 0;
  const last = state.lastTrip?.round === state.round ? state.lastTrip : undefined;
  if (!last && candidates.length === 0) return null;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isApplying || !hasStandard || !target || !landing || (refereeOptions && counterLandingKey !== "" && !counter)) return;
    void onApply({
      type: "trip-maneuver",
      participantId: actorId,
      targetId: target.id,
      expectedVersion: encounter.version,
      landing,
      ...(refereeOptions && defenderSkill ? { defenderSkill } : {}),
      ...(refereeOptions && !defenderSkill && counter ? { counterLanding: counter } : {}),
    });
  };

  return (
    <details className="min-w-0 rounded-md border p-2">
      <summary className="cursor-pointer text-sm font-medium">Derrubar</summary>
      {last && <p className="mt-2 break-words text-sm" role="status">{outcomes[last.outcome]}</p>}
      {candidates.length > 0 && (
        <form onSubmit={submit} className="mt-2 grid min-w-0 gap-2">
          <p className="text-xs text-muted-foreground">Ação padrão contra um alvo adjacente.</p>
          <label className="grid min-w-0 gap-1 text-sm">
            Alvo
            <NativeSelect
              className={choiceClass}
              value={targetId}
              onChange={(event) => {
                setTargetId(event.target.value);
                setLandingKey("");
                setCounterLandingKey("");
              }}
            >
              <option value="">Selecione</option>
              {candidates.map((row) => <option key={row.id} value={row.id}>{row.label}</option>)}
            </NativeSelect>
          </label>
          {target && (
            <>
              <label className="grid min-w-0 gap-1 text-sm">
                Onde o alvo cai
                <NativeSelect className={choiceClass} value={landing ? positionKey(landing) : ""}
                  onChange={(event) => setLandingKey(event.target.value)}>
                  {!landing && <option value="">Selecione novamente</option>}
                  {landings.map((position) =>
                    <option key={positionKey(position)} value={positionKey(position)}>
                      {landingLabel(position, target.position)}
                    </option>,
                  )}
                </NativeSelect>
              </label>
              {refereeOptions && <>
                <label className="grid min-w-0 gap-1 text-sm">
                  Perícia do defensor
                  <NativeSelect className={choiceClass} value={defenderSkill} onChange={(event) => {
                    const choice = event.target.value;
                    setDefenderSkill(choice === "acrobatics" || choice === "athletics" ? choice : "");
                    setCounterLandingKey("");
                  }}>
                    <option value="">Maior bônus (Derrubar normal)</option>
                    <option value="acrobatics">Acrobacia (só com Derrubar Aprimorado)</option>
                    <option value="athletics">Atletismo (só com Derrubar Aprimorado)</option>
                  </NativeSelect>
                </label>
                {!defenderSkill && counters.length > 0 && (
                  <label className="grid min-w-0 gap-1 text-sm">
                    Se resistir, o defensor reage?
                    <NativeSelect className={choiceClass} value={counterLandingKey}
                      onChange={(event) => setCounterLandingKey(event.target.value)}>
                      <option value="">Não registrar resposta</option>
                      {counters.map((position) =>
                        <option key={positionKey(position)} value={positionKey(position)}>
                          Reagir: {landingLabel(position, actor.position)}
                        </option>,
                      )}
                    </NativeSelect>
                  </label>
                )}
              </>}
            </>
          )}
          <Button size="sm" variant="outline" type="submit" disabled={!target || !landing || !hasStandard || isApplying}>
            Resolver Derrubar
          </Button>
        </form>
      )}
    </details>
  );
}

"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import type { TripSkill } from "@/modules/encounter-session-state/application/execute-trip-maneuver";
import type { EncounterEventCommand, EncounterPosition } from "@/modules/encounter-state";
import { getTripLandingOptions, sameTripPosition } from "@/modules/encounter-state/domain/trip-placement";
import { assertSessionAttackAllowed, isProneCondition } from "@/modules/session-state";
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

function canTripActor(encounter: EncounterDocument, actorId: string): boolean {
  const { state, session } = encounter;
  const actor = state.participants[actorId];
  if (encounter.status !== "active" || !state.started || !session ||
      state.activeParticipantId !== actorId || !actor?.characterId || actor.kind === "object" ||
      actor.ridingVehicleParticipantId || actor.vehicleAssetId || actor.powerAttackManeuver ||
      state.interposeWindow || (state.actionsByParticipant[actorId]?.standard ?? 0) <= 0) return false;
  try {
    assertSessionAttackAllowed(session, actorId, "close", "physical");
    return true;
  } catch { return false; }
}

function tripLandings(encounter: EncounterDocument, actorId: string, targetId: string) {
  const target = encounter.state.participants[targetId];
  const combatant = encounter.session?.participants[targetId];
  if (targetId === actorId || !target?.characterId || target.kind === "object" ||
      target.ridingVehicleParticipantId || target.vehicleAssetId || combatant?.kind !== "character" ||
      combatant.conditions.some(({ conditionId }) => isProneCondition(conditionId))) return [];
  return getTripLandingOptions(encounter.state, actorId, targetId);
}

export function canOpenMapTrip(encounter: EncounterDocument, actorId: string, targetId: string) {
  return canTripActor(encounter, actorId) && tripLandings(encounter, actorId, targetId).length > 0;
}

export function EncounterTripAction({
  encounter,
  isApplying,
  onApply,
  refereeOptions = true,
  locked,
}: {
  encounter: EncounterDocument;
  isApplying: boolean;
  refereeOptions?: boolean;
  locked?: { actorId: string; targetId: string };
  onApply: (event: EncounterEventCommand) => Promise<void>;
}) {
  const { state, session } = encounter;
  const [targetId, setTargetId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  const busy = useRef(false);
  const [landingKey, setLandingKey] = useState("");
  const [counterLandingKey, setCounterLandingKey] = useState("");
  const [defenderSkill, setDefenderSkill] = useState<TripSkill | "">("");
  const actorId = state.activeParticipantId;
  if (!actorId || !state.started || !session || encounter.status !== "active" ||
      (locked && locked.actorId !== actorId)) return null;
  const actor = state.participants[actorId];
  if (!actor?.characterId || actor.kind === "object" || actor.ridingVehicleParticipantId || actor.vehicleAssetId)
    return null;

  const candidates = locked ? [] : Object.values(state.participants).filter(
    (row) => tripLandings(encounter, actorId, row.id).length > 0,
  );
  const target = locked ? state.participants[locked.targetId] : candidates.find((row) => row.id === targetId);
  const landings = target ? tripLandings(encounter, actorId, target.id) : [];
  const counters = target ? getTripLandingOptions(state, target.id, actorId) : [];
  const landing = landings.find((position) => positionKey(position) === landingKey) ??
    (landingKey === "" ? landings[0] : undefined);
  const counter = counters.find((position) => positionKey(position) === counterLandingKey);
  const canAct = canTripActor(encounter, actorId);
  const last = state.lastTrip?.round === state.round && state.lastTrip.actorId === actorId &&
    (!locked || state.lastTrip.targetId === locked.targetId) ? state.lastTrip : undefined;
  if (!locked && !last && candidates.length === 0) return null;
  const disabled = isApplying || submitting || !canAct || !target || !landing ||
    (refereeOptions && counterLandingKey !== "" && !counter);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy.current || disabled || !target || !landing) return;
    busy.current = true;
    setSubmitting(true);
    setError(undefined);
    try {
      await onApply({
        type: "trip-maneuver",
        participantId: actorId,
        targetId: target.id,
        expectedVersion: encounter.version,
        landing,
        ...(refereeOptions && defenderSkill ? { defenderSkill } : {}),
        ...(refereeOptions && !defenderSkill && counter ? { counterLanding: counter } : {}),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível derrubar o alvo.");
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };

  return (
    <details className="min-w-0 rounded-md border p-2" open={locked ? true : undefined}>
      <summary className="cursor-pointer text-sm font-medium">Derrubar</summary>
      {last && <p className="mt-2 break-words text-sm" role="status">{outcomes[last.outcome]}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      {locked && ((!target || !landings.length) ? <p className="mt-2 text-sm">O alvo não está mais disponível para Derrubar.</p> :
        <p className="mt-2 text-sm"><strong>{actor.label}</strong> → <strong>{target.label}</strong></p>)}
      {(locked ? target && landings.length > 0 : candidates.length > 0) && (
        <form onSubmit={submit} className="mt-2 grid min-w-0 gap-2">
          <p className="text-xs text-muted-foreground">Ação padrão contra um alvo adjacente.</p>
          {!locked && <label className="grid min-w-0 gap-1 text-sm">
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
          </label>}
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
          <Button size="sm" variant="outline" type="submit" disabled={disabled}>
            Resolver Derrubar
          </Button>
        </form>
      )}
    </details>
  );
}

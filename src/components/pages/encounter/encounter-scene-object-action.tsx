"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { assessDirectSpatialTarget } from "@/modules/encounter-session-state/application/spatial-target-eligibility";
import { assertSessionAttackAllowed } from "@/modules/session-state";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const choiceClass = "min-h-10 w-full min-w-0 rounded-md border bg-background px-2 text-sm";
const profiles = {
  "improvised-close": "Improvisar corpo a corpo",
  "harmless-thrown": "Arremessar objeto inofensivo",
  "thrown-weapon": "Arremessar arma",
} as const;
type Mode = keyof typeof profiles;
const isMode = (value: string): value is Mode => Object.hasOwn(profiles, value);

function heldSceneObjects(encounter: EncounterDocument, actorId: string) {
  return Object.values(encounter.state.participants).filter((row) =>
    row.kind === "object" && row.heldByParticipantId === actorId && row.objectAttachment !== "worn" &&
    encounter.session?.participants[row.id]?.kind === "object" &&
    !["broken", "destroyed"].includes(encounter.session.participants[row.id].objectDamageState?.structuralState ?? ""));
}

export function canOpenMapSceneObject(encounter: EncounterDocument, actorId: string, targetId: string) {
  const { state,session } = encounter;
  if (!session || !state.started || encounter.status !== "active" || state.activeParticipantId !== actorId ||
      state.interposeWindow || (state.actionsByParticipant[actorId]?.standard ?? 0) < 1 || actorId === targetId) return false;
  if (![actorId,targetId].every(id => {
    const participant = state.participants[id];
    return participant?.characterId && participant.kind !== "object" &&
      session.participants[id]?.kind === "character" && !participant.ridingVehicleParticipantId &&
      (!participant.vehicleAssetId || participant.vehicleControlMode === "remote");
  })) return false;
  if (!heldSceneObjects(encounter, actorId).length) return false;
  try {
    assertSessionAttackAllowed(session, actorId, "close", "physical");
    // A held scene object uses the engine’s ordinary close reach, not Elongation.
    return assessDirectSpatialTarget(state, actorId, targetId, {range:"close",rank:1}, undefined).status === "verified";
  } catch { return false; }
}

export function EncounterSceneObjectAction({
  encounter, isApplying, onApply, refereeOptions = true, locked, rangedOnly = false,
}: {
  encounter: EncounterDocument;
  isApplying: boolean;
  refereeOptions?: boolean;
  locked?: { actorId: string; targetId: string };
  rangedOnly?: boolean;
  onApply: (event: EncounterEventCommand) => Promise<void>;
}) {
  const [selectedObject, setObject] = useState("");
  const [chosenTarget, setTarget] = useState("");
  const targetId = locked?.targetId ?? chosenTarget;
  const [mode, setMode] = useState<Mode>(rangedOnly ? "harmless-thrown" : "improvised-close");
  const pending = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const [damage, setDamage] = useState(locked ? "0" : "");
  const [range, setRange] = useState("");
  const [strengthBased, setStrengthBased] = useState(!!locked);
  const { state, session } = encounter;
  const participantId = state.activeParticipantId;
  if (!state.started || !participantId || !session || encounter.status !== "active" || (locked && locked.actorId !== participantId)) return null;
  const actor = state.participants[participantId];
  if (!actor?.characterId || actor.kind === "object") return null;
  const rows = Object.values(state.participants);
  const held = heldSceneObjects(encounter, participantId);
  const targets = rows.filter((row) => row.id !== participantId && !!row.characterId && row.kind !== "object");
  const objectId = held.some(({ id }) => id === selectedObject) ? selectedObject : "";
  const receipt = state.lastSceneObjectAttack;
  const last = receipt?.round === state.round && receipt.participantId === participantId &&
    (!locked || receipt.targetId === locked.targetId) ? receipt : undefined;
  if (!locked && held.length === 0 && !last) return null;
  const eligibility = !locked || canOpenMapSceneObject(encounter, locked.actorId, locked.targetId);
  const parses = (value: string, min: number) =>
    /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) >= min && Number(value) <= 60;
  const allowed = !isApplying && !sending && eligibility && !!objectId && targets.some(({ id }) => id === targetId) &&
    (state.actionsByParticipant[participantId]?.standard ?? 0) > 0 &&
    (mode === "harmless-thrown" || !refereeOptions || parses(damage, 0)) &&
    (mode !== "thrown-weapon" || parses(range, 1));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending.current || !allowed) return;
    pending.current = true;
    setSending(true);
    setError(undefined);
    try {
      const common = { type: "scene-object-attack", participantId, targetId, objectId,
        expectedVersion: encounter.version } as const;
      if (mode === "harmless-thrown") await onApply({ ...common, mode });
      else {
        const attack = { ...common, baseDamageRank: refereeOptions ? Number(damage) : 0, strengthBased: !refereeOptions || strengthBased };
        await onApply(mode === "thrown-weapon" ? { ...attack, mode, baseRangeRank: Number(range) } : { ...attack, mode });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível usar esse objeto.");
    } finally {
      pending.current = false;
      setSending(false);
    }
  };

  return (
    <details className="min-w-0 rounded-md border p-2" open={locked ? true : undefined}>
      <summary className="cursor-pointer text-sm font-medium">
        {locked ? "Improvisar ataque" : rangedOnly ? "Arremessar objeto" : "Usar objeto da cena"}
      </summary>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      {locked && <p className="mt-2 text-sm">{eligibility ?
        <><strong>{actor.label}</strong> → <strong>{state.participants[targetId]?.label}</strong></> :
        "O alvo não está mais disponível para um ataque improvisado."}</p>}
      {last && <p role="status" className="mt-2 break-words text-sm">
        {last.outcome === "hit" ? "Acertou" : "Errou"} · teste {last.attackTotal}, Dano {last.damageRank}.
      </p>}
      {held.length > 0 && eligibility && (
        <form className="mt-2 grid min-w-0 gap-2" onSubmit={submit}>
          <label className="grid min-w-0 gap-1 text-sm">
            Objeto empunhado
            <NativeSelect className={choiceClass} value={objectId} onChange={(event) => setObject(event.target.value)}>
              <option value="">Selecione</option>
              {held.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
          {!locked && <label className="grid min-w-0 gap-1 text-sm">
            Alvo
            <NativeSelect className={choiceClass} value={targetId} onChange={(event) => setTarget(event.target.value)}>
              <option value="">Selecione</option>
              {targets.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>}
          {!locked && <label className="grid min-w-0 gap-1 text-sm">
            Como usar
            <NativeSelect className={choiceClass} value={mode} onChange={(event) => {
              if (isMode(event.target.value)) {
                setMode(event.target.value);
                setDamage("");
                setRange("");
                setStrengthBased(false);
              }
            }}>
              {Object.entries(profiles).filter(([key]) => (refereeOptions || key !== "thrown-weapon") && (!rangedOnly || key !== "improvised-close")).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>}
          {mode === "harmless-thrown" ? (
            <p className="text-xs text-muted-foreground">
              Exige Maestria em Arremesso. A ficha define Dano e alcance.
            </p>
          ) : !refereeOptions ? (
            <p className="text-xs text-muted-foreground">O Dano é calculado pela Força e pelas vantagens da ficha.</p>
          ) : (
            <details className="min-w-0 space-y-2" open={locked ? undefined : true}>
              <summary className="cursor-pointer text-xs font-medium">Ajustar Dano · Mestre</summary>
              <label className="grid min-w-0 gap-1 text-sm">
                Dano de base, antes das vantagens
                <Input className="min-w-0" value={damage} onChange={(event) => setDamage(event.target.value)}
                  type="number" min="0" max="60" step="1" />
              </label>
              <label className="flex items-start gap-2 text-sm">
                <Checkbox className="mt-1" checked={strengthBased}
                  onCheckedChange={(state) => setStrengthBased((state === true))} />
                Somar a Força ao Dano
              </label>
            </details>
          )}
          {mode === "thrown-weapon" && (
            <label className="grid min-w-0 gap-1 text-sm">
              Graduação de alcance da arma
              <Input className="min-w-0" value={range} onChange={(event) => setRange(event.target.value)}
                type="number" min="1" max="60" step="1" />
            </label>
          )}
          <Button size="sm" type="submit" variant="outline" disabled={!allowed}>
            Resolver ataque
          </Button>
        </form>
      )}
    </details>
  );
}

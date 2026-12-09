"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

export function EncounterSceneObjectAction({
  encounter, isApplying, onApply, refereeOptions = true,
}: {
  encounter: EncounterDocument;
  isApplying: boolean;
  refereeOptions?: boolean;
  onApply: (event: EncounterEventCommand) => Promise<void>;
}) {
  const [selectedObject, setObject] = useState("");
  const [targetId, setTarget] = useState("");
  const [mode, setMode] = useState<Mode>("improvised-close");
  const [damage, setDamage] = useState("");
  const [range, setRange] = useState("");
  const [strengthBased, setStrengthBased] = useState(false);
  const { state, session } = encounter;
  const participantId = state.activeParticipantId;
  if (!state.started || !participantId || !session || encounter.status !== "active") return null;
  const actor = state.participants[participantId];
  if (!actor?.characterId || actor.kind === "object") return null;
  const rows = Object.values(state.participants);
  const held = rows.filter((row) => row.kind === "object" && row.heldByParticipantId === participantId &&
    row.objectAttachment !== "worn" && session.participants[row.id]?.kind === "object" &&
    !["broken", "destroyed"].includes(session.participants[row.id]?.objectDamageState?.structuralState ?? ""));
  const targets = rows.filter((row) => row.id !== participantId && !!row.characterId && row.kind !== "object");
  const objectId = held.some(({ id }) => id === selectedObject) ? selectedObject : "";
  const last = state.lastSceneObjectAttack?.round === state.round ? state.lastSceneObjectAttack : undefined;
  if (held.length === 0 && !last) return null;
  const parses = (value: string, min: number) =>
    /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) >= min && Number(value) <= 60;
  const allowed = !isApplying && !!objectId && targets.some(({ id }) => id === targetId) &&
    (state.actionsByParticipant[participantId]?.standard ?? 0) > 0 &&
    (mode === "harmless-thrown" || !refereeOptions || parses(damage, 0)) &&
    (mode !== "thrown-weapon" || parses(range, 1));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!allowed) return;
    const common = { type: "scene-object-attack", participantId, targetId, objectId,
      expectedVersion: encounter.version } as const;
    if (mode === "harmless-thrown") {
      void onApply({ ...common, mode });
    } else {
      const attack = { ...common, baseDamageRank: refereeOptions ? Number(damage) : 0, strengthBased: !refereeOptions || strengthBased };
      void onApply(mode === "thrown-weapon" ? { ...attack, mode, baseRangeRank: Number(range) } : { ...attack, mode });
    }
  };

  return (
    <details className="min-w-0 rounded-md border p-2">
      <summary className="cursor-pointer text-sm font-medium">Usar objeto da cena</summary>
      {last && <p role="status" className="mt-2 break-words text-sm">
        {last.outcome === "hit" ? "Acertou" : "Errou"} · teste {last.attackTotal}, Dano {last.damageRank}.
      </p>}
      {held.length > 0 && (
        <form className="mt-2 grid min-w-0 gap-2" onSubmit={submit}>
          <label className="grid min-w-0 gap-1 text-sm">
            Objeto empunhado
            <NativeSelect className={choiceClass} value={objectId} onChange={(event) => setObject(event.target.value)}>
              <option value="">Selecione</option>
              {held.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
          <label className="grid min-w-0 gap-1 text-sm">
            Alvo
            <NativeSelect className={choiceClass} value={targetId} onChange={(event) => setTarget(event.target.value)}>
              <option value="">Selecione</option>
              {targets.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
          <label className="grid min-w-0 gap-1 text-sm">
            Como usar
            <NativeSelect className={choiceClass} value={mode} onChange={(event) => {
              if (isMode(event.target.value)) {
                setMode(event.target.value);
                setDamage("");
                setRange("");
                setStrengthBased(false);
              }
            }}>
              {Object.entries(profiles).filter(([key]) => refereeOptions || key !== "thrown-weapon").map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
          {mode === "harmless-thrown" ? (
            <p className="text-xs text-muted-foreground">
              Exige Maestria em Arremesso. A ficha define Dano e alcance.
            </p>
          ) : !refereeOptions ? (
            <p className="text-xs text-muted-foreground">O Dano é calculado pela Força e pelas vantagens da ficha.</p>
          ) : (
            <>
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
            </>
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

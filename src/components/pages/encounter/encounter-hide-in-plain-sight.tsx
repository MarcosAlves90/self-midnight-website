"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import type { HideInPlainSightCommand } from "@/modules/encounter-session-state/application/execute-hide-in-plain-sight";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterHideInPlainSight({ encounter, onApply, isApplying }: {
  encounter: EncounterDocument;
  onApply: (event: HideInPlainSightCommand) => Promise<void>;
  isApplying?: boolean;
}) {
  const [actorId, setActor] = useState("");
  const [observerId, setObserver] = useState("");
  const [cover, setCover] = useState<HideInPlainSightCommand["cover"] | "">("");
  const [distance, setDistance] = useState("");
  const [movement, setMovement] = useState<HideInPlainSightCommand["movement"]>("ground");
  const id = useId();
  if (encounter.status !== "active" || !encounter.session) return null;
  const people = Object.values(encounter.state.participants).filter((entry) => entry.characterId && entry.kind !== "object");
  if (people.length < 2) return null;
  const actor = people.find((entry) => entry.id === actorId);
  const observer = people.find((entry) => entry.id === observerId && entry.id !== actorId);
  const feet = Number(distance);
  const disabled = !!isApplying || !!encounter.state.interposeWindow;
  const valid = distance.trim() !== "" && Number.isFinite(feet) && feet >= 0;
  const last = encounter.state.lastHideInPlainSight;
  const input = "border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";
  return (
    <details className="min-w-0 rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">Ocultar-se à Plena Vista</summary>
      <form className="mt-3 grid min-w-0 gap-3" onSubmit={(event) => {
        event.preventDefault();
        if (disabled || !actor || !observer || !cover || !valid) return;
        void onApply({ type: "hide-in-plain-sight", participantId: actor.id, observerId: observer.id,
          cover, distanceFeet: feet, movement, expectedVersion: encounter.version });
      }}>
        <p className="text-xs text-muted-foreground">
          Confirme cobertura ou ocultação ao alcance do movimento normal. Com a vantagem, o teste não exige distração nem aplica a penalidade da distração. O mestre resolve a posição e o que esse observador percebe.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <label htmlFor={`${id}-actor`} className="grid gap-1 text-xs">Quem se esconde
            <NativeSelect id={`${id}-actor`} className={input} value={actor?.id ?? ""} disabled={disabled}
              onChange={(event) => { setActor(event.target.value); setObserver(""); setCover(""); setDistance(""); setMovement("ground"); }}>
              <option value="">Selecione</option>
              {people.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </NativeSelect>
          </label>
          <label htmlFor={`${id}-observer`} className="grid gap-1 text-xs">Observador
            <NativeSelect id={`${id}-observer`} className={input} value={observer?.id ?? ""} disabled={disabled || !actor}
              onChange={(event) => { setObserver(event.target.value); setCover(""); setDistance(""); }}>
              <option value="">Selecione</option>
              {people.filter((entry) => entry.id !== actorId).map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </NativeSelect>
          </label>
        </div>
        {observer && <div className="grid gap-2 sm:grid-cols-2">
          <label htmlFor={`${id}-cover`} className="grid gap-1 text-xs">Abrigo confirmado pelo mestre
            <NativeSelect id={`${id}-cover`} className={input} value={cover} disabled={disabled}
              onChange={(event) => setCover(event.target.value === "cover" || event.target.value === "concealment" ? event.target.value : "")}>
              <option value="">Selecione</option><option value="cover">Cobertura</option><option value="concealment">Ocultação</option>
            </NativeSelect>
          </label>
          <label htmlFor={`${id}-distance`} className="grid gap-1 text-xs">Distância até o abrigo (pés)
            <Input id={`${id}-distance`} className={input} type="number" min={0} step="any" inputMode="decimal"
              value={distance} disabled={disabled} onChange={(event) => setDistance(event.target.value)} />
          </label>
          <label htmlFor={`${id}-movement`} className="grid gap-1 text-xs">Movimento disponível
            <NativeSelect id={`${id}-movement`} className={input} value={movement} disabled={disabled}
              onChange={(event) => setMovement(event.target.value === "flight" ? "flight" : "ground")}>
              <option value="ground">Terrestre</option><option value="flight">Voo</option>
            </NativeSelect>
          </label>
        </div>}
        <Button type="submit" variant="outline" className="min-h-11 justify-self-start"
          disabled={disabled || !actor || !observer || !cover || !valid}>Testar Furtividade</Button>
        {last && <p role="status" className="break-words rounded-md bg-muted/40 p-2 text-xs">
          {last.outcome === "hidden" ? "Passou despercebido por esse observador" : "O observador percebeu a tentativa"}:{" "}
          {last.stealthTotal} contra {last.perceptionTotal}.
        </p>}
      </form>
    </details>
  );
}

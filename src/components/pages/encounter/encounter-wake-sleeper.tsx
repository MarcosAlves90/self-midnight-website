"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { isValidEncounterPosition } from "@/modules/encounter-state";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { SoundBarrier } from "@/modules/skill-resolution/domain/perception-context";
import { isAsleepCondition } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterWakeSleeper({ encounter, disabled, onConfirm, targetId }: {
  encounter: EncounterDocument;
  disabled: boolean;
  onConfirm: (event: EncounterEventCommand) => void;
  targetId: string;
}) {
  const [sourceId, setSourceId] = useState("");
  const [sound, setSound] = useState<"obvious" | "subtle">("obvious");
  const [barrier, setBarrier] = useState<SoundBarrier>("none");
  const [outside, setOutside] = useState(false);
  const target = encounter.state.participants[targetId];
  const sleeping = encounter.session?.participants[targetId]?.conditions.some(({ conditionId }) => isAsleepCondition(conditionId));
  const ready = !!target?.characterId && isValidEncounterPosition(target.position);
  const sources = Object.values(encounter.state.participants).filter(({ id, position }) => id !== targetId && isValidEncounterPosition(position));
  const valid = ready && sources.some(({ id }) => id === sourceId);
  const receipt = encounter.state.lastWakeHearing?.participantId === targetId ? encounter.state.lastWakeHearing : undefined;

  if (!target) return null;
  return (
    <div className="space-y-4">
      <p className="text-sm font-medium">{target.label}</p>
      {receipt && <p role="status" className="rounded-md border p-3 text-sm">{receipt.woke ? "Acordou com o som." : "Continuou dormindo."}</p>}
      {sleeping && <>
        {!ready && <p className="text-sm text-muted-foreground">Vincule a ficha e posicione a peça para testar a audição.</p>}
        {ready && sources.length === 0 && <p className="text-sm text-muted-foreground">Posicione no mapa a peça que emitiu o som.</p>}
        {ready && sources.length > 0 && (
          <form className="grid gap-3" onSubmit={(event) => {
            event.preventDefault();
            if (valid && !disabled) onConfirm({ type: "roll-wake-hearing", participantId: targetId,
              expectedVersion: encounter.version, sourceParticipantId: sourceId, subtle: sound === "subtle", barrier });
          }}>
            <Label htmlFor="wake-source">Origem do som</Label>
            <NativeSelect id="wake-source" value={sourceId} disabled={disabled} onChange={(event) => setSourceId(event.target.value)}>
              <option value="">Selecione uma peça</option>
              {sources.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
            <Label htmlFor="wake-sound">Som</Label>
            <NativeSelect id="wake-sound" value={sound} disabled={disabled} onChange={(event) => setSound(event.target.value === "subtle" ? "subtle" : "obvious")}>
              <option value="obvious">Evidente (grito, estrondo)</option><option value="subtle">Sutil (sussurro, passos leves)</option>
            </NativeSelect>
            <Label htmlFor="wake-barrier">Barreira entre as peças</Label>
            <NativeSelect id="wake-barrier" value={barrier} disabled={disabled} onChange={(event) => {
              const value = event.target.value;
              if (value === "none" || value === "door" || value === "wall") setBarrier(value);
            }}>
              <option value="none">Nenhuma</option><option value="door">Porta</option><option value="wall">Parede</option>
            </NativeSelect>
            <Button type="submit" disabled={!valid || disabled}>Testar audição</Button>
          </form>
        )}
        <div className="space-y-2 border-t pt-3">
          <Button type="button" variant="ghost" aria-expanded={outside} onClick={() => setOutside(!outside)}>Registrar um despertar fora da plataforma</Button>
          {outside && <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Use apenas se o despertar já aconteceu fora da plataforma. Por audição, confirme que o teste alcançou pelo menos três graus de sucesso.</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={disabled} onClick={() => onConfirm({
                type: "wake-sleeper", participantId: targetId, expectedVersion: encounter.version, reason: "sudden-movement",
              })}>Movimento brusco</Button>
              <Button type="button" variant="outline" disabled={disabled} onClick={() => onConfirm({
                type: "wake-sleeper", participantId: targetId, expectedVersion: encounter.version, reason: "resistance-check",
              })}>Teste de resistência</Button>
              <Button type="button" variant="outline" disabled={disabled} onClick={() => onConfirm({
                type: "wake-sleeper", participantId: targetId, expectedVersion: encounter.version, reason: "outside-hearing",
              })}>Audição confirmada</Button>
            </div>
          </div>}
        </div>
      </>}
    </div>
  );
}

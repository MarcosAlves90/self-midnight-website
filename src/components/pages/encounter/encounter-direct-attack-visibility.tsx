"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { DirectAttackCover, DirectAttackConcealment } from "@/modules/encounter-state/domain/types";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const field = "block min-h-10 w-full rounded-md border border-input bg-background px-2 py-1 text-sm";

export function EncounterDirectAttackVisibility({ encounter, disabled, apply }: {
  encounter: EncounterDocument;
  disabled: boolean;
  apply: (command: EncounterEventCommand) => Promise<void>;
}) {
  const [attackerId, setAttacker] = useState("");
  const [targetId, setTarget] = useState("");
  const [cover, setCover] = useState<DirectAttackCover>("none");
  const [concealment, setConcealment] = useState<DirectAttackConcealment>("none");
  const roster = Object.values(encounter.state.participants).filter(({ position }) => position);
  const canApply = attackerId !== targetId &&
    roster.some(({ id }) => id === attackerId) && roster.some(({ id }) => id === targetId);
  if (roster.length < 2) return null;
  const choose = (attacker: string, target: string) => {
    const saved = encounter.state.directAttackVisibility?.find((row) => row.attackerId === attacker && row.targetId === target);
    setAttacker(attacker);
    setTarget(target);
    setCover(saved?.cover ?? "none");
    setConcealment(saved?.concealment ?? "none");
  };
  return (
    <details className="rounded-lg border border-border/75 bg-card p-3 sm:p-4">
      <summary className="cursor-pointer text-sm font-medium">Cobertura e ocultação</summary>
      <p className="my-2 text-sm text-muted-foreground">
        Registre o que o mestre confirmou entre dois combatentes. O registro vale para ataques diretos enquanto ambos estiverem nessas posições.
      </p>
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        if (canApply && !disabled) void apply({
          type: "set-direct-attack-visibility", attackerId, targetId, cover, concealment,
          expectedVersion: encounter.version,
        });
      }}>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium">Atacante
            <NativeSelect className={field} value={attackerId} disabled={disabled}
              onChange={(event) => choose(event.target.value, targetId)}>
              <option value="">Selecione o atacante</option>
              {roster.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
          <label className="space-y-1 text-xs font-medium">Alvo
            <NativeSelect className={field} value={targetId} disabled={disabled}
              onChange={(event) => choose(attackerId, event.target.value)}>
              <option value="">Selecione o alvo</option>
              {roster.filter(({ id }) => id !== attackerId).map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
          <label className="space-y-1 text-xs font-medium">Cobertura
            <NativeSelect className={field} value={cover} disabled={disabled}
              onChange={(event) => setCover(event.target.value as DirectAttackCover)}>
              <option value="none">Sem cobertura</option>
              <option value="partial">Parcial (−2)</option>
              <option value="heavy">Forte, ainda com abertura (−5)</option>
              <option value="complete">Completa (bloqueia)</option>
            </NativeSelect>
          </label>
          <label className="space-y-1 text-xs font-medium">Ocultação
            <NativeSelect className={field} value={concealment} disabled={disabled}
              onChange={(event) => setConcealment(event.target.value as DirectAttackConcealment)}>
              <option value="none">Sem ocultação</option>
              <option value="partial">Parcial (−2)</option>
              <option value="known-location">Total, localização conhecida (−5)</option>
              <option value="unknown-location">Total, localização desconhecida (bloqueia)</option>
            </NativeSelect>
          </label>
        </div>
        <Button type="submit" variant="outline" disabled={!canApply || disabled}>Registrar circunstância</Button>
      </form>
    </details>
  );
}

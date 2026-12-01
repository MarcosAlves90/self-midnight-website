"use client";

import { NativeSelect } from "@/components/ui/native-select";
import React, { useState } from "react";
import { projectEnvironmentAt } from "@/modules/encounter-session-state/application/execute-scene-environment";
import { reduceNaturalDarknessWithEnvironment } from "@/modules/encounter-state/domain/scene-environment-field";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const darknessLabels = { none: "sem ocultação", partial: "ocultação parcial", total: "ocultação total" };
type Darkness = keyof typeof darknessLabels;
type Props = { encounter: EncounterDocument; actorId: string; isGM: boolean };

export function EncounterSceneConditions({ encounter, actorId, isGM }: Props) {
  const [darkness, setDarkness] = useState<Darkness>("none");
  const { state, session } = encounter;
  const subject = state.participants[actorId];
  if (!session || !subject?.position || !state.activeSceneEnvironment?.length) return null;
  const applied = projectEnvironmentAt(state, session, subject.position);
  if (!applied.length) return null;
  const light = applied.find((entry) => entry.kind === "light");
  const visibility = applied.find((entry) => entry.kind === "visibility");
  return <section aria-label="Ambiente na posição atual" className="grid min-w-0 gap-2 rounded-md border px-3 py-2.5 text-sm">
    <h3 className="break-words font-medium">Ambiente na posição atual · {subject.label}</h3>
    <ul className="grid gap-1 text-xs text-muted-foreground">
      {applied.map((entry) => {
        switch (entry.kind) {
          case "impeded-movement": return <li key={entry.kind}>Movimento: −{entry.speedRankReduction} na graduação de velocidade.</li>;
          case "visibility": return <li key={entry.kind}>Percepção: {entry.perceptionModifier} no teste em área. Aplique ao rolar com o mestre.</li>;
          case "light": return <li key={entry.kind}>Luz: {entry.naturalDarkness === "remove" ? "elimina a escuridão natural" : "reduz a escuridão natural em um passo"}.</li>;
          case "heat": case "cold": return <li key={entry.kind}>{entry.kind === "heat" ? "Calor" : "Frio"} {entry.exposure === "extreme" ? "extremo" : "intenso"}.</li>;
        }
      })}
    </ul>
    {isGM && light && <div className="grid gap-1 border-t pt-2 text-xs">
      <label className="grid min-w-0 max-w-xs gap-1">Escuridão natural antes da Luz
        <NativeSelect value={darkness} className="min-h-9 min-w-0 rounded-md border bg-background px-2"
          onChange={({ target }) => setDarkness(target.value === "partial" || target.value === "total" ? target.value : "none")}>
          <option value="none">Nenhuma</option>
          <option value="partial">Ocultação parcial</option>
          <option value="total">Ocultação total</option>
        </NativeSelect>
      </label>
      <p role="status">Resultado da prévia: {darknessLabels[reduceNaturalDarknessWithEnvironment(
        darkness, "natural", light.naturalDarkness === "remove" ? 2 : 1,
      )]}.</p>
      <p className="text-muted-foreground">Esta prévia não altera ataques. Escuridão de outro poder exige uma contraposição bem-sucedida, não só Luz ativa.</p>
    </div>}
    {isGM && visibility && <p className="text-xs text-muted-foreground">Visibilidade não cria ocultação nem altera o alcance de um poder.</p>}
  </section>;
}

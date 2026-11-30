"use client";

import { useMemo } from "react";
import { ChevronDown } from "lucide-react";
import { diagnosePowerProfile, type PowerProfileDiagnostic } from "../domain/diagnose-power-profile";
import type { Power } from "../domain/types";

const statuses: Record<PowerProfileDiagnostic["state"], string> = {
  verified: "Verificado no recorte",
  partial: "Parcial",
  gm: "Decisão do mestre",
  "not-evaluable": "Não verificado",
};

export function PowerProfileDiagnostics({ power }: { power: Power }) {
  const diagnostics = useMemo(() => diagnosePowerProfile(power), [power]);
  const review = diagnostics.some((entry) => entry.state === "verified");
  const hasConfigurationProblem = diagnostics.some((entry) => entry.configurationProblem);
  const displayRows = [...diagnostics].sort((left, right) => {
    const priority = (entry: PowerProfileDiagnostic) =>
      entry.configurationProblem ? 0 : entry.state === "verified" ? 1 : 2;
    return priority(left) - priority(right);
  });
  return (
    <details className="group mt-2 min-w-0 rounded-md border bg-background/50 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-start gap-2 rounded-md px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
        <div className="min-w-0 flex-1">
          <span className="block font-medium">Regras do perfil</span>
          <span className="block text-xs text-muted-foreground">
            {hasConfigurationProblem ? "Configuração a revisar" : review ? "Dano de perto conferido" : "Sem verificação completa"}
          </span>
        </div>
        <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="max-h-36 space-y-2 overflow-y-auto border-t px-3 py-2 text-xs lg:max-h-60">
        {displayRows.map((entry, index) => (
          <li className="min-w-0 break-words border-b pb-2 last:border-b-0" key={`${entry.component}-${index}`}>
            <p><strong>{entry.component}</strong> · {statuses[entry.state]}</p>
            <p className="text-muted-foreground">{entry.message}</p>
            <p className="mt-1 text-muted-foreground">{entry.source}</p>
          </li>
        ))}
      </ul>
    </details>
  );
}

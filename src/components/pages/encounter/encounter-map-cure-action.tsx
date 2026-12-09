"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import type { EncounterCureSummary } from "@/modules/encounter-session-state";
import type {
  EncounterCureOptions,
  ExecuteEncounterCureInput,
} from "@/services/repository/encounter-repo";

export function EncounterMapCureAction({
  actorName, targetName, actorId, targetId, version, options, isExecuting, execute,
}: {
  actorName: string;
  targetName: string;
  actorId: string;
  targetId: string;
  version: number;
  options?: EncounterCureOptions;
  isExecuting: boolean;
  execute: (input: ExecuteEncounterCureInput) => Promise<EncounterCureSummary>;
}) {
  const [powerKey, setPowerKey] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<string>();
  const [error, setError] = useState<string>();
  const submitting = useRef(false);
  const powers = options?.actorId === actorId &&
    options.targets.some((target) => target.participantId === targetId)
    ? options.cures : [];
  const keyOf = ({ powerId, effectId }: EncounterCureOptions["cures"][number]) =>
    JSON.stringify([powerId, effectId]);
  const power = powers.length === 1 ? powers[0] : powers.find((entry) => keyOf(entry) === powerKey);
  const submit = async () => {
    if (submitting.current || isExecuting || !power || result) return;
    submitting.current = true;
    setPending(true);
    setError(undefined);
    try {
      const summary = await execute({
        powerId: power.powerId, effectId: power.effectId, targetId, expectedVersion: version,
      });
      if ("outcome" in summary && "healed" in summary && summary.outcome === "success") {
        setResult(summary.healed === 1 ? "1 condição de Dano recuperada." : `${summary.healed} condições de Dano recuperadas.`);
      } else {
        setResult("A Cura não recuperou condições de Dano.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível usar Cura.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  };
  return (
    <section aria-label="Cura pelo mapa" className="grid gap-3">
      <p className="text-sm"><strong>{actorName}</strong> tenta curar <strong>{targetName}</strong> por toque.</p>
      <p className="text-sm text-muted-foreground">Usa uma ação padrão. A rolagem decide quantas condições de Dano serão recuperadas.</p>
      {result ? <p role="status">{result}</p> : (
        <>
          {!options && !pending && <p role="status">Cura indisponível no momento. Se a mesa mudou, abra o menu do alvo de novo.</p>}
          {options && !powers.length && !pending &&
            <p role="status">Não dá para curar esse alvo agora. Confira a distância e as condições dele.</p>}
          {powers.length > 1 &&
            <Label className="grid gap-2">
              Poder de Cura
              <NativeSelect value={powerKey} onChange={(event) => setPowerKey(event.currentTarget.value)} disabled={pending}>
                <option value="">Escolha um poder</option>
                {powers.map((entry) => <option key={keyOf(entry)} value={keyOf(entry)}>{entry.label}</option>)}
              </NativeSelect>
            </Label>}
          <Button type="button" className="min-h-11" disabled={!power || isExecuting || pending} onClick={() => void submit()}>
            {pending ? "Curando…" : "Rolar Cura"}
          </Button>
        </>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </section>
  );
}

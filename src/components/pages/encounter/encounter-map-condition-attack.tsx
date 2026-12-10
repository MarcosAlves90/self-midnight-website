"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { conditionAttackKey as keyOf } from "./encounter-token-attack-choices";
import { NativeSelect } from "@/components/ui/native-select";

type Attack = {
  powerId: string;
  effectId: string;
  mountedVehicleAssetId?: string;
  label: string;
  rank: number;
  eligibleTargetIds?: readonly string[];
};
type Options = {
  actorId: string;
  attacks: readonly Attack[];
  targets: readonly { participantId: string }[];
};
type Intent = Pick<Attack, "powerId" | "effectId" | "mountedVehicleAssetId"> & {
  expectedVersion: number;
  targetId: string;
};

export function EncounterMapConditionAttack({
  label, actorId, actorName, targetId, targetName, version, isExecuting, load, execute, powerKey,
}: {
  label: string;
  actorId: string;
  actorName: string;
  targetId: string;
  targetName?: string;
  version: number;
  powerKey?: string;
  isExecuting: boolean;
  load: () => Promise<Options>;
  execute: (intent: Intent) => Promise<unknown>;
}) {
  const [loaded, setLoaded] = useState<{ version: number; options?: Options; failed?: true }>();
  const [selection, setSelection] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  useEffect(() => {
    if (!targetName || result) return;
    let current = true;
    void load().then(
      (options) => { if (current) setLoaded({ version, options }); },
      () => { if (current) setLoaded({ version, failed: true }); },
    );
    return () => { current = false; };
  }, [load, version, targetName, result]);

  const snapshot = loaded?.version === version ? loaded : undefined;
  const options = snapshot?.options;
  const powers = targetName && options?.actorId === actorId &&
    options.targets.some((target) => target.participantId === targetId)
    ? options.attacks.filter((power) => !powerKey ||
      (keyOf(power) === powerKey && power.eligibleTargetIds?.includes(targetId))) : [];
  const selected = powers.length === 1 ? powers[0] : powers.find((power) => keyOf(power) === selection);
  const submit = async () => {
    if (!selected || inFlight.current || isExecuting || result) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    const { powerId, effectId, mountedVehicleAssetId } = selected;
    try {
      const summary = await execute({ powerId, effectId, targetId, expectedVersion: version,
        ...(mountedVehicleAssetId === undefined ? {} : { mountedVehicleAssetId }),
      });
      if (summary && typeof summary === "object" && "outcome" in summary) {
        setResult(summary.outcome === "miss" ? "O ataque errou o alvo." :
          "O ataque acertou. Confira o resultado na atividade da mesa.");
      } else {
        setResult("A ação foi resolvida. Confira a atividade da mesa.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível usar esse poder.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  return (
    <section className="grid gap-3 text-sm">
      <p><strong>{actorName}</strong> usa {label} contra <strong>{targetName ?? "o alvo removido"}</strong>.</p>
      {result ? <p role="status">{result}</p> : <>
        {!targetName ? <p role="status">Esse alvo não está mais na mesa.</p>
          : !snapshot ? <p role="status">Consultando os poderes da ficha…</p>
          : snapshot.failed ? <p role="status">Não foi possível consultar os poderes. Tente abrir o menu do alvo de novo.</p>
          : !powers.length ? <p role="status">Essa ficha não tem um poder desse tipo disponível para esse alvo agora.</p>
          : null}
        {powers.length === 1 && <p>{powers[0].label} · graduação {powers[0].rank}</p>}
        {powers.length > 1 && <Label className="grid gap-2">Poder
          <NativeSelect value={selection} disabled={pending} onChange={(event) => setSelection(event.currentTarget.value)}>
            <option value="">Escolha um poder</option>
            {powers.map((power) => <option key={keyOf(power)} value={keyOf(power)}>
              {power.label} · graduação {power.rank}
            </option>)}
          </NativeSelect></Label>}
        <Button type="button" className="min-h-11" disabled={!selected || isExecuting || pending} onClick={() => void submit()}>
          {pending ? "Resolvendo…" : "Rolar " + label}
        </Button>
      </>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </section>
  );
}

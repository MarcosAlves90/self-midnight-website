"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { tabletopGmTurnVersionHeader } from "@/lib/tabletop-gm-turn-request";
import { getClientAuth } from "@/lib/firebase-auth";
import type { LinkedOffensiveReview } from "@/modules/powers/domain/linked-offensive-profile";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

type Option = { id: string; label: string; profile: LinkedOffensiveReview };
type Reversal = { powerId: string; targetId: string; powerName: string; targetName: string; available: boolean; reason?: string };
type Options = { version: number; options: Option[]; targets: { id: string; label: string }[]; reversals?: Reversal[]; limits?: string[] };
type Summary = {
  outcome: "hit" | "miss";
  critical: boolean;
  total: number;
  components: { effectId: string; outcome: string; total?: number; difficulty?: number }[];
};
type EncounterResponse = { encounter: Omit<EncounterDocument, "createdAt" | "updatedAt"> & { createdAt: string; updatedAt: string } };
type Response = EncounterResponse & { summary: Summary };

async function load<T>(encounterId: string, input?: object, gmTurnVersion?: number): Promise<T> {
  const token = await getClientAuth().currentUser?.getIdToken();
  if (!token) throw new Error("Entre na sua conta para usar o ataque.");
  const response = await fetch(`/api/encounters/${encodeURIComponent(encounterId)}/linked-offense`, {
    method: input ? "POST" : "GET", cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json",
      ...(gmTurnVersion === undefined ? {} : { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) }) },
    ...(input ? { body: JSON.stringify(input) } : {}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "O ataque Ligado não está disponível.");
  return data as T;
}

const names: Record<string, string> = { dano: "Dano", aflicao: "Aflição", enfraquecer: "Enfraquecer" };
const outcomes: Record<string, string> = {
  failed: "Falhou na resistência", resisted: "Resistiu", immune: "Imune",
  "automatic-failure": "Falha automática",
};

export function EncounterLinkedOffense({
  encounterId, version, onUpdate, scopedGmTurn = false,
  getOptions = () => load<Options>(encounterId, undefined, scopedGmTurn ? version : undefined),
  execute = (input) => load<Response>(encounterId, input, scopedGmTurn ? version : undefined),
}: {
  encounterId: string;
  version: number;
  scopedGmTurn?: boolean;
  onUpdate: (encounter: EncounterDocument) => void;
  getOptions?: () => Promise<Options>;
  execute?: (input: { powerId: string; targetId: string; expectedVersion: number }) => Promise<Response>;
}) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Options>();
  const [powerId, setPowerId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<Summary>();
  const [reversalNotice, setReversalNotice] = useState("");
  async function applyReverse(row: Reversal) {
    if (pending || options?.version !== version || !row.available) return;
    setPending(true); setError(""); setReversalNotice("");
    try {
      const result = await load<EncounterResponse & { removed: number }>(encounterId, {
        action: "reverse", powerId: row.powerId, targetId: row.targetId, expectedVersion: version,
      }, scopedGmTurn ? version : undefined);
      if (result.encounter.id !== encounterId || result.encounter.version !== version + 1)
        throw new Error("O encontro foi atualizado. Recarregue o mapa.");
      onUpdate({ ...result.encounter, createdAt: new Date(result.encounter.createdAt),
        updatedAt: new Date(result.encounter.updatedAt) });
      setReversalNotice(`Aflição própria removida de ${row.targetName}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível reverter a Aflição.");
    } finally { setPending(false); }
  }
  const selected = options?.options.find((option) => option.id === powerId);
  useEffect(() => {
    if (!open) return;
    let stale = false;
    getOptions().then((data) => {
      if (!stale) setOptions(data);
    }, (cause: unknown) => {
      if (!stale) setError(cause instanceof Error ? cause.message : "Não foi possível carregar as opções.");
    });
    return () => { stale = true; };
    // A changed encounter version or open state invalidates options, not render-local callback identities.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, encounterId, version, scopedGmTurn]);
  const inputClass = "border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 py-1 text-sm";
  const ready = options?.version === version && selected?.profile.status === "verified" &&
    options.targets.some((target) => target.id === targetId) && !pending;

  return (
    <details className="min-w-0 rounded-lg border p-3" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-sm font-medium">Efeitos ligados e reversão</summary>
      <p className="mt-2 text-xs text-muted-foreground">Uma ação e um ataque. Efeitos com a mesma defesa compartilham a resistência.</p>
      {open && !options && !error && <p role="status" className="mt-2 text-sm">Carregando poderes…</p>}
      {open && options && !options.options.length &&
        <p className="mt-2 text-sm text-muted-foreground">Nenhum poder Ligado está disponível neste turno.</p>}
      {open && options && options.options.length > 0 && <form className="mt-3 grid min-w-0 gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!ready) return;
          setPending(true); setError(""); setSummary(undefined);
          try {
            const result = await execute({ powerId, targetId, expectedVersion: version });
            if (result.encounter.id !== encounterId || result.encounter.version !== version + 1)
              throw new Error("A resposta pertence a outro estado do encontro. Atualize o mapa.");
            onUpdate({ ...result.encounter, createdAt: new Date(result.encounter.createdAt),
              updatedAt: new Date(result.encounter.updatedAt) });
            setSummary(result.summary);
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Não foi possível usar o poder.");
          } finally { setPending(false); }
        }}>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1 text-xs">Poder
            <NativeSelect className={inputClass} value={powerId} disabled={pending} onChange={(event) => setPowerId(event.target.value)}>
              <option value="">Selecione</option>
              {options.options.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
          <label className="grid min-w-0 gap-1 text-xs">Alvo
            <NativeSelect className={inputClass} value={targetId} disabled={pending} onChange={(event) => setTargetId(event.target.value)}>
              <option value="">Selecione</option>
              {options.targets.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
        </div>
        {selected?.profile.status === "verified" && <p className="break-words text-sm">
          {selected.profile.components.map(({ effectId, rank }) => `${names[effectId]} ${rank}`).join(" + ")}
        </p>}
        {selected?.profile.status === "unsupported" && <p className="text-sm text-muted-foreground">{selected.profile.reason}</p>}
        <Button type="submit" variant="outline" className="min-h-11 justify-self-start" disabled={!ready}>
          {pending ? "Resolvendo…" : "Executar ataque ligado"}
        </Button>
      </form>}
      {open && Boolean(options?.limits?.length) && <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
        {options?.limits?.map((limit) => <li key={limit}>{limit}</li>)}
      </ul>}
      {open && Boolean(options?.reversals?.length) && <section className="mt-3 space-y-2 rounded-md border p-3">
        <h3 className="text-sm font-medium">Reverter Aflição</h3>
        <p className="text-xs text-muted-foreground">Remova só a Aflição que você aplicou, como ação livre e com o alvo dentro do alcance.</p>
        {options?.reversals?.map((row) => <div key={JSON.stringify([row.powerId, row.targetId])}
          className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="break-words text-sm">{row.powerName} · {row.targetName}</p>
            {row.reason && <p className="text-xs text-muted-foreground">{row.reason}</p>}
          </div>
          <Button type="button" size="sm" variant="outline" disabled={pending || !row.available || options.version !== version}
            onClick={() => void applyReverse(row)}>Reverter</Button>
        </div>)}
      </section>}
      {reversalNotice && <p role="status" className="mt-2 text-sm">{reversalNotice}</p>}
      {error && <p role="alert" className="mt-2 break-words text-sm text-destructive">{error}</p>}
      {summary && <div role="status" className="mt-3 rounded-md border p-3 text-sm">
        <p className="font-medium">{summary.outcome === "hit" ? "Acerto" : "Errou"} · {summary.total}{summary.critical ? " · crítico" : ""}</p>
        {summary.components.length > 0 && <ul className="mt-2 space-y-1">
          {summary.components.map(({ effectId, outcome, total, difficulty }) => <li key={effectId} className="break-words">
            {names[effectId]}: {outcomes[outcome] ?? "Resolvido"}
            {total !== undefined && difficulty !== undefined ? ` (${total} contra CD ${difficulty})` : ""}
          </li>)}
        </ul>}
      </div>}
    </details>
  );
}

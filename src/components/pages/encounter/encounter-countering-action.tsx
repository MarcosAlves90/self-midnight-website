"use client";

import { tabletopGmTurnVersionHeader } from "@/lib/tabletop-gm-turn-request";
import { NativeSelect } from "@/components/ui/native-select";
import { useRef, useState } from "react";
import { EncounterCounteringReaction } from "./encounter-countering-reaction";
import { Button } from "@/components/ui/button";
import type {
  CounteringEffectRef,
  CounteringInput,
  CounteringRecord,
  CounteringOccurrence,
} from "@/modules/encounter-countering/countering-types";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

interface Options {
  actorId: string | null;
  counters: {
    powerId: string;
    effectId: string;
    label: string;
    rank: number;
  }[];
  targets: {
    source: CounteringEffectRef;
    subjectId: string;
    label: string;
    manifestation?: CounteringOccurrence;
  }[];
}

export function EncounterCounteringAction({
  encounter,
  currentUserId,
  getToken,
  scopedGmTurn = false,
}: Readonly<{
  encounter: EncounterDocument;
  currentUserId: string;
  getToken: () => Promise<string>;
  scopedGmTurn?: boolean;
}>) {
  const [options, setOptions] = useState<Options | null>(null);
  const [counterIndex, setCounterIndex] = useState("");
  const [targetIndex, setTargetIndex] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [localRecord, setLocalRecord] = useState<CounteringRecord>();
  const requestId = useRef<{ key: string; id: string } | null>(null);
  const isGm = encounter.adminId === currentUserId;
  const currentTurn = JSON.stringify([
    encounter.state.round,
    encounter.state.activeParticipantId,
  ]);
  const saved = encounter.session?.counteringRecords ?? [];
  const merged =
    localRecord &&
    !saved.some(
      (entry) =>
        entry.id === localRecord.id &&
        (entry.status !== "pending" || localRecord.status === "pending"),
    )
      ? [...saved.filter((entry) => entry.id !== localRecord.id), localRecord]
      : saved;
  const records = merged
    .filter((entry) => isGm || entry.submittedBy === currentUserId)
    .slice()
    .reverse();
  const endpoint = `/api/encounters/${encodeURIComponent(encounter.id)}/countering`;
  const selectStyle =
    "h-8 w-full rounded border border-slate-600 bg-slate-950 px-2 text-sm";

  async function request<T>(body?: { action: string; [key: string]: unknown }): Promise<T> {
    const token = await getToken();
    const response = await fetch(endpoint, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(scopedGmTurn && (!body || body.action === "propose")
          ? { [tabletopGmTurnVersionHeader]: String(encounter.version) } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const reply = await response.json();
    if (!response.ok)
      throw new Error(reply.message ?? "Falha ao consultar contraposição.");
    return reply as T;
  }

  async function run(operation: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await operation();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível concluir a operação.",
      );
    } finally {
      setBusy(false);
    }
  }

  function reload() {
    return run(async () => {
      const result = await request<Options>();
      setOptions(result);
      setCounterIndex("");
      setTargetIndex("");
    });
  }

  function propose() {
    if (!options?.actorId || counterIndex === "" || targetIndex === "") return;
    const counter = options.counters[Number(counterIndex)];
    const target = options.targets[Number(targetIndex)];
    if (!counter || !target) return;
    const refs = {
      counter: {
        participantId: options.actorId,
        powerId: counter.powerId,
        effectId: counter.effectId,
      },
      source: target.source,
      subjectId: target.subjectId,
      ...(target.manifestation ? { manifestation: target.manifestation } : {}),
    };
    const key = JSON.stringify(refs);
    if (requestId.current?.key !== key)
      requestId.current = { key, id: globalThis.crypto.randomUUID() };
    const input: CounteringInput = { id: requestId.current.id, ...refs };
    void run(async () => {
      const result = await request<{ record: CounteringRecord }>({
        action: "propose",
        input,
      });
      setLocalRecord(result.record);
      requestId.current = null;
      setCounterIndex("");
      setTargetIndex("");
    });
  }

  function decide(action: "approve" | "reject", id: string) {
    return run(async () => {
      const result = await request<{ record: CounteringRecord }>({
        action,
        id,
      });
      setLocalRecord(result.record);
    });
  }

  return (
    <details className="mt-3 rounded border border-slate-700 p-2">
      <summary className="cursor-pointer font-medium">
        Contrapor um efeito
      </summary>
      <div className="mt-2 space-y-2 text-xs">
        <EncounterCounteringReaction
          encounter={encounter}
          currentUserId={currentUserId}
          getToken={getToken}
          scopedGmTurn={scopedGmTurn}
        />
        <h3 className="font-medium">Contrapor um efeito em andamento</h3>
        <p>
          O mestre verifica descritores e alcance. Você pode escolher uma
          Aflição ativa, um efeito secundário pendente ou uma concentração.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => void reload()}
        >
          Consultar efeitos neste turno
        </Button>
        {options && !options.actorId && (
          <p>É preciso estar no turno da sua ficha.</p>
        )}
        {options?.actorId &&
          (options.targets.length === 0 || options.counters.length === 0) && (
            <p>Sem combinação de efeitos para contrapor neste turno.</p>
          )}
        {options?.actorId &&
          options.targets.length > 0 &&
          options.counters.length > 0 && (
            <div className="space-y-2">
              <label className="block">
                Meu efeito de contrapartida
                <NativeSelect
                  className={selectStyle}
                  value={counterIndex}
                  onChange={(event) => setCounterIndex(event.target.value)}
                >
                  <option value="">Selecione um efeito</option>
                  {options.counters.map((option, index) => (
                    <option key={index} value={index}>
                      {option.label} (graduação {option.rank})
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="block">
                Aflição em andamento
                <NativeSelect
                  className={selectStyle}
                  value={targetIndex}
                  onChange={(event) => setTargetIndex(event.target.value)}
                >
                  <option value="">Selecione uma Aflição</option>
                  {options.targets.map((option, index) => (
                    <option key={index} value={index}>
                      {option.label}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <Button
                type="button"
                size="sm"
                disabled={busy || !counterIndex || !targetIndex}
                onClick={propose}
              >
                Pedir contraposição ao GM
              </Button>
            </div>
          )}
        {error && (
          <p role="alert" className="text-red-300">
            {error}
          </p>
        )}
        <ul className="space-y-2" aria-live="polite">
          {records.map((entry) => (
            <li key={entry.id} className="rounded border border-slate-700 p-2">
              <p>
                {entry.counterEffect.label} (
                {entry.counterEffect.descriptors.join(", ")}; alcance{" "}
                {entry.counterEffect.range}) contra {entry.sourceEffect.label} (
                {entry.sourceEffect.descriptors.join(", ")})
              </p>
              {entry.result ? (
                <p>
                  {entry.result.outcome === "countered"
                    ? "Aflição encerrada"
                    : "A Aflição continua"}
                  . Teste: {entry.result.firstTotal} ×{" "}
                  {entry.result.secondTotal}
                  {entry.result.tieBreakD20 !== undefined
                    ? ` · desempate ${entry.result.tieBreakD20}`
                    : ""}
                  .
                </p>
              ) : (
                <p>
                  {entry.status === "rejected"
                    ? "Pedido recusado pelo GM."
                    : entry.turnKey === currentTurn
                      ? "Aguardando decisão do GM."
                      : "O turno deste pedido já passou."}
                </p>
              )}
              {isGm && entry.status === "pending" && (
                <div className="mt-1 flex flex-wrap gap-1">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy || entry.turnKey !== currentTurn}
                    onClick={() => void decide("approve", entry.id)}
                  >
                    Autorizar e rolar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void decide("reject", entry.id)}
                  >
                    Recusar
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

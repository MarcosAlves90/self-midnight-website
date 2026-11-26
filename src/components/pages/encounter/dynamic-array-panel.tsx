"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type {
  DynamicAllocationInput,
  DynamicArrayOption,
} from "@/modules/power-uses/domain/dynamic-alternate-effects";

export interface DynamicArrayPanelHandlers {
  load: () => Promise<{ version: number; arrays: DynamicArrayOption[] }>;
  save: (input: DynamicAllocationInput) => Promise<void>;
}

type Loaded = Awaited<ReturnType<DynamicArrayPanelHandlers["load"]>>;
const key = (value: { powerId: string; effectId: string }) =>
  JSON.stringify([value.powerId, value.effectId]);

export function DynamicArrayPanel({
  handlers,
  version,
  actorId,
}: {
  handlers: DynamicArrayPanelHandlers;
  version: number;
  actorId: string;
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [arrayId, setArrayId] = useState("");
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const selected = loaded?.arrays.find((item) => item.arrayId === arrayId);

  useEffect(() => {
    if (!open) return;
    let obsolete = false;
    handlers.load().then(
      (result) => {
        if (obsolete) return;
        setLoaded(result);
        const next =
          result.arrays.find((array) => array.arrayId === arrayId) ??
          result.arrays[0];
        setArrayId(next?.arrayId ?? "");
        setDraft(
          Object.fromEntries(
            (next?.entries ?? []).map((item) => [key(item), item.rank]),
          ),
        );
      },
      (cause: unknown) => {
        if (!obsolete)
          setMessage(
            cause instanceof Error
              ? cause.message
              : "Não foi possível carregar os grupos.",
          );
      },
    );
    return () => {
      obsolete = true;
    };
    // The encounter snapshot, not a recreated handler, invalidates draft data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, version, actorId]);

  async function save() {
    if (
      !loaded ||
      !selected ||
      loaded.version !== version ||
      !selected.canChange
    )
      return;
    setBusy(true);
    setMessage("");
    try {
      await handlers.save({
        arrayId: selected.arrayId,
        encounterVersion: loaded.version,
        entries: selected.members.flatMap((member) => {
          const rank = draft[key(member)] ?? 0;
          return rank > 0
            ? [{ powerId: member.powerId, effectId: member.effectId, rank }]
            : [];
        }),
      });
      setMessage("Alocação salva.");
    } catch (cause) {
      setMessage(
        cause instanceof Error
          ? cause.message
          : "Não foi possível salvar a alocação.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <Button
        variant="outline"
        onClick={() => {
          setOpen(!open);
          setMessage("");
        }}
      >
        {open ? "Ocultar" : "Abrir"} efeitos alternativos dinâmicos
      </Button>
      {open && !loaded && !message && <p>Carregando grupos dinâmicos…</p>}
      {open && loaded?.arrays.length === 0 && (
        <p>Não há grupo dinâmico válido na ficha vinculada.</p>
      )}
      {open && selected && (
        <>
          <label className="block">
            Grupo
            <select
              value={arrayId}
              className="ml-2 border"
              onChange={(event) => {
                const next = loaded?.arrays.find(
                  (array) => array.arrayId === event.target.value,
                );
                setArrayId(event.target.value);
                setDraft(
                  Object.fromEntries(
                    (next?.entries ?? []).map((item) => [key(item), item.rank]),
                  ),
                );
                setMessage("");
              }}
            >
              {loaded?.arrays.map((array) => (
                <option key={array.arrayId} value={array.arrayId}>
                  {array.name}
                </option>
              ))}
            </select>
          </label>
          <p>
            Pool de {selected.pool} PP. A alocação atual usa {selected.spent}{" "}
            PP. Zero desativa o efeito.
          </p>
          <p>
            Redistribuir é uma ação livre, uma vez por turno. O servidor calcula
            o custo das graduações escolhidas.
          </p>
          {selected.members.map((member) => (
            <label
              key={key(member)}
              className="flex items-center justify-between gap-2"
            >
              <span>
                {member.name}: {member.effectName} (até {member.maxRank})
              </span>
              <input
                type="number"
                min={0}
                max={member.maxRank}
                step={1}
                className="w-20 rounded border p-1"
                disabled={busy || !selected.canChange}
                value={draft[key(member)] ?? 0}
                onChange={(event) => {
                  const n = Number(event.target.value);
                  if (Number.isSafeInteger(n) && n >= 0 && n <= member.maxRank)
                    setDraft({ ...draft, [key(member)]: n });
                }}
              />
            </label>
          ))}
          <Button
            disabled={
              busy || !selected.canChange || loaded?.version !== version
            }
            onClick={() => void save()}
          >
            Aplicar alocação
          </Button>
          {!selected.canChange && (
            <p>Este grupo já foi alterado neste turno.</p>
          )}
        </>
      )}
      {open && message && <p role="status">{message}</p>}
    </section>
  );
}

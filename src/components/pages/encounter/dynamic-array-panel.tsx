"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { EncounterArrayInput, EncounterArrayOptions } from "@/modules/power-uses/domain/encounter-array-selection";

export interface DynamicArrayPanelHandlers {
  load: (gmTurnVersion?: number) => Promise<Omit<EncounterArrayOptions, "staticArrays"> & Partial<Pick<EncounterArrayOptions, "staticArrays">>>;
  save: (input: EncounterArrayInput, gmTurnVersion?: number) => Promise<void>;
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

  async function saveStatic(arrayId: string, memberId: string) {
    if (!loaded || loaded.version !== version || busy ||
        !(loaded.staticArrays?.some((array) => array.arrayId === arrayId && array.canSelect) ||
          loaded.arrays.some((array) => array.arrayId === arrayId && array.canChange &&
            array.staticMembers?.some((member) => member.id === memberId)))) return;
    setBusy(true);
    setMessage("");
    try {
      await handlers.save({ mode: "static", arrayId, memberId, encounterVersion: loaded.version });
      setMessage("Efeito ativo atualizado.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Não foi possível trocar o efeito.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="min-w-0 space-y-3 rounded-lg border p-3 sm:p-4">
      <Button
        variant="outline"
        onClick={() => {
          setOpen(!open);
          setMessage("");
        }}
      >
        {open ? "Ocultar" : "Abrir"} arranjos de poderes
      </Button>
      {open && !loaded && !message && <p role="status">Carregando arranjos…</p>}
      {open && loaded && !loaded.arrays.length && !loaded.staticArrays?.length && (
        <p className="text-sm text-muted-foreground">A ficha vinculada não possui arranjos de poderes.</p>
      )}
      {open && Boolean(loaded?.staticArrays?.length) && (
        <section className="space-y-2" aria-label="Arranjos estáticos">
          <h3 className="text-sm font-semibold">Arranjos estáticos</h3>
          <p className="text-xs text-muted-foreground">Só um efeito fica ativo. A troca é uma ação livre no seu turno.</p>
          {loaded?.staticArrays?.map((array) => (
            <div key={array.arrayId} className="space-y-2 rounded-md border border-border p-3">
              <p className="font-medium">{array.label}</p>
              {array.review.status === "eligible" ? (
                <>
                  <p className="text-xs text-muted-foreground">
                    {array.review.constructionCost} PP no total · até {array.review.primaryBudget} PP por alternativa
                  </p>
                  {array.review.members.map((member) => {
                    const active = member.id === array.activeMemberId;
                    return (
                      <div key={member.id} className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words text-sm">{member.name}</p>
                          <p className="text-xs text-muted-foreground">Graduação {member.rank} · {member.resistance} CD {member.resistanceDC}</p>
                        </div>
                        {active ? <span className="text-xs font-semibold text-primary">Ativo</span> : (
                          <Button type="button" size="sm" variant="outline"
                            aria-label={"Ativar " + member.name}
                            disabled={busy || !array.canSelect || loaded?.version !== version}
                            onClick={() => void saveStatic(array.arrayId, member.id)}>Ativar</Button>
                        )}
                      </div>
                    );
                  })}
                  {array.blockedReason && <p className="text-xs text-muted-foreground">{array.blockedReason}</p>}
                </>
              ) : <p className="text-xs text-muted-foreground">{array.blockedReason ?? "Arranjo não avaliado."}</p>}
            </div>
          ))}
        </section>
      )}
      {open && selected && (
        <>
          <h3 className="text-sm font-semibold">Arranjos dinâmicos</h3>
          <label className="grid min-w-0 gap-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-3">
            Grupo
            <NativeSelect
              value={arrayId}
              className="border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 py-1 text-sm"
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
            </NativeSelect>
          </label>
          {selected.staticMembers?.length ? (
            <fieldset className="min-w-0 space-y-2 rounded-md border border-border p-3">
              <legend className="px-1 text-sm font-medium">Efeitos exclusivos</legend>
              <p className="text-xs text-muted-foreground">
                Ative um efeito inteiro ou distribua pontos abaixo. As duas opções não funcionam juntas e compartilham uma troca por turno.
              </p>
              {selected.staticMembers.map((member) => {
                const active = selected.activeStaticMemberId === member.id;
                return (
                  <div key={member.id} className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words text-sm">{member.name}</p>
                      <p className="text-xs text-muted-foreground">Graduação {member.rank} · {member.cost} PP</p>
                    </div>
                    {active ? <span className="text-xs font-semibold text-primary">Ativo</span> : (
                      <Button type="button" size="sm" variant="outline" aria-label={"Ativar " + member.name}
                        disabled={busy || !selected.canChange || loaded?.version !== version}
                        onClick={() => void saveStatic(selected.arrayId, member.id)}>Ativar</Button>
                    )}
                  </div>
                );
              })}
            </fieldset>
          ) : null}
          <p className="text-sm">
            Até {selected.pool} PP para distribuir. {selected.activeStaticMemberId
              ? "Aplicar uma alocação desativa o efeito exclusivo."
              : `Alocação atual: ${selected.spent} PP. Zero desativa o efeito.`}
          </p>
          <p className="text-xs text-muted-foreground">
            Redistribuir é uma ação livre, uma vez por turno. O servidor calcula
            o custo das graduações escolhidas.
          </p>
          {selected.members.map((member) => (
            <label
              key={key(member)}
              className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
            >
              <span className="min-w-0 break-words text-sm">
                {member.name}: {member.effectName}
                <span className="block text-xs text-muted-foreground">Até {member.maxRank} graduações</span>
              </span>
              <Input
                type="number"
                min={0}
                max={member.maxRank}
                step={1}
                className="border-input bg-background min-h-11 w-16 rounded-md border px-2 text-sm sm:w-20"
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
          {!selected.canChange && <p className="text-xs text-muted-foreground">{selected.changeBlockedReason}</p>}
        </>
      )}
      {open && message && <p role="status">{message}</p>}
    </section>
  );
}

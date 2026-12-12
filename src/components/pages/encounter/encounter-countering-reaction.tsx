"use client";

import { tabletopGmTurnVersionHeader } from "@/lib/tabletop-gm-turn-request";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { isCounteringDeclarationCurrent } from "@/modules/encounter-countering/countering-declaration";
import type { CounteringInterruptMethod } from "@/modules/encounter-countering/resolve-countering-interrupt";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

type PowerChoice = { powerId: string; effectId: string; label: string };
type Options = {
  options: Array<
    PowerChoice & { rank: number; nativeReaction: boolean; personal: boolean }
  >;
  damageOptions: PowerChoice[];
  targets?: string[];
};
const methods: Record<CounteringInterruptMethod, string> = {
  ready: "Preparar",
  reaction: "Reação do poder",
  "hero-point": "Ponto Heroico",
};
const selectStyle =
  "w-full min-w-0 rounded-md border border-input bg-background px-2 py-1.5 text-sm";
const keyFor = ({ powerId, effectId }: PowerChoice) =>
  JSON.stringify([powerId, effectId]);

export function EncounterCounteringReaction({
  encounter,
  currentUserId,
  getToken,
  scopedGmTurn = false,
  scopedReaction,
}: {
  encounter: EncounterDocument;
  currentUserId: string;
  getToken: () => Promise<string>;
  scopedGmTurn?: boolean;
  scopedReaction?: { participantId: string; declarationId: string };
}) {
  const { state, session } = encounter;
  const titleId = useId();
  const activeId = state.activeParticipantId;
  const isGm = encounter.adminId === currentUserId;
  const participants = state.initiativeOrder.flatMap((id) => {
    const row = state.participants[id];
    return row?.characterId && row.kind !== "object" ? [row] : [];
  });
  const people = participants.filter(
    (row) => scopedReaction ? row.id === scopedReaction.participantId
      : scopedGmTurn ? row.id === activeId : getEncounterParticipantUserId(row) === currentUserId,
  );
  const [chosenActor, setChosenActor] = useState("");
  const actorId = people.some(({ id }) => id === chosenActor)
    ? chosenActor
    : (people[0]?.id ?? "");
  const [loaded, setLoaded] = useState<{ actorId: string; value: Options }>();
  const options = loaded?.actorId === actorId ? loaded.value : undefined;
  const [attackPower, setAttackPower] = useState("");
  const [attackTarget, setAttackTarget] = useState("");
  const [declarationId, setDeclarationId] = useState("");
  const [counterPower, setCounterPower] = useState("");
  const [method, setMethod] = useState<CounteringInterruptMethod>(scopedReaction ? "reaction" : "ready");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const operation = useRef<{ key: string; id: string } | undefined>(undefined);
  const announcements =
    session?.counteringDeclarations?.filter((row) =>
      isCounteringDeclarationCurrent(state, row) && (!scopedReaction || row.id === scopedReaction.declarationId),
    ) ?? [];
  const lastOwnAttack = [...(session?.counteringDeclarations ?? [])]
    .reverse()
    .find(
      (row) =>
        (scopedGmTurn ? row.incoming.participantId === actorId : row.ownerId === currentUserId) &&
        row.status === "resolved" &&
        row.summary,
    );
  const declaration = announcements.find(
    (row) => row.id === (scopedReaction?.declarationId ?? declarationId) && row.incoming.participantId !== actorId,
  );
  const compatible =
    options?.options.filter(
      (power) =>
        (method === "reaction") === power.nativeReaction &&
        (!power.personal || declaration?.subjectId === actorId),
    ) ?? [];
  const attack = options?.damageOptions.find(
    (choice) => keyFor(choice) === attackPower,
  );
  const counter = compatible.find((choice) => keyFor(choice) === counterPower);
  const availableMethod =
    method === "ready"
      ? activeId === actorId &&
        !state.participants[actorId]?.readiedAction &&
        (state.actionsByParticipant[actorId]?.standard ?? 0) > 0
      : declaration !== undefined &&
        activeId === declaration.incoming.participantId &&
        (method !== "reaction" || declaration.subjectId === actorId) &&
        (method !== "hero-point" ||
          (declaration.subjectId === actorId &&
            (session?.participants[actorId]?.heroPoints ?? 0) > 0));
  const records = (session?.counteringInterrupts ?? [])
    .filter((row) => isGm || row.counterOwnerId === currentUserId)
    .slice(-8)
    .reverse();
  const endpoint = `/api/encounters/${encodeURIComponent(encounter.id)}/countering`;
  const name = (id: string) => state.participants[id]?.label ?? id;
  const [cancellable, setCancellable] = useState<{ version: number; ids: string[] }>();
  const hasAnnouncements = announcements.length > 0;
  useEffect(() => {
    if (!encounter.tabletop || (!isGm && !scopedGmTurn) || !hasAnnouncements) return;
    let expired = false;
    void request<{ ids: string[] }>(endpoint + "?delegatedAnnouncements=1").then(
      (data) => { if (!expired) setCancellable({ version: encounter.version, ids: data.ids }); },
      () => { if (!expired) setCancellable(undefined); },
    );
    return () => { expired = true; };
    // The committed table version invalidates the operation choices.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encounter.tabletop, encounter.version, endpoint, isGm, scopedGmTurn, hasAnnouncements]);

  async function request<T>(path: string, body?: { action: string; [key: string]: unknown }): Promise<T> {
    const token = await getToken();
    const response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...((scopedGmTurn || scopedReaction) && (!body || body.action === "declare-damage" ||
          body.action === "withdraw-damage" || body.action === "propose-interrupt")
          ? { [tabletopGmTurnVersionHeader]: String(encounter.version) } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const reply = await response.json();
    if (!response.ok)
      throw new Error(
        reply.message ?? "Não foi possível concluir a contraposição.",
      );
    return reply as T;
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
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

  function command(action: string, input: object, message: string) {
    return run(async () => {
      const key = JSON.stringify([action, input]);
      if (operation.current?.key !== key)
        operation.current = { key, id: globalThis.crypto.randomUUID() };
      await request(endpoint, {
        action,
        input: { id: operation.current.id, ...input },
      });
      operation.current = undefined;
      setNotice(message);
    });
  }

  return (
    <section
      className="space-y-3 rounded-lg border border-border p-3 text-sm"
      aria-labelledby={titleId}
    >
      <div className="space-y-1">
        <h3 id={titleId} className="font-medium">
          {scopedReaction ? "Responder com a ficha selecionada" : "Contrapor antes do ataque"}
        </h3>
        <p className="text-xs text-muted-foreground">
          Anuncie um Dano direto. O mestre confirma a oposição e a resposta só é
          resolvida quando esse ataque é usado.
        </p>
      </div>
      {people.length > 0 && (
        <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className="grid min-w-0 gap-1">
            {scopedReaction ? "Ficha selecionada" : scopedGmTurn ? "Ficha ativa" : "Minha ficha"}
            <NativeSelect
              className={selectStyle}
              value={actorId}
              disabled={busy}
              onChange={(event) => {
                setChosenActor(event.target.value);
                setAttackPower("");
                setAttackTarget("");
                setCounterPower("");
                setDeclarationId("");
              }}
            >
              {people.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </label>
          <Button
            variant="outline"
            size="sm"
            type="button"
            disabled={busy || !actorId}
            onClick={() =>
              void run(async () => {
                const reply = await request<Options>(
                  `${endpoint}?reactingParticipantId=${encodeURIComponent(actorId)}${scopedReaction ? `&declarationId=${encodeURIComponent(scopedReaction.declarationId)}` : ""}`,
                );
                setLoaded({ actorId, value: reply });
              })
            }
          >
            {options ? "Atualizar efeitos" : "Consultar meus efeitos"}
          </Button>
        </div>
      )}
      {options && !scopedReaction && (
        <details
          open={activeId === actorId || announcements.length === 0}
          className="rounded-md border border-border p-2"
        >
          <summary className="cursor-pointer font-medium">
            Anunciar meu ataque
          </summary>
          <fieldset className="mt-2 grid min-w-0 gap-2" disabled={busy}>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="grid min-w-0 gap-1">
                Dano direto
                <NativeSelect
                  className={selectStyle}
                  value={attackPower}
                  onChange={(event) => setAttackPower(event.target.value)}
                >
                  <option value="">Escolha o efeito</option>
                  {options.damageOptions.map((choice) => (
                    <option key={keyFor(choice)} value={keyFor(choice)}>
                      {choice.label}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="grid min-w-0 gap-1">
                Alvo anunciado
                <NativeSelect
                  className={selectStyle}
                  value={attackTarget}
                  onChange={(event) => setAttackTarget(event.target.value)}
                >
                  <option value="">Escolha o alvo</option>
                  {participants
                    .filter(({ id }) => id !== actorId && (!scopedGmTurn || options.targets?.includes(id)))
                    .map(({ id, label }) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                </NativeSelect>
              </label>
            </div>
            <div>
              <Button
                size="sm"
                type="button"
                disabled={!attack || !attackTarget}
                onClick={() => {
                  if (!attack) return;
                  void command(
                    "declare-damage",
                    {
                      incoming: {
                        participantId: actorId,
                        powerId: attack.powerId,
                        effectId: attack.effectId,
                      },
                      subjectId: attackTarget,
                    },
                    "Ataque anunciado. Use o mesmo poder e alvo no painel de Dano quando for resolver.",
                  );
                }}
              >
                Anunciar ataque
              </Button>
            </div>
          </fieldset>
        </details>
      )}
      {announcements.length > 0 && (
        <ul className="grid gap-2" aria-label="Ataques anunciados">
          {announcements.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-2 py-1.5"
            >
              <span className="min-w-0 break-words">
                {name(row.incoming.participantId)}: {row.label} em{" "}
                {name(row.subjectId)}
              </span>
              {(row.ownerId === currentUserId || (cancellable?.version === encounter.version && cancellable.ids.includes(row.id))) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await request(endpoint, {
                        action: "withdraw-damage",
                        id: row.id,
                      });
                      setNotice("Anúncio retirado.");
                    })
                  }
                >
                  {row.ownerId === currentUserId ? "Retirar anúncio" : "Cancelar anúncio delegado"}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {(!scopedGmTurn || scopedReaction) && options &&
        announcements.some(
          ({ incoming }) => incoming.participantId !== actorId,
        ) && (
          <fieldset
            className="grid min-w-0 gap-2 rounded-md border border-border p-2"
            disabled={busy}
          >
            <legend className="px-1 font-medium">Responder a um anúncio</legend>
            <label className="grid min-w-0 gap-1">
              Ataque a contrapor
              <NativeSelect
                className={selectStyle}
                value={declaration?.id ?? ""}
                onChange={(event) => {
                  setDeclarationId(event.target.value);
                  setCounterPower("");
                }}
              >
                <option value="">Escolha o anúncio</option>
                {announcements
                  .filter(({ incoming }) => incoming.participantId !== actorId)
                  .map((row) => (
                    <option key={row.id} value={row.id}>
                      {name(row.incoming.participantId)} · {row.label} →{" "}
                      {name(row.subjectId)}
                    </option>
                  ))}
              </NativeSelect>
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="grid min-w-0 gap-1">
                Como reagir
                <NativeSelect
                  className={selectStyle}
                  value={method}
                  onChange={(event) => {
                    setMethod(event.target.value as CounteringInterruptMethod);
                    setCounterPower("");
                  }}
                >
                  {Object.entries(methods).filter(([key]) => !scopedReaction || key !== "ready").map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label className="grid min-w-0 gap-1">
                Efeito de contrapartida
                <NativeSelect
                  className={selectStyle}
                  value={counterPower}
                  onChange={(event) => setCounterPower(event.target.value)}
                >
                  <option value="">Escolha o efeito</option>
                  {compatible.map((choice) => (
                    <option key={keyFor(choice)} value={keyFor(choice)}>
                      {choice.label} ({choice.rank})
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>
            <p className="text-xs text-muted-foreground">
              {method === "ready"
                ? "Preparar usa uma ação padrão agora, no seu turno."
                : method === "hero-point"
                  ? "Somente o alvo no turno da fonte; cobra 1 ponto ao tentar a oposição."
                  : "Use um efeito com o gatilho Ao ser atacado se você for o alvo. Não exige Preparar nem Ponto Heroico."}
            </p>
            <div>
              <Button
                size="sm"
                type="button"
                disabled={!declaration || !counter || !availableMethod}
                onClick={() => {
                  if (!declaration || !counter) return;
                  void command(
                    "propose-interrupt",
                    {
                      declarationId: declaration.id,
                      incoming: declaration.incoming,
                      subjectId: declaration.subjectId,
                      method,
                      counter: {
                        participantId: actorId,
                        powerId: counter.powerId,
                        effectId: counter.effectId,
                      },
                    },
                    "Resposta registrada para o mestre avaliar.",
                  );
                }}
              >
                Pedir contraposição
              </Button>
            </div>
          </fieldset>
        )}
      {records.length > 0 && (
        <ul className="grid gap-2" aria-label="Respostas de contraposição">
          {records.map((row) => {
            const announced = announcements.find(
              ({ id }) => id === row.declarationId,
            );
            const current = announced !== undefined;
            return (
              <li
                key={row.id}
                className="grid gap-1.5 rounded-md border border-border p-2"
              >
                <span>
                  {name(row.counter.participantId)} · {methods[row.method]} ·
                  contra {name(row.incoming.participantId)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {row.status === "resolved"
                    ? row.result?.outcome === "countered"
                      ? "Ataque interrompido"
                      : "O ataque seguiu"
                    : row.status === "rejected"
                      ? "Não foi aplicado"
                      : !current
                        ? "Anúncio encerrado"
                        : row.status === "approved"
                          ? "Aprovada, aguardando o ataque"
                          : "Aguardando o mestre"}
                </span>
                {isGm && row.counterDescription && announced && (
                  <p className="text-xs text-muted-foreground">
                    {row.counterDescription.label} (
                    {row.counterDescription.descriptors.join(", ")}){" × "}
                    {announced.label} ({announced.descriptors.join(", ")}).
                    {row.counterDescription.reactionTrigger
                      ? ` Gatilho da ficha: ${row.counterDescription.reactionTrigger}.`
                      : ""}
                  </p>
                )}
                {isGm &&
                  (row.status === "pending" || row.status === "approved") &&
                  current && (
                    <div className="flex flex-wrap gap-2">
                      {row.status === "pending" && (
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          disabled={
                            busy || activeId !== row.incoming.participantId
                          }
                          onClick={() =>
                            void run(async () => {
                              await request(endpoint, {
                                action: "approve-interrupt",
                                id: row.id,
                              });
                              setNotice("Oposição confirmada.");
                            })
                          }
                        >
                          Confirmar oposição
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            await request(endpoint, {
                              action: "reject-interrupt",
                              id: row.id,
                            });
                            setNotice("Resposta recusada.");
                          })
                        }
                      >
                        {row.status === "approved"
                          ? "Cancelar aprovação"
                          : "Recusar"}
                      </Button>
                    </div>
                  )}
              </li>
            );
          })}
        </ul>
      )}
      {lastOwnAttack?.summary && (
        <div
          className="space-y-1 rounded-md border border-border p-2"
          aria-label="Último ataque anunciado"
        >
          <p className="font-medium">
            {lastOwnAttack.label} em {name(lastOwnAttack.subjectId)}
          </p>
          <p className="text-xs text-muted-foreground">
            {"mode" in lastOwnAttack.summary &&
            lastOwnAttack.summary.mode === "countered"
              ? "Interrompido por contraposição; não houve rolagem de ataque nem Dano."
              : "Ataque anunciado resolvido pelo fluxo de Dano."}
          </p>
        </div>
      )}
      {notice && (
        <p role="status" className="text-xs">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

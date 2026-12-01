"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormInput } from "@/components/ui/form-input";
import { Label } from "@/components/ui/label";
import { getClientAuth } from "@/lib/firebase-auth";
import { isLocalMode } from "@/lib/runtime-mode";
import { advantageCatalog } from "@/modules/advantages/catalog";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { adjudicatedHeroPointLabels as labels } from "@/modules/hero-point-uses/domain/adjudicated-hero-point";
import type {
  AdjudicatedHeroPointUse,
  HeroPointAdjudication,
} from "@/modules/session-state/domain/types";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const instructions: Record<AdjudicatedHeroPointUse, string> = {
  "edit-scene":
    "O detalhe acrescenta algo à cena sem apagar fatos, dano ou efeitos já resolvidos.",
  inspiration:
    "A pista ou ajuda registrada é significativa e foi entregue à mesa.",
  "heroic-feat":
    "O personagem pode usar a vantagem e cumpre os pré-requisitos. Aplique o benefício à mesa; a ficha não muda.",
  "instant-counter":
    "O efeito é dirigido ao herói, ainda não foi aplicado e a contraposição é apropriada. O mestre aplica o resultado à mesa, não aos ataques já registrados.",
};

type Send = (payload: Record<string, unknown>) => Promise<boolean>;

function DecisionForm({
  entry,
  send,
  pending,
  ended,
}: {
  entry: HeroPointAdjudication;
  send: Send;
  pending: boolean;
  ended: boolean;
}) {
  const identifier = useId();
  const [confirmed, setConfirmed] = useState(false);
  const [outcome, setOutcome] = useState("");
  const [counterRank, setCounterRank] = useState("");
  const [incomingRank, setIncomingRank] = useState("");
  const counter = entry.use === "instant-counter";

  function decide(approved: boolean) {
    void send({
      action: "decide",
      id: entry.id,
      outcome,
      approved,
      confirmed,
      ...(counter && approved
        ? {
            counterRank: Number(counterRank),
            incomingRank: Number(incomingRank),
          }
        : {}),
    });
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={identifier}>Resultado ou motivo da decisão</Label>
      <FormInput
        id={identifier}
        value={outcome}
        maxLength={600}
        onChange={(event) => setOutcome(event.target.value)}
      />
      {counter && !ended && (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor={identifier + "-counter"}>
              Graduação da contraposição
            </Label>
            <FormInput
              id={identifier + "-counter"}
              type="number"
              min={1}
              step={1}
              value={counterRank}
              onChange={(event) => setCounterRank(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={identifier + "-incoming"}>
              Graduação do efeito recebido
            </Label>
            <FormInput
              id={identifier + "-incoming"}
              type="number"
              min={1}
              step={1}
              value={incomingRank}
              onChange={(event) => setIncomingRank(event.target.value)}
            />
          </div>
        </div>
      )}
      {!ended && (
        <label className="flex items-start gap-2 text-sm">
          <Checkbox
            className="mt-1"
            checked={confirmed}
            onCheckedChange={(state) => setConfirmed((state === true))}
          />
          {instructions[entry.use]}
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => decide(true)}
          disabled={
            pending ||
            ended ||
            !confirmed ||
            !outcome.trim() ||
            (counter && (!counterRank || !incomingRank))
          }
        >
          Confirmar e gastar 1 ponto
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => decide(false)}
          disabled={pending || !outcome.trim()}
        >
          Recusar sem gastar
        </Button>
      </div>
    </div>
  );
}

export function EncounterHeroPointAdjudications({
  encounter,
  userId,
}: {
  encounter: EncounterDocument;
  userId: string;
}) {
  const identifier = useId();
  const requestId = useRef("");
  const inProgress = useRef(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [participantId, setParticipantId] = useState("");
  const [use, setUse] = useState<AdjudicatedHeroPointUse>("edit-scene");
  const [description, setDescription] = useState("");
  const [advantageId, setAdvantageId] = useState("");
  const { session, state } = encounter;
  if (isLocalMode || !session) return null;
  const isMaster = encounter.adminId === userId;
  const mine = Object.values(state.participants).filter(
    (participant) =>
      participant.kind !== "object" &&
      getEncounterParticipantUserId(participant) === userId,
  );
  const selected =
    mine.find((participant) => participant.id === participantId) ?? mine[0];
  const active = encounter.status === "active";
  const turnKey = `${state.round}:${state.activeParticipantId ?? ""}`;
  const pointBalance = selected
    ? (session.participants[selected.id]?.heroPoints ?? 0)
    : 0;
  const entries = [...(session.heroPointAdjudications ?? [])].reverse();
  const selectStyles = "w-full rounded-md border bg-background p-2 text-sm";

  async function send(payload: Record<string, unknown>): Promise<boolean> {
    if (inProgress.current) return false;
    inProgress.current = true;
    setPending(true);
    setStatus("");
    setError("");
    try {
      const user = getClientAuth().currentUser;
      if (!user || user.uid !== userId)
        throw new Error("Entre novamente para continuar.");
      const token = await user.getIdToken();
      const response = await fetch(
        `/api/encounters/${encodeURIComponent(encounter.id)}/hero-point-adjudications`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(
          body?.message ?? "Não foi possível registrar o pedido.",
        );
      }
      setStatus(
        payload.action === "request"
          ? "Pedido enviado ao mestre, sem débito."
          : "Decisão registrada no histórico.",
      );
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível registrar o pedido.",
      );
      return false;
    } finally {
      inProgress.current = false;
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !selected ||
      pointBalance < 1 ||
      !description.trim() ||
      (use === "heroic-feat" && !advantageId)
    )
      return;
    requestId.current ||= crypto.randomUUID();
    const sent = await send({
      id: requestId.current,
      action: "request",
      use,
      participantId: selected.id,
      description,
      ...(use === "heroic-feat" ? { advantageId } : {}),
    });
    if (sent) {
      requestId.current = "";
      setDescription("");
    }
  }

  return (
    <details className="rounded-lg border p-4">
      <summary className="cursor-pointer font-semibold">
        Hero Points: pedidos e decisões do mestre
      </summary>
      <div className="mt-3 space-y-4">
        <p className="text-sm text-muted-foreground">
          Estes usos são julgados pelo mestre. A recuperação, a rerrolagem e
          Tomar a Iniciativa continuam em seus próprios fluxos.
        </p>
        {active && selected && (
          <form className="space-y-2" onSubmit={(event) => void submit(event)}>
            <Label htmlFor={identifier + "-hero"}>Personagem</Label>
            <NativeSelect
              id={identifier + "-hero"}
              className={selectStyles}
              value={selected.id}
              onChange={(event) => {
                requestId.current = "";
                setParticipantId(event.target.value);
              }}
            >
              {mine.map((hero) => (
                <option key={hero.id} value={hero.id}>
                  {hero.label}
                </option>
              ))}
            </NativeSelect>
            <p className="text-sm">Saldo: {pointBalance} Hero Point(s)</p>
            <Label htmlFor={identifier + "-use"}>Uso proposto</Label>
            <NativeSelect
              id={identifier + "-use"}
              className={selectStyles}
              value={use}
              onChange={(event) => {
                requestId.current = "";
                setUse(event.target.value as AdjudicatedHeroPointUse);
              }}
            >
              {Object.entries(labels).map(([id, label]) => (
                <option
                  key={id}
                  value={id}
                  disabled={id === "instant-counter" && !state.started}
                >
                  {label}
                </option>
              ))}
            </NativeSelect>
            {use === "heroic-feat" && (
              <>
                <Label htmlFor={identifier + "-feat"}>
                  Vantagem de 1 graduação, não possuída
                </Label>
                <NativeSelect
                  id={identifier + "-feat"}
                  className={selectStyles}
                  value={advantageId}
                  onChange={(event) => {
                    requestId.current = "";
                    setAdvantageId(event.target.value);
                  }}
                  required
                >
                  <option value="">Selecione…</option>
                  {Object.values(advantageCatalog)
                    .filter((advantage) => advantage !== undefined)
                    .filter((advantage) => advantage.category !== "sorte")
                    .map((advantage) => (
                      <option value={advantage.id} key={advantage.id}>
                        {advantage.name}
                      </option>
                    ))}
                </NativeSelect>
              </>
            )}
            <p className="text-sm text-muted-foreground">{instructions[use]}</p>
            <Label htmlFor={identifier + "-description"}>
              {use === "instant-counter"
                ? "Identifique o efeito recebido e qual poder pode contrapô-lo (à mesa)"
                : "Descreva o pedido"}
            </Label>
            <FormInput
              id={identifier + "-description"}
              value={description}
              onChange={(event) => {
                requestId.current = "";
                setDescription(event.target.value);
              }}
              maxLength={600}
              required
            />
            <Button
              type="submit"
              size="sm"
              disabled={pending || pointBalance < 1}
            >
              Enviar pedido ao mestre
            </Button>
          </form>
        )}
        <p role="status" className="text-sm">
          {pending ? "Salvando…" : status}
        </p>
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
        <ol className="space-y-3">
          {entries.map((entry) => {
            const decision = entry.decision;
            const feat = decision?.feat;
            const counter = decision?.counter;
            return (
              <li key={entry.id} className="space-y-1 rounded-md border p-3">
                <h3 className="font-medium">
                  {labels[entry.use]}:{" "}
                  {state.participants[entry.participantId]?.label ??
                    "Personagem"}
                </h3>
                <p className="text-sm">{entry.description}</p>
                {entry.advantageId && !decision && (
                  <p className="text-sm">
                    Vantagem escolhida:{" "}
                    {advantageCatalog[entry.advantageId]?.name ??
                      entry.advantageId}
                  </p>
                )}
                {decision ? (
                  <>
                    <p className="text-sm">
                      {decision.approved
                        ? "Aceito · 1 ponto gasto"
                        : "Recusado · sem débito"}
                      : {decision.outcome}
                    </p>
                    {feat && (
                      <p className="text-sm">
                        {feat.name} (1 graduação) ·{" "}
                        {active && feat.turnsRemaining > 0
                          ? "Vantagem temporária ativa"
                          : "Expirada"}
                      </p>
                    )}
                    {counter && (
                      <p className="text-sm">
                        {counter.succeeded
                          ? "Efeito contraposto"
                          : "Contraposição falhou"}
                        : {counter.counterTotal} × {counter.incomingTotal}
                        {counter.tieBreakD20 !== undefined
                          ? ` (desempate: ${counter.tieBreakD20})`
                          : ""}
                      </p>
                    )}
                  </>
                ) : isMaster && active ? (
                  <DecisionForm
                    entry={entry}
                    send={send}
                    pending={pending}
                    ended={
                      entry.use === "instant-counter" &&
                      entry.turnKey !== turnKey
                    }
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {active
                      ? "Aguardando o mestre"
                      : "Encontro encerrado sem decisão"}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </details>
  );
}
